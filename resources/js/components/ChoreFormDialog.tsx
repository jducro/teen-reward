import { useState } from 'react';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import { choreIconOptions } from '../spa/iconOptions';
import type { Chore, ChoreDraft } from '../type';
import Button from './Button';
import Dialog from './Dialog';
import { SelectField, TextAreaField, TextField } from './Field';
import IconPicker from './IconPicker';

type ChoreFormDialogProps = {
  /** The mission being edited, or none to create one. */
  chore?: Chore;
  busyKey: string;
  error?: string;
  onCreate: (input: ChoreDraft) => Promise<boolean>;
  onUpdate: (choreId: number, input: ChoreDraft) => Promise<boolean>;
  onClose: () => void;
};

export default function ChoreFormDialog({ chore, busyKey, error, onCreate, onUpdate, onClose }: ChoreFormDialogProps) {
  const intl = useIntl();
  const [form, setForm] = useState<ChoreDraft>({
    title: chore?.title ?? '',
    description: chore?.description ?? '',
    pointsValue: chore?.pointsValue ?? 20,
    category: chore?.category ?? 'fun',
    emoji: chore?.emoji ?? 'mi:cleaning_services',
    recurrenceType: chore?.recurrenceType ?? 'daily',
    recurrenceInterval: chore?.recurrenceInterval ?? 1,
    recurrenceUnit: chore?.recurrenceUnit ?? 'days',
  });
  const [hasFailed, setHasFailed] = useState(false);
  const isSaving = busyKey === (chore ? `chore:update:${chore.id}` : 'chore:create');

  function change(changes: Partial<ChoreDraft>) {
    setForm((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasFailed(false);

    const payload: ChoreDraft = { ...form, title: form.title.trim(), description: form.description.trim() };
    const success = chore ? await onUpdate(chore.id, payload) : await onCreate(payload);

    if (success) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  return (
    <Dialog
      title={chore
        ? intl.formatMessage({ id: 'tasks.form.editTitle', defaultMessage: 'Edit “{mission}”' }, { mission: chore.title })
        : intl.formatMessage({ id: 'tasks.form.addMission', defaultMessage: 'Add mission' })}
      onClose={onClose}
    >
      <form className="grid grid-cols-1 gap-3" onSubmit={submit}>
        <TextField
          id="task-title"
          label={intl.formatMessage({ id: 'tasks.form.missionTitle', defaultMessage: 'Mission title' })}
          value={form.title}
          onChange={(event) => change({ title: event.target.value })}
          required
        />
        <div className="grid gap-1.5">
          <span className="text-[13px] font-bold">{intl.formatMessage({ id: 'field.icon', defaultMessage: 'Icon' })}</span>
          <IconPicker
            value={form.emoji}
            options={choreIconOptions}
            onChange={(emoji) => change({ emoji })}
          />
        </div>

        <TextField
          id="task-points"
          label={intl.formatMessage({ id: 'field.points', defaultMessage: 'Points' })}
          type="number"
          min={0}
          value={form.pointsValue}
          onChange={(event) => change({ pointsValue: Number(event.target.value) || 0 })}
          required
        />
        <SelectField
          id="task-category"
          label={intl.formatMessage({ id: 'tasks.form.category', defaultMessage: 'Category' })}
          value={form.category}
          onChange={(event) => change({ category: event.target.value as ChoreDraft['category'] })}
        >
          <option value="quick">{intl.formatMessage({ id: 'tasks.category.quick', defaultMessage: 'Quick' })}</option>
          <option value="fun">{intl.formatMessage({ id: 'tasks.category.fun', defaultMessage: 'Fun' })}</option>
          <option value="big">{intl.formatMessage({ id: 'tasks.category.big', defaultMessage: 'Big reward' })}</option>
        </SelectField>
        <div className="grid grid-cols-1 gap-1.5">
          <SelectField
            id="task-recurrence"
            label={intl.formatMessage({ id: 'field.recurrence', defaultMessage: 'Frequency' })}
            value={form.recurrenceType}
            onChange={(event) => change({ recurrenceType: event.target.value as ChoreDraft['recurrenceType'] })}
          >
            <option value="none">{intl.formatMessage({ id: 'recurrence.none', defaultMessage: 'No limit' })}</option>
            <option value="daily">{intl.formatMessage({ id: 'recurrence.daily', defaultMessage: 'Daily' })}</option>
            <option value="weekly">{intl.formatMessage({ id: 'recurrence.weekly', defaultMessage: 'Weekly' })}</option>
            <option value="monthly">{intl.formatMessage({ id: 'recurrence.monthly', defaultMessage: 'Monthly' })}</option>
            <option value="custom">{intl.formatMessage({ id: 'recurrence.custom', defaultMessage: 'Custom' })}</option>
          </SelectField>
          <p className="text-xs text-muted">
            {intl.formatMessage({
              id: 'tasks.form.recurrenceHelp',
              defaultMessage: 'The task becomes available again at the start of the next period. No limit allows repeated attribution at any time.',
            })}
          </p>
        </div>
        {form.recurrenceType === 'custom' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              id="task-recurrence-interval"
              label={intl.formatMessage({ id: 'field.interval', defaultMessage: 'Repeat every' })}
              type="number"
              min={1}
              value={form.recurrenceInterval}
              onChange={(event) => change({ recurrenceInterval: Math.max(1, Number(event.target.value) || 1) })}
            />
            <SelectField
              id="task-recurrence-unit"
              label={intl.formatMessage({ id: 'field.unit', defaultMessage: 'Unit' })}
              value={form.recurrenceUnit}
              onChange={(event) => change({ recurrenceUnit: event.target.value as ChoreDraft['recurrenceUnit'] })}
            >
              <option value="days">{intl.formatMessage({ id: 'unit.days', defaultMessage: 'Days' })}</option>
              <option value="weeks">{intl.formatMessage({ id: 'unit.weeks', defaultMessage: 'Weeks' })}</option>
              <option value="months">{intl.formatMessage({ id: 'unit.months', defaultMessage: 'Months' })}</option>
            </SelectField>
          </div>
        ) : null}
        <TextAreaField
          id="task-description"
          label={intl.formatMessage({ id: 'tasks.form.descriptionOptional', defaultMessage: 'Description (optional)' })}
          value={form.description}
          onChange={(event) => change({ description: event.target.value })}
        />
        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button type="submit" disabled={isSaving}>
          {chore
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
