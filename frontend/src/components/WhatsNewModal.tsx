import React, { useEffect, useState } from 'react';
import { releaseNotes } from '../releaseNotes';

const lastVersionKey = 'boat-mechanic-shop.last-seen-version';

export default function WhatsNewModal() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    if (!window.appConfig?.getVersion) return;
    let active = true;
    window.appConfig.getVersion().then(current => {
      const previous = localStorage.getItem(lastVersionKey);
      localStorage.setItem(lastVersionKey, current);
      if (active && previous !== current && releaseNotes[current]) setVersion(current);
    }).catch(error => console.error('Unable to check app version:', error));
    return () => { active = false; };
  }, []);

  if (!version) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="What's new">
      <div className="max-h-[80vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-gray-700 bg-[#111827] p-6 text-white">
        <h2 className="text-2xl font-bold">What&apos;s New in v{version}</h2>
        <ul className="list-disc space-y-1 pl-5 text-gray-200">
          {releaseNotes[version].map(note => <li key={note}>{note}</li>)}
        </ul>
        <button type="button" onClick={() => setVersion('')} className="rounded-lg bg-primary px-4 py-2 font-semibold">Got it</button>
      </div>
    </div>
  );
}
