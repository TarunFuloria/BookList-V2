const { app, BrowserWindow, Menu, Tray, shell, ipcMain, nativeImage, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// ─── App Metadata ────────────────────────────────────────────────────────────
const APP_NAME = 'MyDeepwork';
// Point to your production server. Change to 'http://localhost:5016' for local dev.
const APP_URL = 'https://mydeepwork.in/login';

// ─── Keep globals to prevent GC ──────────────────────────────────────────────
let mainWindow = null;
let tray = null;

// ─── Single Instance Lock ─────────────────────────────────────────────────────
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// ─── Helper: resolve icon path ────────────────────────────────────────────────
function getIconPath() {
  // Try .ico first (Windows), fall back to .png
  const icoPath = path.join(__dirname, 'assets', 'icon.ico');
  const pngPath = path.join(__dirname, 'assets', 'icon.png');
  const fs = require('fs');
  if (fs.existsSync(icoPath)) return icoPath;
  if (fs.existsSync(pngPath)) return pngPath;
  return null;
}

// ─── Create Main Window ───────────────────────────────────────────────────────
function createWindow() {
  const iconPath = getIconPath();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    icon: iconPath || undefined,
    backgroundColor: '#0f172a',   // matches app dark background, avoids white flash
    show: false,                  // show after ready-to-show
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      spellcheck: true,
    },
  });

  // Load the web app
  mainWindow.loadURL(APP_URL);

  // Show smoothly once loaded
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Open external links in OS browser, not Electron
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Navigate back/forward guard: keep user inside the app domain
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const appOrigin = new URL(APP_URL).origin;
    const navOrigin = new URL(url).origin;
    if (navOrigin !== appOrigin) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Minimize to tray on close (instead of quit)
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Build native app menu
  buildAppMenu();
}

// ─── App Menu ─────────────────────────────────────────────────────────────────
function buildAppMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.webContents.reload(),
        },
        { type: 'separator' },
        {
          label: 'Quit',
          accelerator: 'CmdOrCtrl+Q',
          click: () => { app.isQuitting = true; app.quit(); },
        },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Zoom In',
          accelerator: 'CmdOrCtrl+=',
          click: () => {
            if (!mainWindow) return;
            const factor = mainWindow.webContents.getZoomFactor();
            mainWindow.webContents.setZoomFactor(Math.min(factor + 0.1, 2.5));
          },
        },
        {
          label: 'Zoom Out',
          accelerator: 'CmdOrCtrl+-',
          click: () => {
            if (!mainWindow) return;
            const factor = mainWindow.webContents.getZoomFactor();
            mainWindow.webContents.setZoomFactor(Math.max(factor - 0.1, 0.5));
          },
        },
        {
          label: 'Reset Zoom',
          accelerator: 'CmdOrCtrl+0',
          click: () => mainWindow?.webContents.setZoomFactor(1),
        },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        {
          label: 'Developer Tools',
          accelerator: 'F12',
          click: () => mainWindow?.webContents.toggleDevTools(),
        },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        {
          label: 'Show',
          click: () => { mainWindow?.show(); mainWindow?.focus(); },
        },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Open in Browser',
          click: () => shell.openExternal(APP_URL),
        },
        {
          label: 'About MyDeepwork',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About MyDeepwork',
              message: 'MyDeepwork Desktop',
              detail: `Version ${app.getVersion()}\nBuilt with Electron ${process.versions.electron}\nNode.js ${process.versions.node}`,
              buttons: ['OK'],
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// ─── System Tray ─────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = getIconPath();
  if (!iconPath) return;

  const icon = nativeImage.createFromPath(iconPath);
  const trayIcon = icon.resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open MyDeepwork',
      click: () => { mainWindow?.show(); mainWindow?.focus(); },
    },
    {
      label: 'Reload',
      click: () => mainWindow?.webContents.reload(),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => { app.isQuitting = true; app.quit(); },
    },
  ]);

  tray.setToolTip(APP_NAME);
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
      }
    }
  });
}

// ─── IPC Handlers ─────────────────────────────────────────────────────────────
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:platform', () => process.platform);

// ─── App Lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else { mainWindow?.show(); }
  });
});

app.on('window-all-closed', () => {
  // On macOS keep running in tray; on Windows/Linux quit
  if (process.platform !== 'darwin') {
    // We minimize to tray instead of quitting unless isQuitting
    if (app.isQuitting) app.quit();
  }
});

app.on('before-quit', () => {
  app.isQuitting = true;
});
