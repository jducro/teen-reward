import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

type DialogProps = {
  title: ReactNode;
  children: ReactNode;
  onClose: () => void;
};

/** Modal window over the current screen; the browser handles focus and the Escape key. */
export default function Dialog({ title, children, onClose }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;

    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto max-h-[90dvh] w-[90%] max-w-100 overflow-y-auto rounded-panel border-none bg-white p-6 text-ink shadow-panel backdrop:bg-black/50"
      onClose={onClose}
    >
      <h3 id={titleId} className="mb-3 text-lg font-extrabold">{title}</h3>
      {children}
    </dialog>
  );
}
