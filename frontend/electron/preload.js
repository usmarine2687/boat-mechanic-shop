import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('electron', {
    getAutoStartEnabled: () => ipcRenderer.invoke('get-auto-start-enabled'),
    setAutoStart: (enabled) => ipcRenderer.invoke('set-auto-start', enabled),
});
