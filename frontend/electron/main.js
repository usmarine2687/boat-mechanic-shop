import { app, BrowserWindow, Menu, Tray, ipcMain } from 'electron';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
let mainWindow = null;
let tray = null;
let backendProcess = null;
const isDev = process.env.VITE_DEV_SERVER_URL ? true : false;
const preloadPath = path.join(__dirname, 'preload.js');
const resourcesPath = isDev ? process.cwd() : process.resourcesPath;
// Auto-start configuration
const autoStartPath = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Boat Mechanic Shop.lnk');
function startBackend() {
    const platform = process.platform;
    // Determine backend executable path
    let backendExecutable;
    if (isDev) {
        // Development mode
        const backendDir = path.join(process.cwd(), '..', 'backend');
        if (platform === 'win32') {
            backendExecutable = path.join(backendDir, 'venv', 'Scripts', 'python.exe');
        }
        else {
            backendExecutable = path.join(backendDir, 'venv', 'bin', 'python');
        }
    }
    else {
        // Production mode
        if (platform === 'win32') {
            backendExecutable = path.join(resourcesPath, 'backend', 'python.exe');
        }
        else {
            backendExecutable = path.join(resourcesPath, 'backend', 'python');
        }
    }
    const backendScript = isDev
        ? path.join(process.cwd(), '..', 'backend', 'main.py')
        : path.join(resourcesPath, 'backend', 'main.py');
    console.log(`Starting backend: ${backendExecutable} ${backendScript}`);
    backendProcess = spawn(backendExecutable, [backendScript], {
        stdio: 'inherit',
        env: { ...process.env, PYTHONUNBUFFERED: '1' }
    });
    backendProcess.on('error', (err) => {
        console.error('Failed to start backend:', err);
    });
    backendProcess.on('exit', (code) => {
        console.log(`Backend process exited with code ${code}`);
    });
}
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 800,
        minHeight: 600,
        webPreferences: {
            preload: isDev ? undefined : preloadPath,
            nodeIntegration: false,
            contextIsolation: true,
            enableRemoteModule: false,
        },
        show: false,
    });
    if (isDev && process.env.VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
        mainWindow.webContents.openDevTools();
    }
    else {
        mainWindow.loadFile(path.join(__dirname, '../index.html'));
    }
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
    mainWindow.on('minimize', (event) => {
        event.preventDefault();
        mainWindow?.hide();
    });
    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            mainWindow?.hide();
        }
    });
    createTray();
    mainWindow.show();
}
function createTray() {
    const iconPath = isDev
        ? path.join(__dirname, '../../assets/icon.png')
        : path.join(process.resourcesPath, 'assets', 'icon.png');
    if (!fs.existsSync(iconPath)) {
        console.warn(`Tray icon not found at ${iconPath}`);
    }
    tray = new Tray(fs.existsSync(iconPath) ? iconPath : path.join(__dirname, '../../assets/icon-fallback.png'));
    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Show',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                    mainWindow.focus();
                }
            },
        },
        {
            label: 'Hide',
            click: () => {
                mainWindow?.hide();
            },
        },
        { type: 'separator' },
        {
            label: 'Exit',
            click: () => {
                app.isQuitting = true;
                if (backendProcess) {
                    backendProcess.kill();
                }
                app.quit();
            },
        },
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
        if (mainWindow?.isVisible()) {
            mainWindow.hide();
        }
        else {
            mainWindow?.show();
            mainWindow?.focus();
        }
    });
}
// IPC handlers
ipcMain.handle('get-auto-start-enabled', () => {
    if (process.platform === 'win32') {
        return fs.existsSync(autoStartPath);
    }
    else {
        // Linux auto-start logic
        const linuxAutoStartDir = path.join(app.getPath('home'), '.config', 'autostart');
        const linuxAutoStartFile = path.join(linuxAutoStartDir, 'boat-mechanic-shop.desktop');
        return fs.existsSync(linuxAutoStartFile);
    }
});
ipcMain.handle('set-auto-start', (_event, enabled) => {
    try {
        if (process.platform === 'win32') {
            if (enabled) {
                const appPath = app.getPath('exe');
                // Create shortcut (requires additional module in production)
                console.log('Auto-start enabled (requires shortcut creation)');
            }
            else {
                if (fs.existsSync(autoStartPath)) {
                    fs.unlinkSync(autoStartPath);
                }
            }
        }
        else {
            // Linux
            const linuxAutoStartDir = path.join(app.getPath('home'), '.config', 'autostart');
            const linuxAutoStartFile = path.join(linuxAutoStartDir, 'boat-mechanic-shop.desktop');
            if (!fs.existsSync(linuxAutoStartDir)) {
                fs.mkdirSync(linuxAutoStartDir, { recursive: true });
            }
            if (enabled) {
                const desktopContent = `[Desktop Entry]
Type=Application
Name=Boat Mechanic Shop
Exec=${app.getPath('exe')}
X-GNOME-Autostart-enabled=true
`;
                fs.writeFileSync(linuxAutoStartFile, desktopContent);
            }
            else {
                if (fs.existsSync(linuxAutoStartFile)) {
                    fs.unlinkSync(linuxAutoStartFile);
                }
            }
        }
        return true;
    }
    catch (error) {
        console.error('Error setting auto-start:', error);
        return false;
    }
});
app.on('ready', () => {
    startBackend();
    createWindow();
});
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.isQuitting = true;
        if (backendProcess) {
            backendProcess.kill();
        }
        app.quit();
    }
});
app.on('activate', () => {
    if (mainWindow === null) {
        createWindow();
    }
    else {
        mainWindow.show();
    }
});
app.on('before-quit', () => {
    if (backendProcess) {
        backendProcess.kill();
    }
});
