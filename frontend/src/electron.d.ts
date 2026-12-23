import type { AiScannerState, AppUpdateState, BillingSettings, DocumentWatchStatus, ShopInfo, WatchedDocument, WatchedDocumentContent } from '../electron/types';

export {};

declare global {
  interface Window {
    aiScanner?: {
      getState: () => Promise<AiScannerState>;
      setup: () => Promise<AiScannerState>;
      onStateChanged: (callback: (state: AiScannerState) => void) => () => void;
    };
    appConfig?: {
      getShopInfo?: () => Promise<ShopInfo>;
      isShopInfoConfigured?: () => Promise<boolean>;
      setShopInfo?: (shopInfo: ShopInfo) => Promise<ShopInfo>;
      getBillingSettings: () => Promise<BillingSettings>;
      setBillingSettings: (settings: BillingSettings) => Promise<BillingSettings>;
      getVersion: () => Promise<string>;
      backupDatabase: () => Promise<string | null>;
    };
    documentWatch?: {
      getStatus?: () => Promise<DocumentWatchStatus>;
      chooseFolder?: () => Promise<DocumentWatchStatus>;
      startWatching?: () => Promise<DocumentWatchStatus>;
      stopWatching?: () => Promise<DocumentWatchStatus>;
      getPendingDocuments?: () => Promise<WatchedDocument[]>;
      readDocument?: (id: string) => Promise<WatchedDocumentContent>;
      acknowledgeDocument?: (id: string, approved?: boolean) => Promise<void>;
      onDocumentAdded?: (callback: (document: WatchedDocument) => void) => () => void;
      onStatusChanged?: (callback: (status: DocumentWatchStatus) => void) => () => void;
    };
    appUpdates?: {
      getState?: () => Promise<AppUpdateState>;
      check: () => Promise<AppUpdateState>;
      downloadAndInstall?: () => Promise<AppUpdateState>;
      onStateChanged?: (callback: (state: AppUpdateState) => void) => () => void;
    };
    windowControls?: {
      minimize?: () => Promise<unknown>;
      maximize?: () => Promise<unknown>;
      close?: () => Promise<unknown>;
    };
  }
}
