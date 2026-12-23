import type { ReactNode } from 'react';

type ItemCardProps = {
  title: ReactNode;
  meta?: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
};

/** One entry of a list: title and details on the left, status or actions on the right. */
export default function ItemCard({ title, meta, badge, children }: ItemCardProps) {
  return (
    <article className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-solid border-cream-dark bg-cream p-3.5">
      <div className="grid min-w-0 justify-items-start gap-1">
        <div className="font-black">{title}</div>
        {meta ? <div className="text-xs text-muted">{meta}</div> : null}
        {badge}
      </div>
      {children}
    </article>
  );
}
