export interface ShopInfo {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export interface BillingSettings {
  outboardLaborRate: number;
  inboardLaborRate: number;
  salesTaxRate: number;
  subletMarkupPercent: number;
  invoiceFooterNote: string;
  autoArchiveScans: boolean;
}

export interface AppUpdateState {
  availableVersion: string | null;
  downloading: boolean;
  downloadProgress: number;
  error: string | null;
}

export interface AiScannerState {
  phase: 'checking' | 'missing' | 'downloading_runtime' | 'installing_runtime' | 'starting' | 'downloading_model' | 'ready' | 'error' | 'unsupported';
  message: string;
  progress: number | null;
}

export interface DocumentWatchStatus {
  folderPath: string | null;
  watching: boolean;
  error: string | null;
}

export interface WatchedDocument {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  addedAt: string;
}

export interface WatchedDocumentContent {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}
