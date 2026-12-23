import React from 'react';
import { LifeBuoy } from 'lucide-react';
import { whatsappLink } from './LegalPages';
import { useAuth } from '../context/AuthContext';

export const APP_VERSION = typeof __ARA_VERSION__ === 'string' ? __ARA_VERSION__ : 'dev';

function deviceLabel() {
  const ua = navigator.userAgent || '';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'lainnya';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'lainnya';
  return `${browser} di ${os}, layar ${window.innerWidth}x${window.innerHeight}`;
}

export function reportIssueText(email) {
  return [
    'Halo tim Ara, aku mau lapor kendala:',
    '',
    '(ceritakan kendalanya di sini)',
    '',
    `Akun: ${email || '-'}`,
    `Halaman: ${window.location.pathname}`,
    `Perangkat: ${deviceLabel()}`,
    `Versi Ara: ${APP_VERSION}`,
    `Waktu: ${new Date().toLocaleString('id-ID')}`
  ].join('\n');
}

export default function ReportIssueLink({ className = '', label = 'Lapor kendala' }) {
  const { user } = useAuth();
  const open = () => window.open(whatsappLink(reportIssueText(user?.email)), '_blank', 'noopener');
  return (
    <button type="button" onClick={open} className={className}>
      <LifeBuoy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
