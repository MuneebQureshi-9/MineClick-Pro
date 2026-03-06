// ===== MineClick Pro — Renderer Logic =====
// Handles all UI interactions, page navigation, and IPC communication

document.addEventListener('DOMContentLoaded', async () => {
  // ===== PAGE NAVIGATION =====
  const navItems = document.querySelectorAll('.nav-item');
  const pageViews = document.querySelectorAll('.page-view');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const page = item.dataset.page;
      
      // Update nav active state
      navItems.forEach(n => n.classList.remove('active'));
      item.classList.add('active');

      // Show/hide pages
      pageViews.forEach(view => {
        view.style.display = view.id === `page-${page}` ? 'flex' : 'none';
      });

      // Load presets when navigating to presets page
      if (page === 'presets') renderPresets();
    });
  });

  // ===== WINDOW CONTROLS =====
  document.getElementById('minimizeBtn').addEventListener('click', () => {
    if (window.api) window.api.minimizeApp();
  });

  document.getElementById('closeBtn').addEventListener('click', () => {
    if (window.api) window.api.closeApp();
  });

  // ===== LOAD SETTINGS =====
  let settings = {};
  try {
    if (window.api) {
      settings = await window.api.getSettings();
    }
  } catch (e) {
    console.log('Running without Electron API');
  }

  // ===== CPS SLIDER =====
  const cpsSlider = document.getElementById('cpsSlider');
  const cpsDisplay = document.getElementById('cpsDisplay');

  cpsSlider.value = settings.cps || 10;
  cpsDisplay.textContent = cpsSlider.value;

  // Update slider track fill
  function updateSliderFill(slider) {
    const percent = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
    slider.style.background = `linear-gradient(to right, #4AE67A 0%, #4AE67A ${percent}%, #2A3D32 ${percent}%, #2A3D32 100%)`;
  }
  updateSliderFill(cpsSlider);

  cpsSlider.addEventListener('input', () => {
    cpsDisplay.textContent = cpsSlider.value;
    updateSliderFill(cpsSlider);
    if (window.api) window.api.saveSetting('cps', parseFloat(cpsSlider.value));
  });

  // ===== CLICK TYPE SEGMENTED CONTROL =====
  const clickTypeControl = document.getElementById('clickTypeControl');
  const clickTypeBtns = clickTypeControl.querySelectorAll('button');

  // Set initial state
  clickTypeBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === (settings.clickType || 'left'));
  });

  clickTypeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      clickTypeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (window.api) window.api.saveSetting('clickType', btn.dataset.value);
    });
  });

  // ===== ACTION MODE =====
  const actionModeControl = document.getElementById('actionModeControl');
  const actionModeBtns = actionModeControl.querySelectorAll('button');

  // Set initial state
  actionModeBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.value === (settings.actionMode || 'click'));
  });

  actionModeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      actionModeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (window.api) window.api.saveSetting('actionMode', btn.dataset.value);
    });
  });

  // ===== HOTKEY BINDING =====
  const hotkeyDisplay = document.getElementById('hotkeyDisplay');
  const rebindBtn = document.getElementById('rebindBtn');
  let isListeningForHotkey = false;

  hotkeyDisplay.textContent = settings.hotkey || 'F6';

  function startHotkeyCapture() {
    isListeningForHotkey = true;
    hotkeyDisplay.textContent = 'Press a key...';
    hotkeyDisplay.classList.add('listening');
  }

  function stopHotkeyCapture(key) {
    isListeningForHotkey = false;
    hotkeyDisplay.textContent = key;
    hotkeyDisplay.classList.remove('listening');
    if (window.api) window.api.saveSetting('hotkey', key);
  }

  rebindBtn.addEventListener('click', startHotkeyCapture);
  hotkeyDisplay.addEventListener('click', startHotkeyCapture);

  document.addEventListener('keydown', (e) => {
    if (!isListeningForHotkey) return;
    e.preventDefault();
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    stopHotkeyCapture(key);
  });

  // ===== TARGET MODE =====
  const targetRadios = document.querySelectorAll('input[name="targetMode"]');
  const coordInputs = document.getElementById('coordInputs');

  // Set initial state
  targetRadios.forEach(radio => {
    radio.checked = radio.value === (settings.targetMode || 'follow');
  });
  coordInputs.classList.toggle('hidden', (settings.targetMode || 'follow') !== 'fixed');

  targetRadios.forEach(radio => {
    radio.addEventListener('change', () => {
      const mode = radio.value;
      coordInputs.classList.toggle('hidden', mode !== 'fixed');
      if (window.api) window.api.saveSetting('targetMode', mode);
    });
  });

  // Fixed position inputs
  const fixedX = document.getElementById('fixedX');
  const fixedY = document.getElementById('fixedY');
  fixedX.value = settings.fixedX || 0;
  fixedY.value = settings.fixedY || 0;

  fixedX.addEventListener('change', () => {
    if (window.api) window.api.saveSetting('fixedX', parseInt(fixedX.value));
  });
  fixedY.addEventListener('change', () => {
    if (window.api) window.api.saveSetting('fixedY', parseInt(fixedY.value));
  });

  // ===== START / STOP CONTROLS =====
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  let isCurrentlyClicking = false;

  function setClickingUI(clicking) {
    isCurrentlyClicking = clicking;
    startBtn.classList.toggle('hidden', clicking);
    stopBtn.classList.toggle('hidden', !clicking);
    statusDot.classList.toggle('active', clicking);
    statusText.textContent = clicking ? 'Status: Mining' : 'Status: Ready';
    
    if (clicking) {
      startBtn.classList.add('active');
      sessionStart = Date.now();
      startSessionTimer();
    } else {
      startBtn.classList.remove('active');
      stopSessionTimer();
    }
  }

  startBtn.addEventListener('click', async () => {
    if (window.api) await window.api.startClicking();
    setClickingUI(true);
  });

  stopBtn.addEventListener('click', async () => {
    if (window.api) await window.api.stopClicking();
    setClickingUI(false);
  });

  // Listen for state changes from main process (e.g., hotkey triggered)
  if (window.api) {
    window.api.onClickingState((data) => {
      setClickingUI(data.isClicking);
      if (data.totalClicks !== undefined) {
        document.getElementById('totalClicks').textContent = formatNumber(data.totalClicks);
      }
    });
  }

  // ===== LIVE STATS =====
  let sessionStart = null;
  let sessionTimer = null;
  let recentClicks = [];

  function formatNumber(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toString();
  }

  function formatTime(ms) {
    const seconds = Math.floor(ms / 1000) % 60;
    const minutes = Math.floor(ms / 60000) % 60;
    const hours = Math.floor(ms / 3600000);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function startSessionTimer() {
    stopSessionTimer();
    sessionTimer = setInterval(() => {
      if (sessionStart) {
        const elapsed = Date.now() - sessionStart;
        document.getElementById('sessionDuration').textContent = formatTime(elapsed);
      }
    }, 1000);
  }

  function stopSessionTimer() {
    if (sessionTimer) {
      clearInterval(sessionTimer);
      sessionTimer = null;
    }
  }

  // Click event handler — update stats
  if (window.api) {
    window.api.onClickEvent((data) => {
      // Update total clicks
      document.getElementById('totalClicks').textContent = formatNumber(data.totalClicks);

      // Track recent clicks for CPS calculation
      const now = Date.now();
      recentClicks.push(now);
      recentClicks = recentClicks.filter(t => now - t < 1000);
      
      const currentCps = recentClicks.length;
      document.getElementById('currentCPS').textContent = currentCps;
      
      // Update CPS meter bar
      const maxCps = parseFloat(cpsSlider.value);
      const fillPercent = Math.min((currentCps / maxCps) * 100, 100);
      document.getElementById('cpsMeterFill').style.width = fillPercent + '%';

      // Trigger activity visualizer pulse
      triggerActivityPulse();
    });
  }

  function triggerActivityPulse() {
    const circle = document.getElementById('activityCircle');
    const ring = document.getElementById('activityRing');
    
    circle.classList.add('pulse');
    ring.classList.remove('animate');
    void ring.offsetWidth;
    ring.classList.add('animate');
    
    setTimeout(() => {
      circle.classList.remove('pulse');
    }, 150);
  }

  // ===== PRESETS =====
  let presets = settings.presets || [];
  let editingPresetId = null;

  async function loadPresets() {
    if (window.api) {
      presets = await window.api.getPresets();
    }
  }

  function renderPresets() {
    const grid = document.getElementById('presetsGrid');
    grid.innerHTML = '';

    presets.forEach((preset, index) => {
      const card = document.createElement('div');
      card.className = 'preset-card';
      card.innerHTML = `
        <div class="preset-card-header">
          <span class="preset-name">${escapeHtml(preset.name)}</span>
          <span class="preset-badge">${preset.cps} CPS</span>
        </div>
        <div class="preset-details">
          <div class="preset-detail-row">
            <span class="preset-detail-label">Click Type</span>
            <span class="preset-detail-value">${(preset.clickType || 'left').toUpperCase()}</span>
          </div>
          <div class="preset-detail-row">
            <span class="preset-detail-label">Jitter</span>
            <span class="preset-detail-value">${preset.jitter || 0} px</span>
          </div>
          <div class="preset-detail-row">
            <span class="preset-detail-label">Hotkey</span>
            <span class="preset-detail-value">${preset.hotkey || 'F6'}</span>
          </div>
        </div>
        <div class="preset-actions">
          <button class="btn btn-primary btn-sm" data-action="load" data-index="${index}">LOAD</button>
          <button class="btn btn-ghost btn-sm" data-action="edit" data-index="${index}">EDIT</button>
          <button class="btn btn-danger btn-sm" data-action="delete" data-index="${index}">DELETE</button>
        </div>
      `;
      grid.appendChild(card);

      // Button actions
      card.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;
          const idx = parseInt(btn.dataset.index);
          if (action === 'load') loadPresetToUI(presets[idx]);
          if (action === 'edit') openEditModal(presets[idx], idx);
          if (action === 'delete') deletePreset(idx);
        });
      });
    });

    // Add "New Preset" card
    const newCard = document.createElement('div');
    newCard.className = 'new-preset-card';
    newCard.innerHTML = `
      <div class="new-preset-icon">+</div>
      <div class="new-preset-text">New Preset</div>
      <div class="new-preset-subtext">Create custom configuration</div>
    `;
    newCard.addEventListener('click', openNewModal);
    grid.appendChild(newCard);
  }

  async function loadPresetToUI(preset) {
    cpsSlider.value = preset.cps;
    cpsDisplay.textContent = preset.cps;
    updateSliderFill(cpsSlider);

    clickTypeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.value === (preset.clickType || 'left'));
    });

    if (preset.hotkey) {
      hotkeyDisplay.textContent = preset.hotkey;
    }

    if (window.api) await window.api.loadPreset(preset);

    // Switch to dashboard
    navItems.forEach(n => n.classList.remove('active'));
    document.querySelector('[data-page="dashboard"]').classList.add('active');
    pageViews.forEach(v => v.style.display = v.id === 'page-dashboard' ? 'flex' : 'none');
  }

  function openNewModal() {
    editingPresetId = null;
    document.getElementById('modalTitle').textContent = 'New Preset';
    document.getElementById('presetNameInput').value = '';
    document.getElementById('presetCpsInput').value = '10';
    document.getElementById('presetJitterInput').value = '0';
    
    // Reset click type in modal
    document.querySelectorAll('#presetClickType button').forEach(b => {
      b.classList.toggle('active', b.dataset.value === 'left');
    });

    document.getElementById('presetModal').classList.remove('hidden');
  }

  function openEditModal(preset, index) {
    editingPresetId = index;
    document.getElementById('modalTitle').textContent = 'Edit Preset';
    document.getElementById('presetNameInput').value = preset.name;
    document.getElementById('presetCpsInput').value = preset.cps;
    document.getElementById('presetJitterInput').value = preset.jitter || 0;
    
    document.querySelectorAll('#presetClickType button').forEach(b => {
      b.classList.toggle('active', b.dataset.value === (preset.clickType || 'left'));
    });

    document.getElementById('presetModal').classList.remove('hidden');
  }

  async function deletePreset(index) {
    presets.splice(index, 1);
    if (window.api) await window.api.savePresets(presets);
    renderPresets();
  }

  // Modal controls
  document.getElementById('modalCancelBtn').addEventListener('click', () => {
    document.getElementById('presetModal').classList.add('hidden');
  });

  document.getElementById('modalSaveBtn').addEventListener('click', async () => {
    const name = document.getElementById('presetNameInput').value.trim();
    if (!name) return;

    const activeClickType = document.querySelector('#presetClickType button.active');
    const preset = {
      id: editingPresetId !== null ? presets[editingPresetId].id : Date.now(),
      name: name,
      cps: parseFloat(document.getElementById('presetCpsInput').value),
      clickType: activeClickType ? activeClickType.dataset.value : 'left',
      jitter: parseFloat(document.getElementById('presetJitterInput').value),
      hotkey: 'F6'
    };

    if (editingPresetId !== null) {
      presets[editingPresetId] = preset;
    } else {
      presets.push(preset);
    }

    if (window.api) await window.api.savePresets(presets);
    document.getElementById('presetModal').classList.add('hidden');
    renderPresets();
  });

  // Preset modal segmented control
  document.querySelectorAll('#presetClickType button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#presetClickType button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Close modal on overlay click
  document.getElementById('presetModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      document.getElementById('presetModal').classList.add('hidden');
    }
  });

  // ===== SETTINGS =====
  // Start on Boot
  const startOnBootToggle = document.getElementById('startOnBoot');
  startOnBootToggle.checked = settings.startOnBoot || false;
  startOnBootToggle.addEventListener('change', () => {
    if (window.api) window.api.saveSetting('startOnBoot', startOnBootToggle.checked);
  });

  // Minimize to Tray
  const minimizeToTrayToggle = document.getElementById('minimizeToTray');
  minimizeToTrayToggle.checked = settings.minimizeToTray !== false;
  minimizeToTrayToggle.addEventListener('change', () => {
    if (window.api) window.api.saveSetting('minimizeToTray', minimizeToTrayToggle.checked);
  });

  // Floating Widget
  const showWidgetToggle = document.getElementById('showWidget');
  showWidgetToggle.checked = settings.showWidget !== false;
  showWidgetToggle.addEventListener('change', () => {
    if (window.api) window.api.saveSetting('showWidget', showWidgetToggle.checked);
  });

  // Crosshair Style Picker
  const crosshairOptions = document.querySelectorAll('.crosshair-option');
  crosshairOptions.forEach(option => {
    if (option.dataset.style === (settings.overlayStyle || 'diamond')) {
      option.classList.add('active');
    } else {
      option.classList.remove('active');
    }
    option.addEventListener('click', () => {
      crosshairOptions.forEach(o => o.classList.remove('active'));
      option.classList.add('active');
      if (window.api) window.api.saveSetting('overlayStyle', option.dataset.style);
    });
  });

  // Color Presets
  const colorPresets = document.querySelectorAll('.color-preset');
  colorPresets.forEach(preset => {
    if (preset.dataset.color === (settings.overlayColor || '#4AE67A')) {
      preset.classList.add('active');
    } else {
      preset.classList.remove('active');
    }
    preset.addEventListener('click', () => {
      colorPresets.forEach(p => p.classList.remove('active'));
      preset.classList.add('active');
      if (window.api) window.api.saveSetting('overlayColor', preset.dataset.color);
    });
  });

  // Overlay Size Slider
  const overlaySizeSlider = document.getElementById('overlaySize');
  const overlaySizeValue = document.getElementById('overlaySizeValue');
  overlaySizeSlider.value = settings.overlaySize || 48;
  overlaySizeValue.textContent = overlaySizeSlider.value + 'px';
  updateSliderFill(overlaySizeSlider);

  overlaySizeSlider.addEventListener('input', () => {
    overlaySizeValue.textContent = overlaySizeSlider.value + 'px';
    updateSliderFill(overlaySizeSlider);
    if (window.api) window.api.saveSetting('overlaySize', parseInt(overlaySizeSlider.value));
  });

  // ===== UTILITY =====
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Initial preset load
  await loadPresets();
});
