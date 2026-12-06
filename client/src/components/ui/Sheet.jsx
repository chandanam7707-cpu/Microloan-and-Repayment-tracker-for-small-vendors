import { useCallback, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useIsMobile } from '../../hooks/useMedia.js';

let locks = 0;
function lockScroll() {
  if (locks++ === 0) {
    const sw = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.classList.add('scroll-locked');
    if (sw > 0) document.body.style.paddingRight = sw + 'px';
  }
  return () => {
    if (--locks === 0) {
      document.documentElement.classList.remove('scroll-locked');
      document.body.style.paddingRight = '';
    }
  };
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet on mobile (drag the handle/header down to dismiss), centered modal on desktop.
 * variant="dialog" is always a small centered dialog (used by ConfirmDialog).
 */
export default function Sheet({ open, onClose, title, subtitle, children, footer, variant = 'sheet', size = 'md', initialFocus = true }) {
  const mobile = useIsMobile();
  const reduce = useReducedMotion();
  const controls = useDragControls();
  const panel = useRef(null);
  const titleId = useId();
  const sheetMode = mobile && variant === 'sheet';
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const unlock = lockScroll();
    const prev = document.activeElement;
    const t = setTimeout(() => {
      const el = panel.current;
      if (!el) return;
      const target = initialFocus ? el.querySelector('[data-autofocus]') || el.querySelector('.sheet-body :is(input,select,textarea,button,a[href])') : null;
      (target || el).focus({ preventScroll: true });
    }, 60);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current?.(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t); unlock();
      document.removeEventListener('keydown', onKey);
      if (prev && prev.focus) prev.focus({ preventScroll: true });
    };
  }, [open, initialFocus]);

  const endDrag = useCallback((_, info) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onCloseRef.current?.();
  }, []);

  const panelAnim = sheetMode
    ? { initial: { y: '100%' }, animate: { y: 0 }, exit: { y: '100%' }, transition: reduce ? { duration: 0.01 } : { type: 'spring', stiffness: 380, damping: 40, mass: 0.9 } }
    : { initial: { opacity: 0, y: 24, scale: 0.96 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.14 } }, transition: { type: 'spring', stiffness: 420, damping: 34 } };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`sheet-root ${sheetMode ? 'is-sheet' : 'is-modal'}`} key="sheet">
          <motion.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} aria-hidden="true" />
          <motion.div
            ref={panel} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} tabIndex={-1}
            className={`sheet sheet-${variant} sheet-${size}`}
            {...panelAnim}
            {...(sheetMode ? { drag: 'y', dragControls: controls, dragListener: false, dragConstraints: { top: 0, bottom: 0 }, dragElastic: { top: 0, bottom: 0.7 }, onDragEnd: endDrag } : {})}
          >
            <div className="sheet-head" onPointerDown={sheetMode ? (e) => controls.start(e) : undefined}>
              {sheetMode && <span className="sheet-grab" aria-hidden="true" />}
              <div className="sheet-titles">
                {title && <h2 id={titleId} className="sheet-title">{title}</h2>}
                {subtitle && <p className="sheet-sub">{subtitle}</p>}
              </div>
              <button type="button" className="icon-btn sheet-close" aria-label="Close" onClick={onClose} onPointerDown={(e) => e.stopPropagation()}><X size={20} /></button>
            </div>
            <div className="sheet-body">{children}</div>
            {footer && <div className="sheet-foot">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
