import { useEffect } from 'react';

/** Modal do design system: fundo var(--overlay), painel surface com borda, fade-in 0.18s. */
export default function Modal({ title, children, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-overlay flex items-center justify-center p-4 animate-fade-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-label={title}
        className="w-full max-w-md bg-surface border border-line rounded-xl p-5">
        <h2 className="text-ink font-semibold text-base mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({ title, message, confirmLabel = 'Apagar', onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-muted text-sm mb-5">{message}</p>
      <div className="flex justify-end gap-2">
        <button onClick={onClose}
          className="px-4 py-2 rounded-lg text-sm font-medium text-ink bg-surface-2 hover:bg-line">
          Cancelar
        </button>
        <button onClick={onConfirm} autoFocus
          className="px-4 py-2 rounded-lg text-sm font-medium text-danger bg-danger-soft border border-danger-line">
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
