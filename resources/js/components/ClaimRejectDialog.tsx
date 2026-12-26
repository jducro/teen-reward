import { useState } from 'react';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';
import type { Claim } from '../type';
import Button from './Button';
import Dialog from './Dialog';
import { TextAreaField } from './Field';

type ClaimRejectDialogProps = {
  claim: Claim;
  busy: boolean;
  error?: string;
  onReject: (claimId: number, reason: string) => Promise<boolean>;
  onClose: () => void;
};

/** Lets a parent tell the teen why their mission is rejected. */
export default function ClaimRejectDialog({ claim, busy, error, onReject, onClose }: ClaimRejectDialogProps) {
  const intl = useIntl();
  const [reason, setReason] = useState('');
  const [hasFailed, setHasFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasFailed(false);

    if (await onReject(claim.id, reason.trim())) {
      onClose();
    } else {
      setHasFailed(true);
    }
  }

  return (
    <Dialog
      title={intl.formatMessage(
        { id: 'claims.reject.title', defaultMessage: 'Reject “{mission}”' },
        { mission: claim.chore?.title ?? intl.formatMessage({ id: 'common.fallback.mission', defaultMessage: 'Mission' }) },
      )}
      onClose={onClose}
    >
      <form className="grid gap-3" onSubmit={submit}>
        <p className="text-sm">
          {intl.formatMessage(
            { id: 'claims.reject.help', defaultMessage: '{name} will see the reason and can try again.' },
            { name: claim.user?.name ?? intl.formatMessage({ id: 'common.fallback.teen', defaultMessage: 'Teen' }) },
          )}
        </p>
        <TextAreaField
          id="claim-reject-reason"
          label={intl.formatMessage({ id: 'claims.reject.reason', defaultMessage: 'Reason (optional)' })}
          maxLength={255}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {hasFailed && error ? <p role="alert" className="text-sm font-bold text-danger">{error}</p> : null}
        <Button type="submit" variant="danger" disabled={busy}>
          {busy ? '…' : intl.formatMessage({ id: 'claims.reject.confirm', defaultMessage: 'Reject the mission' })}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
        </Button>
      </form>
    </Dialog>
  );
}
