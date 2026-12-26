import { useState } from 'react';
import { useIntl } from 'react-intl';
import type { Reward } from '../type';
import Button from './Button';
import Dialog from './Dialog';

type RedeemConfirmDialogProps = {
  reward: Reward;
  coins: number;
  busy: boolean;
  error?: string;
  /** Resolves to false when the redemption failed. */
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
};

/** Asks a teen to confirm before their points are spent. */
export default function RedeemConfirmDialog({ reward, coins, busy, error, onConfirm, onClose }: RedeemConfirmDialogProps) {
  const intl = useIntl();
  const [hasFailed, setHasFailed] = useState(false);

  async function confirm() {
    setHasFailed(false);

    if (!(await onConfirm())) {
      setHasFailed(true);
    }
  }

  return (
    <Dialog title={intl.formatMessage({ id: 'shop.redeemFor.title', defaultMessage: 'Redeem “{reward}”' }, { reward: reward.name })} onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-sm">
          {intl.formatMessage(
            { id: 'shop.confirmRedeem.remaining', defaultMessage: 'You have {coins} points. You will have {remaining} left.' },
            { coins, remaining: coins - reward.pointsCost },
          )}
        </p>
        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button disabled={busy} onClick={() => void confirm()}>
          {busy ? '…' : intl.formatMessage({ id: 'shop.redeemFor.confirm', defaultMessage: 'Spend {points} points' }, { points: reward.pointsCost })}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
        </Button>
      </div>
    </Dialog>
  );
}
