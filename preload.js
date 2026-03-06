const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Settings
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSetting: (key, value) => ipcRenderer.invoke('save-setting', { key, value }),

  // Presets
  getPresets: () => ipcRenderer.invoke('get-presets'),
  savePresets: (presets) => ipcRenderer.invoke('save-presets', presets),
  loadPreset: (preset) => ipcRenderer.invoke('load-preset', preset),

  // Clicking
  startClicking: () => ipcRenderer.invoke('start-clicking'),
  stopClicking: () => ipcRenderer.invoke('stop-clicking'),
  getClickState: () => ipcRenderer.invoke('get-click-state'),

  // Window controls
  closeApp: () => ipcRenderer.invoke('close-app'),
  minimizeApp: () => ipcRenderer.invoke('minimize-app'),
  launchFromSplash: () => ipcRenderer.invoke('launch-from-splash'),

  // Events from main process
  onClickEvent: (callback) => ipcRenderer.on('click-event', (event, data) => callback(data)),
  onClickingState: (callback) => ipcRenderer.on('clicking-state', (event, data) => callback(data)),
  onOverlayClick: (callback) => ipcRenderer.on('overlay-click', (event) => callback()),
  onUpdateOverlay: (callback) => ipcRenderer.on('update-overlay', (event, data) => callback(data))
});
