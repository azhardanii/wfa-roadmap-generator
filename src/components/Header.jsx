import React, { useState } from 'react';
import { Bookmark, PlusCircle, Download, Check, Map, MessageSquareHeart } from 'lucide-react';

export default function Header({
  onBackupData,
  onOpenFeedback,
  onOpenHistory,
  onNewRoadmap,
  onViewRoadmap,
  viewMode = 'roadmap',
  hasActiveRoadmap = false,
  historyCount = 0
}) {
  const [backupDone, setBackupDone] = useState(false);

  const handleBackupClick = () => {
    onBackupData?.();
    setBackupDone(true);
    setTimeout(() => setBackupDone(false), 2000);
  };

  return (
    <header className="sticky top-0 z-30 w-full backdrop-blur-md bg-paper-50/92 border-b-2 border-ink-900/15 transition-all">
      <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-16 flex items-center justify-between gap-1 sm:gap-2">
        {/* Brand / Stop-Motion Logo */}
        <button
          type="button"
          onClick={onNewRoadmap}
          className="flex items-center gap-1.5 sm:gap-2.5 cursor-pointer group shrink-0 text-left focus:outline-none"
          title="Susun rencana baru"
        >
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-pine-900 via-pine-800 to-pine-950 border-2 border-ink-900 shadow-edge-sm flex items-center justify-center text-white group-hover:-translate-y-0.5 group-active:translate-y-0.5 transition-transform shrink-0 overflow-hidden">
            <svg viewBox="0 0 28 28" fill="none" className="w-5 h-5 sm:w-7 sm:h-7" aria-hidden="true">
              <path
                d="M 6 21 C 6 15, 16 18, 16 12 C 16 8, 20 8, 21 8"
                stroke="#7FD8AE"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <line x1="21" y1="12.5" x2="21" y2="5.5" stroke="#FFF1CC" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M 21 5.5 L 25.5 7.2 L 21 9 Z" fill="#FFD166" />
              <circle cx="6" cy="21" r="2.2" fill="#FFFDF7" />
              <circle cx="9" cy="17" r="2.3" fill="#FFD166" stroke="#10241D" strokeWidth="1" className="sm-header-dot" />
            </svg>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-display font-extrabold text-sm sm:text-lg tracking-tight text-ink-900 leading-none">
                Jalur
              </span>
              <span className="hidden lg:inline-block px-1.5 py-0.5 rounded-md bg-marigold-200 border border-ink-900/20 text-[9px] font-extrabold uppercase tracking-wider text-ink-900 leading-none">
                Studio
              </span>
            </div>
            <span className="text-[11px] font-medium text-ink-500 hidden lg:inline leading-tight mt-0.5">
              Perencana Langkah Visual
            </span>
          </div>
        </button>

        {/* Right Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0 min-w-0">
          {/* New Roadmap Button (Leftmost action button) */}
          <button
            type="button"
            onClick={onNewRoadmap}
            className={`sm-press flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 md:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 ${viewMode === 'form'
              ? 'bg-marigold-300 text-ink-900'
              : 'bg-leaf-700 hover:bg-leaf-600 text-white'
              }`}
            title="Buat roadmap baru"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="md:hidden">Baru</span>
            <span className="hidden md:inline">Buat Baru</span>
          </button>

          {/* Active Map Switcher */}
          {hasActiveRoadmap && onViewRoadmap && viewMode === 'form' && (
            <button
              type="button"
              onClick={onViewRoadmap}
              className="sm-press flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold bg-paper-50 hover:bg-leaf-100 text-ink-900 whitespace-nowrap shrink-0"
              title="Kembali ke peta aktif"
            >
              <Map className="w-3.5 h-3.5 text-leaf-600 shrink-0" />
              <span className="hidden md:inline lg:hidden">Peta</span>
              <span className="hidden lg:inline">Peta Aktif</span>
            </button>
          )}

          {/* History Button */}
          <button
            type="button"
            onClick={onOpenHistory}
            className="sm-press-soft flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold bg-paper-50 text-ink-800 hover:text-ink-900 hover:bg-paper-100 whitespace-nowrap shrink-0"
            title="Lihat riwayat roadmap tersimpan"
          >
            <Bookmark className="w-3.5 h-3.5 text-ink-600 shrink-0" />
            <span className="hidden md:inline">Riwayat</span>
            {historyCount > 0 && (
              <span className="px-1 sm:px-1.5 py-0.5 min-w-[16px] sm:min-w-[18px] h-[16px] sm:h-[18px] rounded-full bg-leaf-700 border border-ink-900 text-white text-[9px] sm:text-[10px] flex items-center justify-center font-extrabold leading-none">
                {historyCount}
              </span>
            )}
          </button>

          {/* Feedback Button (always clearly labeled even on narrow mobile) */}
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              className="sm-press-soft flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold bg-marigold-100 hover:bg-marigold-200 text-ink-900 whitespace-nowrap shrink-0"
              title="Beri masukan untuk Jalur Studio"
            >
              <MessageSquareHeart className="w-3.5 h-3.5 text-coral-600 shrink-0" />
              <span>Masukan</span>
            </button>
          )}

          {/* Backup Data JSON Button */}
          <button
            type="button"
            onClick={handleBackupClick}
            className={`sm-press-soft flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 md:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 ${backupDone
              ? 'bg-leaf-700 text-white border-ink-900'
              : 'bg-paper-50 text-ink-900 hover:bg-marigold-100'
              }`}
            title="Ekspor seluruh riwayat sebagai file JSON untuk cadangan."
            aria-label="Ekspor seluruh riwayat sebagai file JSON untuk cadangan."
          >
            {backupDone ? (
              <>
                <Check className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="hidden md:inline">Tersimpan!</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-leaf-700 shrink-0" />
                <span className="hidden md:inline lg:hidden">Backup</span>
                <span className="hidden lg:inline">Backup Data</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
