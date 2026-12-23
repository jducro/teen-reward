import type { ReactNode } from 'react';

/** Centred title of a screen, with an optional line under it. */
export default function ScreenHeading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="text-center">
      <h2 className="text-[28px] font-black text-ink">{title}</h2>
      {children ? <p className="mt-1.5 text-sm font-bold text-muted">{children}</p> : null}
    </header>
  );
}
