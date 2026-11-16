"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electron', {
    getAutoStartEnabled: () => electron_1.ipcRenderer.invoke('get-auto-start-enabled'),
    setAutoStart: (enabled) => electron_1.ipcRenderer.invoke('set-auto-start', enabled),
});
