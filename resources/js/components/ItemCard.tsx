import type { ReactNode } from 'react';

type ItemCardProps = {
  /** Always puts the actions below on a phone, so that every card of a list looks the same whatever its title. */
  stacked?: boolean;
  title: ReactNode;
  meta?: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
};

/** One entry of a list: title and details on the left, status or actions on the right. */
export default function ItemCard({ stacked = false, title, meta, badge, children }: ItemCardProps) {
  return (
    <article className={`flex justify-between gap-3 rounded-2xl border-2 border-solid border-cream-dark bg-cream p-3.5 ${stacked ? 'flex-col items-start min-[480px]:flex-row min-[480px]:items-center' : 'flex-wrap items-center'}`}>
      <div className="grid min-w-0 justify-items-start gap-1">
        <div className="font-black">{title}</div>
        {meta ? <div className="text-xs text-muted">{meta}</div> : null}
        {badge}
      </div>
      {children}
    </article>
  );
}
