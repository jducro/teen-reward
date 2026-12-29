import { useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import Panel from '../components/Panel';
import TeenBanDialog from '../components/TeenBanDialog';
import TeenDeleteDialog from '../components/TeenDeleteDialog';
import TeenFormDialog from '../components/TeenFormDialog';
import type { Teen, TeenDraft } from '../type';

type TeensProps = {
  teens: Teen[];
  busyKey: string;
  canManage: boolean;
  onCreateTeen: (input: TeenDraft) => Promise<boolean>;
  onUpdateTeen: (teenId: number, input: TeenDraft) => Promise<boolean>;
  onDeleteTeen?: (teenId: number) => Promise<void>;
  onSaveBan: (teenId: number, startsAt: string, endsAt: string) => Promise<boolean | null>;
  onCancelBan: (teenId: number, banId: number) => Promise<boolean | null>;
  onRetryBanWifi: (teenId: number, banId: number) => Promise<boolean | null>;
  error?: string;
};

export default function Teens({
  teens,
  busyKey,
  canManage,
  onCreateTeen,
  onUpdateTeen,
  onDeleteTeen,
  onSaveBan,
  onCancelBan,
  onRetryBanWifi,
  error,
}: TeensProps) {
  /** `'new'` while creating a teen, their id while editing one. */
  const [formTarget, setFormTarget] = useState<number | 'new' | null>(null);
  const [banTeenId, setBanTeenId] = useState<number | null>(null);
  const [deletedTeenId, setDeletedTeenId] = useState<number | null>(null);
  const intl = useIntl();

  const orderedTeens = useMemo(
    () => [...teens].sort((left, right) => left.name.localeCompare(right.name)),
    [teens],
  );

  const banTeen = orderedTeens.find((teen) => teen.id === banTeenId);
  const deletedTeen = orderedTeens.find((teen) => teen.id === deletedTeenId);
  const editedTeen = orderedTeens.find((teen) => teen.id === formTarget);

  const totalPoints = useMemo(
    () => orderedTeens.reduce((sum, teen) => sum + teen.pointsBalance, 0),
    [orderedTeens],
  );

  function formatBanDate(value: string, timeZone: string) {
    return new Intl.DateTimeFormat(intl.locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    }).format(new Date(value));
  }

  if (!canManage) {
    return (
      <div className="grid grid-cols-1 gap-4">
        <p className="text-center text-[13px] text-muted">{intl.formatMessage({ id: 'teens.parentOnly', defaultMessage: 'Parent access only.' })}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <header className="text-center">
        <h2 className="text-[28px] font-black text-ink">🧑‍🎓 {intl.formatMessage({ id: 'teens.title', defaultMessage: 'Manage teens' })}</h2>
        <p className="mt-1.5 text-sm font-bold text-muted">{intl.formatMessage({ id: 'teens.summary', defaultMessage: '{count} teen account(s) • {points} total points' }, { count: orderedTeens.length, points: totalPoints })}</p>
      </header>

      <Panel>
        {orderedTeens.length === 0 ? (
          <p className="text-sm font-bold">{intl.formatMessage({ id: 'teens.empty', defaultMessage: 'No teen accounts found.' })}</p>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-0 border-b-2 border-solid border-cream-dark">
                <th scope="col" className="py-2 pr-2">{intl.formatMessage({ id: 'auth.label.name', defaultMessage: 'Name' })}</th>
                <th scope="col" className="px-2 py-2 text-right">{intl.formatMessage({ id: 'field.points', defaultMessage: 'Points' })}</th>
                <th scope="col" className="py-2 pl-2"><span className="sr-only">{intl.formatMessage({ id: 'teens.table.actions', defaultMessage: 'Actions' })}</span></th>
              </tr>
            </thead>
            <tbody>
              {orderedTeens.map((teen) => (
                <tr key={teen.id} className="border-0 border-b border-solid border-cream-dark last:border-b-0">
                  <th scope="row" className="py-2.5 pr-2 text-lg font-extrabold wrap-anywhere">
                    {teen.name}
                    {teen.ban ? (
                      <button
                        type="button"
                        className="mt-1 block cursor-pointer rounded-lg border-none bg-danger-soft px-2 py-1 text-left font-sans text-xs font-bold text-danger"
                        onClick={() => setBanTeenId(teen.id)}
                      >
                        🚫 {teen.ban.active
                          ? intl.formatMessage({ id: 'teens.ban.until', defaultMessage: 'Banned until {date}' }, { date: formatBanDate(teen.ban.endsAtIso, teen.ban.timeZone) })
                          : intl.formatMessage({ id: 'teens.ban.from', defaultMessage: 'Ban from {date}' }, { date: formatBanDate(teen.ban.startsAtIso, teen.ban.timeZone) })}
                      </button>
                    ) : null}
                    {teen.ban?.revokeStatus === 'failed' ? (
                      <div className="mt-1 text-xs font-bold text-danger">
                        <p role="status">
                          {teen.ban.active
                            ? intl.formatMessage({ id: 'teens.ban.wifiRevokeFailed', defaultMessage: 'Wi-Fi access could not be revoked.' })
                            : intl.formatMessage({ id: 'teens.ban.wifiShortenFailed', defaultMessage: 'Wi-Fi access could not be shortened.' })}
                        </p>
                        <button
                          type="button"
                          className="mt-1.5 min-h-11 cursor-pointer whitespace-nowrap rounded-full border-2 border-solid border-danger bg-white px-2 sm:px-4 font-sans text-sm font-bold text-danger disabled:cursor-not-allowed disabled:opacity-70"
                          aria-label={intl.formatMessage({ id: 'teens.ban.retryWifiFor', defaultMessage: 'Retry the Wi-Fi change for {name}' }, { name: teen.name })}
                          disabled={busyKey === `teen:ban:${teen.id}`}
                          onClick={() => void onRetryBanWifi(teen.id, teen.ban!.id)}
                        >
                          {intl.formatMessage({ id: 'teens.ban.retryWifi', defaultMessage: 'Retry' })}
                        </button>
                      </div>
                    ) : null}
                  </th>
                  <td className="px-2 py-2.5 text-right text-lg font-bold">{intl.formatNumber(teen.pointsBalance)}</td>
                  <td className="py-2.5 pl-2">
                    <div className="flex items-center justify-end gap-2">
                      <IconButton
                        icon="mi:edit"
                        label={intl.formatMessage({ id: 'teens.form.editTitle', defaultMessage: 'Edit {name}' }, { name: teen.name })}
                        onClick={() => setFormTarget(teen.id)}
                      />
                      <IconButton
                        icon="mi:block"
                        label={teen.ban
                          ? intl.formatMessage({ id: 'teens.ban.manage', defaultMessage: 'Manage the ban of {name}' }, { name: teen.name })
                          : intl.formatMessage({ id: 'teens.ban.new', defaultMessage: 'Ban {name}' }, { name: teen.name })}
                        onClick={() => setBanTeenId(teen.id)}
                      />
                      {onDeleteTeen ? (
                        <IconButton
                          icon="mi:delete"
                          tone="danger"
                          label={intl.formatMessage({ id: 'teens.delete.label', defaultMessage: 'Delete {name}' }, { name: teen.name })}
                          onClick={() => setDeletedTeenId(teen.id)}
                        />
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Button className="justify-self-start" onClick={() => setFormTarget('new')}>
          {intl.formatMessage({ id: 'teens.form.addTeen', defaultMessage: 'Add teen' })}
        </Button>
      </Panel>

      {formTarget === 'new' || editedTeen ? (
        <TeenFormDialog
          key={formTarget}
          teen={editedTeen}
          busyKey={busyKey}
          error={error}
          onCreateTeen={onCreateTeen}
          onUpdateTeen={onUpdateTeen}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      {deletedTeen && onDeleteTeen ? (
        <TeenDeleteDialog
          key={deletedTeen.id}
          teen={deletedTeen}
          busy={busyKey === `teen:delete:${deletedTeen.id}`}
          error={error}
          onDeleteTeen={onDeleteTeen}
          onClose={() => setDeletedTeenId(null)}
        />
      ) : null}

      {banTeen ? (
        <TeenBanDialog
          key={banTeen.id}
          teen={banTeen}
          busy={busyKey === `teen:ban:${banTeen.id}`}
          error={error}
          onSave={onSaveBan}
          onCancelBan={onCancelBan}
          onClose={() => setBanTeenId(null)}
        />
      ) : null}
    </div>
  );
}
