import { motion } from 'framer-motion'
import { useIntl } from 'react-intl'
import type { AppPage } from '../type'

export type Tab = { id: AppPage, emoji: string, labelId: string, defaultLabel: string }

const defaultTabs: Tab[] = [
  { id: 'home', emoji: '🏠', labelId: 'nav.home', defaultLabel: 'Home' },
  { id: 'tasks', emoji: '🧹', labelId: 'nav.tasks', defaultLabel: 'Tasks' },
  { id: 'shop', emoji: '🛍', labelId: 'nav.shop', defaultLabel: 'Shop' },
  { id: 'activity', emoji: '📋', labelId: 'nav.activity', defaultLabel: 'Activity' },
  { id: 'devices', emoji: '📱', labelId: 'nav.devices', defaultLabel: 'Devices' },
  { id: 'settings', emoji: '⚙️', labelId: 'nav.settings', defaultLabel: 'Account' },
];

const parentTabs: Tab[] = [
  { id: 'home', emoji: '🏠', labelId: 'nav.home', defaultLabel: 'Home' },
  { id: 'approvals', emoji: '✅', labelId: 'nav.approvals', defaultLabel: 'To review' },
  { id: 'tasks', emoji: '🧹', labelId: 'nav.tasks', defaultLabel: 'Tasks' },
  { id: 'shop', emoji: '🛍', labelId: 'nav.shop', defaultLabel: 'Shop' },
  { id: 'activity', emoji: '📋', labelId: 'nav.activity', defaultLabel: 'Activity' },
  { id: 'teens', emoji: '🧑‍🎓', labelId: 'nav.teens', defaultLabel: 'Teens' },
  { id: 'settings', emoji: '⚙️', labelId: 'nav.settings', defaultLabel: 'Account' },
];

export default function Navbar({
  setPage,
  activePage,
  isParent,
  pendingActionCount,
}: {
  setPage: (page: Tab['id']) => void;
  activePage: AppPage;
  isParent: boolean;
  pendingActionCount: number;
}) {
  const intl = useIntl();
  const tabs = isParent ? parentTabs : defaultTabs;

  return (
    <nav className="fixed bottom-0 left-1/2 z-100 flex w-full max-w-120 -translate-x-1/2 justify-around border-0 border-t-[3px] border-solid border-sun bg-white py-3 shadow-[0_-4px_20px_rgb(0_0_0/0.1)] max-[480px]:max-w-full min-[900px]:max-w-275 min-[900px]:justify-center min-[900px]:gap-4 min-[900px]:px-4 min-[900px]:py-2.5">
      {tabs.map((tab) => (
        <motion.button
          key={tab.id}
          onClick={() => setPage(tab.id)}
          type="button"
          className={`relative cursor-pointer rounded-2xl border-none px-4 py-2 text-[28px] hover:bg-sun max-[480px]:px-[clamp(4px,2vw,16px)] max-[480px]:text-[clamp(22px,7vw,28px)] ${activePage === tab.id ? 'bg-sun' : 'bg-transparent'}`}
          aria-current={activePage === tab.id ? 'page' : undefined}
          title={intl.formatMessage({ id: tab.labelId, defaultMessage: tab.defaultLabel })}
          aria-label={tab.id === 'approvals' && pendingActionCount > 0
            ? intl.formatMessage(
              { id: 'nav.pendingApprovals', defaultMessage: '{label}, {count} items to review' },
              { label: intl.formatMessage({ id: tab.labelId, defaultMessage: tab.defaultLabel }), count: pendingActionCount },
            )
            : intl.formatMessage({ id: tab.labelId, defaultMessage: tab.defaultLabel })}
          animate={{ scale: activePage === tab.id ? 1.2 : 1 }}
          whileTap={{ scale: 0.9 }}
          whileHover={{ scale: 1.2 }}
        >
          {tab.emoji}
          {tab.id === 'approvals' && pendingActionCount > 0 && (
            <span className="absolute top-0 right-[3px] h-5 min-w-5 rounded-full border-2 border-solid border-white bg-brand px-[5px] text-center text-[11px] leading-4 font-black text-white" aria-hidden="true">{pendingActionCount > 99 ? '99+' : pendingActionCount}</span>
          )}
        </motion.button>
      ))}
    </nav>
  )
}
