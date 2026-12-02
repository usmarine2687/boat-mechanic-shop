"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electron', {
    getAutoStartEnabled: () => electron_1.ipcRenderer.invoke('get-auto-start-enabled'),
    setAutoStart: (enabled) => electron_1.ipcRenderer.invoke('set-auto-start', enabled),
});
electron_1.contextBridge.exposeInMainWorld('appConfig', {
    getBusinessName: () => electron_1.ipcRenderer.invoke('get-business-name'),
    isBusinessNameConfigured: () => electron_1.ipcRenderer.invoke('is-business-name-configured'),
    setBusinessName: (businessName) => electron_1.ipcRenderer.invoke('set-business-name', businessName),
});
electron_1.contextBridge.exposeInMainWorld('windowControls', {
    minimize: () => electron_1.ipcRenderer.invoke('minimize-window'),
    maximize: () => electron_1.ipcRenderer.invoke('maximize-window'),
    close: () => electron_1.ipcRenderer.invoke('close-window'),
});
