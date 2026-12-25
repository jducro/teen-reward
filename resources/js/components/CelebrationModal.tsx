import { useEffect, type ReactNode } from 'react';
import { motion, type TargetAndTransition } from 'framer-motion';

type CelebrationModalProps = {
  enterFrom: TargetAndTransition;
  onDismiss?: () => void;
  children: ReactNode;
};

/** Card popping over a dimmed screen after a success, closed from the backdrop or with Escape. Render it inside AnimatePresence. */
export default function CelebrationModal({ enterFrom, onDismiss, children }: CelebrationModalProps) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss?.();
      }
    };

    window.addEventListener('keydown', closeOnEscape);

    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onDismiss]);

  return (
    <motion.div
      className="fixed inset-0 z-200 flex items-center justify-center bg-black/50 backdrop-blur-xs"
      data-testid="celebration"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onDismiss}
    >
      <motion.div
        role="status"
        className="w-[90%] max-w-85 rounded-4xl bg-white p-10 text-center text-ink shadow-2xl"
        initial={enterFrom}
        animate={{ scale: 1, rotate: 0, y: 0 }}
        exit={{ scale: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 20 }}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
