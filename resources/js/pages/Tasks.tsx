import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import AppIcon from '../components/AppIcon';
import Button from '../components/Button';
import CelebrationModal from '../components/CelebrationModal';
import ChoreFormDialog from '../components/ChoreFormDialog';
import IconButton from '../components/IconButton';
import ScreenHeading from '../components/ScreenHeading';
import StatusBadge from '../components/StatusBadge';
import type { Claim, Chore, DoneTask, TasksProps } from '../type';

const FILTERS = ['all', 'quick', 'fun', 'big'] as const;
const coinEmojis = ['💰', '🪙', '✨', '⭐', '💎'];

function CoinBurst({ x, y }: { x: number; y: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-300" aria-hidden="true">
      {coinEmojis.map((emoji, i) => (
        <motion.div
          key={i}
          style={{
            position: 'absolute',
            left: x,
            top: y,
            fontSize: 28,
          }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{
            x: (Math.random() - 0.5) * 300,
            y: -200 - Math.random() * 200,
            opacity: 0,
            scale: 0,
            rotate: Math.random() * 360,
          }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        >
          {emoji}
        </motion.div>
      ))}
    </div>
  );
}

export default function Tasks({
  chores,
  coins,
  busyKey,
  canClaim,
  canManage,
  onClaim,
  onCreate,
  onUpdate,
  onDelete,
  error,
}: TasksProps) {
  const intl = useIntl();
  const [filter, setFilter] = useState<typeof FILTERS[number]>('all');
  const [doneTask, setDoneTask] = useState<DoneTask | null>(null);
  const [burstPos, setBurstPos] = useState({ x: 0, y: 0 });
  // 'new' or the id of the mission being edited.
  const [formTarget, setFormTarget] = useState<'new' | number | null>(null);

  const filtered = useMemo(
    () => (filter === 'all' ? chores : chores.filter((task) => task.category === filter)),
    [chores, filter],
  );

  async function complete(task: Chore, event: React.MouseEvent<HTMLButtonElement>) {
    const succeeded = await onClaim(task.id);

    if (!succeeded) {
      return;
    }

    setBurstPos({ x: event.clientX, y: event.clientY });
    setDoneTask({
      id: task.id,
      name: task.title,
      coins: task.pointsValue,
    });
    setTimeout(() => setDoneTask(null), 1600);
  }

  async function removeTask(choreId: number) {
    if (!window.confirm(intl.formatMessage({ id: 'tasks.confirmDelete', defaultMessage: 'Delete this mission? Its history will be kept.' }))) {
      return;
    }

    await onDelete(choreId);
  }

  const filterLabels = {
    all: `✨ ${intl.formatMessage({ id: 'tasks.filter.all', defaultMessage: 'All' })}`,
    quick: `⚡ ${intl.formatMessage({ id: 'tasks.filter.quick', defaultMessage: 'Quick' })}`,
    fun: `🎮 ${intl.formatMessage({ id: 'tasks.filter.fun', defaultMessage: 'Fun' })}`,
    big: `💪 ${intl.formatMessage({ id: 'tasks.filter.big', defaultMessage: 'Big reward' })}`,
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <ScreenHeading
        title={<>🧹 {canManage
          ? intl.formatMessage({ id: 'tasks.title.parent', defaultMessage: 'Missions' })
          : intl.formatMessage({ id: 'tasks.title', defaultMessage: 'My Missions' })}</>}
      >
        {canManage
          ? intl.formatMessage({ id: 'tasks.subtitle.parent', defaultMessage: 'Create, edit and delete missions' })
          : intl.formatMessage({ id: 'tasks.subtitle.teen', defaultMessage: '{coins} ChoreCoins earned' }, { coins })}
      </ScreenHeading>

      {canManage ? (
        <Button className="justify-self-center" onClick={() => setFormTarget('new')}>
          {intl.formatMessage({ id: 'tasks.form.addMission', defaultMessage: 'Add mission' })}
        </Button>
      ) : null}

      {formTarget !== null ? (
        <ChoreFormDialog
          chore={chores.find((chore) => chore.id === formTarget)}
          busyKey={busyKey}
          error={error}
          onCreate={onCreate}
          onUpdate={onUpdate}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <div className="flex gap-2.5 overflow-x-auto p-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`cursor-pointer rounded-full border-2 border-solid border-sun px-4.5 py-2 font-sans text-sm font-bold whitespace-nowrap text-ink ${filter === f ? 'bg-sun' : 'bg-white'}`}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {filterLabels[f]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3.5 min-[900px]:grid-cols-2 min-[1280px]:grid-cols-3">
        <AnimatePresence>
          {filtered.map((task, i) => {
            const status = task.currentClaimStatus ?? undefined;
            const isClaimBusy = busyKey === `claim:${task.id}`;
            const isUnlimited = task.recurrenceType === 'none';
            // A rejected mission can be done again.
            const isDone = !isUnlimited && status !== undefined && status !== 'rejected';
            const claimDisabled = !canClaim || isDone || isClaimBusy;
            const isUpdateBusy = busyKey === `chore:update:${task.id}`;
            const isDeleteBusy = busyKey === `chore:delete:${task.id}`;

            return (
              <motion.article
                key={task.id}
                className="flex items-center gap-3 rounded-panel border-2 border-solid border-transparent bg-white p-4 text-ink shadow-panel hover:border-sun"
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 30 }}
                transition={{ delay: i * 0.06 }}
              >
                <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-cream">
                  <AppIcon value={task.emoji} fallback={iconForChore(task.title)} className="text-[38px]" />
                </div>
                <div className="grid min-w-0 flex-1 justify-items-start gap-1">
                  <div className="text-lg font-extrabold wrap-anywhere">{task.title}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sun px-2.5 py-1 text-[13px] font-bold">+{task.pointsValue} 💰</span>
                    {canManage ? (
                      <StatusBadge status="recurrence">{recurrenceLabel(task, intl)}</StatusBadge>
                    ) : (
                      <StatusBadge status={isUnlimited ? 'available' : status ?? 'available'}>
                        {statusLabel(isUnlimited ? undefined : status, intl)}
                      </StatusBadge>
                    )}
                  </div>
                  {!canManage && status === 'rejected' ? (
                    <p className="text-[13px] font-bold wrap-anywhere text-danger">
                      {task.rejectionReason
                        ? intl.formatMessage({ id: 'tasks.rejected.reason', defaultMessage: 'To redo: {reason}' }, { reason: task.rejectionReason })
                        : intl.formatMessage({ id: 'tasks.rejected.retry', defaultMessage: 'You can do it again.' })}
                    </p>
                  ) : null}
                  {task.description ? <p className="text-[13px] wrap-anywhere text-muted">{task.description}</p> : null}
                </div>

                {canManage ? (
                  <div className="flex shrink-0 gap-2">
                    <IconButton
                      icon="mi:edit"
                      label={intl.formatMessage({ id: 'common.action.edit', defaultMessage: 'Edit' })}
                      disabled={isUpdateBusy || isDeleteBusy}
                      onClick={() => setFormTarget(task.id)}
                    />
                    <IconButton
                      icon={isDeleteBusy ? '…' : 'mi:delete'}
                      tone="danger"
                      label={intl.formatMessage({ id: 'common.action.delete', defaultMessage: 'Delete' })}
                      disabled={isDeleteBusy}
                      onClick={() => void removeTask(task.id)}
                    />
                  </div>
                ) : (
                  <motion.button
                    type="button"
                    className="size-11 shrink-0 cursor-pointer rounded-full border-none bg-linear-135 from-brand to-brand-warm text-xl text-white disabled:cursor-not-allowed disabled:bg-neutral-soft disabled:bg-none disabled:opacity-70"
                    onClick={(event) => void complete(task, event)}
                    whileHover={claimDisabled ? {} : { scale: 1.15 }}
                    whileTap={claimDisabled ? {} : { scale: 0.9 }}
                    disabled={claimDisabled}
                  >
                    {isClaimBusy ? '…' : status === 'pending' ? '⏳' : '✓'}
                  </motion.button>
                )}
              </motion.article>
            );
          })}
        </AnimatePresence>
      </div>

      {!canClaim && !canManage ? <p className="text-center text-[13px] text-muted">{intl.formatMessage({ id: 'common.accessUnavailable', defaultMessage: 'Access unavailable.' })}</p> : null}

      <AnimatePresence>
        {doneTask && (
          <CelebrationModal key="sent" enterFrom={{ scale: 0, rotate: -10 }} onDismiss={() => setDoneTask(null)}>
            <motion.div
              className="mb-4 text-[80px]"
              animate={{ rotate: [0, -15, 15, 0], scale: [1, 1.2, 1] }}
              transition={{ duration: 0.6, repeat: Infinity, repeatDelay: 1 }}
            >
              🎉
            </motion.div>
            <h3 className="mb-2 text-[26px] font-black">{intl.formatMessage({ id: 'tasks.modal.sent', defaultMessage: 'Request sent!' })}</h3>
            <p>{intl.formatMessage({ id: 'tasks.modal.submitted', defaultMessage: 'Mission submitted:' })}</p>
            <p className="mt-1.5 text-lg font-extrabold">{doneTask.name}</p>
            <motion.div
              className="my-3 text-5xl font-black text-sun text-shadow-[2px_2px_0_var(--color-brand-warm)]"
              key={doneTask.id}
              initial={{ scale: 2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 500 }}
            >
              +{doneTask.coins} 💰
            </motion.div>
            <p className="text-[13px] text-muted">{intl.formatMessage({ id: 'tasks.modal.awaitingApproval', defaultMessage: 'Awaiting parental approval ✅' })}</p>
          </CelebrationModal>
        )}
      </AnimatePresence>
      {doneTask ? <CoinBurst x={burstPos.x} y={burstPos.y} /> : null}
    </div>
  );
}

function iconForChore(title: string) {
  const value = title.toLowerCase();

  if (value.includes('linge')) return '🧺';
  if (value.includes('poubelle')) return '🗑';
  if (value.includes('vaisselle')) return '🍽';
  if (value.includes('aspir')) return '🧹';
  if (value.includes('vitre')) return '🪟';
  if (value.includes('chambre')) return '🛏';
  if (value.includes('voiture')) return '🚗';

  return '✅';
}

function statusLabel(status: Claim['status'] | undefined, intl: ReturnType<typeof useIntl>) {
  if (status === 'pending') {
    return intl.formatMessage({ id: 'claim.status.pending', defaultMessage: 'Pending' });
  }

  if (status === 'approved') {
    return intl.formatMessage({ id: 'claim.status.approved', defaultMessage: 'Approved' });
  }

  if (status === 'rejected') {
    return intl.formatMessage({ id: 'claim.status.rejected', defaultMessage: 'Rejected' });
  }

  return intl.formatMessage({ id: 'tasks.status.available', defaultMessage: 'Available' });
}

function recurrenceLabel(chore: Chore, intl: ReturnType<typeof useIntl>) {
  switch (chore.recurrenceType) {
    case 'daily':
      return intl.formatMessage({ id: 'recurrence.daily', defaultMessage: 'Daily' });
    case 'weekly':
      return intl.formatMessage({ id: 'recurrence.weekly', defaultMessage: 'Weekly' });
    case 'monthly':
      return intl.formatMessage({ id: 'recurrence.monthly', defaultMessage: 'Monthly' });
    case 'custom':
      return intl.formatMessage(
        {
          id: 'recurrence.every',
          defaultMessage: '{unit, select, weeks {{count, plural, one {Every week} other {Every # weeks}}} months {{count, plural, one {Every month} other {Every # months}}} other {{count, plural, one {Every day} other {Every # days}}}}',
        },
        { unit: chore.recurrenceUnit ?? 'days', count: chore.recurrenceInterval ?? 1 },
      );
    default:
      return intl.formatMessage({ id: 'recurrence.none', defaultMessage: 'No limit' });
  }
}
