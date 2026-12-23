type SummaryCardProps = {
  icon: string
  label: string
  value: number
  tone: 'teal' | 'violet' | 'amber'
  onClick?: () => void
}

const tones = {
  teal: 'from-teal-500 to-teal-700',
  violet: 'from-violet-500 to-violet-700',
  amber: 'from-amber-500 to-orange-600',
}

export default function SummaryCard({ icon, label, value, tone, onClick }: SummaryCardProps) {
  const className = `flex min-w-0 flex-col rounded-[18px] bg-linear-135 px-3 py-3.5 text-left text-white shadow-panel ${tones[tone]}`
  const content = (
    <>
      <span className="mb-1.5 block text-[22px]" aria-hidden="true">{icon}</span>
      <span className="block text-[28px] leading-none font-black">{value}</span>
      <span className="mt-1 block text-xs opacity-90">{label}</span>
    </>
  )

  return onClick
    ? <button type="button" className={`cursor-pointer border-none font-sans ${className}`} onClick={onClick}>{content}</button>
    : <div className={className}>{content}</div>
}
