import { useEffect, useRef } from 'react';

// Simple accessible dialog: Esc closes, focus moves inside, background click closes.
export default function Modal({ title, onClose, children }) {
  const box = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    box.current?.querySelector('button, input, textarea, select')?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
