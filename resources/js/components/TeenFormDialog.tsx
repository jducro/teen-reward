import { useState } from 'react';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import type { Teen, TeenDraft } from '../type';
import Button from './Button';
import Dialog from './Dialog';
import { TextField } from './Field';

type TeenFormDialogProps = {
  /** The teen being edited, or none to create one. */
  teen?: Teen;
  busyKey: string;
  error?: string;
  onCreateTeen: (input: TeenDraft) => Promise<boolean>;
  onUpdateTeen: (teenId: number, input: TeenDraft) => Promise<boolean>;
  onClose: () => void;
};

export default function TeenFormDialog({ teen, busyKey, error, onCreateTeen, onUpdateTeen, onClose }: TeenFormDialogProps) {
  const [form, setForm] = useState<TeenDraft>({
    name: teen?.name ?? '',
    email: teen?.email ?? '',
    pointsBalance: teen?.pointsBalance ?? 0,
    password: '',
    passwordConfirmation: '',
  });
  const [hasFailed, setHasFailed] = useState(false);
  const intl = useIntl();

  const hasEmail = form.email.trim() !== '';
  // The password already set stays valid; an account that gets its first email needs one.
  const needsPassword = !teen?.email;

  const isSaving = busyKey === (teen ? `teen:update:${teen.id}` : 'teen:create');

  function change(changes: Partial<TeenDraft>) {
    setForm((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasFailed(false);

    const payload: TeenDraft = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      ...(hasEmail ? {} : { password: '', passwordConfirmation: '' }),
    };
    const success = teen ? await onUpdateTeen(teen.id, payload) : await onCreateTeen(payload);

    if (success) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  return (
    <Dialog
      title={teen
        ? intl.formatMessage({ id: 'teens.form.editTitle', defaultMessage: 'Edit {name}' }, { name: teen.name })
        : intl.formatMessage({ id: 'teens.form.addTeen', defaultMessage: 'Add teen' })}
      onClose={onClose}
    >
      <form className="grid gap-3" onSubmit={submit}>
        <TextField id="teen-name-input" required value={form.name} onChange={(event) => change({ name: event.target.value })} label={intl.formatMessage({ id: 'auth.label.name', defaultMessage: 'Name' })} />
        <TextField id="teen-points-input" type="number" min={0} step={1} required value={form.pointsBalance} onChange={(event) => change({ pointsBalance: Number(event.target.value) || 0 })} label={intl.formatMessage({ id: 'field.points', defaultMessage: 'Points' })} />
        <TextField id="teen-email-input" type="email" aria-describedby="teen-email-hint" value={form.email} onChange={(event) => change({ email: event.target.value })} label={intl.formatMessage({ id: 'teens.form.emailOptional', defaultMessage: 'Email (optional)' })} />
        <p id="teen-email-hint" className={`text-sm ${teen?.email && !hasEmail ? 'font-bold text-danger' : 'text-muted'}`}>
          {teen?.email && !hasEmail
            ? intl.formatMessage({ id: 'teens.form.signInRemoved', defaultMessage: 'Without an email, {name} will no longer be able to sign in.' }, { name: teen.name })
            : intl.formatMessage({ id: 'teens.form.emailHint', defaultMessage: 'Only needed to sign in. Leave it empty if a parent manages everything.' })}
        </p>
        {hasEmail ? (
          <>
            <TextField
              id="teen-password-input"
              type="password"
              required={needsPassword}
              value={form.password}
              onChange={(event) => change({ password: event.target.value })}
              label={needsPassword
                ? intl.formatMessage({ id: 'auth.label.password', defaultMessage: 'Password' })
                : intl.formatMessage({ id: 'teens.form.newPasswordOptional', defaultMessage: 'New password (optional)' })}
            />
            <TextField
              id="teen-password-confirmation-input"
              type="password"
              required={needsPassword || form.password.length > 0}
              value={form.passwordConfirmation}
              onChange={(event) => change({ passwordConfirmation: event.target.value })}
              label={needsPassword
                ? intl.formatMessage({ id: 'auth.label.passwordConfirmation', defaultMessage: 'Confirm password' })
                : intl.formatMessage({ id: 'teens.form.confirmIfChanged', defaultMessage: 'Confirm (if password changed)' })}
            />
          </>
        ) : null}
        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button type="submit" disabled={isSaving}>
          {teen
            ? intl.formatMessage({ id: 'teens.form.updateTeen', defaultMessage: 'Update teen' })
            : intl.formatMessage({ id: 'teens.form.addTeen', defaultMessage: 'Add teen' })}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
        </Button>
      </form>
    </Dialog>
  );
}
