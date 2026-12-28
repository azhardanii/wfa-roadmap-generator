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
    <button
      type="button"
      onClick={openGcalSettings}
      aria-label={label}
      title={label}
      className="sm-press-soft relative h-8 px-3 rounded-full bg-white inline-flex items-center justify-center gap-1.5 text-xs font-extrabold text-ink-900"
    >
      <Icon className={`w-4 h-4 ${revoked ? 'text-coral-600' : ''}`} aria-hidden="true" />
      <span aria-hidden="true">
        Google<span className="hidden lg:inline"> Calendar</span>
      </span>
      {status.connected && (
        <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-paper-50 ${revoked ? 'bg-coral-500' : 'bg-leaf-500'}`} aria-hidden="true" />
      )}
    </button>
  );
}
