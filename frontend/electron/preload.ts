import { contextBridge, ipcRenderer } from 'electron';
import type {
  AiScannerState,
  AppUpdateState,
  BillingSettings,
  DocumentWatchStatus,
  ShopInfo,
  WatchedDocument,
  WatchedDocumentContent,
} from './types';

contextBridge.exposeInMainWorld('electron', {
  getAutoStartEnabled: () => ipcRenderer.invoke('get-auto-start-enabled'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('set-auto-start', enabled),
});

contextBridge.exposeInMainWorld('appConfig', {
  getShopInfo: (): Promise<ShopInfo> => ipcRenderer.invoke('get-shop-info'),
  isShopInfoConfigured: (): Promise<boolean> => ipcRenderer.invoke('is-shop-info-configured'),
  setShopInfo: (shopInfo: ShopInfo): Promise<ShopInfo> => ipcRenderer.invoke('set-shop-info', shopInfo),
  getBillingSettings: (): Promise<BillingSettings> => ipcRenderer.invoke('get-billing-settings'),
  setBillingSettings: (settings: BillingSettings): Promise<BillingSettings> => ipcRenderer.invoke('set-billing-settings', settings),
  getVersion: (): Promise<string> => ipcRenderer.invoke('get-app-version'),
  backupDatabase: (): Promise<string | null> => ipcRenderer.invoke('backup-shop-database'),
});

contextBridge.exposeInMainWorld('documentWatch', {
  getStatus: (): Promise<DocumentWatchStatus> => ipcRenderer.invoke('get-document-watch-status'),
  chooseFolder: (): Promise<DocumentWatchStatus> => ipcRenderer.invoke('choose-document-watch-folder'),
  startWatching: (): Promise<DocumentWatchStatus> => ipcRenderer.invoke('start-document-watcher'),
  stopWatching: (): Promise<DocumentWatchStatus> => ipcRenderer.invoke('stop-document-watcher'),
  getPendingDocuments: (): Promise<WatchedDocument[]> => ipcRenderer.invoke('get-pending-watched-documents'),
  readDocument: (id: string): Promise<WatchedDocumentContent> => ipcRenderer.invoke('read-watched-document', id),
  acknowledgeDocument: (id: string, approved = false): Promise<void> => ipcRenderer.invoke('acknowledge-watched-document', id, approved),
  onDocumentAdded: (callback: (document: WatchedDocument) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, document: WatchedDocument) => callback(document);
    ipcRenderer.on('watched-document-added', listener);
    return () => ipcRenderer.removeListener('watched-document-added', listener);
  },
  onStatusChanged: (callback: (status: DocumentWatchStatus) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: DocumentWatchStatus) => callback(status);
    ipcRenderer.on('document-watch-status-changed', listener);
    return () => ipcRenderer.removeListener('document-watch-status-changed', listener);
  },
});

contextBridge.exposeInMainWorld('appUpdates', {
  getState: (): Promise<AppUpdateState> => ipcRenderer.invoke('get-update-state'),
  check: (): Promise<AppUpdateState> => ipcRenderer.invoke('check-app-update'),
  downloadAndInstall: (): Promise<AppUpdateState> => ipcRenderer.invoke('download-app-update'),
  onStateChanged: (callback: (state: AppUpdateState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: AppUpdateState) => callback(state);
    ipcRenderer.on('update-state-changed', listener);
    return () => ipcRenderer.removeListener('update-state-changed', listener);
  },
});

contextBridge.exposeInMainWorld('aiScanner', {
  getState: (): Promise<AiScannerState> => ipcRenderer.invoke('get-ai-scanner-state'),
  setup: (): Promise<AiScannerState> => ipcRenderer.invoke('setup-ai-scanner'),
  onStateChanged: (callback: (state: AiScannerState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: AiScannerState) => callback(state);
    ipcRenderer.on('ai-scanner-state-changed', listener);
    return () => ipcRenderer.removeListener('ai-scanner-state-changed', listener);
  },
});

contextBridge.exposeInMainWorld('windowControls', {
  minimize: () => ipcRenderer.invoke('minimize-window'),
  maximize: () => ipcRenderer.invoke('maximize-window'),
  close: () => ipcRenderer.invoke('close-window'),
});

export {};
