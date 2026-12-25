import AppIcon from './AppIcon';

const tones = {
  neutral: 'border-cream-dark bg-white text-ink',
  danger: 'border-danger-soft bg-danger-soft text-danger',
};

type IconButtonProps = {
  icon: string;
  label: string;
  tone?: keyof typeof tones;
  disabled?: boolean;
  onClick: () => void;
};

/** A round button showing only an icon; its label is read aloud and shown on hover. */
export default function IconButton({ icon, label, tone = 'neutral', disabled, onClick }: IconButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-solid disabled:cursor-not-allowed disabled:opacity-70 ${tones[tone]}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="flex" aria-hidden="true">
        <AppIcon value={icon} />
      </span>
    </button>
  );
}
