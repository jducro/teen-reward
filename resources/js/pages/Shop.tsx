import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import AppIcon from '../components/AppIcon';
import Button from '../components/Button';
import CelebrationModal from '../components/CelebrationModal';
import { TextField } from '../components/Field';
import IconButton from '../components/IconButton';
import IconPicker from '../components/IconPicker';
import Panel from '../components/Panel';
import RewardRedeemDialog from '../components/RewardRedeemDialog';
import ScreenHeading from '../components/ScreenHeading';
import { rewardIconOptions } from '../spa/iconOptions';
import type { PurchasedReward, Reward, RewardDraft, ShopProps } from '../type';
import { durationToHumanReadable } from '../utils/date';

export default function Shop({
  rewards,
  teens,
  error,
  coins,
  canRedeem,
  canManage,
  busyKey,
  onRedeem,
  onRedeemForTeen,
  onCreate,
  onUpdate,
  onDelete,
}: ShopProps) {
  const intl = useIntl();
  const [purchased, setPurchased] = useState<PurchasedReward | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [redeemingReward, setRedeemingReward] = useState<Reward | null>(null);
  const [form, setForm] = useState<RewardDraft>({
    name: '',
    pointsCost: 50,
    durationMinutes: 60,
    emoji: 'mi:card_giftcard',
    type: 'physical',
  });

  async function buy(reward: Reward) {
    if (coins < reward.pointsCost || !canRedeem || reward.portalOnly) {
      return;
    }

    const result = await onRedeem(reward.id);

    if (!result.ok) {
      return;
    }

    setPurchased({
      name: reward.name,
      emoji: reward.emoji || emojiForReward(reward.name),
      voucherCode: result.voucherCode,
    });
  }

  function startEdit(reward: Reward) {
    setEditingId(reward.id);
    setForm({
      name: reward.name,
      pointsCost: reward.pointsCost,
      durationMinutes: reward.durationMinutes,
      emoji: reward.emoji,
      type: reward.type,
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm({
      name: '',
      pointsCost: 50,
      durationMinutes: 60,
      emoji: 'mi:card_giftcard',
      type: 'physical',
    });
  }

  async function submitParentForm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const payload: RewardDraft = {
      name: form.name.trim(),
      pointsCost: form.pointsCost,
      durationMinutes: form.durationMinutes,
      emoji: form.emoji.trim(),
      type: form.type,
    };

    const success = editingId
      ? await onUpdate(editingId, payload)
      : await onCreate(payload);

    if (success) {
      resetForm();
    }
  }

  async function removeReward(rewardId: number) {
    if (!window.confirm(intl.formatMessage({ id: 'shop.confirmDelete', defaultMessage: 'Delete this reward? Its history will be kept.' }))) {
      return;
    }

    const success = await onDelete(rewardId);

    if (success && editingId === rewardId) {
      resetForm();
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <ScreenHeading title={<>🛍 {intl.formatMessage({ id: 'shop.title', defaultMessage: 'Shop' })}</>}>
        <span className="text-xl text-brand-warm">
          {canManage
            ? intl.formatMessage({ id: 'shop.manageTitle', defaultMessage: 'Manage rewards' })
            : intl.formatMessage({ id: 'shop.coins', defaultMessage: '💰 {coins} ChoreCoins' }, { coins })}
        </span>
      </ScreenHeading>

      {canManage ? (
        <Panel>
          <form className="grid grid-cols-1 gap-3" onSubmit={submitParentForm}>
            <div className="grid gap-1.5">
              <span className="text-[13px] font-bold">{intl.formatMessage({ id: 'field.icon', defaultMessage: 'Icon' })}</span>
              <IconPicker
                value={form.emoji}
                options={rewardIconOptions}
                onChange={(nextIcon) => setForm((current) => ({ ...current, emoji: nextIcon }))}
              />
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
                    onClick={() => setForm((current) => ({ ...current, type: type.value }))}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                id="reward-name"
                label={intl.formatMessage({ id: 'shop.form.rewardName', defaultMessage: 'Reward name' })}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                required
              />
              <TextField
                id="reward-cost"
                label={intl.formatMessage({ id: 'shop.form.pointsCost', defaultMessage: 'Points cost' })}
                type="number"
                min={0}
                value={form.pointsCost}
                onChange={(event) => setForm((current) => ({ ...current, pointsCost: Number(event.target.value) || 0 }))}
                required
              />
            </div>
            {form.type === 'wifi' && (
              <TextField
                id="reward-duration"
                label={intl.formatMessage({ id: 'shop.form.durationMinutes', defaultMessage: 'Duration (minutes)' })}
                type="number"
                min={1}
                value={form.durationMinutes}
                onChange={(event) => setForm((current) => ({ ...current, durationMinutes: Number(event.target.value) || 1 }))}
                required
              />
            )}
            <div className="flex flex-wrap gap-2.5">
              <Button type="submit" disabled={busyKey === 'reward:create' || (editingId !== null && busyKey === `reward:update:${editingId}`)}>
                {editingId
                  ? intl.formatMessage({ id: 'common.action.update', defaultMessage: 'Update' })
                  : intl.formatMessage({ id: 'shop.form.addReward', defaultMessage: 'Add reward' })}
              </Button>
              {editingId ? (
                <Button variant="secondary" onClick={resetForm}>
                  {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
                </Button>
              ) : null}
            </div>
          </form>
        </Panel>
      ) : null}

      <div className="grid grid-cols-2 gap-3.5 min-[900px]:grid-cols-3 min-[1280px]:grid-cols-4">
        {rewards.map((reward, i) => {
          const isRedeemBusy = busyKey === `redeem:${reward.id}`;
          const canTeenRedeem = canRedeem && coins >= reward.pointsCost && !isRedeemBusy && !reward.portalOnly;
          const isDeleteBusy = busyKey === `reward:delete:${reward.id}`;

          return (
            <motion.article
              key={reward.id}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-panel border-2 border-solid bg-white p-4 text-center text-ink shadow-panel ${canTeenRedeem || canManage ? 'border-green-500' : 'border-transparent'}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.07 }}
              whileHover={canTeenRedeem || canManage ? { scale: 1.05 } : {}}
              whileTap={canTeenRedeem ? { scale: 0.95 } : {}}
            >
              <div className="mb-1.5">
                <AppIcon value={reward.emoji} fallback={emojiForReward(reward.name)} className="text-5xl" />
              </div>
              <div className="font-extrabold wrap-anywhere">{reward.name}</div>
              <div className={`rounded-md px-2 py-0.5 text-xs font-bold ${reward.type === 'wifi' ? 'bg-cyan-100 text-cyan-800' : 'bg-warning-soft text-warning'}`}>
                {reward.type === 'wifi'
                  ? intl.formatMessage({ id: 'reward.type.wifi.badge', defaultMessage: '📡 WiFi' })
                  : intl.formatMessage({ id: 'reward.type.physical.badge', defaultMessage: '🎁 Physical' })}
              </div>
              <div className="text-sm font-bold text-brand-warm">💰 {reward.pointsCost}</div>
              {reward.type === 'wifi' && <p className="text-xs text-muted">{durationToHumanReadable(reward.durationMinutes)}</p>}

              {canManage ? (
                <div className="mt-auto flex flex-wrap justify-center gap-2 pt-2">
                  {reward.type === 'physical' ? (
                    <Button variant="approve" className="w-full" disabled={isDeleteBusy} onClick={() => setRedeemingReward(reward)}>
                      {intl.formatMessage({ id: 'shop.action.redeem', defaultMessage: 'Redeem' })}
                    </Button>
                  ) : null}
                  <IconButton
                    icon="mi:edit"
                    label={intl.formatMessage({ id: 'common.action.edit', defaultMessage: 'Edit' })}
                    disabled={isDeleteBusy}
                    onClick={() => startEdit(reward)}
                  />
                  <IconButton
                    icon={isDeleteBusy ? '…' : 'mi:delete'}
                    tone="danger"
                    label={intl.formatMessage({ id: 'common.action.delete', defaultMessage: 'Delete' })}
                    disabled={isDeleteBusy}
                    onClick={() => void removeReward(reward.id)}
                  />
                </div>
              ) : (
                <div className="mt-auto w-full pt-2">
                  <motion.button
                    type="button"
                    className="w-full cursor-pointer rounded-xl border-none bg-linear-135 from-sun to-brand-warm p-2.5 font-sans text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-neutral-soft disabled:bg-none disabled:text-muted"
                    disabled={!canTeenRedeem}
                    onClick={() => void buy(reward)}
                    whileTap={canTeenRedeem ? { scale: 0.9 } : {}}
                  >
                    {isRedeemBusy
                      ? '…'
                      : reward.portalOnly
                        ? intl.formatMessage({ id: 'shop.action.portalOnly', defaultMessage: 'Via the Wi-Fi portal' })
                        : canRedeem
                          ? (coins >= reward.pointsCost
                            ? intl.formatMessage({ id: 'shop.action.redeem', defaultMessage: 'Redeem' })
                            : intl.formatMessage({ id: 'shop.action.notEnough', defaultMessage: 'Not enough' }))
                          : intl.formatMessage({ id: 'shop.action.teenOnly', defaultMessage: 'Teen only' })}
                  </motion.button>
                </div>
              )}
            </motion.article>
          );
        })}
      </div>

      {redeemingReward ? (
        <RewardRedeemDialog
          reward={redeemingReward}
          teens={teens}
          busy={busyKey === `reward:redeem-for-teen:${redeemingReward.id}`}
          error={error}
          onRedeem={onRedeemForTeen}
          onClose={() => setRedeemingReward(null)}
        />
      ) : null}

      {!canRedeem && !canManage ? <p className="text-center text-[13px] text-muted">{intl.formatMessage({ id: 'common.accessUnavailable', defaultMessage: 'Access unavailable.' })}</p> : null}

      <AnimatePresence>
        {purchased && (
          <CelebrationModal key="purchased" enterFrom={{ scale: 0, y: 50 }} onDismiss={() => setPurchased(null)}>
            <motion.div
              className="mb-4 text-[80px]"
              animate={{ rotate: [0, -10, 10, 0] }}
              transition={{ duration: 0.5, repeat: Infinity }}
            >
              🎁
            </motion.div>
            <h3 className="mb-2 text-[26px] font-black">{intl.formatMessage({ id: 'shop.modal.success', defaultMessage: 'Redemption successful!' })}</h3>
            <p className="mt-1 text-muted">{intl.formatMessage({ id: 'shop.modal.obtained', defaultMessage: 'You obtained:' })}</p>
            <div className="my-3">
              <AppIcon value={purchased.emoji} className="text-[40px]" />
            </div>
            <div className="text-xl font-extrabold">{purchased.name}</div>
            {purchased.voucherCode ? (
              <p className="mt-3 text-[13px] font-bold text-muted">{intl.formatMessage({ id: 'shop.modal.voucherCode', defaultMessage: 'Code: {code}' }, { code: purchased.voucherCode })}</p>
            ) : null}
          </CelebrationModal>
        )}
      </AnimatePresence>
    </div>
  );
}

function emojiForReward(name: string) {
  const value = name.toLowerCase();

  if (value.includes('écran') || value.includes('screen')) return '📱';
  if (value.includes('dessert')) return '🍰';
  if (value.includes('parc')) return '🎢';
  if (value.includes('film') || value.includes('popcorn')) return '🎬';
  if (value.includes('dîner') || value.includes('pizza')) return '🍕';
  if (value.includes('voucher') || value.includes('bon')) return '🎟️';
  if (value.includes('sleep')) return '😴';

  return '🎁';
}
