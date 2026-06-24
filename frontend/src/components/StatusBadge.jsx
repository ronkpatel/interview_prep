const BADGE_STYLES = {
  not_started: { background: '#F3F4F6', color: '#9CA3AF', border: '1px solid #E5E7EB' },
  learned:     { background: '#EDE9FE', color: '#7C3AED', border: '1px solid #DDD6FE' },
  attempted:   { background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' },
}
const BADGE_LABELS = {
  not_started: '○ not started',
  learned:     '◆ learned',
  attempted:   '✦ attempted',
}

export function StatusBadge({ state }) {
  return (
    <span
      style={BADGE_STYLES[state]}
      className="text-xs px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap"
    >
      {BADGE_LABELS[state]}
    </span>
  )
}
