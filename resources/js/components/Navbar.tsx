import { motion } from 'framer-motion'
import { useIntl } from 'react-intl'
import { tabsFor } from '../spa/navigation'
import type { AppPage } from '../type'

export default function Navbar({
  setPage,
  activePage,
  isParent,
  pendingActionCount,
}: {
  setPage: (page: AppPage) => void;
  activePage: AppPage;
  isParent: boolean;
  pendingActionCount: number;
}) {
  const intl = useIntl();

  return (
    <nav className="fixed bottom-0 left-1/2 z-100 flex w-full max-w-120 -translate-x-1/2 justify-around border-0 border-t-[3px] border-solid border-sun bg-white px-1 py-2 shadow-[0_-4px_20px_rgb(0_0_0/0.1)] max-[480px]:max-w-full min-[900px]:max-w-275 min-[900px]:justify-center min-[900px]:gap-4 min-[900px]:px-4">
      {tabsFor(isParent).map((tab) => {
        const label = intl.formatMessage({ id: tab.labelId, defaultMessage: tab.defaultLabel });
        const badgeCount = tab.id === 'approvals' ? pendingActionCount : 0;

        return (
          <motion.button
            key={tab.id}
            onClick={() => setPage(tab.id)}
            type="button"
            className={`relative flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1 rounded-2xl border-none px-0.5 py-1.5 font-sans text-ink hover:bg-sun min-[900px]:max-w-24 ${activePage === tab.id ? 'bg-sun' : 'bg-transparent'}`}
            aria-current={activePage === tab.id ? 'page' : undefined}
            aria-label={badgeCount > 0
              ? intl.formatMessage(
                { id: 'nav.pendingApprovals', defaultMessage: '{label}, {count} items to review' },
                { label, count: badgeCount },
              )
              : undefined}
            whileTap={{ scale: 0.9 }}
          >
            <span className="text-2xl leading-none" aria-hidden="true">{tab.emoji}</span>
            <span className="text-[11px] leading-tight font-bold whitespace-nowrap max-[360px]:text-[10px] min-[900px]:text-xs">{label}</span>
            {badgeCount > 0 && (
              <span className="absolute -top-0.5 left-1/2 ml-1.5 h-5 min-w-5 rounded-full border-2 border-solid border-white bg-brand px-[5px] text-center text-[11px] leading-4 font-black text-white" aria-hidden="true">{badgeCount > 99 ? '99+' : badgeCount}</span>
            )}
          </motion.button>
        );
      })}
    </nav>
  )
}
