# Electron Desktop App Setup

This directory contains the Electron configuration for the Boat Mechanic Shop desktop application.

## Files

- `main.ts` - Main Electron process (window creation, backend spawning, tray icon)
- `preload.ts` - Preload script for IPC communication
- `tsconfig.json` - TypeScript configuration for Electron process

## Development

To run in development mode:
```bash
npm run electron-dev
```

This will start both Vite dev server and Electron app.

## Building

To build the desktop application:
```bash
npm run electron-build
```

This will create installers for:
- **Windows**: NSIS installer (.exe) and portable version
- **Linux**: AppImage and .deb package

## Publishing a Windows installer

Push a version tag matching `frontend/package.json` (for example, `v0.0.1`) to
build a Windows installer and standalone backend on GitHub Actions. The workflow
creates a GitHub Release and attaches the setup executable. A new computer only
needs that executable; it does not need VS Code, Node.js/npm, or Python installed.
The generated `dist` folder remains ignored by Git.

## Features

- Auto-start capability (Windows Startup folder and Linux autostart)
- System tray icon with show/hide functionality
- Automatic Python backend spawning
- Cross-platform support (Windows, Linux)

## Backend Integration

The Electron app automatically starts the backend from:
- **Dev mode**: `../backend/main.py` using the local venv
- **Windows release**: Bundled standalone backend executable

Production data is stored in the user's Electron application data folder.
