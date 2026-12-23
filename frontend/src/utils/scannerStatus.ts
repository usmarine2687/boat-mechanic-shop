import type { AiScannerState, DocumentWatchStatus } from '../../electron/types';

export function scannerStatus(
  scanner: AiScannerState | null,
  watch: DocumentWatchStatus | null,
  errors: Record<string, string>,
): { label: string; detail: string; color: 'green' | 'yellow' | 'red' } {
  const scanDetails = Object.values(errors);
  const detail = [scanner?.message, watch?.error, ...scanDetails].filter(Boolean).join('\n');
  if (watch?.error || scanDetails.length) {
    return { label: 'Scan error', detail, color: 'red' };
  }
  if (scanner?.phase === 'error') {
    return { label: /stopped|could not start|did not start/i.test(scanner.message) ? 'Ollama stopped' : 'Scan error', detail, color: 'red' };
  }
  if (scanner?.phase === 'missing') return { label: 'Scanner setup needed', detail, color: 'red' };
  if (scanner?.phase === 'unsupported') return { label: 'Scanner unavailable', detail, color: 'red' };
  if (watch && !watch.folderPath) {
    return { label: 'No watch folder', detail: [detail, 'No watch folder selected.'].filter(Boolean).join('\n'), color: 'yellow' };
  }
  if (scanner?.phase === 'ready' && watch?.watching && watch.folderPath) {
    return { label: 'Scanner active', detail, color: 'green' };
  }
  if (scanner?.phase === 'ready' && watch?.folderPath && !watch.watching) {
    return { label: 'Watch stopped', detail: [detail, 'Document watch is stopped.'].filter(Boolean).join('\n'), color: 'yellow' };
  }
  return { label: 'Checking scanner', detail: [detail, watch?.folderPath && !watch.watching ? 'Document watch is stopped.' : ''].filter(Boolean).join('\n'), color: 'yellow' };
}
