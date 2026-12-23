"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electron', {
    getAutoStartEnabled: () => electron_1.ipcRenderer.invoke('get-auto-start-enabled'),
    setAutoStart: (enabled) => electron_1.ipcRenderer.invoke('set-auto-start', enabled),
});
electron_1.contextBridge.exposeInMainWorld('appConfig', {
    getShopInfo: () => electron_1.ipcRenderer.invoke('get-shop-info'),
    isShopInfoConfigured: () => electron_1.ipcRenderer.invoke('is-shop-info-configured'),
    setShopInfo: (shopInfo) => electron_1.ipcRenderer.invoke('set-shop-info', shopInfo),
    getBillingSettings: () => electron_1.ipcRenderer.invoke('get-billing-settings'),
    setBillingSettings: (settings) => electron_1.ipcRenderer.invoke('set-billing-settings', settings),
    getVersion: () => electron_1.ipcRenderer.invoke('get-app-version'),
    backupDatabase: () => electron_1.ipcRenderer.invoke('backup-shop-database'),
});
electron_1.contextBridge.exposeInMainWorld('documentWatch', {
    getStatus: () => electron_1.ipcRenderer.invoke('get-document-watch-status'),
    chooseFolder: () => electron_1.ipcRenderer.invoke('choose-document-watch-folder'),
    startWatching: () => electron_1.ipcRenderer.invoke('start-document-watcher'),
    stopWatching: () => electron_1.ipcRenderer.invoke('stop-document-watcher'),
    getPendingDocuments: () => electron_1.ipcRenderer.invoke('get-pending-watched-documents'),
    readDocument: (id) => electron_1.ipcRenderer.invoke('read-watched-document', id),
    acknowledgeDocument: (id, approved = false) => electron_1.ipcRenderer.invoke('acknowledge-watched-document', id, approved),
    onDocumentAdded: (callback) => {
        const listener = (_event, document) => callback(document);
        electron_1.ipcRenderer.on('watched-document-added', listener);
        return () => electron_1.ipcRenderer.removeListener('watched-document-added', listener);
    },
    onStatusChanged: (callback) => {
        const listener = (_event, status) => callback(status);
        electron_1.ipcRenderer.on('document-watch-status-changed', listener);
        return () => electron_1.ipcRenderer.removeListener('document-watch-status-changed', listener);
    },
});
electron_1.contextBridge.exposeInMainWorld('appUpdates', {
    getState: () => electron_1.ipcRenderer.invoke('get-update-state'),
    check: () => electron_1.ipcRenderer.invoke('check-app-update'),
    downloadAndInstall: () => electron_1.ipcRenderer.invoke('download-app-update'),
    onStateChanged: (callback) => {
        const listener = (_event, state) => callback(state);
        electron_1.ipcRenderer.on('update-state-changed', listener);
        return () => electron_1.ipcRenderer.removeListener('update-state-changed', listener);
    },
});
electron_1.contextBridge.exposeInMainWorld('aiScanner', {
    getState: () => electron_1.ipcRenderer.invoke('get-ai-scanner-state'),
    setup: () => electron_1.ipcRenderer.invoke('setup-ai-scanner'),
    onStateChanged: (callback) => {
        const listener = (_event, state) => callback(state);
        electron_1.ipcRenderer.on('ai-scanner-state-changed', listener);
        return () => electron_1.ipcRenderer.removeListener('ai-scanner-state-changed', listener);
    },
});
electron_1.contextBridge.exposeInMainWorld('windowControls', {
    minimize: () => electron_1.ipcRenderer.invoke('minimize-window'),
    maximize: () => electron_1.ipcRenderer.invoke('maximize-window'),
    close: () => electron_1.ipcRenderer.invoke('close-window'),
});
