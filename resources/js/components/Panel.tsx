import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

type PanelProps = {
  title?: ReactNode;
  label?: string;
  busy?: boolean;
  children: ReactNode;
};

/** White rounded section, with an optional heading. */
export default function Panel({ title, label, busy, children }: PanelProps) {
  return (
    <motion.section
      className="grid grid-cols-1 gap-3 rounded-panel bg-white p-4.5 text-ink shadow-panel"
      aria-label={label}
      aria-busy={busy}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {title ? <h2 className="text-xl font-black">{title}</h2> : null}
      {children}
    </motion.section>
  );
}
