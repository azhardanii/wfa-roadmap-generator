import React from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';

export default function DeleteConfirmModal({
  isOpen,
  title = 'Konfirmasi Hapus',
  message = 'Tindakan ini tidak dapat dibatalkan.',
  confirmText = 'Hapus',
  cancelText = 'Batal',
  onConfirm,
  onClose,
  secondaryText,
  onSecondary
}) {
  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div className="bg-paper-50 rounded-3xl w-full max-w-sm overflow-hidden shadow-pop border-2 border-ink-900">
        <div className="p-6 text-center paper-sheet-grid">
          <div className="w-12 h-12 rounded-2xl bg-coral-100 text-coral-600 flex items-center justify-center mx-auto mb-4 border-2 border-ink-900 shadow-edge-sm sm-live-icon-shake">
            <Trash2 className="w-6 h-6" />
          </div>

          <h3 className="font-display text-base font-extrabold text-ink-900 mb-2">
            {title}
          </h3>
          <p className="text-xs font-medium text-ink-600 leading-relaxed mb-6">
            {message}
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="sm-press-soft py-2.5 px-4 rounded-full bg-white text-ink-800 text-xs font-extrabold"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className="sm-press sm-live-fade py-2.5 px-4 rounded-full bg-coral-600 hover:bg-coral-500 text-white text-xs font-extrabold"
            >
              {confirmText}
            </button>
          </div>
          {secondaryText && onSecondary && (
            <button
              type="button"
              onClick={() => {
                onSecondary();
                onClose();
              }}
              className="mt-2.5 w-full py-2.5 px-4 rounded-full text-xs font-extrabold text-ink-800 hover:bg-paper-200"
            >
              {secondaryText}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
