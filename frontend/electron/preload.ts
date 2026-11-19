import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electron', {
  getAutoStartEnabled: () => ipcRenderer.invoke('get-auto-start-enabled'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('set-auto-start', enabled),
});

contextBridge.exposeInMainWorld('appConfig', {
  getBusinessName: () => ipcRenderer.invoke('get-business-name'),
  isBusinessNameConfigured: () => ipcRenderer.invoke('is-business-name-configured'),
  setBusinessName: (businessName: string) => ipcRenderer.invoke('set-business-name', businessName),
});

contextBridge.exposeInMainWorld('windowControls', {
  minimize: () => ipcRenderer.invoke('minimize-window'),
  maximize: () => ipcRenderer.invoke('maximize-window'),
  close: () => ipcRenderer.invoke('close-window'),
});

export {};
