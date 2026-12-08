import React, { useState, useMemo } from 'react';
import { X, MessageSquareHeart, ExternalLink, Sparkles, CheckCircle2, Maximize2 } from 'lucide-react';

const TRIGGER_COPY = {
  export: {
    badge: 'Ekspor Selesai',
    title: 'Bagaimana hasil gambar / PDF-nya?',
    subtitle: 'Masukan singkatmu sangat membantu kami menyempurnakan tampilan dan fitur ekspor Jalur Studio.'
  },
  generated: {
    badge: 'Roadmap Baru Jadi',
    title: 'Apakah rencananya sudah pas untukmu?',
    subtitle: 'Beri tahu kami jika alur, bahasa, atau susunan langkahnya masih perlu ditingkatkan.'
  },
  milestone: {
    badge: 'Progres Bertambah',
    title: 'Mantap! Langkahmu baru saja tuntas',
    subtitle: 'Sambil lanjut ke tahap berikutnya, ada saran fitur atau perbaikan untuk Jalur Studio?'
  },
  manual: {
    badge: 'Suara Pengguna',
    title: 'Kirim Masukan untuk Jalur Studio',
    subtitle: 'Pendapatmu membantu menentukan fitur baru dan perbaikan prioritas di versi berikutnya.'
  }
};

function isEmbeddableGoogleForm(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const url = new URL(rawUrl.trim());
    return url.hostname.includes('docs.google.com') && url.pathname.includes('/forms/');
  } catch {
    return false;
  }
}

function toEmbeddedGoogleFormUrl(rawUrl) {
  if (!isEmbeddableGoogleForm(rawUrl)) return '';
  try {
    const url = new URL(rawUrl.trim());
    url.searchParams.set('embedded', 'true');
    return url.toString();
  } catch {
    return '';
  }
}

export default function FeedbackModal({
  isOpen,
  triggerReason = 'manual',
  onClose,
  onDismissLater,
  onMarkSubmitted
}) {
  const [showEmbedded, setShowEmbedded] = useState(false);

  const formUrl = (import.meta.env.VITE_FEEDBACK_FORM_URL || '').trim();
  const canEmbed = useMemo(() => isEmbeddableGoogleForm(formUrl), [formUrl]);
  const embeddedUrl = useMemo(() => toEmbeddedGoogleFormUrl(formUrl), [formUrl]);
  const copy = TRIGGER_COPY[triggerReason] || TRIGGER_COPY.manual;

  if (!isOpen) return null;

  const handleOpenExternal = () => {
    if (!formUrl) return;
    window.open(formUrl, '_blank', 'noopener,noreferrer');
    onMarkSubmitted?.();
    onClose?.();
  };

  const handleEmbedToggle = () => {
    setShowEmbedded((prev) => !prev);
  };

  const handleConfirmSubmittedInEmbed = () => {
    onMarkSubmitted?.();
    setShowEmbedded(false);
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div
        className={`bg-paper-50 rounded-3xl w-full overflow-hidden shadow-pop border-2 border-ink-900 transition-all ${
          showEmbedded ? 'max-w-2xl h-[88vh] flex flex-col' : 'max-w-md'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b-2 border-ink-900/15 flex items-center justify-between gap-3 bg-pine-950 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-marigold-300 border-2 border-ink-900 text-ink-900 flex items-center justify-center shadow-edge-sm shrink-0">
              <MessageSquareHeart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-leaf-700 text-white text-[9px] font-extrabold uppercase tracking-wider border border-white/25 mb-0.5">
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>{copy.badge}</span>
              </span>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                {copy.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowEmbedded(false);
              onClose?.();
            }}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
            aria-label="Tutup popup masukan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {showEmbedded && embeddedUrl ? (
          <div className="flex-1 flex flex-col min-h-0 bg-white">
            <iframe
              src={embeddedUrl}
              title="Form Masukan Jalur Studio"
              className="w-full flex-1 border-0"
            >
              Memuat form...
            </iframe>
            <div className="px-4 py-3 bg-paper-100 border-t-2 border-ink-900/15 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenExternal}
                className="text-xs font-extrabold text-ink-700 hover:text-ink-900 inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka di Tab Baru</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmSubmittedInEmbed}
                className="sm-press px-4 py-2 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Sudah Mengirim Masukan</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 paper-sheet-grid space-y-5">
            <p className="text-xs sm:text-sm text-ink-700 leading-relaxed font-medium">
              {copy.subtitle}
            </p>

            {/* Google Form CTA Box */}
            {formUrl ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="sm-press w-full py-3.5 px-5 rounded-2xl bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Isi Form Masukan (Google Form)</span>
                </button>

                {canEmbed && (
                  <button
                    type="button"
                    onClick={handleEmbedToggle}
                    className="sm-press-soft w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-paper-100 text-ink-800 text-xs font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Maximize2 className="w-3.5 h-3.5 shrink-0 text-leaf-700" />
                    <span>Buka Form Langsung di Halaman Ini</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-marigold-100 border-2 border-ink-900/25 p-3.5 text-xs text-ink-900 space-y-1.5">
                <div className="font-extrabold">Link Google Form belum dipasang</div>
                <p className="text-[11px] leading-relaxed text-ink-700">
                  Isi variabel <code className="px-1.5 py-0.5 rounded bg-white border border-ink-900/20 font-mono text-[10px]">VITE_FEEDBACK_FORM_URL</code> pada file <code className="px-1.5 py-0.5 rounded bg-white border border-ink-900/20 font-mono text-[10px]">.env</code> dengan URL Google Form milikmu, lalu rebuild atau restart server.
                </p>
              </div>
            )}

            {/* Footer Controls */}
            <div className="pt-2 border-t-2 border-ink-900/10 flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  onDismissLater?.();
                  onClose?.();
                }}
                className="text-xs font-bold text-ink-500 hover:text-ink-900 py-1 px-2 rounded-lg"
              >
                Nanti Saja
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
