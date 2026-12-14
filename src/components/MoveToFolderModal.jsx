import React, { useMemo, useState, useEffect } from 'react';
import { X, Folder, FolderOpen, Home, ChevronRight, Check } from 'lucide-react';
import { isSelfOrDescendant } from '../services/library';

// Folder tree picker: reliable "Pindahkan ke…" path for mobile and keyboard users.
export default function MoveToFolderModal({ isOpen, folders, target, onConfirm, onClose }) {
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    if (isOpen) {
      setSelected(target?.currentFolderId ?? null);
      // Expand the path to the current location
      const exp = {};
      const byId = new Map(folders.map((f) => [f.id, f]));
      let cur = target?.currentFolderId ? byId.get(target.currentFolderId) : null;
      while (cur) {
        exp[cur.id] = true;
        cur = cur.parentId ? byId.get(cur.parentId) : null;
      }
      setExpanded(exp);
    }
  }, [isOpen, target, folders]);

  const childrenOf = useMemo(() => {
    const map = new Map();
    folders.forEach((f) => {
      const k = f.parentId || 'root';
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(f);
    });
    return map;
  }, [folders]);

  if (!isOpen || !target) return null;

  const isDisabled = (folderId) =>
    target.kind === 'folder' && folderId && isSelfOrDescendant(folders, target.id, folderId);

  const renderLevel = (parentKey, depth) =>
    (childrenOf.get(parentKey) || []).map((f) => {
      const kids = childrenOf.get(f.id) || [];
      const disabled = isDisabled(f.id);
      const isOpenNode = expanded[f.id];
      const isSel = selected === f.id;
      return (
        <div key={f.id}>
          <div
            className={`flex items-center gap-1 rounded-xl pr-2 ${isSel ? 'bg-marigold-200 border-2 border-ink-900' : 'border-2 border-transparent hover:bg-paper-200'} ${disabled ? 'opacity-40' : ''}`}
            style={{ paddingLeft: 6 + depth * 16 }}
          >
            <button
              type="button"
              onClick={() => setExpanded((e) => ({ ...e, [f.id]: !e[f.id] }))}
              className={`p-1 rounded-md ${kids.length ? 'text-ink-600 hover:bg-white' : 'invisible'}`}
              aria-label={isOpenNode ? 'Tutup folder' : 'Buka folder'}
            >
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isOpenNode ? 'rotate-90' : ''}`} />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setSelected(f.id)}
              className="flex-1 flex items-center gap-2 py-2 text-left text-xs font-extrabold text-ink-900 disabled:cursor-not-allowed min-w-0"
            >
              {isOpenNode ? <FolderOpen className="w-4 h-4 text-marigold-600 shrink-0" /> : <Folder className="w-4 h-4 text-marigold-600 shrink-0" />}
              <span className="truncate">{f.name}</span>
              {target.currentFolderId === f.id && <span className="text-[10px] font-bold text-ink-500">(sekarang)</span>}
            </button>
            {isSel && <Check className="w-4 h-4 text-leaf-700 shrink-0" />}
          </div>
          {isOpenNode && renderLevel(f.id, depth + 1)}
        </div>
      );
    });

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-ink-900/60 backdrop-blur-sm p-3 animate-fadeIn" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-3xl bg-paper-50 border-2 border-ink-900 shadow-pop flex flex-col max-h-[80vh] sm-enter"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Pindahkan ke folder"
      >
        <div className="flex items-center justify-between gap-2 p-4 border-b-2 border-ink-900/10">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-extrabold text-ink-900">Pindahkan ke…</h3>
            <p className="text-[11px] text-ink-500 font-semibold truncate">{target.title}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-paper-200" aria-label="Tutup">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-0.5">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-extrabold text-ink-900 ${selected === null ? 'bg-marigold-200 border-2 border-ink-900' : 'border-2 border-transparent hover:bg-paper-200'}`}
          >
            <Home className="w-4 h-4 text-leaf-700" />
            <span className="flex-1">Semua (root)</span>
            {selected === null && <Check className="w-4 h-4 text-leaf-700" />}
          </button>
          {renderLevel('root', 0)}
          {folders.length === 0 && (
            <p className="text-[11px] text-ink-500 font-semibold px-3 py-4 text-center">Belum ada folder. Buat folder dulu di daftar riwayat.</p>
          )}
        </div>

        <div className="p-3 border-t-2 border-ink-900/10 flex gap-2">
          <button type="button" onClick={onClose} className="sm-press-soft flex-1 py-2 rounded-full bg-white text-xs font-extrabold text-ink-800">
            Batal
          </button>
          <button
            type="button"
            disabled={selected === (target.currentFolderId ?? null)}
            onClick={() => onConfirm(selected)}
            className="sm-press flex-1 py-2 rounded-full bg-leaf-700 hover:bg-leaf-600 text-white text-xs font-extrabold disabled:opacity-40"
          >
            Pindahkan
          </button>
        </div>
      </div>
    </div>
  );
}
