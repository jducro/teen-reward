import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import AppIcon from '../components/AppIcon';
import IconPicker from '../components/IconPicker';
import { rewardIconOptions } from '../spa/iconOptions';
import type { PurchasedReward, Reward, RewardDraft, ShopProps } from '../type';
import { durationToHumanReadable } from '../utils/date';

export default function Shop({
  rewards,
  coins,
  canRedeem,
  canManage,
  busyKey,
  onRedeem,
  onCreate,
  onUpdate,
  onDelete,
}: ShopProps) {
  const intl = useIntl();
  const [purchased, setPurchased] = useState<PurchasedReward | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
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
    setTimeout(() => setPurchased(null), 3000);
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
    <div className="shop-page">
      <div className="shop-header">
        <h2>🛍 {intl.formatMessage({ id: 'shop.title', defaultMessage: 'Shop' })}</h2>
        <div className="shop-coins">
          {canManage
            ? intl.formatMessage({ id: 'shop.manageTitle', defaultMessage: 'Manage rewards' })
            : intl.formatMessage({ id: 'shop.coins', defaultMessage: '💰 {coins} ChoreCoins' }, { coins })}
        </div>
      </div>

      {canManage ? (
        <form className="crud-panel" onSubmit={submitParentForm}>
          <div className="form-field">
            <label>{intl.formatMessage({ id: 'field.icon', defaultMessage: 'Icon' })}</label>
            <IconPicker
              value={form.emoji}
              options={rewardIconOptions}
              onChange={(nextIcon) => setForm((current) => ({ ...current, emoji: nextIcon }))}
            />
          </div>

          <div className="form-field">
            <label>{intl.formatMessage({ id: 'shop.form.rewardType', defaultMessage: 'Reward type' })}</label>
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              {[
                { value: 'physical', label: intl.formatMessage({ id: 'reward.type.physical', defaultMessage: 'Physical' }) },
                { value: 'wifi', label: intl.formatMessage({ id: 'reward.type.wifi', defaultMessage: 'WiFi' }) },
              ].map((type) => (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, type: type.value as 'physical' | 'wifi' }))}
                  className={`crud-type-btn ${form.type === type.value ? 'active' : ''}`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          <div className="crud-row">
            <div className="form-field">
              <label htmlFor="reward-name">{intl.formatMessage({ id: 'shop.form.rewardName', defaultMessage: 'Reward name' })}</label>
              <input
                id="reward-name"
                className="crud-input"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                required
              />
            </div>
            <div className="form-field">
              <label htmlFor="reward-cost">{intl.formatMessage({ id: 'shop.form.pointsCost', defaultMessage: 'Points cost' })}</label>
              <input
                id="reward-cost"
                className="crud-input"
                type="number"
                min={0}
                value={form.pointsCost}
                onChange={(event) =>
                  setForm((current) => ({ ...current, pointsCost: Number(event.target.value) || 0 }))
                }
                required
              />
            </div>
          </div>
          {form.type === 'wifi' && (
            <div className="crud-row">
              <div className="form-field">
                <label htmlFor="reward-duration">{intl.formatMessage({ id: 'shop.form.durationMinutes', defaultMessage: 'Duration (minutes)' })}</label>
                <input
                  id="reward-duration"
                  className="crud-input"
                  type="number"
                  min={1}
                  value={form.durationMinutes}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, durationMinutes: Number(event.target.value) || 1 }))
                  }
                  required
                />
              </div>
            </div>
          )}
          <div className="crud-actions">
            <button
              type="submit"
              className="crud-submit-btn"
              disabled={busyKey === 'reward:create' || (editingId !== null && busyKey === `reward:update:${editingId}`)}
            >
              {editingId
                ? intl.formatMessage({ id: 'common.action.update', defaultMessage: 'Update' })
                : intl.formatMessage({ id: 'shop.form.addReward', defaultMessage: 'Add reward' })}
            </button>
            {editingId ? (
              <button type="button" className="crud-cancel-btn" onClick={resetForm}>
                {intl.formatMessage({ id: 'common.action.cancel', defaultMessage: 'Cancel' })}
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      <div className="shop-grid">
        {rewards.map((reward, i) => {
          const isRedeemBusy = busyKey === `redeem:${reward.id}`;
          const canTeenRedeem = canRedeem && coins >= reward.pointsCost && !isRedeemBusy && !reward.portalOnly;
          const isDeleteBusy = busyKey === `reward:delete:${reward.id}`;

          return (
            <motion.div
              key={reward.id}
              className={`reward-card ${canTeenRedeem || canManage ? 'affordable' : ''}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.07 }}
              whileHover={canTeenRedeem || canManage ? { scale: 1.05 } : {}}
              whileTap={canTeenRedeem ? { scale: 0.95 } : {}}
            >
              <div className="reward-emoji">
                <AppIcon
                  value={reward.emoji}
                  fallback={emojiForReward(reward.name)}
                  className="reward-icon-glyph"
                />
              </div>
              <div className="reward-name">{reward.name}</div>
              <div className="reward-type-badge" style={{
                backgroundColor: reward.type === 'wifi' ? '#06b6d4' : '#f59e0b',
                color: reward.type === 'wifi' ? '#06b6d4' : '#f59e0b',
                opacity: 0.2,
                padding: '2px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 'bold',
                marginTop: '4px',
              }}>
                {reward.type === 'wifi'
                  ? intl.formatMessage({ id: 'reward.type.wifi.badge', defaultMessage: '📡 WiFi' })
                  : intl.formatMessage({ id: 'reward.type.physical.badge', defaultMessage: '🎁 Physical' })}
              </div>
              <div className="reward-cost">💰 {reward.pointsCost}</div>
              {reward.type === 'wifi' && <p className="reward-duration">{durationToHumanReadable(reward.durationMinutes)}</p>}

              {canManage ? (
                <div className="reward-admin-actions">
                  <button
                    type="button"
                    className="task-admin-btn"
                    onClick={() => startEdit(reward)}
                    disabled={isDeleteBusy}
                    aria-label={intl.formatMessage({ id: 'common.action.edit', defaultMessage: 'Edit' })}
                  >
                    ✏️
                  </button>
                  <button
                    type="button"
                    className="task-admin-btn danger"
                    onClick={() => void removeReward(reward.id)}
                    disabled={isDeleteBusy}
                    aria-label={intl.formatMessage({ id: 'common.action.delete', defaultMessage: 'Delete' })}
                  >
                    {isDeleteBusy ? '…' : '🗑'}
                  </button>
                </div>
              ) : (
                <motion.button
                  className="reward-btn"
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
              )}
            </motion.div>
          );
        })}
      </div>

      {!canRedeem && !canManage ? <p className="role-tip">{intl.formatMessage({ id: 'common.accessUnavailable', defaultMessage: 'Access unavailable.' })}</p> : null}

      <AnimatePresence>
        {purchased && (
          <motion.div
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="modal"
              initial={{ scale: 0, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 350, damping: 20 }}
            >
              <motion.div
                className="modal-emoji"
                animate={{ rotate: [0, -10, 10, 0] }}
                transition={{ duration: 0.5, repeat: Infinity }}
              >
                🎁
              </motion.div>
              <h3>{intl.formatMessage({ id: 'shop.modal.success', defaultMessage: 'Redemption successful!' })}</h3>
              <p style={{ color: '#666', marginTop: 4 }}>{intl.formatMessage({ id: 'shop.modal.obtained', defaultMessage: 'You obtained:' })}</p>
              <div style={{ margin: '12px 0' }}>
                <AppIcon value={purchased.emoji} className="modal-reward-icon" />
              </div>
              <div style={{ fontWeight: 800, fontSize: 20 }}>{purchased.name}</div>
              {purchased.voucherCode ? (
                <p className="voucher-code">{intl.formatMessage({ id: 'shop.modal.voucherCode', defaultMessage: 'Code: {code}' }, { code: purchased.voucherCode })}</p>
              ) : null}
            </motion.div>
          </motion.div>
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
