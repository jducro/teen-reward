import { useState } from 'react';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useIntl } from 'react-intl';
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
    <motion.section className="activity-panel" aria-label={title} aria-busy={loading} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <h2 className="activity-title">{title}</h2>
      {items.length > 0 ? <div className="activity-list">{children}</div> : null}
      {items.length === 0 && loading ? (
        <p className="activity-empty">{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading' })}…</p>
      ) : null}
      {items.length === 0 && !loading && !error ? <p className="activity-empty">{emptyLabel}</p> : null}
      {error ? <p className="activity-error" role="alert">{error}</p> : null}
      {error || hasMore ? (
        <button type="button" className="activity-more" disabled={loading} onClick={() => void loadMore()}>
          {loading
            ? '…'
            : error
              ? intl.formatMessage({ id: 'common.action.retry', defaultMessage: 'Try again' })
              : intl.formatMessage({ id: 'common.action.loadMore', defaultMessage: 'Show more' })}
        </button>
      ) : null}
    </motion.section>
  );
}

export default function Activity({ teens, isParent }: ActivityProps) {
  const intl = useIntl();
  const [teenId, setTeenId] = useState<number | null>(null);
  const claims = usePaginatedHistory<Claim>('/api/claims', teenId);
  const redemptions = usePaginatedHistory<Redemption>('/api/redemptions', teenId);
  const dateFormat = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } as const;

  return (
    <div className="activity-page">
      {isParent && teens.length > 1 ? (
        <section className="activity-panel">
          <div className="form-field">
            <label htmlFor="activity-teen-select">
              {intl.formatMessage({ id: 'activity.filter.label', defaultMessage: 'Show activity of' })}
            </label>
            <select
              id="activity-teen-select"
              className="crud-input"
              value={teenId ?? ''}
              onChange={(event) => setTeenId(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">{intl.formatMessage({ id: 'activity.filter.all', defaultMessage: 'All teens' })}</option>
              {teens.map((teen) => (
                <option key={teen.id} value={teen.id}>{teen.name}</option>
              ))}
            </select>
          </div>
        </section>
      ) : null}

      <HistoryPanel
        title={intl.formatMessage({ id: 'claims.history.title', defaultMessage: 'Claim history' })}
        emptyLabel={intl.formatMessage({ id: 'claims.empty', defaultMessage: 'No chore claims yet.' })}
        history={claims}
      >
        {claims.items.map((claim) => (
          <div key={claim.id} className="activity-card">
            <div>
              <div className="activity-name">
                {claim.chore?.title ?? intl.formatMessage({ id: 'common.fallback.mission', defaultMessage: 'Mission' })}
              </div>
              <div className="activity-meta">
                {isParent && claim.user?.name ? `${claim.user.name} • ` : ''}
                {claim.createdAt ? intlFormat(claim.createdAt, dateFormat) : ''}
              </div>
            </div>
            <div className={`activity-status ${claim.status}`}>
              {intl.formatMessage({
                id: `claim.status.${claim.status}`,
                defaultMessage: claim.status,
              })}
            </div>
          </div>
        ))}
      </HistoryPanel>

      <HistoryPanel
        title={intl.formatMessage({ id: 'redemptions.history.title', defaultMessage: 'Voucher history' })}
        emptyLabel={intl.formatMessage({ id: 'redemptions.empty', defaultMessage: 'No rewards redeemed yet.' })}
        history={redemptions}
      >
        {redemptions.items.map((redemption) => (
          <div key={redemption.id} className="activity-card">
            <div>
              <div className="activity-name">
                {redemption.reward?.name ?? intl.formatMessage({ id: 'common.fallback.reward', defaultMessage: 'Reward' })}
              </div>
              <div className="activity-meta">
                {isParent && redemption.user?.name ? `${redemption.user.name} • ` : ''}
                {redemption.redeemedAt ? intlFormat(redemption.redeemedAt, dateFormat) : ''}
              </div>
            </div>
            <div>
              <div className={`activity-status ${redemption.status}`}>
                {intl.formatMessage({
                  id: `redemption.status.${redemption.status}`,
                  defaultMessage: redemption.status,
                })}
              </div>
              <div className="activity-voucher-label">
                {intl.formatMessage({ id: 'redemptions.voucherCode.label', defaultMessage: 'Voucher code' })}
              </div>
              <div className="activity-voucher-code" style={{
                fontFamily: 'monospace',
                fontSize: '14px',
                fontWeight: 600,
                color: '#0891b2',
                marginTop: '8px',
                padding: '4px 8px',
                backgroundColor: 'rgba(6, 182, 212, 0.1)',
                borderRadius: '4px',
                wordBreak: 'break-all',
              }}>
                {redemption.voucherCode ?? intl.formatMessage({ id: 'common.notAvailable', defaultMessage: '—' })}
              </div>
            </div>
          </div>
        ))}
      </HistoryPanel>
    </div>
  );
}
