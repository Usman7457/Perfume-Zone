import { useEffect } from 'react';

/**
 * Mobile-friendly luxury confirmation popup dialog
 * Replaces native browser window.confirm / alert dialogs
 */
export default function ConfirmModal({
  isOpen,
  title = 'Confirm Deletion',
  itemName = '',
  message = 'Are you sure you want to delete',
  subtext = 'This action will take effect immediately.',
  confirmText = 'Delete',
  cancelText = 'Cancel',
  isDanger = true,
  onConfirm,
  onCancel
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="pz-modal-overlay" onClick={onCancel}>
      <div
        className="pz-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pz-modal-title"
      >
        {/* Glowing Status Icon */}
        <div className={`pz-modal-icon-wrap ${isDanger ? 'danger' : 'warning'}`}>
          {isDanger ? (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <line x1="10" y1="11" x2="10" y2="17" />
              <line x1="14" y1="11" x2="14" y2="17" />
            </svg>
          ) : (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          )}
        </div>

        {/* Modal Title */}
        <h3 id="pz-modal-title" className="pz-modal-title">
          {title}
        </h3>

        {/* Modal Message */}
        <p className="pz-modal-message">
          {message}{' '}
          {itemName ? (
            <strong className="pz-modal-highlight">“{itemName}”</strong>
          ) : null}
          {message.endsWith('?') ? '' : '?'}
        </p>

        {subtext && <p className="pz-modal-subtext">{subtext}</p>}

        {/* Modal Action Buttons */}
        <div className="pz-modal-actions">
          <button
            type="button"
            className="btn ghost pz-modal-btn cancel"
            onClick={onCancel}
          >
            {cancelText}
          </button>
          <button
            type="button"
            className={`btn pz-modal-btn ${isDanger ? 'danger-btn' : 'primary-btn'}`}
            onClick={onConfirm}
            autoFocus
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
