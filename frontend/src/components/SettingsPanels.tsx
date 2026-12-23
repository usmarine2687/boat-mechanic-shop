import { useEffect, useState } from 'react';
import type { AiScannerState, BillingSettings, DocumentWatchStatus } from '../../electron/types';
import LocalAiScannerSetup from './LocalAiScannerSetup';
import { readWatchedDocumentErrors, watchedDocumentErrorEvent } from '../utils/watchedInvoiceQueue';
import { scannerStatus } from '../utils/scannerStatus';

export type SettingsTab = 'profile' | 'scanner' | 'billing' | 'data';
const input = 'mt-1 w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white';
const button = 'rounded-lg border border-gray-600 px-4 py-2 text-sm font-semibold hover:border-gray-400 disabled:opacity-50';

export default function SettingsPanels({ tab }: { tab: Exclude<SettingsTab, 'profile'> }) {
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [watch, setWatch] = useState<DocumentWatchStatus | null>(null);
  const [scanner, setScanner] = useState<AiScannerState | null>(null);
  const [scanErrors, setScanErrors] = useState(readWatchedDocumentErrors);
  const [version, setVersion] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const fail = (err: unknown) => { if (active) setError(err instanceof Error ? err.message : String(err)); };
    if (!window.appConfig?.getBillingSettings) fail(new Error('Desktop settings are unavailable.'));
    else void window.appConfig.getBillingSettings().then(value => { if (active) setSettings(value); }).catch(fail);
    if (window.documentWatch?.getStatus) void window.documentWatch.getStatus().then(value => { if (active) setWatch(value); }).catch(fail);
    if (window.appConfig?.getVersion) void window.appConfig.getVersion().then(value => { if (active) setVersion(value); }).catch(fail);
    let scannerUpdated = false;
    const stopScanner = window.aiScanner?.onStateChanged(value => { scannerUpdated = true; if (active) setScanner(value); });
    void window.aiScanner?.getState().then(value => { if (active && !scannerUpdated) setScanner(value); }).catch(fail);
    const unsubscribe = window.documentWatch?.onStatusChanged?.(value => { if (active) setWatch(value); });
    const updateErrors = () => setScanErrors(readWatchedDocumentErrors());
    window.addEventListener(watchedDocumentErrorEvent, updateErrors);
    return () => { active = false; unsubscribe?.(); stopScanner?.(); window.removeEventListener(watchedDocumentErrorEvent, updateErrors); };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  };
  const save = () => run(async () => {
    if (!settings || !window.appConfig?.setBillingSettings) throw new Error('Desktop settings are unavailable.');
    setSettings(await window.appConfig.setBillingSettings(settings));
    setMessage('Settings saved.');
  });
  return (
    <div className="space-y-4">
      {tab === 'scanner' && <>
        <p className="whitespace-pre-wrap text-sm text-gray-300" role="status">{scannerStatus(scanner, watch, scanErrors).detail}</p>
        <LocalAiScannerSetup />
        <section className="space-y-3 rounded-xl border border-gray-700 p-4">
          <h3 className="font-bold">Automatic Document Watch</h3>
          <p className="text-sm text-gray-300">Files placed directly in the folder are scanned locally and remain pending until reviewed.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy || !window.documentWatch?.chooseFolder} onClick={() => void run(async () => {
              const status = await window.documentWatch!.chooseFolder!(); setWatch(status);
            })}>Choose Watch Folder</button>
            {watch?.folderPath && <button type="button" className={button} disabled={busy} onClick={() => void run(async () => {
              const action = watch.watching ? window.documentWatch?.stopWatching : window.documentWatch?.startWatching;
              if (!action) throw new Error('Document watcher is unavailable.');
              setWatch(await action());
            })}>{watch.watching ? 'Stop Watching' : 'Start Watching'}</button>}
          </div>
          <p className="break-all text-sm text-gray-300">{watch?.folderPath ? `${watch.watching ? 'Watching' : 'Selected'}: ${watch.folderPath}` : 'No watch folder selected.'}</p>
          {watch?.error && <p role="alert" className="text-sm text-red-300">{watch.error}</p>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings?.autoArchiveScans ?? false} disabled={!settings || busy}
            onChange={event => settings && setSettings({ ...settings, autoArchiveScans: event.target.checked })} /> Auto-archive approved scans to Processed</label>
          <button type="button" className={button} disabled={!settings || busy} onClick={() => void save()}>Save Scanner Settings</button>
        </section>
      </>}
      {tab === 'billing' && settings && <>
        {([
          ['outboardLaborRate', 'Outboard Labor Rate ($/hr)'],
          ['inboardLaborRate', 'Inboard / Sterndrive Labor Rate ($/hr)'],
          ['salesTaxRate', 'Default Sales Tax Rate (%)'],
          ['subletMarkupPercent', 'Sublet Markup (%)'],
        ] as const).map(([field, label]) => <label key={field} className="block text-sm">{label}
          <input className={input} type="number" min="0" max={field === 'salesTaxRate' ? 100 : undefined} step="0.01"
            value={settings[field]} onChange={event => setSettings({ ...settings, [field]: event.target.valueAsNumber })} />
        </label>)}
        <label className="block text-sm">Invoice Footer Note<textarea className={input} rows={4} value={settings.invoiceFooterNote}
          onChange={event => setSettings({ ...settings, invoiceFooterNote: event.target.value })} /></label>
        <button type="button" className={button} disabled={busy} onClick={() => void save()}>Save Billing Settings</button>
      </>}
      {tab === 'data' && <>
        <p>App version: {version || 'Unavailable'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={busy || !window.appConfig?.backupDatabase} onClick={() => void run(async () => {
            const destination = await window.appConfig!.backupDatabase();
            if (destination) setMessage(`Backup saved to ${destination}`);
          })}>Backup Shop Database</button>
          <button type="button" className={button} disabled={busy || !window.appUpdates?.check} onClick={() => void run(async () => {
            const state = await window.appUpdates!.check();
            setMessage(state.availableVersion ? `Update available: v${state.availableVersion}. Use the Dashboard to install it.` : 'No update available.');
          })}>Check for GitHub Updates</button>
        </div>
      </>}
      {message && <p role="status" className="text-sm text-green-300">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
