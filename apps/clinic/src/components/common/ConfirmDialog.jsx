import React from 'react';
import { AlertTriangle, Info, Trash2, X } from 'lucide-react';

const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Konfirmasi',
  message = 'Apakah Anda yakin?',
  confirmText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  type = 'warning', // warning | danger | info
}) => {
  if (!isOpen) return null;

  const config = {
    danger: {
      icon: <Trash2 size={28} />,
      iconBg: '#fef2f2',
      iconColor: '#EF4444',
      ring: 'rgba(239,68,68,0.15)',
      btnBg: '#EF4444',
      btnHover: '#dc2626',
      btnRing: 'rgba(239,68,68,0.25)',
    },
    warning: {
      icon: <AlertTriangle size={28} />,
      iconBg: '#fffbeb',
      iconColor: '#F59E0B',
      ring: 'rgba(245,158,11,0.15)',
      btnBg: '#F59E0B',
      btnHover: '#d97706',
      btnRing: 'rgba(245,158,11,0.25)',
    },
    info: {
      icon: <Info size={28} />,
      iconBg: '#eff6ff',
      iconColor: '#0F4C81',
      ring: 'rgba(15,76,129,0.12)',
      btnBg: '#0F4C81',
      btnHover: '#0a3460',
      btnRing: 'rgba(15,76,129,0.25)',
    },
  };

  const c = config[type] || config.warning;

  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,30,50,0.55)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9998,
        animation: 'fadeIn 0.2s ease both',
        padding: '1.143rem',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'white',
          borderRadius: '1.429rem',
          padding: '2.571rem 2.286rem 2rem',
          maxWidth: '30rem',
          width: '100%',
          boxShadow: '0 24px 64px rgba(15,30,50,0.22), 0 8px 24px rgba(15,30,50,0.1)',
          animation: 'scaleIn 0.25s cubic-bezier(0.16,1,0.3,1) both',
          position: 'relative',
        }}
      >
        {/* Close X */}
        <button
          onClick={onClose}
          aria-label="Tutup dialog"
          style={{
            position: 'absolute',
            top: '1.143rem',
            right: '1.143rem',
            background: '#f1f5f9',
            border: 'none',
            borderRadius: '0.571rem',
            padding: '0.429rem',
            cursor: 'pointer',
            color: '#94a3b8',
            display: 'flex',
            transition: 'background 0.15s, color 0.15s',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = '#e2e8f0';
            e.currentTarget.style.color = '#64748b';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = '#f1f5f9';
            e.currentTarget.style.color = '#94a3b8';
          }}
        >
          <X size={16} />
        </button>

        {/* Icon */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.429rem' }}>
          <div
            style={{
              width: '5.143rem',
              height: '5.143rem',
              borderRadius: '50%',
              background: c.iconBg,
              boxShadow: `0 0 0 10px ${c.ring}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: c.iconColor,
            }}
          >
            {c.icon}
          </div>
        </div>

        {/* Title */}
        <h3
          style={{
            textAlign: 'center',
            fontSize: '1.429rem',
            fontWeight: 700,
            color: '#0f172a',
            marginBottom: '0.714rem',
          }}
        >
          {title}
        </h3>

        {/* Message */}
        <p
          style={{
            textAlign: 'center',
            color: '#64748b',
            fontSize: '1rem',
            lineHeight: 1.65,
            marginBottom: '2rem',
          }}
        >
          {message}
        </p>

        {/* Buttons */}
        <div style={{ display: 'flex', gap: '0.857rem' }}>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              padding: '0.857rem 0',
              border: '2px solid #e2e8f0',
              borderRadius: '0.857rem',
              background: 'white',
              color: '#475569',
              fontSize: '1rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = '#f8fafc';
              e.currentTarget.style.borderColor = '#94a3b8';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'white';
              e.currentTarget.style.borderColor = '#e2e8f0';
            }}
          >
            {cancelText}
          </button>

          <button
            onClick={handleConfirm}
            style={{
              flex: 1,
              padding: '0.857rem 0',
              border: 'none',
              borderRadius: '0.857rem',
              background: c.btnBg,
              color: 'white',
              fontSize: '1rem',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: `0 4px 12px ${c.btnRing}`,
              transition: 'all 0.2s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = c.btnHover;
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = c.btnBg;
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
