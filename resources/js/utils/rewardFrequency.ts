import type { IntlShape } from 'react-intl';
import type { Reward, RewardFrequency } from '../type';

export const rewardFrequencies: RewardFrequency[] = ['none', 'daily', 'twice_weekly', 'weekly', 'monthly'];

export function rewardFrequencyLabel(intl: IntlShape, frequency: RewardFrequency): string {
    switch (frequency) {
        case 'daily':
            return intl.formatMessage({ id: 'reward.frequency.daily', defaultMessage: 'Once a day' });
        case 'twice_weekly':
            return intl.formatMessage({ id: 'reward.frequency.twiceWeekly', defaultMessage: 'Twice a week' });
        case 'weekly':
            return intl.formatMessage({ id: 'reward.frequency.weekly', defaultMessage: 'Once a week' });
        case 'monthly':
            return intl.formatMessage({ id: 'reward.frequency.monthly', defaultMessage: 'Once a month' });
        default:
            return intl.formatMessage({ id: 'reward.frequency.none', defaultMessage: 'No limit' });
    }
}

/** The first day of the next period, as a plain date that must not shift with the browser's time zone. */
export function nextPeriodLabel(intl: IntlShape, reward: Reward): string {
    return intl.formatDate(`${reward.nextPeriodOn}T00:00:00Z`, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}
