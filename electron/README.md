# MyDeepwork Desktop (Electron)

This folder contains the **Electron** wrapper that packages MyDeepwork as a native Windows (`.exe`), macOS (`.dmg`) or Linux (`.AppImage`) desktop application.

The app is a **thin shell** that loads your live web app (`https://wowos.in`) inside a native window — no bundled backend required.

---

## Folder Structure

```
electron/
├── main.js           ← Electron main process (window, tray, menus)
├── preload.js        ← Secure bridge between Electron and web page
├── package.json      ← Electron deps + electron-builder config
├── generate-icons.js ← One-time script: converts favicon.png → icon.ico
├── installer.nsh     ← Optional NSIS installer customisation
├── LICENSE.txt       ← License shown in installer
└── assets/
    ├── icon.ico      ← (generated) Windows icon
    └── icon.png      ← (generated) Linux/macOS icon
```

---

## Quick Start

### 1. Install dependencies
```bash
cd electron
npm install
```

### 2. Generate icons (one time)
```bash
npm install sharp png-to-ico   # icon conversion deps
node generate-icons.js
```
> If you skip this step, the app will use a default Electron icon.

### 3. Run in development (loads wowos.in)
```bash
npm start
```

### 4. Build Windows .exe installer + portable
```bash
npm run build:win
```
Output: `electron/dist-electron/`
- `MyDeepwork Setup 1.0.0.exe` — NSIS installer
- `MyDeepwork 1.0.0.exe` — Portable (no install needed)

### 5. Build for other platforms
```bash
npm run build:mac    # macOS .dmg (must run on macOS)
npm run build:linux  # Linux AppImage + .deb
```

---

## Pointing to localhost (local dev)

To test against your local backend instead of production, edit `main.js`:

```js
// Change:
const APP_URL = 'https://wowos.in';
// To:
const APP_URL = 'http://localhost:5016';
```

---

## Features
- 🖥️ Native window with custom title bar menus
- 🔔 System tray icon — minimizes to tray instead of closing
- 🔗 External links open in OS browser automatically
- ⌨️ Keyboard shortcuts: Ctrl+R reload, Ctrl+Q quit, F12 DevTools, Ctrl+/- zoom
- 📦 Single-instance lock (second launch focuses existing window)
- 🪟 NSIS installer with desktop & Start Menu shortcuts
- 📂 Portable `.exe` alternative (no install needed)
