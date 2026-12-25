import { useState } from 'react';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import type { Reward, Teen } from '../type';
import Button from './Button';
import Dialog from './Dialog';
import { SelectField } from './Field';

type RewardGiveDialogProps = {
  reward: Reward;
  teens: Teen[];
  busy: boolean;
  error?: string;
  onGive: (rewardId: number, teenId: number) => Promise<boolean>;
  onClose: () => void;
};

export default function RewardGiveDialog({ reward, teens, busy, error, onGive, onClose }: RewardGiveDialogProps) {
  const intl = useIntl();
  // With several teens the parent has to choose: a gift cannot be taken back.
  const [teenId, setTeenId] = useState(teens.length === 1 ? String(teens[0].id) : '');
  const [hasFailed, setHasFailed] = useState(false);

  async function give(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasFailed(false);

    if (await onGive(reward.id, Number(teenId))) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  return (
    <Dialog title={intl.formatMessage({ id: 'shop.give.title', defaultMessage: 'Give “{reward}”' }, { reward: reward.name })} onClose={onClose}>
      <form className="grid gap-3" onSubmit={give}>
        {teens.length === 0 ? (
          <p className="text-sm">{intl.formatMessage({ id: 'teens.empty', defaultMessage: 'No teen accounts found.' })}</p>
        ) : (
          <>
            <SelectField
              id="give-teen"
              label={intl.formatMessage({ id: 'shop.give.teen', defaultMessage: 'Give to' })}
              value={teenId}
              onChange={(event) => setTeenId(event.target.value)}
              required
            >
              <option value="" disabled>{intl.formatMessage({ id: 'shop.give.chooseTeen', defaultMessage: 'Choose a teen' })}</option>
              {teens.map((teen) => (
                <option key={teen.id} value={teen.id}>{teen.name}</option>
              ))}
            </SelectField>
            <p className="text-sm text-muted">{intl.formatMessage({ id: 'shop.give.free', defaultMessage: 'No points will be taken.' })}</p>
            {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
            <Button type="submit" disabled={busy || teenId === ''}>
              {busy ? '…' : intl.formatMessage({ id: 'shop.give.confirm', defaultMessage: 'Give the reward' })}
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
