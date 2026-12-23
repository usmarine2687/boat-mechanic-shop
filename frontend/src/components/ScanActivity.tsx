import { useEffect, useState } from 'react';
import { readScanActivity, removeScanActivity, scanActivityEvent } from '../utils/scanActivity';

export default function ScanActivity() {
  const [scans, setScans] = useState(readScanActivity);

  useEffect(() => {
    const refresh = () => setScans(readScanActivity());
    window.addEventListener(scanActivityEvent, refresh);
    refresh();
    return () => window.removeEventListener(scanActivityEvent, refresh);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4">
      {scans.map(scan => (
        <div key={scan.id} className={`mt-3 flex items-center justify-between gap-3 rounded-lg p-3 text-sm ${scan.error ? 'bg-red-950 text-red-200' : 'bg-gray-900 text-gray-200'}`} role={scan.error ? 'alert' : 'status'}>
          <span>{scan.fileName}: {scan.message}</span>
          {scan.error && <button type="button" onClick={() => removeScanActivity(scan.id)} className="underline">Dismiss</button>}
        </div>
      ))}
    </div>
  );
}
