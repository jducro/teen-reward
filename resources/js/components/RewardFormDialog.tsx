import { useState } from 'react';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import { rewardIconOptions } from '../spa/iconOptions';
import type { Reward, RewardDraft, RewardFrequency } from '../type';
import { rewardFrequencies, rewardFrequencyLabel } from '../utils/rewardFrequency';
import Button from './Button';
import Dialog from './Dialog';
import { SelectField, TextField } from './Field';
import IconPicker from './IconPicker';

type RewardFormDialogProps = {
  /** The reward being edited, or none to create one. */
  reward?: Reward;
  busyKey: string;
  error?: string;
  onCreate: (input: RewardDraft) => Promise<boolean>;
  onUpdate: (rewardId: number, input: RewardDraft) => Promise<boolean>;
  onClose: () => void;
};

export default function RewardFormDialog({ reward, busyKey, error, onCreate, onUpdate, onClose }: RewardFormDialogProps) {
  const intl = useIntl();
  const [form, setForm] = useState<RewardDraft>({
    name: reward?.name ?? '',
    pointsCost: reward?.pointsCost ?? 50,
    durationMinutes: reward?.durationMinutes ?? 60,
    emoji: reward?.emoji ?? 'mi:card_giftcard',
    type: reward?.type ?? 'physical',
    frequency: reward?.frequency ?? 'none',
  });
  const [hasFailed, setHasFailed] = useState(false);
  const isSaving = busyKey === (reward ? `reward:update:${reward.id}` : 'reward:create');

  function change(changes: Partial<RewardDraft>) {
    setForm((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasFailed(false);

    const payload: RewardDraft = {
      ...form,
      name: form.name.trim(),
      // Wi-Fi rewards are already bounded by their duration.
      frequency: form.type === 'wifi' ? 'none' : form.frequency,
    };
    const success = reward ? await onUpdate(reward.id, payload) : await onCreate(payload);

    if (success) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  return (
    <Dialog
      title={reward
        ? intl.formatMessage({ id: 'shop.form.editTitle', defaultMessage: 'Edit “{reward}”' }, { reward: reward.name })
        : intl.formatMessage({ id: 'shop.form.addReward', defaultMessage: 'Add reward' })}
      onClose={onClose}
    >
      <form className="grid grid-cols-1 gap-3" onSubmit={submit}>
        <TextField
          id="reward-name"
          label={intl.formatMessage({ id: 'shop.form.rewardName', defaultMessage: 'Reward name' })}
          value={form.name}
          onChange={(event) => change({ name: event.target.value })}
          required
        />

        <div className="grid gap-1.5">
          <span className="text-[13px] font-bold">{intl.formatMessage({ id: 'field.icon', defaultMessage: 'Icon' })}</span>
          <IconPicker value={form.emoji} options={rewardIconOptions} onChange={(emoji) => change({ emoji })} />
        </div>

        <fieldset className="m-0 grid min-w-0 gap-1.5 border-none p-0">
          <legend className="mb-1.5 p-0 text-[13px] font-bold">{intl.formatMessage({ id: 'shop.form.rewardType', defaultMessage: 'Reward type' })}</legend>
          <div className="flex gap-2">
            {[
              { value: 'physical' as const, label: intl.formatMessage({ id: 'reward.type.physical', defaultMessage: 'Physical' }) },
              { value: 'wifi' as const, label: intl.formatMessage({ id: 'reward.type.wifi', defaultMessage: 'WiFi' }) },
            ].map((type) => (
              <button
                key={type.value}
                type="button"
                className={`flex-1 cursor-pointer rounded-xl border-2 border-solid px-3 py-2 font-sans text-sm font-bold ${form.type === type.value ? 'border-brand-warm bg-cream text-brand-warm' : 'border-cream-dark bg-white text-ink'}`}
                aria-pressed={form.type === type.value}
                onClick={() => change({ type: type.value })}
              >
                {type.label}
              </button>
            ))}
          </div>
        </fieldset>

        <TextField
          id="reward-cost"
          label={intl.formatMessage({ id: 'shop.form.pointsCost', defaultMessage: 'Points cost' })}
          type="number"
          min={0}
          value={form.pointsCost}
          onChange={(event) => change({ pointsCost: Number(event.target.value) || 0 })}
          required
        />

        {form.type === 'wifi' ? (
          <TextField
            id="reward-duration"
            label={intl.formatMessage({ id: 'shop.form.durationMinutes', defaultMessage: 'Duration (minutes)' })}
            type="number"
            min={1}
            value={form.durationMinutes}
            onChange={(event) => change({ durationMinutes: Number(event.target.value) || 1 })}
            required
          />
        ) : (
          <SelectField
            id="reward-frequency"
            label={intl.formatMessage({ id: 'shop.form.frequency', defaultMessage: 'Limit per teen' })}
            value={form.frequency}
            onChange={(event) => change({ frequency: event.target.value as RewardFrequency })}
          >
            {rewardFrequencies.map((frequency) => (
              <option key={frequency} value={frequency}>{rewardFrequencyLabel(intl, frequency)}</option>
            ))}
          </SelectField>
        )}

        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button type="submit" disabled={isSaving}>
          {reward
            ? intl.formatMessage({ id: 'common.action.update', defaultMessage: 'Update' })
            : intl.formatMessage({ id: 'common.action.add', defaultMessage: 'Add' })}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
        </Button>
      </form>
    </Dialog>
  );
}
