import React, { useEffect, useState } from 'react';
import { CalendarSync, AlertTriangle } from 'lucide-react';
import { GCAL_STATUS_EVENT, currentGcalStatus } from '../services/gcalClient';
import { openPage } from '../services/accountApi';

function openGcalSettings() {
  openPage('settings');
  let tries = 0;
  const seek = () => {
    const el = document.getElementById('google-calendar');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.querySelector('button')?.focus({ preventScroll: true });
    } else if (tries++ < 40) setTimeout(seek, 75);
  };
  setTimeout(seek, 50);
}

export default function GcalChip() {
  const [status, setStatus] = useState(() => currentGcalStatus());
  useEffect(() => {
    const on = (e) => setStatus(e.detail);
    window.addEventListener(GCAL_STATUS_EVENT, on);
    return () => window.removeEventListener(GCAL_STATUS_EVENT, on);
  }, []);
  if (!status || (!status.enabled && !status.connected)) return null;
  const revoked = status.connected && status.status === 'revoked';
  const label = revoked ? 'Sinkron Google Calendar terhenti, hubungkan lagi' : status.connected ? 'Tersinkron ke Google Calendar' : 'Kirim jadwal ke Google Calendar';
  const Icon = revoked ? AlertTriangle : CalendarSync;
  return (
    <div className="flex justify-end -mt-1">
      <button
        type="button"
        onClick={openGcalSettings}
        className={`sm-press-soft inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-full border-2 text-[11px] font-extrabold ${revoked ? 'bg-coral-100 border-coral-300 text-ink-900' : status.connected ? 'bg-leaf-100 border-leaf-600/30 text-ink-900' : 'bg-white border-ink-900/20 text-ink-800 hover:border-ink-900'}`}
      >
        <Icon className={`w-3.5 h-3.5 ${revoked ? 'text-coral-600' : 'text-leaf-700'}`} aria-hidden="true" />
        {label}
      </button>
    </div>
  );
}
