import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { openPage } from '../services/accountApi';

const COPY = {
  none: {
    title: 'Ajak teman merencanakan bareng ARA, dapat komisi rupiah',
    body: 'Bagikan link pribadimu. Setiap kali teman yang kamu ajak isi ulang Energy, kamu dapat komisi dari nominalnya. Bukan cuma sekali, tapi setiap isi ulang.',
    cta: 'Daftar jadi afiliator'
  },
  pending: {
    title: 'Pendaftaran afiliasimu sedang dicek',
    body: 'Kode afiliasimu sudah dipesan. Begitu disetujui, link pribadimu langsung bisa dibagikan.',
    cta: 'Cek status'
  },
  approved: {
    title: 'Link afiliasimu siap dibagikan',
    body: 'Lihat siapa saja yang sudah bergabung lewat linkmu, komisi yang terkumpul, dan tarik ke rekeningmu.',
    cta: 'Lihat komisiku'
  },
  suspended: {
    title: 'Afiliasimu sedang dinonaktifkan',
    body: 'Komisi yang sudah terkumpul tetap bisa kamu lihat dan tarik.',
    cta: 'Buka halaman afiliasi'
  }
};

export default function AffiliateInviteCard() {
  const { account } = useAuth();
  if (!account) return null;
  const status = account.affiliate?.status;
  const copy = COPY[status === 'rejected' || !status ? 'none' : status] || COPY.none;

  return (
    <section className="sm-enter relative overflow-hidden rounded-[28px] border-2 border-ink-900 shadow-edge-sm bg-leaf-100" aria-labelledby="aff-invite-title">
      <div className="absolute -right-6 -bottom-10 w-40 h-40 rounded-full bg-marigold-200/70 pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-col sm:flex-row sm:items-center gap-4 p-5 sm:p-6">
        <span className="shrink-0 w-14 h-14 rounded-2xl bg-white border-2 border-ink-900 shadow-edge-sm flex items-center justify-center text-3xl -rotate-3" aria-hidden="true">
          🤝
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="aff-invite-title" className="font-display text-lg sm:text-xl font-extrabold text-ink-900 leading-snug">
            {copy.title}
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-ink-700 mt-1 leading-relaxed max-w-2xl">{copy.body}</p>
        </div>
        <button
          type="button"
          onClick={() => openPage('affiliate')}
          className="sm-press shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-900 hover:bg-pine-800 px-5 py-3 text-sm font-extrabold text-white"
        >
          {copy.cta} <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
