import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import AppIcon from '../components/AppIcon';
import Button from '../components/Button';
import CelebrationModal from '../components/CelebrationModal';
import IconButton from '../components/IconButton';
import RedeemConfirmDialog from '../components/RedeemConfirmDialog';
import RewardFormDialog from '../components/RewardFormDialog';
import RewardRedeemDialog from '../components/RewardRedeemDialog';
import ScreenHeading from '../components/ScreenHeading';
import type { PurchasedReward, Reward, ShopProps } from '../type';
import { durationToHumanReadable } from '../utils/date';
import { nextPeriodLabel, rewardFrequencyLabel } from '../utils/rewardFrequency';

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
  // 'new' or the id of the reward being edited.
  const [formTarget, setFormTarget] = useState<'new' | number | null>(null);
  /** The reward a teen is about to spend their points on. */
  const [confirmedReward, setConfirmedReward] = useState<Reward | null>(null);
  const [redeemingReward, setRedeemingReward] = useState<Reward | null>(null);

  async function buy(reward: Reward): Promise<boolean> {
    const result = await onRedeem(reward.id);

    if (!result.ok) {
      return false;
    }

    setConfirmedReward(null);
    setPurchased({
      name: reward.name,
      emoji: reward.emoji || emojiForReward(reward.name),
      voucherCode: result.voucherCode,
    });

    return true;
  }

  async function removeReward(rewardId: number) {
    if (!window.confirm(intl.formatMessage({ id: 'shop.confirmDelete', defaultMessage: 'Delete this reward? Its history will be kept.' }))) {
      return;
    }

    await onDelete(rewardId);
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
        <Button className="justify-self-center" onClick={() => setFormTarget('new')}>
          {intl.formatMessage({ id: 'shop.form.addReward', defaultMessage: 'Add reward' })}
        </Button>
      ) : null}

      {rewards.length === 0 ? (
        <p className="text-center text-sm font-bold text-muted">{intl.formatMessage({ id: 'shop.empty', defaultMessage: 'No rewards yet.' })}</p>
      ) : null}

      <div className="grid grid-cols-2 gap-3.5 min-[900px]:grid-cols-3 min-[1280px]:grid-cols-4">
        {rewards.map((reward, i) => {
          const isRedeemBusy = busyKey === `redeem:${reward.id}`;
          const isLimitReached = canRedeem && reward.limitReachedBy.length > 0;
          const canTeenRedeem = canRedeem && !isLimitReached && coins >= reward.pointsCost && !isRedeemBusy && !reward.portalOnly;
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

              {reward.frequency !== 'none' ? (
                <p className="text-xs text-muted">🔁 {rewardFrequencyLabel(intl, reward.frequency)}</p>
              ) : null}
              {isLimitReached ? (
                <p className="text-xs font-bold text-ink">
                  {intl.formatMessage({ id: 'shop.availableAgain', defaultMessage: 'Back on {date}' }, { date: nextPeriodLabel(intl, reward) })}
                </p>
              ) : null}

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
                    onClick={() => setFormTarget(reward.id)}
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
                    onClick={() => setConfirmedReward(reward)}
                    whileTap={canTeenRedeem ? { scale: 0.9 } : {}}
                  >
                    {isRedeemBusy
                      ? '…'
                      : isLimitReached
                        ? intl.formatMessage({ id: 'shop.action.limitReached', defaultMessage: 'Already redeemed' })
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

      {formTarget !== null ? (
        <RewardFormDialog
          reward={rewards.find((reward) => reward.id === formTarget)}
          busyKey={busyKey}
          error={error}
          onCreate={onCreate}
          onUpdate={onUpdate}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      {confirmedReward ? (
        <RedeemConfirmDialog
          reward={confirmedReward}
          coins={coins}
          busy={busyKey === `redeem:${confirmedReward.id}`}
          error={error}
          onConfirm={() => buy(confirmedReward)}
          onClose={() => setConfirmedReward(null)}
        />
      ) : null}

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
            <Button className="mt-5 w-full" onClick={() => setPurchased(null)}>
              {intl.formatMessage({ id: 'common.action.close', defaultMessage: 'Close' })}
            </Button>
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
