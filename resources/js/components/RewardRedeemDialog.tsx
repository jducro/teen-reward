import { useState } from 'react';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import type { Reward, Teen } from '../type';
import { nextPeriodLabel } from '../utils/rewardFrequency';
import Button from './Button';
import Dialog from './Dialog';
import { SelectField } from './Field';

type RewardRedeemDialogProps = {
  reward: Reward;
  teens: Teen[];
  busy: boolean;
  error?: string;
  onRedeem: (rewardId: number, teenId: number) => Promise<boolean>;
  onClose: () => void;
};

/** Lets a parent spend a teen's points on a reward. */
export default function RewardRedeemDialog({ reward, teens, busy, error, onRedeem, onClose }: RewardRedeemDialogProps) {
  const intl = useIntl();
  // With several teens the parent has to choose, so that nobody's points are spent by mistake.
  const [teenId, setTeenId] = useState(teens.length === 1 ? String(teens[0].id) : '');
  const [hasFailed, setHasFailed] = useState(false);
  const selectedTeen = teens.find((teen) => String(teen.id) === teenId);
  const isLimitReached = selectedTeen !== undefined && reward.limitReachedBy.includes(selectedTeen.id);
  const canAfford = selectedTeen !== undefined && selectedTeen.pointsBalance >= reward.pointsCost;

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasFailed(false);

    if (await onRedeem(reward.id, Number(teenId))) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  return (
    <Dialog title={intl.formatMessage({ id: 'shop.redeemFor.title', defaultMessage: 'Redeem “{reward}”' }, { reward: reward.name })} onClose={onClose}>
      <form className="grid gap-3" onSubmit={redeem}>
        {teens.length === 0 ? (
          <p className="text-sm">{intl.formatMessage({ id: 'teens.empty', defaultMessage: 'No teen accounts found.' })}</p>
        ) : (
          <>
            <SelectField
              id="redeem-teen"
              label={intl.formatMessage({ id: 'shop.redeemFor.teen', defaultMessage: 'With the points of' })}
              value={teenId}
              onChange={(event) => setTeenId(event.target.value)}
              required
            >
              <option value="" disabled>{intl.formatMessage({ id: 'shop.redeemFor.chooseTeen', defaultMessage: 'Choose a teen' })}</option>
              {teens.map((teen) => (
                <option key={teen.id} value={teen.id}>
                  {intl.formatMessage({ id: 'shop.redeemFor.option', defaultMessage: '{name} ({points} points)' }, { name: teen.name, points: teen.pointsBalance })}
                </option>
              ))}
            </SelectField>
            {selectedTeen && isLimitReached ? (
              <p className="text-sm font-bold text-danger">
                {intl.formatMessage(
                  { id: 'shop.redeemFor.limitReached', defaultMessage: '{name} has reached the limit. Back on {date}.' },
                  { name: selectedTeen.name, date: nextPeriodLabel(intl, reward) },
                )}
              </p>
            ) : selectedTeen ? (
              <p className={`text-sm ${canAfford ? 'text-muted' : 'font-bold text-danger'}`}>
                {canAfford
                  ? intl.formatMessage(
                    { id: 'shop.redeemFor.remaining', defaultMessage: '{name} will have {points} points left.' },
                    { name: selectedTeen.name, points: selectedTeen.pointsBalance - reward.pointsCost },
                  )
                  : intl.formatMessage(
                    { id: 'shop.redeemFor.missing', defaultMessage: '{name} is {points} points short.' },
                    { name: selectedTeen.name, points: reward.pointsCost - selectedTeen.pointsBalance },
                  )}
              </p>
            ) : null}
            {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
            <Button type="submit" disabled={busy || !canAfford || isLimitReached}>
              {busy ? '…' : intl.formatMessage({ id: 'shop.redeemFor.confirm', defaultMessage: 'Spend {points} points' }, { points: reward.pointsCost })}
            </Button>
          </>
        )}
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
        </Button>
      </form>
    </Dialog>
  );
}
