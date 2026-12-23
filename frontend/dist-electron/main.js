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
const crypto_1 = require("crypto");
const promises_1 = require("stream/promises");
const electron_updater_1 = require("electron-updater");
const aiScanner_1 = require("./aiScanner");
const archiveDocument_1 = require("./archiveDocument");
let mainWindow = null;
let splashWindow = null;
let splashPageLoaded = false;
let splashStatus = 'Initializing...';
let backendProcess = null;
let aiScanner = null;
let aiScannerUnavailable = null;
let isQuittingApp = false;
let updateState = {
    availableVersion: null,
    downloading: false,
    downloadProgress: 0,
    error: null,
};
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
const backupToken = (0, crypto_1.randomUUID)();
function getWatchedDocumentMetadata(document) {
    return {
        id: document.id,
        name: document.name,
        mimeType: document.mimeType,
        size: document.size,
        addedAt: document.addedAt,
    };
}
const MAX_WATCHED_DOCUMENT_SIZE = 25 * 1024 * 1024;
const pendingWatchedDocumentsPath = path.join(electron_1.app.getPath('userData'), 'watched-document-queue.json');
const watchedDocumentMimeTypes = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
};
const pendingWatchedDocuments = new Map();
const observedDocumentVersions = new Set();
const stabilizingDocumentPaths = new Set();
let documentWatcher = null;
let documentWatchFolder = null;
let documentWatchError = null;
function persistPendingWatchedDocuments() {
    fs.writeFileSync(pendingWatchedDocumentsPath, JSON.stringify(Array.from(pendingWatchedDocuments.values()), null, 2), 'utf-8');
}
function restorePendingWatchedDocuments() {
    if (!fs.existsSync(pendingWatchedDocumentsPath))
        return;
    try {
        const stored = JSON.parse(fs.readFileSync(pendingWatchedDocumentsPath, 'utf-8'));
        if (!Array.isArray(stored))
            throw new Error('Pending document queue has an invalid format.');
        stored.forEach((value) => {
            if (!value || typeof value !== 'object')
                return;
            const document = value;
            if (typeof document.id !== 'string'
                || typeof document.name !== 'string'
                || typeof document.mimeType !== 'string'
                || typeof document.size !== 'number'
                || typeof document.addedAt !== 'string'
                || typeof document.filePath !== 'string'
                || typeof document.version !== 'string')
                return;
            pendingWatchedDocuments.set(document.id, document);
            observedDocumentVersions.add(document.version);
        });
    }
    catch (error) {
        reportDocumentWatchError(error);
    }
}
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
        throw error;
    }
}
function getDocumentWatchStatus() {
    return {
        folderPath: documentWatchFolder,
        watching: documentWatcher !== null,
        error: documentWatchError,
    };
}
function sendDocumentWatchStatus() {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
        mainWindow.webContents.send('document-watch-status-changed', getDocumentWatchStatus());
    }
}
function reportDocumentWatchError(error) {
    documentWatchError = error instanceof Error ? error.message : String(error);
    logIt(`Document watcher: ${documentWatchError}`);
    sendDocumentWatchStatus();
}
function delay(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
}
async function waitForStableDocument(filePath) {
    let previousSignature = '';
    for (let attempt = 0; attempt < 30; attempt += 1) {
        await delay(500);
        try {
            const fileStats = await fs.promises.stat(filePath);
            if (!fileStats.isFile()) {
                throw new Error('The detected path is not a file.');
            }
            const signature = `${fileStats.size}:${fileStats.mtimeMs}`;
            if (fileStats.size > 0 && signature === previousSignature) {
                return fileStats;
            }
            previousSignature = signature;
        }
        catch (error) {
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
                previousSignature = '';
                continue;
            }
            throw error;
        }
    }
    throw new Error('The document did not finish copying within 15 seconds.');
}
function queueWatchedDocument(folderPath, filename) {
    if (!filename)
        return;
    const name = filename.toString();
    if (!name || path.basename(name) !== name)
        return;
    const mimeType = watchedDocumentMimeTypes[path.extname(name).toLowerCase()];
    if (!mimeType)
        return;
    const resolvedFolder = path.resolve(folderPath);
    const filePath = path.resolve(resolvedFolder, name);
    if (path.dirname(filePath) !== resolvedFolder || stabilizingDocumentPaths.has(filePath))
        return;
    if (!fs.existsSync(filePath))
        return;
    stabilizingDocumentPaths.add(filePath);
    void (async () => {
        try {
            const fileStats = await waitForStableDocument(filePath);
            if (fileStats.size > MAX_WATCHED_DOCUMENT_SIZE) {
                throw new Error(`${name} is larger than the 25 MB scanner limit.`);
            }
            const version = `${filePath}:${fileStats.size}:${fileStats.mtimeMs}`;
            if (observedDocumentVersions.has(version))
                return;
            const document = {
                id: (0, crypto_1.randomUUID)(),
                name,
                mimeType,
                size: fileStats.size,
                addedAt: new Date().toISOString(),
                filePath,
                version,
            };
            observedDocumentVersions.add(version);
            pendingWatchedDocuments.set(document.id, document);
            try {
                persistPendingWatchedDocuments();
            }
            catch (error) {
                reportDocumentWatchError(error);
            }
            if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
                mainWindow.webContents.send('watched-document-added', getWatchedDocumentMetadata(document));
            }
        }
        catch (error) {
            reportDocumentWatchError(error);
        }
        finally {
            stabilizingDocumentPaths.delete(filePath);
        }
    })();
}
function startDocumentWatcher(folderPath, persistSettings) {
    documentWatcher?.close();
    documentWatcher = null;
    const resolvedFolder = path.resolve(folderPath);
    const folderStats = fs.statSync(resolvedFolder);
    if (!folderStats.isDirectory()) {
        throw new Error('Choose a folder to watch for incoming documents.');
    }
    const watcher = fs.watch(resolvedFolder, (_eventType, filename) => {
        queueWatchedDocument(resolvedFolder, filename);
    });
    watcher.on('error', error => {
        if (documentWatcher === watcher)
            documentWatcher = null;
        watcher.close();
        reportDocumentWatchError(error);
    });
    try {
        if (persistSettings) {
            writeAppSettings({
                ...readAppSettings(),
                documentWatchFolder: resolvedFolder,
                documentWatchEnabled: true,
            });
        }
    }
    catch (error) {
        watcher.close();
        throw error;
    }
    documentWatcher = watcher;
    documentWatchFolder = resolvedFolder;
    documentWatchError = null;
    sendDocumentWatchStatus();
    return getDocumentWatchStatus();
}
function stopDocumentWatcher(persistSettings) {
    documentWatcher?.close();
    documentWatcher = null;
    documentWatchError = null;
    if (persistSettings) {
        writeAppSettings({
            ...readAppSettings(),
            documentWatchFolder,
            documentWatchEnabled: false,
        });
    }
    sendDocumentWatchStatus();
    return getDocumentWatchStatus();
}
function restoreDocumentWatcher() {
    const settings = readAppSettings();
    documentWatchFolder = settings.documentWatchFolder || null;
    if (!settings.documentWatchEnabled || !documentWatchFolder)
        return;
    try {
        startDocumentWatcher(documentWatchFolder, false);
    }
    catch (error) {
        reportDocumentWatchError(error);
    }
}
function getShopInfo() {
    const settings = readAppSettings();
    return {
        name: settings.businessName?.trim() || 'Boat Mechanic Shop',
        address: settings.shopAddress?.trim() || '',
        phone: settings.shopPhone?.trim() || '',
        email: settings.shopEmail?.trim() || '',
    };
}
function isShopInfoConfigured() {
    const shopInfo = getShopInfo();
    return Boolean(shopInfo.name && shopInfo.address && shopInfo.phone && shopInfo.email);
}
function saveShopInfo(shopInfo) {
    const savedShopInfo = {
        name: String(shopInfo?.name ?? '').trim(),
        address: String(shopInfo?.address ?? '').trim(),
        phone: String(shopInfo?.phone ?? '').trim(),
        email: String(shopInfo?.email ?? '').trim(),
    };
    if (!savedShopInfo.name || !savedShopInfo.address || !savedShopInfo.phone || !savedShopInfo.email) {
        throw new Error('Shop name, address, phone number, and email address are required.');
    }
    writeAppSettings({
        ...readAppSettings(),
        businessName: savedShopInfo.name,
        businessNameConfigured: true,
        shopAddress: savedShopInfo.address,
        shopPhone: savedShopInfo.phone,
        shopEmail: savedShopInfo.email,
    });
    electron_1.app.setName(savedShopInfo.name);
    if (mainWindow) {
        mainWindow.setTitle(savedShopInfo.name);
    }
    if (splashWindow) {
        splashWindow.setTitle(savedShopInfo.name);
    }
    return savedShopInfo;
}
electron_1.ipcMain.handle('get-shop-info', () => getShopInfo());
electron_1.ipcMain.handle('is-shop-info-configured', () => isShopInfoConfigured());
electron_1.ipcMain.handle('set-shop-info', (_event, shopInfo) => saveShopInfo(shopInfo));
const defaultBillingSettings = {
    outboardLaborRate: 100, inboardLaborRate: 120, salesTaxRate: 9.75, subletMarkupPercent: 35,
    invoiceFooterNote: '', autoArchiveScans: false,
};
function getBillingSettings() {
    return { ...defaultBillingSettings, ...readAppSettings().billingSettings };
}
electron_1.ipcMain.handle('get-billing-settings', () => getBillingSettings());
electron_1.ipcMain.handle('set-billing-settings', (_event, settings) => {
    for (const value of [settings.outboardLaborRate, settings.inboardLaborRate, settings.salesTaxRate, settings.subletMarkupPercent]) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
            throw new Error('Rates must be non-negative numbers.');
    }
    if (settings.salesTaxRate > 100 || typeof settings.invoiceFooterNote !== 'string' || typeof settings.autoArchiveScans !== 'boolean') {
        throw new Error('Invalid billing or scanner settings.');
    }
    const saved = { ...settings };
    writeAppSettings({ ...readAppSettings(), billingSettings: saved });
    return saved;
});
electron_1.ipcMain.handle('get-app-version', () => electron_1.app.getVersion());
electron_1.ipcMain.handle('backup-shop-database', async () => {
    if (!electron_1.app.isPackaged)
        throw new Error('Database backup is available for the packaged SQLite desktop app.');
    const options = { defaultPath: 'boat-shop-backup.db', filters: [{ name: 'SQLite database', extensions: ['db'] }] };
    const result = mainWindow && !mainWindow.isDestroyed()
        ? await electron_1.dialog.showSaveDialog(mainWindow, options) : await electron_1.dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath)
        return null;
    if (path.resolve(result.filePath).toLowerCase() === path.resolve(electron_1.app.getPath('userData'), 'boat_mechanic_shop.db').toLowerCase()) {
        throw new Error('Choose a destination other than the active shop database.');
    }
    const temporary = `${result.filePath}.${(0, crypto_1.randomUUID)()}.tmp`;
    try {
        const response = await new Promise((resolve, reject) => {
            const request = http.get({ hostname: '127.0.0.1', port: 8000, path: '/api/desktop/database-backup', headers: { 'x-backup-token': backupToken }, timeout: 60000 }, resolve);
            request.on('timeout', () => request.destroy(new Error('Database backup timed out.')));
            request.on('error', reject);
        });
        if (response.statusCode !== 200) {
            response.resume();
            throw new Error(`Database backup failed (HTTP ${response.statusCode}).`);
        }
        await (0, promises_1.pipeline)(response, fs.createWriteStream(temporary, { flags: 'wx' }));
        await fs.promises.rename(temporary, result.filePath);
        return result.filePath;
    }
    finally {
        await fs.promises.rm(temporary, { force: true });
    }
});
electron_1.ipcMain.handle('get-document-watch-status', () => getDocumentWatchStatus());
electron_1.ipcMain.handle('choose-document-watch-folder', async () => {
    const options = { properties: ['openDirectory', 'createDirectory'] };
    const result = mainWindow && !mainWindow.isDestroyed()
        ? await electron_1.dialog.showOpenDialog(mainWindow, options)
        : await electron_1.dialog.showOpenDialog(options);
    const folderPath = result.filePaths[0];
    if (result.canceled || !folderPath)
        return getDocumentWatchStatus();
    return startDocumentWatcher(folderPath, true);
});
electron_1.ipcMain.handle('start-document-watcher', () => {
    if (!documentWatchFolder) {
        throw new Error('Choose a folder before starting the document watcher.');
    }
    return startDocumentWatcher(documentWatchFolder, true);
});
electron_1.ipcMain.handle('stop-document-watcher', () => stopDocumentWatcher(true));
electron_1.ipcMain.handle('get-pending-watched-documents', () => Array.from(pendingWatchedDocuments.values()).map(getWatchedDocumentMetadata));
electron_1.ipcMain.handle('read-watched-document', async (_event, id) => {
    const document = pendingWatchedDocuments.get(id);
    if (!document)
        throw new Error('This watched document is no longer waiting for review.');
    const beforeRead = await fs.promises.stat(document.filePath);
    const currentVersion = `${document.filePath}:${beforeRead.size}:${beforeRead.mtimeMs}`;
    if (!beforeRead.isFile() || currentVersion !== document.version) {
        throw new Error('The watched document changed after it was detected. Add it again to scan the latest copy.');
    }
    if (beforeRead.size > MAX_WATCHED_DOCUMENT_SIZE) {
        throw new Error('Choose a document smaller than 25 MB.');
    }
    const bytes = await fs.promises.readFile(document.filePath);
    const afterRead = await fs.promises.stat(document.filePath);
    if (beforeRead.size !== afterRead.size || beforeRead.mtimeMs !== afterRead.mtimeMs) {
        throw new Error('The document changed while it was being read. Try adding it again.');
    }
    return { name: document.name, mimeType: document.mimeType, bytes: new Uint8Array(bytes) };
});
electron_1.ipcMain.handle('acknowledge-watched-document', async (_event, id, approved = false) => {
    const document = pendingWatchedDocuments.get(id);
    if (!document)
        return;
    let archivedPath = null;
    if (approved && getBillingSettings().autoArchiveScans) {
        archivedPath = await (0, archiveDocument_1.archiveDocument)(document.filePath, document.name, document.version);
    }
    pendingWatchedDocuments.delete(id);
    try {
        persistPendingWatchedDocuments();
    }
    catch (error) {
        pendingWatchedDocuments.set(id, document);
        if (archivedPath)
            await fs.promises.unlink(archivedPath);
        throw error;
    }
    if (archivedPath) {
        const stats = await fs.promises.stat(document.filePath);
        if (`${document.filePath}:${stats.size}:${stats.mtimeMs}` !== document.version) {
            throw new Error(`The document changed during archiving. It remains at its original path and was also copied to ${archivedPath}.`);
        }
        await fs.promises.unlink(document.filePath);
    }
});
electron_1.ipcMain.handle('get-update-state', () => ({ ...updateState }));
electron_1.ipcMain.handle('check-app-update', async () => {
    if (!supportsAutoUpdates())
        throw new Error('Update checks require the installed Windows app.');
    await electron_updater_1.autoUpdater.checkForUpdates();
    return { ...updateState };
});
electron_1.ipcMain.handle('get-ai-scanner-state', () => aiScanner?.getState() ?? aiScannerUnavailable ?? { phase: 'unsupported', message: 'Local scanner setup is unavailable.', progress: null });
electron_1.ipcMain.handle('setup-ai-scanner', () => aiScanner?.startSetup() ?? aiScannerUnavailable ?? { phase: 'unsupported', message: 'Local scanner setup is unavailable.', progress: null });
electron_1.ipcMain.handle('download-app-update', async () => {
    if (!updateState.availableVersion) {
        throw new Error('No application update is currently available.');
    }
    if (updateState.downloading) {
        return { ...updateState };
    }
    updateState = { ...updateState, downloading: true, downloadProgress: 0, error: null };
    sendUpdateState();
    try {
        await electron_updater_1.autoUpdater.downloadUpdate();
        return { ...updateState };
    }
    catch (error) {
        updateState = {
            ...updateState,
            downloading: false,
            error: error instanceof Error ? error.message : String(error),
        };
        sendUpdateState();
        throw error;
    }
});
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
electron_1.app.on('ready', async () => {
    logIt('App ready event fired');
    try {
        fs.mkdirSync(electron_1.app.getPath('userData'), { recursive: true });
        restorePendingWatchedDocuments();
        restoreDocumentWatcher();
        createSplashWindow();
        setupAutoUpdater();
        startFrontendServer(); // Start frontend first
        if (process.platform === 'win32' && process.arch === 'x64') {
            try {
                const port = await (0, aiScanner_1.freeLocalPort)();
                aiScanner = new aiScanner_1.AiScanner(path.join(electron_1.app.getPath('userData'), 'ai-scanner'), port, state => {
                    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
                        mainWindow.webContents.send('ai-scanner-state-changed', state);
                    }
                });
                void aiScanner.checkInstalled();
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logIt(`Unable to initialize the local scanner: ${message}`);
                aiScannerUnavailable = { phase: 'unsupported', message: `Unable to initialize the local scanner: ${message}. Restart the app.`, progress: null };
            }
        }
        startBackend(); // Then start backend
        waitForBackend(); // Then wait for backend to be ready
    }
    catch (err) {
        logIt(`Error in app.on('ready'): ${err}`);
    }
});
function sendUpdateState() {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
        mainWindow.webContents.send('update-state-changed', { ...updateState });
    }
}
function supportsAutoUpdates() {
    return electron_1.app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_DIR;
}
function checkForUpdates() {
    if (!supportsAutoUpdates())
        return;
    electron_updater_1.autoUpdater.checkForUpdates().catch(error => {
        logIt(`Update check failed: ${error instanceof Error ? error.message : String(error)}`);
    });
}
function setupAutoUpdater() {
    if (!supportsAutoUpdates())
        return;
    electron_updater_1.autoUpdater.autoDownload = false;
    electron_updater_1.autoUpdater.autoInstallOnAppQuit = false;
    electron_updater_1.autoUpdater.allowPrerelease = false;
    electron_updater_1.autoUpdater.allowDowngrade = false;
    electron_updater_1.autoUpdater.on('update-available', info => {
        updateState = {
            availableVersion: info.version,
            downloading: false,
            downloadProgress: 0,
            error: null,
        };
        sendUpdateState();
        logIt(`Application update ${info.version} is available.`);
    });
    electron_updater_1.autoUpdater.on('update-not-available', () => {
        updateState = {
            availableVersion: null,
            downloading: false,
            downloadProgress: 0,
            error: null,
        };
        sendUpdateState();
    });
    electron_updater_1.autoUpdater.on('download-progress', progress => {
        updateState = {
            ...updateState,
            downloading: true,
            downloadProgress: Math.round(progress.percent),
            error: null,
        };
        sendUpdateState();
    });
    electron_updater_1.autoUpdater.on('update-downloaded', info => {
        updateState = {
            availableVersion: info.version,
            downloading: false,
            downloadProgress: 100,
            error: null,
        };
        sendUpdateState();
        logIt(`Application update ${info.version} downloaded; starting installation.`);
        setTimeout(() => electron_updater_1.autoUpdater.quitAndInstall(), 500);
    });
    electron_updater_1.autoUpdater.on('error', error => {
        updateState = {
            ...updateState,
            downloading: false,
            error: error.message,
        };
        sendUpdateState();
        logIt(`Application update failed: ${error.message}`);
    });
    checkForUpdates();
    const updateCheckInterval = setInterval(checkForUpdates, 6 * 60 * 60 * 1000);
    updateCheckInterval.unref();
}
function createSplashWindow() {
    splashPageLoaded = false;
    splashStatus = 'Initializing...';
    splashWindow = new electron_1.BrowserWindow({
        width: 600,
        height: 400,
        minWidth: 600,
        minHeight: 400,
        backgroundColor: '#0f172a',
        title: getShopInfo().name,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
        },
        show: true,
        frame: false,
        alwaysOnTop: true,
    });
    splashWindow.webContents.once('did-finish-load', () => {
        splashPageLoaded = true;
        const window = splashWindow;
        if (!window)
            return;
        window.webContents.executeJavaScript(`
      document.querySelector('.business-name').textContent = ${JSON.stringify(getShopInfo().name)};
      document.querySelector('.status').textContent = ${JSON.stringify(splashStatus)};
    `).catch(error => logIt(`Error initializing splash screen: ${error}`));
    });
    const splashPath = electron_1.app.isPackaged
        ? path.join(electron_1.app.getAppPath(), 'dist', 'splash.html')
        : path.join(process.cwd(), 'public', 'splash.html');
    splashWindow.loadFile(splashPath).catch(error => logIt(`Error loading splash screen: ${error}`));
}
function updateSplashStatus(status) {
    splashStatus = status;
    if (!splashWindow || !splashPageLoaded)
        return;
    splashWindow.webContents.executeJavaScript(`document.querySelector('.status').textContent = ${JSON.stringify(status)};`).catch(error => logIt(`Error updating splash: ${error}`));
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
        updateSplashStatus(`Loading... (${attempts}/${maxAttempts})`);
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
        backendEnv.BOAT_BACKUP_TOKEN = backupToken;
        if (aiScanner)
            backendEnv.BOAT_OLLAMA_URL = aiScanner.url;
        else if (aiScannerUnavailable)
            backendEnv.BOAT_OLLAMA_URL = 'http://127.0.0.1:1';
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
            const contentTypes = {
                '.html': 'text/html',
                '.js': 'application/javascript',
                '.mjs': 'application/javascript',
                '.css': 'text/css',
                '.json': 'application/json',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.webp': 'image/webp',
                '.bmp': 'image/bmp',
                '.svg': 'image/svg+xml',
                '.wasm': 'application/wasm',
                '.gz': 'application/gzip',
                '.bcmap': 'application/octet-stream',
                '.pfb': 'application/octet-stream',
                '.ttf': 'font/ttf',
                '.otf': 'font/otf',
            };
            const contentType = contentTypes[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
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
            title: getShopInfo().name,
            autoHideMenuBar: true,
            frame: false,
            webPreferences: {
                preload: preloadPath,
                nodeIntegration: false,
                contextIsolation: true,
            },
            show: false,
        });
        mainWindow.webContents.session.on('will-download', (_event, item) => {
            const filename = item.getFilename();
            const isInvoice = item.getMimeType() === 'application/pdf' && /^invoice_.+\.pdf$/i.test(filename);
            if (!isInvoice)
                return;
            item.once('done', (_downloadEvent, state) => {
                if (state !== 'completed')
                    return;
                const invoicePath = item.getSavePath();
                if (!invoicePath) {
                    const message = 'The invoice was downloaded, but its saved file location could not be determined.';
                    logIt(message);
                    electron_1.dialog.showErrorBox('Unable to open invoice', message);
                    return;
                }
                electron_1.shell.openPath(invoicePath).then(error => {
                    if (error) {
                        logIt(`Unable to open invoice: ${error}`);
                        electron_1.dialog.showErrorBox('Unable to open invoice', error);
                    }
                }).catch(error => {
                    const message = `Unable to open invoice: ${error instanceof Error ? error.message : String(error)}`;
                    logIt(message);
                    electron_1.dialog.showErrorBox('Unable to open invoice', message);
                });
            });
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
function quitApplication() {
    if (isQuittingApp) {
        return;
    }
    isQuittingApp = true;
    aiScanner?.stop();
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
    stopDocumentWatcher(false);
    quitApplication();
});
