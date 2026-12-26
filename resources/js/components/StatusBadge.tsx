import type { ReactNode } from 'react';

const tones = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-neutral-soft text-neutral',
};

const toneByStatus: Record<string, keyof typeof tones> = {
  active: 'success',
  approved: 'success',
  fulfilled: 'success',
  pending: 'warning',
  awaiting_delivery: 'warning',
  pending_approval: 'warning',
  rejected: 'danger',
  failed: 'danger',
};

/** Status label of a claim, a redemption or a device. */
export default function StatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1.5 text-xs font-extrabold first-letter:uppercase ${tones[toneByStatus[status] ?? 'neutral']}`}>
      {children}
    </span>
  );
}
