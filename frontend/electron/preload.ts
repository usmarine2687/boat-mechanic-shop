import { contextBridge, ipcRenderer } from 'electron';
import type { AppUpdateState, ShopInfo } from './types';

contextBridge.exposeInMainWorld('electron', {
  getAutoStartEnabled: () => ipcRenderer.invoke('get-auto-start-enabled'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('set-auto-start', enabled),
});

contextBridge.exposeInMainWorld('appConfig', {
  getShopInfo: (): Promise<ShopInfo> => ipcRenderer.invoke('get-shop-info'),
  isShopInfoConfigured: (): Promise<boolean> => ipcRenderer.invoke('is-shop-info-configured'),
  setShopInfo: (shopInfo: ShopInfo): Promise<ShopInfo> => ipcRenderer.invoke('set-shop-info', shopInfo),
});

contextBridge.exposeInMainWorld('appUpdates', {
  getState: (): Promise<AppUpdateState> => ipcRenderer.invoke('get-update-state'),
  downloadAndInstall: (): Promise<AppUpdateState> => ipcRenderer.invoke('download-app-update'),
  onStateChanged: (callback: (state: AppUpdateState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: AppUpdateState) => callback(state);
    ipcRenderer.on('update-state-changed', listener);
    return () => ipcRenderer.removeListener('update-state-changed', listener);
  },
});

contextBridge.exposeInMainWorld('windowControls', {
  minimize: () => ipcRenderer.invoke('minimize-window'),
  maximize: () => ipcRenderer.invoke('maximize-window'),
  close: () => ipcRenderer.invoke('close-window'),
});

export {};
