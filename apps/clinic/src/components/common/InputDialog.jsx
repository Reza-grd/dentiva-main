import React, { useEffect, useState } from 'react';
import { AlertTriangle, Info, KeyRound, X } from 'lucide-react';

const InputDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Masukkan Keterangan',
  message = '',
  placeholder = 'Tulis keterangan...',
  initialValue = '',
  confirmText = 'Simpan',
  cancelText = 'Batal',
  required = false,
  minLength = 0,
  type = 'info', // info | warning | danger
}) => {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue || '');
      setError('');
    }
  }, [isOpen, initialValue]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const config = {
    danger: {
      icon: <AlertTriangle size={24} />,
      iconClass: 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400',
      btnClass: 'bg-red-600 hover:bg-red-700 text-white',
    },
    warning: {
      icon: <KeyRound size={24} />,
      iconClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400',
      btnClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    },
    info: {
      icon: <Info size={24} />,
      iconClass: 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]',
      btnClass: 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-secondary)] text-white',
    },
  };

  const c = config[type] || config.info;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (required && !trimmed) {
      setError('Keterangan wajib diisi.');
      return;
    }
    if (minLength > 0 && trimmed.length < minLength) {
      setError(`Minimal ${minLength} karakter.`);
      return;
    }
    onConfirm(trimmed);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="input-dialog-title"
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <X size={16} />
        </button>

        <div className="flex items-start gap-3.5">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${c.iconClass}`}>
            {c.icon}
          </div>
          <div className="min-w-0 flex-1 pr-6">
            <h3 id="input-dialog-title" className="text-base font-semibold text-gray-900 dark:text-white">
              {title}
            </h3>
            {message && (
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                {message}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <textarea
              autoFocus
              rows={3}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError('');
              }}
              placeholder={placeholder}
              className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3.5 py-2.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20"
            />
            {error && (
              <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              {cancelText}
            </button>
            <button
              type="submit"
              className={`rounded-xl px-4 py-2 text-sm font-semibold shadow-sm transition-colors ${c.btnClass}`}
            >
              {confirmText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default InputDialog;
