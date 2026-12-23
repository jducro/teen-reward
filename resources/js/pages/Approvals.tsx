import { useState } from 'react';
import { motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import type { ApprovalsProps } from '../type';
import Devices from './Devices';

export default function Approvals({
  claims,
  devices,
  busyKey,
  teens,
  availableChoresByTeen,
  onClaimForTeen,
  onApproveClaim,
  onRejectClaim,
  onApproveDevice,
  onRejectDevice,
}: ApprovalsProps) {
  const intl = useIntl();
  const [selectedTeenId, setSelectedTeenId] = useState<number | null>(null);
  // The selected teen may have been deleted since.
  const selectedTeen = teens.find((teen) => teen.id === selectedTeenId) ?? teens[0];
  const teenClaimOptions = selectedTeen ? availableChoresByTeen?.[selectedTeen.id] ?? [] : [];

  return (
    <div className="approvals-page">
      <div className="tasks-header">
        <h2>✅ {intl.formatMessage({ id: 'nav.approvals', defaultMessage: 'To review' })}</h2>
      </div>

      <motion.section
        className="approval-panel"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12 }}
      >
        <h3 className="approval-panel-title">🧾 {intl.formatMessage({ id: 'approvals.claims.title', defaultMessage: 'Mission requests' })}</h3>
        {claims.length === 0 ? (
          <p className="approval-empty">{intl.formatMessage({ id: 'tasks.approvals.empty', defaultMessage: 'No pending claims right now.' })}</p>
        ) : (
          <div className="approval-list">
            {claims.map((claim) => {
              const approveBusy = busyKey === `claim:approve:${claim.id}`;
              const rejectBusy = busyKey === `claim:reject:${claim.id}`;
              const actionBusy = approveBusy || rejectBusy;

              return (
                <div key={claim.id} className="approval-card">
                  <div>
                    <div className="approval-title">
                      {claim.chore?.title ?? intl.formatMessage({ id: 'common.fallback.mission', defaultMessage: 'Mission' })}
                    </div>
                    <div className="approval-meta">
                      {claim.user?.name ?? intl.formatMessage({ id: 'common.fallback.teen', defaultMessage: 'Teen' })} • {claim.chore?.pointsValue ?? 0} pts
                    </div>
                  </div>
                  <div className="approval-actions">
                    <button
                      type="button"
                      className="approval-btn approve"
                      disabled={actionBusy}
                      onClick={() => {
                        void onApproveClaim(claim.id);
                      }}
                    >
                      {approveBusy ? '…' : intl.formatMessage({ id: 'claims.action.approve', defaultMessage: 'Approve' })}
                    </button>
                    <button
                      type="button"
                      className="approval-btn reject"
                      disabled={actionBusy}
                      onClick={() => {
                        void onRejectClaim(claim.id);
                      }}
                    >
                      {rejectBusy ? '…' : intl.formatMessage({ id: 'claims.action.reject', defaultMessage: 'Reject' })}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.section>

      <Devices
        devices={devices.filter((device) => device.status === 'pending_approval')}
        isParent
        pendingOnly
        busyKey={busyKey}
        onApprove={onApproveDevice}
        onReject={onRejectDevice}
      />

      <motion.section className="approval-panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <h3 className="approval-panel-title">
          🧑‍🎓 {intl.formatMessage({ id: 'claims.parent.quickClaim.title', defaultMessage: 'Claim for a teen' })}
        </h3>
        {!selectedTeen ? (
          <p className="approval-empty">
            {intl.formatMessage({ id: 'teens.empty', defaultMessage: 'No teen accounts found.' })}
          </p>
        ) : (
          <>
            <div className="form-field">
              <label htmlFor="claim-teen-select">
                {intl.formatMessage({ id: 'parent.selectTeen', defaultMessage: 'View teen:' })}
              </label>
              <select
                id="claim-teen-select"
                className="crud-input"
                value={selectedTeen.id}
                onChange={(event) => setSelectedTeenId(Number(event.target.value))}
              >
                {teens.map((teen) => (
                  <option key={teen.id} value={teen.id}>
                    {teen.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="approval-list">
              {teenClaimOptions.length === 0 ? (
                <p className="approval-empty">
                  {intl.formatMessage({
                    id: 'claims.noAvailableChores',
                    defaultMessage: 'No available chores for this teen.',
                  })}
                </p>
              ) : (
                teenClaimOptions.map((chore) => {
                  const targetTeenId = selectedTeen.id;
                  const claimBusyKey = `claim-for-teen:${chore.id}:${targetTeenId}`;
                  const isClaimBusy = busyKey === claimBusyKey;

                  return (
                    <div key={chore.id} className="approval-card">
                      <div>
                        <div className="approval-title">{chore.title}</div>
                        <div className="approval-meta">
                          {intl.formatMessage(
                            { id: 'chore.points.label', defaultMessage: '{points} points' },
                            { points: chore.pointsValue },
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="approval-btn approve"
                        disabled={isClaimBusy}
                        onClick={() => {
                          void onClaimForTeen(chore.id, targetTeenId);
                        }}
                      >
                        {isClaimBusy
                          ? '…'
                          : intl.formatMessage({ id: 'claims.action.claimForTeen', defaultMessage: 'Claim' })}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </motion.section>
    </div>
  );
}
