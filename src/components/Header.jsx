import React, { useState, useRef, useLayoutEffect } from 'react';
import AccountMenu from './AccountMenu';
import { Bookmark, Plus, Map, Sparkles, BarChart3, LayoutDashboard, CalendarDays, Sprout } from 'lucide-react';
import FloatingPanel from './FloatingPanel';

export const NAV_TABS = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard, match: ['dashboard'] },
  { id: 'vision', label: 'Vision', icon: Sparkles, match: ['vision', 'vision-wizard', 'vision-list'] },
  { id: 'roadmap', label: 'Roadmap', icon: Map, match: ['roadmap', 'form', 'roadmap-list'] },
  { id: 'habit', label: 'Habit', icon: Sprout, match: ['habit', 'habit-list', 'habit-new'] },
  { id: 'calendar', label: 'Kalender', icon: CalendarDays, match: ['calendar'] },
  { id: 'insights', label: 'Insight', icon: BarChart3, match: ['insights', 'activity'] }
];

const PAGES_WITHOUT_TAB = ['settings', 'admin', 'affiliate'];
const activeTabId = (viewMode) =>
  PAGES_WITHOUT_TAB.includes(viewMode) ? null : NAV_TABS.find((t) => t.match.includes(viewMode))?.id || 'dashboard';

export function BrandMark({ className = 'w-9 h-9 sm:w-10 sm:h-10' }) {
  return (
    <div className={`${className} rounded-xl bg-gradient-to-br from-pine-900 via-pine-800 to-pine-950 border-2 border-ink-900 shadow-edge-sm flex items-center justify-center group-hover:-translate-y-0.5 group-active:translate-y-0.5 transition-transform overflow-hidden`}>
        <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
          <path d="M 6 21 C 6 15, 16 18, 16 12 C 16 8, 20 8, 21 8" stroke="#7FD8AE" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="21" y1="12.5" x2="21" y2="5.5" stroke="#FFF1CC" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M 21 5.5 L 25.5 7.2 L 21 9 Z" fill="#FFD166" />
          <circle cx="6" cy="21" r="2.2" fill="#FFFDF7" />
          <circle cx="9" cy="17" r="2.3" fill="#FFD166" stroke="#10241D" strokeWidth="1" className="sm-header-dot" />
        </svg>
      </div>
  );
}

function Logo({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-2 group shrink-0 text-left focus:outline-none" title="Ke Beranda">
      <BrandMark />
      <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-ink-900 leading-none">ARA</span>
    </button>
  );
}

/** Desktop tab strip with a sliding paper indicator. */
function DesktopTabs({ active, onNavigate }) {
  const wrapRef = useRef(null);
  const [pill, setPill] = useState(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = active ? wrapRef.current?.querySelector(`[data-tab="${active}"]`) : null;
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [active]);

  return (
    <nav ref={wrapRef} className="relative hidden md:flex items-center gap-0.5 p-1 rounded-full bg-paper-200/70 border-2 border-ink-900/10" aria-label="Navigasi utama">
      {pill && (
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 rounded-full bg-ink-900 shadow-edge-sm transition-all duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {NAV_TABS.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            data-tab={t.id}
            type="button"
            onClick={() => onNavigate(t.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative z-10 inline-flex items-center gap-1.5 px-3.5 lg:px-4 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition-colors duration-200 ${
              isActive ? 'text-white' : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            <t.icon className={`w-3.5 h-3.5 shrink-0 transition-transform ${isActive ? 'scale-110' : ''}`} />
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}

/** Mobile bottom tab bar (thumb reach). */
function MobileTabBar({ active, onNavigate }) {
  return (
    <nav
      className="md:hidden fixed inset-x-2.5 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 rounded-[22px] bg-paper-50 border-2 border-ink-900 shadow-pop px-1 py-1"
      aria-label="Navigasi utama"
    >
      <div className="grid" style={{ gridTemplateColumns: `repeat(${NAV_TABS.length}, minmax(0, 1fr))` }}>
        {NAV_TABS.map((t) => {
          const isActive = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.id)}
              aria-current={isActive ? 'page' : undefined}
              className="group flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl active:scale-95 transition-transform"
            >
              <span
                className={`w-11 h-7 rounded-full border-2 flex items-center justify-center transition-all duration-200 ${
                  isActive ? 'bg-marigold-300 border-ink-900 text-ink-900 shadow-edge-sm -translate-y-0.5' : 'border-transparent text-ink-600 group-hover:bg-paper-200'
                }`}
              >
                <t.icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.5 : 2} aria-hidden="true" />
              </span>
              <span className={`text-[10px] leading-none ${isActive ? 'font-extrabold text-ink-900' : 'font-bold text-ink-600'}`}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default function Header({ onNavigate, onOpenHistory, onNewRoadmap, onNewVision, onNewHabit, viewMode = 'dashboard', historyCount = 0 }) {
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const newMenuRef = useRef(null);
  const active = activeTabId(viewMode);

  return (
    <>
      <header className="sticky top-0 z-30 w-full backdrop-blur-md bg-paper-50/95 border-b-2 border-ink-900/15">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Logo onClick={() => onNavigate('dashboard')} />

          <DesktopTabs active={active} onNavigate={onNavigate} />

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative" ref={newMenuRef}>
              <button
                type="button"
                onClick={() => setNewMenuOpen((v) => !v)}
                aria-expanded={newMenuOpen}
                aria-haspopup="menu"
                className="sm-press inline-flex items-center gap-1.5 pl-2.5 pr-3.5 py-2 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold"
                title="Buat roadmap atau vision board baru"
              >
                <Plus className={`w-4 h-4 transition-transform duration-300 ${newMenuOpen ? 'rotate-45' : ''}`} />
                Buat
              </button>
              <FloatingPanel anchorRef={newMenuRef} open={newMenuOpen} onClose={() => setNewMenuOpen(false)} className="w-60 rounded-2xl bg-paper-50 border-2 border-ink-900 shadow-pop p-1.5" role="menu">
                  {[
                    { label: 'Roadmap baru', hint: 'Langkah demi langkah ke 1 tujuan', icon: Map, tone: 'bg-leaf-100 text-leaf-700', onClick: onNewRoadmap },
                    { label: 'Vision board baru', hint: 'Semua impian & resolusi tahunmu', icon: Sparkles, tone: 'bg-coral-100 text-coral-600', onClick: onNewVision },
                    { label: 'Habit baru', hint: 'Kebiasaan harian yang dilacak', icon: Sprout, tone: 'bg-marigold-100 text-ink-800', onClick: onNewHabit }
                  ].map((it) => (
                    <button
                      key={it.label}
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setNewMenuOpen(false);
                        it.onClick?.();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-paper-200 transition-colors"
                    >
                      <span className={`w-8 h-8 rounded-xl border-2 border-ink-900 flex items-center justify-center shrink-0 ${it.tone}`}>
                        <it.icon className="w-4 h-4" />
                      </span>
                      <span>
                        <span className="block text-xs font-extrabold text-ink-900">{it.label}</span>
                        <span className="block text-[10px] font-semibold text-ink-500">{it.hint}</span>
                      </span>
                    </button>
                  ))}
              </FloatingPanel>
            </div>

            <button
              type="button"
              onClick={onOpenHistory}
              className="sm-press-soft relative w-9 h-9 rounded-full bg-paper-50 flex items-center justify-center text-ink-800 hover:bg-marigold-100"
              title="Riwayat & folder"
              aria-label={`Riwayat & folder (${historyCount})`}
            >
              <Bookmark className="w-4 h-4" />
              {historyCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-coral-500 border-2 border-paper-50 text-white text-[9px] flex items-center justify-center font-extrabold leading-none">
                  {historyCount > 99 ? '99+' : historyCount}
                </span>
              )}
            </button>

            <AccountMenu />
          </div>
        </div>
      </header>
      <MobileTabBar active={active} onNavigate={onNavigate} />
    </>
  );
}
