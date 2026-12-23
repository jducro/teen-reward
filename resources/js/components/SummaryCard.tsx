type SummaryCardProps = {
  icon: string
  label: string
  value: number
  tone: 'teal' | 'violet' | 'amber'
  onClick?: () => void
}

export default function SummaryCard({ icon, label, value, tone, onClick }: SummaryCardProps) {
  const className = `summary-card summary-card-${tone}`
  const content = (
    <>
      <span className="summary-card-icon" aria-hidden="true">{icon}</span>
      <span className="summary-card-value">{value}</span>
      <span className="summary-card-label">{label}</span>
    </>
  )

  return onClick
    ? <button type="button" className={className} onClick={onClick}>{content}</button>
    : <div className={className}>{content}</div>
}
