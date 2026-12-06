import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';

const ToastContext = createContext({ success: () => {}, error: () => {}, info: () => {} });
const ICONS = { success: CheckCircle2, error: CircleAlert, info: Info };

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const id = useRef(0);

  const dismiss = useCallback((i) => setItems((xs) => xs.filter((x) => x.id !== i)), []);
  const push = useCallback((kind, message) => {
    const i = ++id.current;
    setItems((xs) => [...xs.slice(-2), { id: i, kind, message }]);
    setTimeout(() => dismiss(i), kind === 'error' ? 5000 : 3200);
  }, [dismiss]);

  const api = useMemo(() => ({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
    info: (m) => push('info', m),
  }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="region" aria-label="Notifications" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = ICONS[t.kind];
            return (
              <motion.div
                key={t.id} layout className={`toast toast-${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.16 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              >
                <Icon size={20} aria-hidden="true" className="toast-ic" />
                <span className="toast-msg">{t.message}</span>
                <button type="button" className="toast-x" aria-label="Dismiss notification" onClick={() => dismiss(t.id)}><X size={16} /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
