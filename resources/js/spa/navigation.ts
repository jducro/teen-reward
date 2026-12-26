import type { AppPage } from '../type'

export type Tab = { id: AppPage, emoji: string, labelId: string, defaultLabel: string }

const teenTabs: Tab[] = [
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

export function tabsFor(isParent: boolean): Tab[] {
  return isParent ? parentTabs : teenTabs
}

export function isPageAvailable(page: AppPage, isParent: boolean): boolean {
  return tabsFor(isParent).some((tab) => tab.id === page)
}
