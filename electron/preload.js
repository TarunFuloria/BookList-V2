// Preload script – runs in the renderer's isolated context before page load.
// Use contextBridge to safely expose only what the web app needs.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Returns the desktop app version string
  getVersion: () => ipcRenderer.invoke('app:version'),
  // Returns 'win32' | 'darwin' | 'linux'
  getPlatform: () => ipcRenderer.invoke('app:platform'),
  // Let the web app know it's running inside Electron
  isElectron: true,
});
