import { useState } from 'react';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import Button from '../components/Button';
import { SelectField } from '../components/Field';
import ItemCard from '../components/ItemCard';
import Panel from '../components/Panel';
import StatusBadge from '../components/StatusBadge';
import { usePaginatedHistory } from '../hooks/usePaginatedHistory';
import type { ActivityProps, Claim, Redemption } from '../type';
import { intlFormat } from 'date-fns';

type HistoryPanelProps = {
  title: string;
  emptyLabel: string;
  history: { items: unknown[]; loading: boolean; error: string; hasMore: boolean; loadMore: () => Promise<void> };
  children: ReactNode;
};

function HistoryPanel({ title, emptyLabel, history, children }: HistoryPanelProps) {
  const intl = useIntl();
  const { items, loading, error, hasMore, loadMore } = history;

  return (
    <Panel title={title} label={title} busy={loading}>
      {children}
      {items.length === 0 && loading ? (
        <p className="text-sm text-muted">{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading' })}…</p>
      ) : null}
      {items.length === 0 && !loading && !error ? <p className="text-sm text-muted">{emptyLabel}</p> : null}
      {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
      {error || hasMore ? (
        <Button variant="secondary" className="justify-self-center" disabled={loading} onClick={() => void loadMore()}>
          {loading
            ? '…'
            : error
              ? intl.formatMessage({ id: 'common.action.retry', defaultMessage: 'Try again' })
              : intl.formatMessage({ id: 'common.action.loadMore', defaultMessage: 'Show more' })}
        </Button>
      ) : null}
    </Panel>
  );
}

export default function Activity({ teens, isParent }: ActivityProps) {
  const intl = useIntl();
  const [teenId, setTeenId] = useState<number | null>(null);
  const claims = usePaginatedHistory<Claim>('/api/claims', teenId);
  const redemptions = usePaginatedHistory<Redemption>('/api/redemptions', teenId);
  const dateFormat = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } as const;

  return (
    <div className="grid grid-cols-1 gap-4">
      {isParent && teens.length > 1 ? (
        <Panel>
          <SelectField
            id="activity-teen-select"
            label={intl.formatMessage({ id: 'activity.filter.label', defaultMessage: 'Show activity of' })}
            value={teenId ?? ''}
            onChange={(event) => setTeenId(event.target.value ? Number(event.target.value) : null)}
          >
            <option value="">{intl.formatMessage({ id: 'activity.filter.all', defaultMessage: 'All teens' })}</option>
            {teens.map((teen) => (
              <option key={teen.id} value={teen.id}>{teen.name}</option>
            ))}
          </SelectField>
        </Panel>
      ) : null}

      <HistoryPanel
        title={intl.formatMessage({ id: 'claims.history.title', defaultMessage: 'Claim history' })}
        emptyLabel={intl.formatMessage({ id: 'claims.empty', defaultMessage: 'No chore claims yet.' })}
        history={claims}
      >
        {claims.items.map((claim) => (
          <ItemCard
            key={claim.id}
            title={claim.chore?.title ?? intl.formatMessage({ id: 'common.fallback.mission', defaultMessage: 'Mission' })}
            meta={<>
              {isParent && claim.user?.name ? `${claim.user.name} • ` : ''}
              {claim.createdAt ? intlFormat(claim.createdAt, dateFormat) : ''}
            </>}
            badge={claim.rejectionReason ? (
              <p className="text-xs wrap-anywhere">
                {intl.formatMessage({ id: 'claims.rejectionReason', defaultMessage: 'Reason: {reason}' }, { reason: claim.rejectionReason })}
              </p>
            ) : null}
          >
            <StatusBadge status={claim.status}>
              {intl.formatMessage({ id: `claim.status.${claim.status}`, defaultMessage: claim.status })}
            </StatusBadge>
          </ItemCard>
        ))}
      </HistoryPanel>

      <HistoryPanel
        title={intl.formatMessage({ id: 'redemptions.history.title', defaultMessage: 'Voucher history' })}
        emptyLabel={intl.formatMessage({ id: 'redemptions.empty', defaultMessage: 'No rewards redeemed yet.' })}
        history={redemptions}
      >
        {redemptions.items.map((redemption) => (
          <ItemCard
            key={redemption.id}
            title={redemption.reward?.name ?? intl.formatMessage({ id: 'common.fallback.reward', defaultMessage: 'Reward' })}
            meta={<>
              {isParent && redemption.user?.name ? `${redemption.user.name} • ` : ''}
              {redemption.redeemedAt ? intlFormat(redemption.redeemedAt, dateFormat) : ''}
            </>}
            badge={redemption.voucherCode ? (
              <div className="text-xs">
                {intl.formatMessage({ id: 'redemptions.voucherCode.label', defaultMessage: 'Voucher code' })}{' '}
                <code className="rounded bg-white px-2 py-1 text-sm font-bold break-all">{redemption.voucherCode}</code>
              </div>
            ) : null}
          >
            <StatusBadge status={redemption.status}>
              {intl.formatMessage({ id: `redemption.status.${redemption.status}`, defaultMessage: redemption.status })}
            </StatusBadge>
          </ItemCard>
        ))}
      </HistoryPanel>
    </div>
  );
}
