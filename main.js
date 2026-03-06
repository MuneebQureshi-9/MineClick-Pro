const {
  app,
  BrowserWindow,
  ipcMain,
  globalShortcut,
  Tray,
  Menu,
  screen,
} = require("electron");
const path = require("path");
const fs = require('fs');

// Catch all uncaught errors
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION:', err);
});

// ===== Simple JSON Store (replaces electron-store) =====
class SimpleStore {
  constructor(defaults) {
    this.defaults = defaults;
    this.filePath = path.join(app.getPath('userData'), 'settings.json');
    this._data = null;
  }

  _load() {
    if (this._data) return this._data;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this._data = { ...this.defaults, ...JSON.parse(raw) };
      } else {
        this._data = { ...this.defaults };
        this._save();
      }
    } catch (e) {
      console.error('Settings load error:', e);
      this._data = { ...this.defaults };
    }
    return this._data;
  }

  _save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this._data, null, 2), 'utf-8');
    } catch (e) {
      console.error('Settings save error:', e);
    }
  }

  get(key) {
    const data = this._load();
    return data[key];
  }

  set(key, value) {
    this._load();
    this._data[key] = value;
    this._save();
  }

  get store() {
    return this._load();
  }
}

// Initialize persistent store
const store = new SimpleStore({
  cps: 10,
  clickType: 'left',
  holdDuration: 0,
  hotkey: 'F6',
  targetMode: 'follow',
  fixedX: 0,
  fixedY: 0,
  startOnBoot: false,
  minimizeToTray: true,
  overlayStyle: 'diamond',
  overlayColor: '#4AE67A',
  overlaySize: 48,
  presets: [
    { id: 1, name: 'Stone Mining', cps: 14, clickType: 'left', jitter: 2.5, hotkey: 'F6' },
    { id: 2, name: 'Obsidian Farm', cps: 6, clickType: 'left', jitter: 0, hotkey: 'F6' },
    { id: 3, name: 'PVP GodBridging', cps: 20, clickType: 'left', jitter: 5.0, hotkey: 'F6' },
    { id: 4, name: 'Tree Farm', cps: 8, clickType: 'left', jitter: 1.0, hotkey: 'F6' }
  ]
});

let mainWindow = null;
let splashWindow = null;
let overlayWindow = null;
let widgetWindow = null;
let tray = null;
let isClicking = false;
let clickInterval = null;
let totalClicks = 0;
let sessionStartTime = null;

function createSplashWindow() {
  try {
    splashWindow = new BrowserWindow({
      width: 500,
      height: 400,
      frame: false,
      transparent: true,
      resizable: false,
      center: true,
      alwaysOnTop: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    splashWindow.loadFile(path.join(__dirname, "src", "splash.html"));
    splashWindow.setSkipTaskbar(false);
  } catch (e) {
    console.error("FAILED TO CREATE SPLASH:", e);
  }
}

function createMainWindow() {
  try {
    mainWindow = new BrowserWindow({
      width: 960,
      height: 640,
      frame: false,
      resizable: false,
      center: true,
      backgroundColor: "#0D0F0E",
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    mainWindow.loadFile(path.join(__dirname, "src", "index.html"));

    mainWindow.on("close", (e) => {
      if (app.isQuitting) {
         mainWindow = null;
      } else if (store.get("minimizeToTray")) {
        e.preventDefault();
        mainWindow.hide();
      }
    });
  } catch (e) {
    console.error("FAILED TO CREATE MAIN:", e);
  }
}

function createOverlayWindow() {
  try {
    const overlaySize = store.get("overlaySize") || 96;
    overlayWindow = new BrowserWindow({
      width: overlaySize + 48,
      height: overlaySize + 48,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      focusable: false,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    overlayWindow.loadFile(path.join(__dirname, "src", "overlay.html"));
    overlayWindow.setIgnoreMouseEvents(true);
    overlayWindow.hide();
  } catch (e) {
    console.error("FAILED TO CREATE OVERLAY:", e);
  }
}

function createWidgetWindow() {
  console.log("Starting createWidgetWindow...");
  try {
    widgetWindow = new BrowserWindow({
      width: 140,
      height: 48,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    console.log("Widget BrowserWindow Instance Created");
    
    widgetWindow.loadFile(path.join(__dirname, "src", "widget.html"));
    console.log("Widget HTML Loaded");
    
    // Set default position: top-right corner with 20px padding
    try {
      const primaryDisplay = screen.getPrimaryDisplay();
      const { width } = primaryDisplay.workAreaSize;
      widgetWindow.setPosition(width - 160, 20);
      console.log("Widget Position Set");
    } catch (setPosErr) {
      console.error("Error setting widget position:", setPosErr);
    }

    if (store.get("showWidget") !== false) {
      widgetWindow.show();
      console.log("Widget Window Shown");
    } else {
      widgetWindow.hide();
      console.log("Widget Window Hidden (by setting)");
    }
  } catch (e) {
    console.error("FAILED TO CREATE WIDGET:", e);
  }
}

function createTray() {
  console.log("Starting createTray...");
  try {
    const { nativeImage } = require("electron");
    
    // Try to load from assets
    let trayIcon = nativeImage.createFromPath(
      path.join(__dirname, "assets", "tray-icon.png")
    );

    // If empty or file doesn't exist, create a tiny 16x16 green square as fallback
    if (trayIcon.isEmpty()) {
       console.log("Tray icon file not found, using dynamically generated fallback");
       // Create a 16x16 green pixel as a placeholder icon
       trayIcon = nativeImage.createFromBuffer(Buffer.from([
         0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, 
         0x00, 0x00, 0x00, 0x10, 0x00, 0x00, 0x00, 0x10, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x91, 0x68, 
         0x36, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0x60, 0x20, 0x05, 0x00, 
         0x00, 0x0E, 0x00, 0x01, 0xA2, 0x69, 0x10, 0x77, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
       ]));
    }

    tray = new Tray(trayIcon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Show MineClick Pro",
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: "separator" },
    {
      label: "Start Mining",
      click: () => startClicking(),
    },
    {
      label: "Stop Mining",
      click: () => stopClicking(),
    },
    { type: "separator" },
    {
      label: "Quit",
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

    tray.setToolTip("MineClick Pro");
    tray.setContextMenu(contextMenu);
    tray.on("double-click", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    console.log("Tray created successfully");
  } catch (err) {
    console.error("CRITICAL ERROR IN createTray:", err);
  }
}

function registerHotkey(key) {
  globalShortcut.unregisterAll();
  try {
    globalShortcut.register(key, () => {
      if (isClicking) {
        stopClicking();
      } else {
        startClicking();
      }
    });
  } catch (err) {
    console.error("Failed to register hotkey:", err);
  }
}

let psProcess = null;

function initClickEngine() {
  if (psProcess) return;
  console.log("Initializing PowerShell Click Engine...");
  try {
    const { spawn } = require("child_process");
    psProcess = spawn("powershell.exe", ["-NoProfile", "-Command", "-"]);
    
    psProcess.on('error', (err) => {
      console.error("POWERSHELL ENGINE ERROR:", err);
    });

    psProcess.on('exit', (code) => {
      console.log("PowerShell Engine Exited with code:", code);
      psProcess = null;
    });

    const psScript = `
Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);' -Name 'Win32Mouse' -Namespace 'Win32';
while ($true) {
  $cmd = [Console]::ReadLine()
  if ($cmd -eq "L_DOWN") { [Win32.Win32Mouse]::mouse_event(0x0002, 0, 0, 0, 0) }
  elseif ($cmd -eq "L_UP") { [Win32.Win32Mouse]::mouse_event(0x0004, 0, 0, 0, 0) }
  elseif ($cmd -eq "R_DOWN") { [Win32.Win32Mouse]::mouse_event(0x0008, 0, 0, 0, 0) }
  elseif ($cmd -eq "R_UP") { [Win32.Win32Mouse]::mouse_event(0x0010, 0, 0, 0, 0) }
  elseif ($cmd -eq "EXIT") { break }
}
`;
    psProcess.stdin.write(psScript + '\n');
    console.log("PowerShell Engine Ready");
  } catch (e) {
    console.error("FAILED TO INIT CLICK ENGINE:", e);
  }
}

function sendMouse(action) {
  if (!psProcess) initClickEngine();
  if (psProcess.stdin.writable) {
    psProcess.stdin.write(action + '\n');
  }
}

function releaseAllButtons() {
    sendMouse("L_UP");
    sendMouse("R_UP");
}

function performClickDown(clickType) {
  if (clickType === "left" || clickType === "both") sendMouse("L_DOWN");
  if (clickType === "right" || clickType === "both") sendMouse("R_DOWN");
}

function performClickUp(clickType) {
  if (clickType === "left" || clickType === "both") sendMouse("L_UP");
  if (clickType === "right" || clickType === "both") sendMouse("R_UP");
}

function safeSend(win, channel, data) {
  if (win && !win.isDestroyed() && win.webContents) {
    win.webContents.send(channel, data);
  }
}

function startClicking() {
  if (isClicking) return;
  isClicking = true;
  totalClicks = 0;
  sessionStartTime = Date.now();

  initClickEngine(); // Start the background PS process if not already

  const cps = store.get("cps") || 10;
  const clickType = store.get("clickType") || "left";
  const actionMode = store.get("actionMode") || "click"; // 'click' or 'hold'
  const intervalMs = Math.round(1000 / cps);

  // Show overlay
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show();
  }

  // Notify renderer & widget
  safeSend(mainWindow, "clicking-state", { isClicking: true });
  safeSend(widgetWindow, "clicking-state", { isClicking: true });

  if (actionMode === "hold") {
    // Just hold it down continuously for mining
    performClickDown(clickType);
    
    // Run an interval just to update the UI stats (pulse effect, total clicks counter) without spamming the API
    clickInterval = setInterval(() => {
      if (!isClicking) return;
      totalClicks++;
      
      safeSend(mainWindow, "click-event", {
        totalClicks,
        timestamp: Date.now(),
      });
      safeSend(overlayWindow, "overlay-click");
      
      if (store.get("targetMode") === "follow" && overlayWindow && !overlayWindow.isDestroyed()) {
        const cursorPos = screen.getCursorScreenPoint();
        const overlaySize = store.get("overlaySize") || 48;
        const offset = Math.round((overlaySize + 48) / 2);
        overlayWindow.setPosition(cursorPos.x - offset, cursorPos.y - offset, false);
      }
    }, 1000); // 1 tick per second is enough for mining stats
  } else {
    // Rapid click mode
    clickInterval = setInterval(() => {
      if (!isClicking) return;

      performClickDown(clickType);
      setTimeout(() => performClickUp(clickType), Math.min(20, intervalMs / 2)); // Release fast
      
      totalClicks++;

      safeSend(mainWindow, "click-event", {
        totalClicks,
        timestamp: Date.now(),
      });
      safeSend(overlayWindow, "overlay-click");

      if (store.get("targetMode") === "follow" && overlayWindow && !overlayWindow.isDestroyed()) {
        const cursorPos = screen.getCursorScreenPoint();
        const overlaySize = store.get("overlaySize") || 48;
        const offset = Math.round((overlaySize + 48) / 2);
        overlayWindow.setPosition(cursorPos.x - offset, cursorPos.y - offset, false);
      }
    }, intervalMs);
  }
}

function stopClicking() {
  console.log("Stopping clicking...");
  try {
    isClicking = false;
    if (clickInterval) {
      clearInterval(clickInterval);
      clickInterval = null;
    }
    
    releaseAllButtons(); // Make sure NO button remains held!

    // Hide overlay
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.hide();
    }

    // Notify renderer & widget with extreme safety
    safeSend(mainWindow, "clicking-state", {
      isClicking: false,
      totalClicks,
    });
    safeSend(widgetWindow, "clicking-state", {
      isClicking: false,
      totalClicks,
    });
    console.log("Clicking stopped successfully");
  } catch (err) {
    console.error("Error in stopClicking:", err);
  }
}

// ===== APP LIFECYCLE =====
app.whenReady().then(() => {
  console.log("App Ready - Starting Windows...");
  // 1. Show splash first
  createSplashWindow();
  console.log("Splash Window Created");

  // 2. Create the main app and overlay in the background
  // This ensures Electron always has active windows so `window-all-closed` never fires prematurely.
  createMainWindow();
  console.log("Main Window Created");
  createOverlayWindow();
  console.log("Overlay Window Created");
  createWidgetWindow();
  console.log("Widget Window Created");
  createTray();
  console.log("Tray Created");

  // 3. Register hotkey
  let hotkey = store.get("hotkey");
  if (!hotkey) {
    hotkey = "F6";
    store.set("hotkey", "F6");
  }
  registerHotkey(hotkey);
  console.log("Hotkey Registered:", hotkey);

  // The transition from splash to main is now handled purely by the "launch-from-splash" IPC call.
});

app.on("window-all-closed", () => {
  console.log("window-all-closed fired - IGNORING TO PREVENT EXIT");
  globalShortcut.unregisterAll();
  // DO NOT QUIT
});

app.on("will-quit", () => {
    console.log("App will-quit event fired");
    if (psProcess) {
       try { psProcess.stdin.write("EXIT\n"); } catch(e) {}
    }
});

// ===== IPC HANDLERS =====
ipcMain.handle("get-settings", () => {
  return store.store;
});

ipcMain.handle("save-setting", (event, { key, value }) => {
  store.set(key, value);

  // Apply live changes
  if (
    key === "overlayColor" ||
    key === "overlaySize" ||
    key === "overlayStyle"
  ) {
    safeSend(overlayWindow, "update-overlay", {
      color: store.get("overlayColor"),
      size: store.get("overlaySize"),
      style: store.get("overlayStyle"),
    });
  }

  if (key === "hotkey") {
    registerHotkey(value);
    safeSend(widgetWindow, "update-overlay", { hotkey: value });
  }

  if (key === "showWidget" && widgetWindow && !widgetWindow.isDestroyed()) {
    if (value !== false) {
      widgetWindow.show();
    } else {
      widgetWindow.hide();
    }
  }

  if (key === "cps" && isClicking) {
    // Restart clicking with new CPS
    stopClicking();
    setTimeout(() => startClicking(), 50);
  }

  return true;
});

ipcMain.handle("get-presets", () => {
  return store.get("presets") || [];
});

ipcMain.handle("save-presets", (event, presets) => {
  store.set("presets", presets);
  return true;
});

ipcMain.handle("load-preset", (event, preset) => {
  store.set("cps", preset.cps);
  store.set("clickType", preset.clickType);
  if (preset.hotkey) store.set("hotkey", preset.hotkey);
  registerHotkey(preset.hotkey || "F6");
  return store.store;
});

ipcMain.handle("start-clicking", () => {
  startClicking();
  return true;
});

ipcMain.handle("stop-clicking", () => {
  stopClicking();
  return true;
});

ipcMain.handle("get-click-state", () => {
  return { isClicking, totalClicks, sessionStartTime };
});

ipcMain.handle("close-app", () => {
  app.isQuitting = true;
  app.quit();
});

ipcMain.handle("minimize-app", () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle("launch-from-splash", () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
  }
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
    splashWindow = null;
  }
  return true;
});
