"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const fs = __importStar(require("fs"));
const http = __importStar(require("http"));
let mainWindow = null;
let splashWindow = null;
let tray = null;
let backendProcess = null;
let isQuittingApp = false;
const isDev = process.env.VITE_DEV_SERVER_URL ? true : false;
const preloadPath = path.join(__dirname, 'preload.js');
const appPath = isDev ? process.cwd() : electron_1.app.getAppPath();
// Setup console logging to stderr (which appears in console output)
const logIt = (msg) => {
    console.error(`[Boat App] ${msg}`);
};
logIt('Starting application...');
logIt(`isDev: ${isDev}`);
logIt(`appPath: ${appPath}`);
logIt(`preloadPath: ${preloadPath}`);
// Auto-start configuration
const autoStartPath = path.join(electron_1.app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Boat Mechanic Shop.lnk');
// Handle any uncaught exceptions
process.on('uncaughtException', (error) => {
    logIt(`UNCAUGHT EXCEPTION: ${error.message}`);
    logIt(error.stack || '');
});
const settingsFilePath = path.join(electron_1.app.getPath('userData'), 'boat-mechanic-shop-settings.json');
function readAppSettings() {
    try {
        if (!fs.existsSync(settingsFilePath)) {
            return {};
        }
        const raw = fs.readFileSync(settingsFilePath, 'utf-8');
        return JSON.parse(raw);
    }
    catch (error) {
        logIt(`Failed to read app settings: ${error}`);
        return {};
    }
}
function writeAppSettings(settings) {
    try {
        fs.writeFileSync(settingsFilePath, JSON.stringify(settings, null, 2), 'utf-8');
    }
    catch (error) {
        logIt(`Failed to write app settings: ${error}`);
    }
}
function getBusinessName() {
    const businessName = readAppSettings().businessName?.trim();
    return businessName || 'Boat Mechanic Shop';
}
function isBusinessNameConfigured() {
    const { businessName, businessNameConfigured } = readAppSettings();
    const normalizedName = businessName?.trim();
    return Boolean(businessNameConfigured || (normalizedName && normalizedName !== 'Boat Mechanic Shop'));
}
function saveBusinessName(rawBusinessName) {
    const businessName = rawBusinessName.trim() || 'Boat Mechanic Shop';
    writeAppSettings({ businessName, businessNameConfigured: true });
    electron_1.app.setName(businessName);
    if (mainWindow) {
        mainWindow.setTitle(businessName);
    }
    if (splashWindow) {
        splashWindow.setTitle(businessName);
    }
    return businessName;
}
electron_1.ipcMain.handle('get-business-name', () => getBusinessName());
electron_1.ipcMain.handle('is-business-name-configured', () => isBusinessNameConfigured());
electron_1.ipcMain.handle('set-business-name', (_event, businessName) => saveBusinessName(String(businessName || '')));
electron_1.ipcMain.handle('minimize-window', () => mainWindow?.minimize());
electron_1.ipcMain.handle('maximize-window', () => {
    if (!mainWindow)
        return;
    if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
    }
    else {
        mainWindow.maximize();
    }
});
electron_1.ipcMain.handle('close-window', () => {
    if (mainWindow) {
        mainWindow.close();
    }
});
electron_1.app.on('ready', () => {
    logIt('App ready event fired');
    try {
        fs.mkdirSync(electron_1.app.getPath('userData'), { recursive: true });
        createSplashWindow();
        startFrontendServer(); // Start frontend first
        startBackend(); // Then start backend
        waitForBackend(); // Then wait for backend to be ready
    }
    catch (err) {
        logIt(`Error in app.on('ready'): ${err}`);
    }
});
// Simple HTML for splash screen
const splashHTML = `
<!DOCTYPE html>
<html>
<head>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;
      height: 100%;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: white;
    }
    .container {
      text-align: center;
    }
    h1 {
      font-size: 2.5rem;
      margin-bottom: 20px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .spinner {
      border: 4px solid rgba(255, 255, 255, 0.3);
      border-top: 4px solid white;
      border-radius: 50%;
      width: 50px;
      height: 50px;
      animation: spin 1s linear infinite;
      margin: 0 auto 20px;
    }
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    .status {
      font-size: 1.1rem;
      opacity: 0.9;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>${getBusinessName()}</h1>
    <div class="spinner"></div>
    <div class="status">Initializing...</div>
  </div>
</body>
</html>
`;
function createSplashWindow() {
    splashWindow = new electron_1.BrowserWindow({
        width: 600,
        height: 400,
        minWidth: 600,
        minHeight: 400,
        title: getBusinessName(),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
        },
        show: true,
        frame: false,
        alwaysOnTop: true,
    });
    const dataUrl = 'data:text/html;base64,' + Buffer.from(splashHTML).toString('base64');
    splashWindow.loadURL(dataUrl);
}
function checkBackendReady() {
    return new Promise((resolve) => {
        const options = {
            hostname: '127.0.0.1',
            port: 8000,
            path: '/health',
            method: 'GET',
            timeout: 2000,
        };
        const req = http.request(options, (res) => {
            logIt(`Health check response: ${res.statusCode}`);
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                logIt(`Health check data: ${data}`);
                resolve(res.statusCode === 200);
            });
        });
        req.on('error', (err) => {
            logIt(`Health check failed: ${err.message}`);
            resolve(false);
        });
        req.on('timeout', () => {
            logIt('Health check timeout');
            req.destroy();
            resolve(false);
        });
        req.end();
    });
}
async function waitForBackend(maxAttempts = 12) {
    logIt('Waiting for backend to be ready...');
    let attempts = 0;
    let windowCreated = false;
    // Safety timeout - ALWAYS show window after 6 seconds no matter what
    const safetyTimeout = setTimeout(() => {
        logIt('Safety timeout triggered - FORCING window display');
        try {
            if (!windowCreated && splashWindow) {
                windowCreated = true;
                createWindow();
                // Force close splash after a short delay
                setTimeout(() => {
                    try {
                        splashWindow?.close();
                        splashWindow = null;
                    }
                    catch (e) {
                        logIt(`Error closing splash: ${e}`);
                    }
                }, 500);
            }
        }
        catch (e) {
            logIt(`Error in safety timeout: ${e}`);
            // Try to at least hide the splash
            try {
                splashWindow?.hide();
            }
            catch (e2) {
                logIt(`Error hiding splash: ${e2}`);
            }
        }
    }, 6000);
    while (attempts < maxAttempts && !windowCreated) {
        try {
            const isReady = await checkBackendReady();
            if (isReady) {
                logIt('Backend is ready!');
                clearTimeout(safetyTimeout);
                windowCreated = true;
                createWindow();
                // Close splash after a short delay to show main window smoothly
                setTimeout(() => {
                    try {
                        splashWindow?.close();
                        splashWindow = null;
                    }
                    catch (e) {
                        logIt(`Error closing splash: ${e}`);
                    }
                }, 500);
                return;
            }
        }
        catch (err) {
            logIt(`Error checking backend: ${err}`);
        }
        attempts++;
        logIt(`Backend not ready yet, attempt ${attempts}/${maxAttempts}`);
        if (splashWindow) {
            try {
                splashWindow.webContents.executeJavaScript(`
          document.querySelector('.status').textContent = 'Loading... (${attempts}/${maxAttempts})';
        `).catch(() => { });
            }
            catch (e) {
                logIt(`Error updating splash: ${e}`);
            }
        }
        await new Promise(resolve => setTimeout(resolve, 500)); // Wait 500ms between checks
    }
    clearTimeout(safetyTimeout);
    if (!windowCreated) {
        logIt('Max attempts reached - showing window anyway');
        try {
            windowCreated = true;
            createWindow();
        }
        catch (e) {
            logIt(`Error creating window: ${e}`);
        }
    }
    logIt('Closing splash screen');
    try {
        splashWindow?.close();
        splashWindow = null;
    }
    catch (e) {
        logIt(`Error closing splash: ${e}`);
    }
}
function startBackend() {
    // Always try to start backend
    const platform = process.platform;
    let backendDir;
    let backendExecutable;
    let backendArgs;
    // Log debug info to a file regardless
    const debugLogFile = path.join(os.tmpdir(), 'boat-debug.log');
    const writeDebug = (msg) => {
        try {
            fs.appendFileSync(debugLogFile, `[${new Date().toISOString()}] ${msg}\n`, 'utf-8');
        }
        catch (e) {
            // Silently fail
        }
    };
    if (isDev) {
        // Development: use backend from source
        backendDir = path.join(process.cwd(), '..', 'backend');
        writeDebug(`DEV MODE: backendDir = ${backendDir}`);
    }
    else {
        // Production: Backend is unpacked outside the asar at resources/app.asar.unpacked/dist/backend
        // app.getAppPath() returns a path inside the asar archive
        // We need to get the actual app folder and navigate to resources
        const appDir = path.dirname(electron_1.app.getAppPath()); // This gives us the resources folder path
        const backendPath = path.join(appDir, 'app.asar.unpacked', 'dist', 'backend');
        backendDir = backendPath;
        writeDebug(`PROD MODE: app.getAppPath() = ${electron_1.app.getAppPath()}`);
        writeDebug(`PROD MODE: appDir = ${appDir}`);
        writeDebug(`PROD MODE: backendDir = ${backendDir}`);
    }
    const backendScript = path.join(backendDir, 'main.py');
    const bundledBackendExecutable = path.join(backendDir, 'boat-mechanic-shop-backend.exe');
    if (!isDev && platform === 'win32' && fs.existsSync(bundledBackendExecutable)) {
        backendExecutable = bundledBackendExecutable;
        backendArgs = [];
    }
    else if (platform === 'win32') {
        // Try venv first, then fall back to system Python
        backendExecutable = path.join(backendDir, 'venv', 'Scripts', 'python.exe');
        if (!fs.existsSync(backendExecutable)) {
            // Fallback to system Python
            backendExecutable = 'python.exe';
            writeDebug(`Venv python not found, falling back to system Python`);
        }
        backendArgs = [backendScript];
    }
    else {
        backendExecutable = path.join(backendDir, 'venv', 'bin', 'python');
        if (!fs.existsSync(backendExecutable)) {
            backendExecutable = 'python';
            writeDebug(`Venv python not found, falling back to system Python`);
        }
        backendArgs = [backendScript];
    }
    // Check if files exist
    const backendDirExists = fs.existsSync(backendDir);
    const backendEntryPointExists = backendArgs.length === 0
        ? fs.existsSync(backendExecutable)
        : fs.existsSync(backendScript);
    const backendExecutableExists = fs.existsSync(backendExecutable) ||
        backendExecutable === 'python.exe' ||
        backendExecutable === 'python';
    writeDebug(`backendDir exists: ${backendDirExists}`);
    writeDebug(`backend entry point exists: ${backendEntryPointExists}`);
    writeDebug(`backend executable: ${backendExecutable}`);
    writeDebug(`backend executable exists or is system Python: ${backendExecutableExists}`);
    // List what's actually in the backend directory
    if (backendDirExists) {
        try {
            const files = fs.readdirSync(backendDir);
            writeDebug(`Files in backendDir: ${files.join(', ')}`);
        }
        catch (e) {
            writeDebug(`Failed to list backendDir: ${e}`);
        }
    }
    logIt(`=== Backend Startup ===`);
    logIt(`isDev: ${isDev}`);
    logIt(`backendDir: ${backendDir}`);
    logIt(`Files exist - dir: ${backendDirExists}, entry point: ${backendEntryPointExists}, executable: ${backendExecutableExists}`);
    if (!backendDirExists || !backendEntryPointExists || !backendExecutableExists) {
        logIt(`ERROR: Backend not found!`);
        writeDebug(`ERROR: Backend files not found!`);
        return;
    }
    try {
        const logFile = path.join(os.tmpdir(), 'boat-backend.log');
        fs.writeFileSync(logFile, `[${new Date().toISOString()}] Starting backend from ${backendScript}\n`, 'utf-8');
        const logFd = fs.openSync(logFile, 'a');
        const backendEnv = { ...process.env, PYTHONUNBUFFERED: '1' };
        if (!isDev) {
            const databasePath = path.join(electron_1.app.getPath('userData'), 'boat_mechanic_shop.db').replace(/\\/g, '/');
            backendEnv.DATABASE_URL = `sqlite:///${databasePath}`;
        }
        writeDebug(`About to spawn: ${backendExecutable} ${backendArgs.join(' ')}`);
        logIt(`Spawning: ${backendExecutable} ${backendArgs.join(' ')}`);
        backendProcess = (0, child_process_1.spawn)(backendExecutable, backendArgs, {
            stdio: ['ignore', logFd, logFd],
            env: backendEnv,
            windowsHide: true,
            cwd: backendDir
        });
        logIt(`Backend PID: ${backendProcess.pid}`);
        writeDebug(`Backend spawned with PID: ${backendProcess.pid}`);
        backendProcess.on('error', (err) => {
            logIt(`Backend spawn error: ${err.message}`);
            writeDebug(`Backend error: ${err.message}`);
        });
        backendProcess.on('exit', (code) => {
            logIt(`Backend exited with code ${code}`);
            writeDebug(`Backend exited with code ${code}`);
        });
    }
    catch (err) {
        logIt(`Error spawning backend: ${err}`);
        writeDebug(`Error spawning backend: ${err}`);
    }
}
let frontendServer = null;
const FRONTEND_PORT = 3000;
function startFrontendServer() {
    if (isDev && process.env.VITE_DEV_SERVER_URL) {
        // Dev mode uses Vite server, no need to start our own
        return;
    }
    const distPath = path.join(__dirname, '..', 'dist');
    frontendServer = http.createServer((req, res) => {
        const requestUrl = req.url ?? '/';
        let filePath = path.join(distPath, requestUrl === '/' ? 'index.html' : requestUrl);
        // For SPA, serve index.html for all non-asset routes
        if (!requestUrl.includes('.') && requestUrl !== '/') {
            filePath = path.join(distPath, 'index.html');
        }
        fs.readFile(filePath, (err, data) => {
            if (err) {
                // 404 - serve index.html for SPA routing
                if (requestUrl !== '/' && !requestUrl.includes('.')) {
                    fs.readFile(path.join(distPath, 'index.html'), (err2, data2) => {
                        res.writeHead(200, { 'Content-Type': 'text/html' });
                        res.end(data2);
                    });
                }
                else {
                    res.writeHead(404);
                    res.end('Not Found');
                }
                return;
            }
            // Set content type
            let contentType = 'text/html';
            if (filePath.endsWith('.js'))
                contentType = 'application/javascript';
            else if (filePath.endsWith('.css'))
                contentType = 'text/css';
            else if (filePath.endsWith('.json'))
                contentType = 'application/json';
            else if (filePath.endsWith('.png'))
                contentType = 'image/png';
            else if (filePath.endsWith('.jpg'))
                contentType = 'image/jpeg';
            else if (filePath.endsWith('.svg'))
                contentType = 'image/svg+xml';
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(data);
        });
    });
    frontendServer.listen(FRONTEND_PORT, '127.0.0.1', () => {
        logIt(`Frontend server listening on http://127.0.0.1:${FRONTEND_PORT}`);
    });
    frontendServer.on('error', (err) => {
        logIt(`Frontend server error: ${err.message}`);
    });
}
function createWindow() {
    try {
        let indexUrl;
        if (isDev && process.env.VITE_DEV_SERVER_URL) {
            // Development mode - use Vite dev server
            indexUrl = process.env.VITE_DEV_SERVER_URL;
        }
        else {
            // Production mode - use local HTTP server
            indexUrl = `http://127.0.0.1:${FRONTEND_PORT}`;
        }
        logIt(`Loading frontend from: ${indexUrl}`);
        mainWindow = new electron_1.BrowserWindow({
            width: 1400,
            height: 900,
            minWidth: 800,
            minHeight: 600,
            title: getBusinessName(),
            autoHideMenuBar: true,
            frame: false,
            webPreferences: {
                preload: preloadPath,
                nodeIntegration: false,
                contextIsolation: true,
            },
            show: false,
        });
        mainWindow.loadURL(indexUrl).catch(err => {
            logIt(`Error loading URL: ${err}`);
        });
        // Open dev tools only in development mode
        if (isDev && process.env.VITE_DEV_SERVER_URL) {
            mainWindow.webContents.openDevTools();
        }
        mainWindow.on('ready-to-show', () => {
            logIt('Window ready to show');
            mainWindow?.show();
        });
        // Also show window with a short delay as fallback
        setTimeout(() => {
            if (mainWindow && !mainWindow.isVisible()) {
                logIt('Showing window via timeout fallback');
                mainWindow.show();
            }
        }, 1000);
        mainWindow.on('closed', () => {
            mainWindow = null;
        });
        mainWindow.on('close', () => {
            if (!isQuittingApp) {
                quitApplication();
            }
        });
        // Tray is intentionally disabled: closing the window should fully exit the app.
    }
    catch (err) {
        logIt(`Error creating window: ${err}`);
        // Try to show something
        try {
            if (!mainWindow) {
                mainWindow = new electron_1.BrowserWindow({
                    width: 800,
                    height: 600,
                });
                mainWindow.loadURL(`http://127.0.0.1:${FRONTEND_PORT}`);
            }
            mainWindow?.show();
        }
        catch (e) {
            logIt(`Failed to create fallback window: ${e}`);
        }
    }
    setupMenu();
}
function setupMenu() {
    const template = [
        {
            label: 'File',
            submenu: [
                {
                    label: 'Exit',
                    accelerator: 'CmdOrCtrl+Q',
                    click: () => {
                        quitApplication();
                    },
                },
            ],
        },
        {
            label: 'View',
            submenu: [
                {
                    label: 'Toggle Developer Tools',
                    accelerator: 'F12',
                    click: () => {
                        mainWindow?.webContents.toggleDevTools();
                    },
                },
            ],
        },
    ];
    const menu = electron_1.Menu.buildFromTemplate(template);
    electron_1.Menu.setApplicationMenu(menu);
}
function createTray() {
    const iconPath = isDev
        ? path.join(__dirname, '../../assets/icon.png')
        : path.join(process.resourcesPath, 'assets', 'icon.png');
    if (!fs.existsSync(iconPath)) {
        console.warn(`Tray icon not found at ${iconPath}`);
    }
    tray = new electron_1.Tray(fs.existsSync(iconPath) ? iconPath : path.join(__dirname, '../../assets/icon-fallback.png'));
    const contextMenu = electron_1.Menu.buildFromTemplate([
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
                quitApplication();
            },
        },
    ]);
    tray.setContextMenu(contextMenu);
    const toggleMainWindow = () => {
        if (mainWindow?.isVisible()) {
            mainWindow.hide();
        }
        else {
            mainWindow?.show();
            mainWindow?.focus();
        }
    };
    // Use double-click for show/hide so single right-click can reliably open the tray menu on Windows.
    tray.on('double-click', () => {
        toggleMainWindow();
    });
    tray.on('right-click', () => {
        tray?.popUpContextMenu();
    });
}
function quitApplication() {
    if (isQuittingApp) {
        return;
    }
    isQuittingApp = true;
    electron_1.app.isQuitting = true;
    if (backendProcess) {
        backendProcess.kill();
        backendProcess = null;
    }
    if (frontendServer) {
        frontendServer.close(() => {
            electron_1.app.quit();
        });
    }
    else {
        electron_1.app.quit();
    }
    setTimeout(() => {
        electron_1.app.exit(0);
    }, 1500);
}
// IPC handlers
electron_1.ipcMain.handle('get-auto-start-enabled', () => {
    if (process.platform === 'win32') {
        return fs.existsSync(autoStartPath);
    }
    else {
        // Linux auto-start logic
        const linuxAutoStartDir = path.join(electron_1.app.getPath('home'), '.config', 'autostart');
        const linuxAutoStartFile = path.join(linuxAutoStartDir, 'boat-mechanic-shop.desktop');
        return fs.existsSync(linuxAutoStartFile);
    }
});
electron_1.ipcMain.handle('set-auto-start', (_event, enabled) => {
    try {
        if (process.platform === 'win32') {
            if (enabled) {
                const appPath = electron_1.app.getPath('exe');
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
            const linuxAutoStartDir = path.join(electron_1.app.getPath('home'), '.config', 'autostart');
            const linuxAutoStartFile = path.join(linuxAutoStartDir, 'boat-mechanic-shop.desktop');
            if (!fs.existsSync(linuxAutoStartDir)) {
                fs.mkdirSync(linuxAutoStartDir, { recursive: true });
            }
            if (enabled) {
                const desktopContent = `[Desktop Entry]
Type=Application
Name=Boat Mechanic Shop
Exec=${electron_1.app.getPath('exe')}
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
electron_1.app.on('window-all-closed', () => {
    quitApplication();
});
electron_1.app.on('activate', () => {
    if (mainWindow === null) {
        createWindow();
    }
    else {
        mainWindow.show();
    }
});
electron_1.app.on('before-quit', () => {
    quitApplication();
});
