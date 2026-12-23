import { useState } from 'react';
import { useIntl } from 'react-intl';
import type { Teen } from '../type';
import Button from './Button';
import Dialog from './Dialog';

type TeenDeleteDialogProps = {
  teen: Teen;
  busy: boolean;
  error?: string;
  onDeleteTeen: (teenId: number) => Promise<void>;
  onClose: () => void;
};

export default function TeenDeleteDialog({ teen, busy, error, onDeleteTeen, onClose }: TeenDeleteDialogProps) {
  const [hasFailed, setHasFailed] = useState(false);
  const intl = useIntl();

  async function deleteTeen() {
    setHasFailed(false);

    try {
      await onDeleteTeen(teen.id);
      onClose();
    } catch {
      setHasFailed(true);
    }
  }

  return (
    <Dialog title={intl.formatMessage({ id: 'teens.confirmDelete.title', defaultMessage: 'Delete {name}\'s account?' }, { name: teen.name })} onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-sm">{intl.formatMessage({ id: 'teens.confirmDelete.warning', defaultMessage: 'This action is irreversible. The account and all associated data will be deleted.' })}</p>
        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button variant="danger" disabled={busy} onClick={() => void deleteTeen()}>
          {busy
            ? intl.formatMessage({ id: 'teens.confirmDelete.deleting', defaultMessage: 'Deleting…' })
            : intl.formatMessage({ id: 'teens.confirmDelete.confirm', defaultMessage: 'Delete account' })}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
        </Button>
      </div>
    </Dialog>
  );
}
