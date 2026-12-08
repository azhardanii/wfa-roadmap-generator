import React from 'react';
import { X, Bookmark, ChevronRight, Trash2, Copy, Clock } from 'lucide-react';

function HistoryRing({ percentage }) {
  const size = 38;
  const stroke = 3.5;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (percentage / 100) * circ;

  return (
    <div className="relative w-[38px] h-[38px] flex items-center justify-center shrink-0">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="transparent" stroke="rgba(16,36,29,0.12)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={percentage === 100 ? '#22A06B' : '#E9A21B'}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[9px] font-extrabold text-ink-900">{percentage}%</span>
    </div>
  );
}

export default function HistoryDrawer({
  isOpen,
  onClose,
  history,
  activeRoadmapId,
  onSelectRoadmap,
  onDuplicateRoadmap,
  onDeleteRoadmap
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-4 sm:pl-10">
        <div className="w-[calc(100vw-1rem)] sm:w-screen max-w-md bg-paper-50 shadow-pop flex flex-col border-l-2 border-ink-900 sm-live-slide-in">
          {/* Header */}
          <div className="p-5 border-b-2 border-ink-900/15 flex items-center justify-between bg-pine-950 text-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-marigold-300 border-2 border-ink-900 text-ink-900 flex items-center justify-center shrink-0 shadow-edge-sm">
                <Bookmark className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-extrabold text-white">Riwayat Rencana</h2>
                <p className="text-xs text-leaf-200 font-medium">{history.length} rencana tersimpan di perangkat ini</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
              aria-label="Tutup riwayat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* List of roadmaps */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 paper-sheet-grid sm-live-rise-list">
            {history.length === 0 ? (
              <div className="text-center py-12 text-ink-500 text-xs font-semibold">
                Belum ada roadmap yang tersimpan.
              </div>
            ) : (
              history.map((item) => {
                const isActive = item.id === activeRoadmapId;
                const percentage = item.totalTaskCount > 0
                  ? Math.round((item.completedTaskCount / item.totalTaskCount) * 100)
                  : 0;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border-2 p-4 transition-all ${
                      isActive
                        ? 'bg-leaf-100/80 border-ink-900 shadow-edge-sm'
                        : 'bg-white border-ink-900/20 hover:border-ink-900/50 shadow-edge-soft'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5 mb-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <HistoryRing percentage={percentage} />
                        <div className="min-w-0">
                          <h3
                            onClick={() => {
                              onSelectRoadmap(item.id);
                              onClose();
                            }}
                            className="font-display text-sm font-extrabold text-ink-900 hover:text-leaf-700 cursor-pointer leading-snug sm-live-fade"
                          >
                            {item.title}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-ink-600 leading-relaxed mb-3 line-clamp-1">
                      {item.summary}
                    </p>

                    <div className="flex items-center justify-between pt-2.5 border-t border-ink-900/10 text-xs">
                      <span className="text-[11px] font-semibold text-ink-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(item.updatedAt || Date.now()).toLocaleDateString('id-ID')}</span>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDuplicateRoadmap(item.id)}
                          className="p-1.5 text-ink-500 hover:text-ink-900 hover:bg-paper-200 rounded-lg transition-colors"
                          title="Duplikasi roadmap ini"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRoadmap(item.id, item.title)}
                          className="p-1.5 text-ink-500 hover:text-coral-600 hover:bg-coral-100 rounded-lg transition-colors"
                          title="Hapus dari riwayat"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectRoadmap(item.id);
                            onClose();
                          }}
                          className="sm-press-soft sm-live-fade px-3 py-1 rounded-full bg-paper-200 hover:bg-marigold-300 text-ink-900 text-xs font-extrabold flex items-center gap-1"
                        >
                          <span>Buka</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
