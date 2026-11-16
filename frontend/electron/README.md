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

## Features

- Auto-start capability (Windows Startup folder and Linux autostart)
- System tray icon with show/hide functionality
- Automatic Python backend spawning
- Cross-platform support (Windows, Linux)

## Backend Integration

The Electron app automatically starts the Python backend from:
- **Dev mode**: `../backend/main.py` using the local venv
- **Production**: Bundled Python interpreter and backend

The backend must be properly set up with all dependencies in the venv.
