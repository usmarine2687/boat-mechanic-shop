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
});
electron_1.contextBridge.exposeInMainWorld('appUpdates', {
    getState: () => electron_1.ipcRenderer.invoke('get-update-state'),
    downloadAndInstall: () => electron_1.ipcRenderer.invoke('download-app-update'),
    onStateChanged: (callback) => {
        const listener = (_event, state) => callback(state);
        electron_1.ipcRenderer.on('update-state-changed', listener);
        return () => electron_1.ipcRenderer.removeListener('update-state-changed', listener);
    },
});
electron_1.contextBridge.exposeInMainWorld('windowControls', {
    minimize: () => electron_1.ipcRenderer.invoke('minimize-window'),
    maximize: () => electron_1.ipcRenderer.invoke('maximize-window'),
    close: () => electron_1.ipcRenderer.invoke('close-window'),
});
