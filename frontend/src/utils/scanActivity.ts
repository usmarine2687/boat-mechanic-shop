export interface ScanActivity {
  id: number;
  fileName: string;
  message: string;
  error: boolean;
}

export const scanActivityEvent = 'scan-activity-changed';
const scans = new Map<number, ScanActivity>();
let nextId = 0;

export function readScanActivity(): ScanActivity[] {
  return Array.from(scans.values(), scan => ({ ...scan }));
}

export function updateScanActivity(id: number, fileName: string, message: string, error = false) {
  scans.set(id, { id, fileName, message, error });
  window.dispatchEvent(new Event(scanActivityEvent));
}

export function startScanActivity(fileName: string, message: string): number {
  const id = ++nextId;
  updateScanActivity(id, fileName, message);
  return id;
}

export function removeScanActivity(id: number) {
  scans.delete(id);
  window.dispatchEvent(new Event(scanActivityEvent));
}
