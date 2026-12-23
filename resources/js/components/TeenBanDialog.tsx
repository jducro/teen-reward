import { useState } from 'react';
import { useIntl } from 'react-intl';
import type { Teen } from '../type';
import Button from './Button';
import Dialog from './Dialog';
import { TextField } from './Field';

type TeenBanDialogProps = {
  teen: Teen;
  busy: boolean;
  error?: string;
  onSave: (teenId: number, startsAt: string, endsAt: string) => Promise<boolean | null>;
  onCancelBan: (teenId: number, banId: number) => Promise<boolean | null>;
  onClose: () => void;
};

/** Adds hours to a wall-clock `datetime-local` value, whatever the time zone of the browser. */
function addHours(value: string, hours: number) {
  return new Date(Date.parse(`${value}Z`) + hours * 3_600_000).toISOString().slice(0, 16);
}

export default function TeenBanDialog({ teen, busy, error, onSave, onCancelBan, onClose }: TeenBanDialogProps) {
  const [startsAt, setStartsAt] = useState(teen.ban?.startsAt ?? '');
  const [endsAt, setEndsAt] = useState(teen.ban?.endsAt ?? '');
  const [hasFailed, setHasFailed] = useState(false);
  const intl = useIntl();

  async function run(action: () => Promise<boolean | null>) {
    setHasFailed(false);

    if (await action()) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  const durations = [
    { hours: 24, label: intl.formatMessage({ id: 'teens.ban.duration.day', defaultMessage: '24 hours' }) },
    { hours: 168, label: intl.formatMessage({ id: 'teens.ban.duration.week', defaultMessage: '1 week' }) },
  ];

  return (
    <Dialog title={intl.formatMessage({ id: 'teens.ban.title', defaultMessage: 'Ban for {name}' }, { name: teen.name })} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => onSave(teen.id, startsAt, endsAt));
        }}
      >
        <TextField id="teen-ban-start" type="datetime-local" required value={startsAt} onChange={(event) => setStartsAt(event.target.value)} label={intl.formatMessage({ id: 'teens.ban.start', defaultMessage: 'Ban starts' })} />
        <TextField id="teen-ban-end" type="datetime-local" required value={endsAt} onChange={(event) => setEndsAt(event.target.value)} label={intl.formatMessage({ id: 'teens.ban.end', defaultMessage: 'Ban ends' })} />
        <div className="flex flex-wrap gap-2">
          {durations.map((duration) => (
            <Button key={duration.hours} variant="secondary" disabled={!startsAt} onClick={() => setEndsAt(addHours(startsAt, duration.hours))}>
              {duration.label}
            </Button>
          ))}
        </div>
        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button type="submit" disabled={busy}>
          {teen.ban
            ? intl.formatMessage({ id: 'teens.ban.update', defaultMessage: 'Update ban' })
            : intl.formatMessage({ id: 'teens.ban.schedule', defaultMessage: 'Schedule ban' })}
        </Button>
        {teen.ban ? (
          <Button variant="reject" disabled={busy} onClick={() => void run(() => onCancelBan(teen.id, teen.ban!.id))}>
            {intl.formatMessage({ id: 'teens.ban.cancel', defaultMessage: 'Cancel ban' })}
          </Button>
        ) : null}
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.close', defaultMessage: 'Close' })}
        </Button>
      </form>
    </Dialog>
  );
}
