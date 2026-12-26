import { useState } from 'react';
import { useIntl } from 'react-intl';
import Button from '../components/Button';
import ClaimRejectDialog from '../components/ClaimRejectDialog';
import { SelectField } from '../components/Field';
import ItemCard from '../components/ItemCard';
import Panel from '../components/Panel';
import ScreenHeading from '../components/ScreenHeading';
import type { ApprovalsProps, Claim, Redemption } from '../type';
import Devices from './Devices';
import { intlFormat } from 'date-fns';

export default function Approvals({
  claims,
  redemptionsToDeliver,
  error,
  devices,
  busyKey,
  teens,
  availableChoresByTeen,
  onClaimForTeen,
  onApproveClaim,
  onRejectClaim,
  onDeliverRedemption,
  onCancelRedemption,
  onApproveDevice,
  onRejectDevice,
}: ApprovalsProps) {
  const intl = useIntl();
  const [selectedTeenId, setSelectedTeenId] = useState<number | null>(null);
  const [rejectedClaim, setRejectedClaim] = useState<Claim | null>(null);
  // The selected teen may have been deleted since.
  const selectedTeen = teens.find((teen) => teen.id === selectedTeenId) ?? teens[0];
  const teenClaimOptions = selectedTeen ? availableChoresByTeen?.[selectedTeen.id] ?? [] : [];
  const pendingDevices = devices.filter((device) => device.status === 'pending_approval');
  // Stays up while another teen can be picked, even if the selected one has no mission.
  const canClaimForTeen = teens.some((teen) => (availableChoresByTeen?.[teen.id]?.length ?? 0) > 0);
  const nothingToReview = !claims.length && !redemptionsToDeliver.length && !pendingDevices.length && !canClaimForTeen;

  async function cancelRedemption(redemption: Redemption) {
    const message = intl.formatMessage(
      { id: 'approvals.deliveries.confirmCancel', defaultMessage: 'Cancel “{reward}” and give {points} points back to {teen}?' },
      { reward: redemption.reward?.name ?? '', points: redemption.pointsSpent ?? 0, teen: redemption.user?.name ?? '' },
    );

    if (window.confirm(message)) {
      await onCancelRedemption(redemption.id);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <ScreenHeading title={<>✅ {intl.formatMessage({ id: 'nav.approvals', defaultMessage: 'To review' })}</>} />

      {nothingToReview ? (
        <Panel>
          <p className="text-center text-sm text-muted">{intl.formatMessage({ id: 'dashboard.parent.upToDate', defaultMessage: '✅ Nothing to review' })}</p>
        </Panel>
      ) : null}

      {claims.length > 0 ? <Panel title={<>🧾 {intl.formatMessage({ id: 'approvals.claims.title', defaultMessage: 'Mission requests' })}</>}>
        {claims.map((claim) => {
          const approveBusy = busyKey === `claim:approve:${claim.id}`;
          const rejectBusy = busyKey === `claim:reject:${claim.id}`;
          const actionBusy = approveBusy || rejectBusy;

          return (
            <ItemCard
              key={claim.id}
              stacked
              title={claim.chore?.title ?? intl.formatMessage({ id: 'common.fallback.mission', defaultMessage: 'Mission' })}
              meta={<>{claim.user?.name ?? intl.formatMessage({ id: 'common.fallback.teen', defaultMessage: 'Teen' })} • {intl.formatMessage({ id: 'common.points', defaultMessage: '{points, plural, one {# point} other {# points}}' }, { points: claim.chore?.pointsValue ?? 0 })}</>}
            >
              <div className="flex gap-2.5">
                <Button variant="approve" disabled={actionBusy} onClick={() => void onApproveClaim(claim.id)}>
                  {approveBusy ? '…' : intl.formatMessage({ id: 'claims.action.approve', defaultMessage: 'Approve' })}
                </Button>
                <Button variant="reject" disabled={actionBusy} onClick={() => setRejectedClaim(claim)}>
                  {rejectBusy ? '…' : intl.formatMessage({ id: 'claims.action.reject', defaultMessage: 'Reject' })}
                </Button>
              </div>
            </ItemCard>
          );
        })}
      </Panel> : null}

      {rejectedClaim ? (
        <ClaimRejectDialog
          claim={rejectedClaim}
          busy={busyKey === `claim:reject:${rejectedClaim.id}`}
          error={error}
          onReject={onRejectClaim}
          onClose={() => setRejectedClaim(null)}
        />
      ) : null}

      {redemptionsToDeliver.length > 0 ? <Panel title={<>🎁 {intl.formatMessage({ id: 'approvals.deliveries.title', defaultMessage: 'Rewards to hand over' })}</>}>
        {redemptionsToDeliver.map((redemption) => {
          const deliverBusy = busyKey === `redemption:deliver:${redemption.id}`;
          const cancelBusy = busyKey === `redemption:cancel:${redemption.id}`;
          const actionBusy = deliverBusy || cancelBusy;

          return (
            <ItemCard
              key={redemption.id}
              stacked
              title={redemption.reward?.name ?? intl.formatMessage({ id: 'common.fallback.reward', defaultMessage: 'Reward' })}
              meta={<>
                {redemption.user?.name ?? intl.formatMessage({ id: 'common.fallback.teen', defaultMessage: 'Teen' })} • {intl.formatMessage({ id: 'common.points', defaultMessage: '{points, plural, one {# point} other {# points}}' }, { points: redemption.pointsSpent ?? 0 })}
                {redemption.redeemedAt ? ` • ${intlFormat(redemption.redeemedAt, { month: 'short', day: 'numeric' })}` : ''}
              </>}
            >
              <div className="flex gap-2.5">
                <Button variant="approve" disabled={actionBusy} onClick={() => void onDeliverRedemption(redemption.id)}>
                  {deliverBusy ? '…' : intl.formatMessage({ id: 'approvals.deliveries.deliver', defaultMessage: 'Handed over' })}
                </Button>
                <Button variant="reject" disabled={actionBusy} onClick={() => void cancelRedemption(redemption)}>
                  {cancelBusy ? '…' : intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
                </Button>
              </div>
            </ItemCard>
          );
        })}
      </Panel> : null}

      {pendingDevices.length > 0 ? (
        <Devices
          devices={pendingDevices}
          isParent
          pendingOnly
          busyKey={busyKey}
          onApprove={onApproveDevice}
          onReject={onRejectDevice}
        />
      ) : null}

      {canClaimForTeen && selectedTeen ? (
        <Panel title={<>🧑‍🎓 {intl.formatMessage({ id: 'claims.parent.quickClaim.title', defaultMessage: 'Mission done by a teen' })}</>}>
          <SelectField
            id="claim-teen-select"
            label={intl.formatMessage({ id: 'parent.selectTeen', defaultMessage: 'Which teen?' })}
            value={selectedTeen.id}
            onChange={(event) => setSelectedTeenId(Number(event.target.value))}
          >
            {teens.map((teen) => (
              <option key={teen.id} value={teen.id}>{teen.name}</option>
            ))}
          </SelectField>
          {teenClaimOptions.length === 0 ? (
            <p className="text-sm text-muted">
              {intl.formatMessage({ id: 'claims.noAvailableChores', defaultMessage: 'No mission to record for this teen.' })}
            </p>
          ) : teenClaimOptions.map((chore) => {
            const isClaimBusy = busyKey === `claim-for-teen:${chore.id}:${selectedTeen.id}`;

            return (
              <ItemCard
                key={chore.id}
                stacked
                title={chore.title}
              >
                <Button variant="approve" disabled={isClaimBusy} onClick={() => void onClaimForTeen(chore.id, selectedTeen.id)}>
                  {isClaimBusy ? '…' : intl.formatMessage(
                    { id: 'claims.action.givePoints', defaultMessage: 'Give {points, plural, one {# point} other {# points}}' },
                    { points: chore.pointsValue },
                  )}
                </Button>
              </ItemCard>
            );
          })}
        </Panel>
      ) : null}
    </div>
  );
}
