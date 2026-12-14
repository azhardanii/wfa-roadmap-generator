import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  pointerWithin
} from '@dnd-kit/core';
import {
  X,
  Bookmark,
  ChevronRight,
  Trash2,
  Copy,
  Clock,
  Folder,
  FolderPlus,
  FolderInput,
  Home,
  MoreHorizontal,
  Map as MapIcon,
  Sparkles,
  ArrowUpLeft,
  Search,
  Pencil,
  GripVertical
} from 'lucide-react';
import { getFolderPath } from '../services/library';
import MoveToFolderModal from './MoveToFolderModal';

const SPRING_DELAY = 700;

function ProgressRing({ percentage, type }) {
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
          stroke={percentage === 100 ? '#22A06B' : type === 'vision' ? '#F472B6' : '#E9A21B'}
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

function RowMenu({ actions }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="relative" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="p-1.5 text-ink-500 hover:text-ink-900 hover:bg-paper-200 rounded-lg"
        aria-label="Opsi lainnya"
        aria-expanded={open}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-20 w-44 rounded-2xl bg-paper-50 border-2 border-ink-900 shadow-pop p-1 sm-enter">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => {
                setOpen(false);
                a.onClick();
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-extrabold ${a.danger ? 'text-coral-600 hover:bg-coral-100' : 'text-ink-900 hover:bg-paper-200'}`}
            >
              <a.icon className="w-3.5 h-3.5 shrink-0" />
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DropZone({ id, children, className = '', activeClass = '' }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? activeClass : ''}`}>
      {typeof children === 'function' ? children(isOver) : children}
    </div>
  );
}

function FolderRow({ folder, count, onOpen, menuActions, isDraggingSelf, renaming, onRenameSubmit }) {
  const drag = useDraggable({ id: `folder:${folder.id}` });
  const drop = useDroppable({ id: `drop-folder:${folder.id}` });
  const setRefs = (node) => {
    drag.setNodeRef(node);
    drop.setNodeRef(node);
  };
  return (
    <div
      ref={setRefs}
      className={`rounded-2xl border-2 px-3 py-2.5 flex items-center gap-2.5 transition-all select-none ${
        drop.isOver && !isDraggingSelf
          ? 'bg-marigold-200 border-ink-900 shadow-edge-sm scale-[1.02]'
          : 'bg-marigold-100/70 border-ink-900/20 hover:border-ink-900/50'
      } ${isDraggingSelf ? 'opacity-40' : ''}`}
    >
      <span {...drag.listeners} {...drag.attributes} className="touch-none cursor-grab text-ink-400 hover:text-ink-700 shrink-0" aria-label="Seret folder">
        <GripVertical className="w-4 h-4" />
      </span>
      <Folder className="w-5 h-5 text-marigold-600 fill-marigold-300 shrink-0" />
      {renaming ? (
        <input
          autoFocus
          defaultValue={folder.name}
          onBlur={(e) => onRenameSubmit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onRenameSubmit(e.currentTarget.value);
            if (e.key === 'Escape') onRenameSubmit(null);
          }}
          className="flex-1 min-w-0 text-xs font-extrabold px-2 py-1 rounded-lg border-2 border-ink-900 bg-white outline-none"
        />
      ) : (
        <button type="button" onClick={onOpen} onDoubleClick={menuActions[0].onClick} className="flex-1 min-w-0 text-left">
          <span className="block text-xs font-extrabold text-ink-900 truncate">{folder.name}</span>
          <span className="block text-[10px] font-semibold text-ink-500">{count} isi</span>
        </button>
      )}
      <RowMenu actions={menuActions} />
      <ChevronRight className="w-4 h-4 text-ink-400 shrink-0" />
    </div>
  );
}

function ItemRow({ item, isActive, onOpen, menuActions, isDraggingSelf, pathLabel }) {
  const drag = useDraggable({ id: `item:${item.id}` });
  const percentage = item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0;
  return (
    <div
      ref={drag.setNodeRef}
      className={`rounded-2xl border-2 p-3 transition-all select-none ${
        isActive ? 'bg-leaf-100/80 border-ink-900 shadow-edge-sm' : 'bg-white border-ink-900/20 hover:border-ink-900/50 shadow-edge-soft'
      } ${isDraggingSelf ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start gap-2">
        <span {...drag.listeners} {...drag.attributes} className="touch-none cursor-grab text-ink-400 hover:text-ink-700 shrink-0 pt-2.5" aria-label="Seret item">
          <GripVertical className="w-4 h-4" />
        </span>
        <ProgressRing percentage={percentage} type={item.type} />
        <button type="button" onClick={onOpen} disabled={item.isLegacyStub} className="flex-1 min-w-0 text-left disabled:cursor-not-allowed">
          <span className="flex items-center gap-1.5 mb-0.5">
            {item.type === 'vision' ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-coral-100 text-coral-600 text-[9px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-2.5 h-2.5" /> Vision
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-leaf-100 text-leaf-700 text-[9px] font-extrabold uppercase tracking-wider">
                <MapIcon className="w-2.5 h-2.5" /> Roadmap
              </span>
            )}
            {item.isLegacyStub && <span className="text-[9px] font-bold text-ink-400">data lama, tidak bisa dibuka</span>}
          </span>
          <span className="block font-display text-sm font-extrabold text-ink-900 leading-snug hover:text-leaf-700 line-clamp-2">{item.title}</span>
          {item.summary && <span className="block text-[11px] text-ink-600 line-clamp-1 mt-0.5">{item.summary}</span>}
          <span className="flex items-center gap-2 mt-1 text-[10px] font-semibold text-ink-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(item.updatedAt || Date.now()).toLocaleDateString('id-ID')}
            </span>
            {pathLabel && (
              <span className="inline-flex items-center gap-1 truncate">
                <Folder className="w-3 h-3" />
                {pathLabel}
              </span>
            )}
          </span>
        </button>
        <RowMenu actions={menuActions} />
      </div>
    </div>
  );
}

export default function LibraryDrawer({
  isOpen,
  onClose,
  items,
  folders,
  activeId,
  onOpenItem,
  onDuplicateItem,
  onDeleteItem,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveItem,
  onMoveFolder,
  openFolderRequest = null
}) {
  const [currentFolderId, setCurrentFolderId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [activeDrag, setActiveDrag] = useState(null);
  const [moveTarget, setMoveTarget] = useState(null);
  const [toast, setToast] = useState(null);
  const springTimer = useRef(null);
  const toastTimer = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } })
  );

  // Jump straight into a folder when asked (e.g. "Buka folder" after generating vision roadmaps).
  useEffect(() => {
    if (isOpen && openFolderRequest?.folderId) {
      setCurrentFolderId(openFolderRequest.folderId);
      setQuery('');
      setFilter('all');
    }
  }, [isOpen, openFolderRequest]);

  // If the current folder disappears (deleted), go back to root.
  useEffect(() => {
    if (currentFolderId && !folders.some((f) => f.id === currentFolderId)) setCurrentFolderId(null);
  }, [folders, currentFolderId]);

  useEffect(() => () => {
    clearTimeout(springTimer.current);
    clearTimeout(toastTimer.current);
  }, []);

  const path = useMemo(() => getFolderPath(folders, currentFolderId), [folders, currentFolderId]);
  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const countIn = (folderId) =>
    folders.filter((f) => f.parentId === folderId).length + items.filter((i) => i.folderId === folderId).length;

  const q = query.trim().toLowerCase();
  const matchesFilter = (i) => filter === 'all' || i.type === filter;
  const visibleFolders = q ? [] : folders.filter((f) => (f.parentId || null) === currentFolderId);
  const visibleItems = items.filter((i) =>
    q ? matchesFilter(i) && `${i.title} ${i.summary}`.toLowerCase().includes(q) : matchesFilter(i) && (i.folderId || null) === currentFolderId
  );

  const folderName = (id) => (id ? folderById.get(id)?.name || 'folder' : 'Semua');

  const showToast = (message, undo) => {
    clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  const performMove = async (kind, id, destId) => {
    try {
      if (kind === 'item') {
        const item = items.find((i) => i.id === id);
        if (!item || (item.folderId || null) === (destId || null)) return;
        const prev = item.folderId || null;
        await onMoveItem(id, destId || null);
        showToast(`"${item.title}" dipindah ke ${folderName(destId)}`, () => onMoveItem(id, prev));
      } else {
        const folder = folderById.get(id);
        if (!folder || (folder.parentId || null) === (destId || null) || id === destId) return;
        const prev = folder.parentId || null;
        await onMoveFolder(id, destId || null);
        showToast(`Folder "${folder.name}" dipindah ke ${folderName(destId)}`, () => onMoveFolder(id, prev));
      }
    } catch (err) {
      showToast(err.message || 'Gagal memindahkan.');
    }
  };

  const parseDropTarget = (overId) => {
    if (!overId) return undefined;
    if (overId === 'drop-root') return null;
    if (overId === 'drop-up') return path.length > 1 ? path[path.length - 2].id : null;
    if (overId.startsWith('drop-crumb:')) return overId.slice('drop-crumb:'.length);
    if (overId.startsWith('drop-folder:')) return overId.slice('drop-folder:'.length);
    return undefined;
  };

  const handleDragStart = ({ active }) => {
    const [kind, ...rest] = String(active.id).split(':');
    const id = rest.join(':');
    const data = kind === 'item' ? items.find((i) => i.id === id) : folderById.get(id);
    setActiveDrag({ kind, id, title: data?.title || data?.name || '' });
  };

  const handleDragOver = ({ over }) => {
    clearTimeout(springTimer.current);
    const overId = over?.id ? String(over.id) : '';
    if (overId.startsWith('drop-folder:')) {
      const fid = overId.slice('drop-folder:'.length);
      if (activeDrag?.kind === 'folder' && activeDrag.id === fid) return;
      // Spring-loaded folder: hovering opens it so the user can dive deeper in one drag.
      springTimer.current = setTimeout(() => setCurrentFolderId(fid), SPRING_DELAY);
    }
  };

  const handleDragEnd = ({ active, over }) => {
    clearTimeout(springTimer.current);
    setActiveDrag(null);
    const dest = parseDropTarget(over?.id ? String(over.id) : '');
    if (dest === undefined) return;
    const [kind, ...rest] = String(active.id).split(':');
    performMove(kind, rest.join(':'), dest);
  };

  const handleDragCancel = () => {
    clearTimeout(springTimer.current);
    setActiveDrag(null);
  };

  if (!isOpen) return null;

  const crumbs = [{ id: null, name: 'Semua' }, ...path];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-4 sm:pl-10">
        <div className="w-[calc(100vw-1rem)] sm:w-screen relative max-w-md bg-paper-50 shadow-pop flex flex-col border-l-2 border-ink-900 sm-live-slide-in">
          {/* Header */}
          <div className="p-5 border-b-2 border-ink-900/15 flex items-center justify-between bg-pine-950 text-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-marigold-300 border-2 border-ink-900 text-ink-900 flex items-center justify-center shrink-0 shadow-edge-sm">
                <Bookmark className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-extrabold text-white">Riwayat & Folder</h2>
                <p className="text-xs text-leaf-200 font-medium">
                  {items.length} rencana · {folders.length} folder
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white shrink-0" aria-label="Tutup riwayat">
              <X className="w-4 h-4" />
            </button>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            {/* Toolbar */}
            <div className="px-4 pt-3 pb-2 space-y-2.5 border-b-2 border-ink-900/10 bg-paper-50">
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-2 border-ink-900/15 focus-within:border-ink-900">
                  <Search className="w-3.5 h-3.5 text-ink-400 shrink-0" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari judul di semua folder..."
                    className="flex-1 min-w-0 bg-transparent text-xs font-semibold outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="sm-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs font-extrabold whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Folder
                </button>
              </div>

              <div className="flex gap-1.5">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'roadmap', label: 'Roadmap' },
                  { id: 'vision', label: 'Vision Board' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border-2 ${
                      filter === f.id ? 'bg-ink-900 text-white border-ink-900' : 'bg-white text-ink-700 border-ink-900/15 hover:border-ink-900/50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Breadcrumb: every segment is a drop target (drag here to move up any number of levels) */}
              {!q && (
                <nav className="flex items-center flex-wrap gap-0.5 text-[11px] font-extrabold" aria-label="Lokasi folder">
                  {crumbs.map((c, idx) => (
                    <React.Fragment key={c.id || 'root'}>
                      {idx > 0 && <ChevronRight className="w-3 h-3 text-ink-400" />}
                      <DropZone
                        id={c.id ? `drop-crumb:${c.id}` : 'drop-root'}
                        className="rounded-lg transition-all"
                        activeClass="bg-marigold-300 ring-2 ring-ink-900 scale-110"
                      >
                        <button
                          type="button"
                          onClick={() => setCurrentFolderId(c.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg ${
                            idx === crumbs.length - 1 ? 'text-ink-900 bg-paper-200' : 'text-ink-500 hover:text-ink-900 hover:bg-paper-200'
                          } ${activeDrag ? 'border-2 border-dashed border-ink-900/30' : ''}`}
                        >
                          {!c.id && <Home className="w-3 h-3" />}
                          <span className="max-w-[110px] truncate">{c.name}</span>
                        </button>
                      </DropZone>
                    </React.Fragment>
                  ))}
                </nav>
              )}
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 paper-sheet-grid">
              {creating && (
                <div className="rounded-2xl border-2 border-ink-900 bg-white px-3 py-2 flex items-center gap-2 sm-enter">
                  <Folder className="w-5 h-5 text-marigold-600 shrink-0" />
                  <input
                    autoFocus
                    placeholder="Nama folder lalu Enter"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                        await onCreateFolder(e.currentTarget.value.trim(), currentFolderId);
                        setCreating(false);
                      }
                      if (e.key === 'Escape') setCreating(false);
                    }}
                    onBlur={async (e) => {
                      if (e.target.value.trim()) await onCreateFolder(e.target.value.trim(), currentFolderId);
                      setCreating(false);
                    }}
                    className="flex-1 min-w-0 text-xs font-extrabold outline-none"
                  />
                </div>
              )}

              {!q && currentFolderId && (
                <DropZone id="drop-up" className="rounded-2xl transition-all" activeClass="bg-marigold-200 ring-2 ring-ink-900">
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId(path.length > 1 ? path[path.length - 2].id : null)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-2xl border-2 border-dashed text-xs font-extrabold text-ink-600 hover:text-ink-900 ${
                      activeDrag ? 'border-ink-900/60 bg-white' : 'border-ink-900/20'
                    }`}
                  >
                    <ArrowUpLeft className="w-4 h-4" />
                    Keluar ke {path.length > 1 ? path[path.length - 2].name : 'Semua'}
                    {activeDrag && <span className="ml-auto text-[10px] text-ink-500">lepas di sini</span>}
                  </button>
                </DropZone>
              )}

              {visibleFolders.map((f) => (
                <FolderRow
                  key={f.id}
                  folder={f}
                  count={countIn(f.id)}
                  isDraggingSelf={activeDrag?.kind === 'folder' && activeDrag.id === f.id}
                  onOpen={() => setCurrentFolderId(f.id)}
                  renaming={renamingId === f.id}
                  onRenameSubmit={async (name) => {
                    setRenamingId(null);
                    if (name && name.trim() && name.trim() !== f.name) await onRenameFolder(f, name.trim());
                  }}
                  menuActions={[
                    { label: 'Ganti nama', icon: Pencil, onClick: () => setRenamingId(f.id) },
                    { label: 'Pindahkan ke…', icon: FolderInput, onClick: () => setMoveTarget({ kind: 'folder', id: f.id, title: f.name, currentFolderId: f.parentId || null }) },
                    { label: 'Hapus folder', icon: Trash2, danger: true, onClick: () => onDeleteFolder(f) }
                  ]}
                />
              ))}

              {visibleItems.map((item) => {
                const pathLabel = q && item.folderId ? getFolderPath(folders, item.folderId).map((p) => p.name).join(' / ') : '';
                return (
                  <ItemRow
                    key={item.id}
                    item={item}
                    pathLabel={pathLabel}
                    isActive={item.id === activeId}
                    isDraggingSelf={activeDrag?.kind === 'item' && activeDrag.id === item.id}
                    onOpen={() => {
                      onOpenItem(item.id);
                      onClose();
                    }}
                    menuActions={[
                      { label: 'Pindahkan ke…', icon: FolderInput, onClick: () => setMoveTarget({ kind: 'item', id: item.id, title: item.title, currentFolderId: item.folderId || null }) },
                      { label: 'Duplikat', icon: Copy, onClick: () => onDuplicateItem(item.id) },
                      { label: 'Hapus', icon: Trash2, danger: true, onClick: () => onDeleteItem(item.id, item.title) }
                    ]}
                  />
                );
              })}

              {visibleFolders.length === 0 && visibleItems.length === 0 && !creating && (
                <div className="text-center py-12 text-ink-500 text-xs font-semibold">
                  {q ? 'Tidak ada yang cocok dengan pencarian.' : currentFolderId ? 'Folder ini masih kosong. Seret rencana ke sini.' : 'Belum ada rencana tersimpan.'}
                </div>
              )}

              {!q && (visibleFolders.length > 0 || folders.length > 0) && (
                <p className="text-[10px] text-ink-400 font-semibold text-center pt-2">
                  Seret lewat ikon ⋮⋮. Tahan di atas folder untuk membukanya, lepas di breadcrumb untuk naik level.
                </p>
              )}
            </div>

            <DragOverlay dropAnimation={null}>
              {activeDrag && (
                <div className="rounded-2xl border-2 border-ink-900 bg-white shadow-pop px-3 py-2 flex items-center gap-2 max-w-[280px] rotate-2">
                  {activeDrag.kind === 'folder' ? <Folder className="w-4 h-4 text-marigold-600" /> : <MapIcon className="w-4 h-4 text-leaf-700" />}
                  <span className="text-xs font-extrabold text-ink-900 truncate">{activeDrag.title}</span>
                </div>
              )}
            </DragOverlay>
          </DndContext>

          {toast && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-ink-900 text-white px-4 py-2.5 flex items-center gap-3 shadow-pop sm-enter z-30">
              <span className="text-xs font-semibold flex-1">{toast.message}</span>
              {toast.undo && (
                <button
                  type="button"
                  onClick={async () => {
                    const undo = toast.undo;
                    setToast(null);
                    await undo();
                  }}
                  className="text-xs font-extrabold text-marigold-300 hover:text-marigold-200"
                >
                  Urungkan
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <MoveToFolderModal
        isOpen={Boolean(moveTarget)}
        folders={folders}
        target={moveTarget}
        onClose={() => setMoveTarget(null)}
        onConfirm={async (dest) => {
          const t = moveTarget;
          setMoveTarget(null);
          await performMove(t.kind, t.id, dest);
        }}
      />
    </div>
  );
}
