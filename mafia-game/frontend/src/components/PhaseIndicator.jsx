/**
 * PhaseIndicator.jsx
 *
 * Small pill-shaped badge showing the current game phase.
 * Displayed in the GameBoard header.
 */

const PHASE_CONFIG = {
  lobby:     { icon: '🎴', label: 'Lobby',   pill: 'bg-gray-800   text-gray-300   border-gray-700' },
  night:     { icon: '🌙', label: 'Night',   pill: 'bg-indigo-900 text-indigo-300 border-indigo-700' },
  day:       { icon: '☀️', label: 'Day',     pill: 'bg-amber-900  text-amber-300  border-amber-700'  },
  game_over: { icon: '🏁', label: 'Ended',   pill: 'bg-gray-900   text-gray-400   border-gray-700'  },
}

export default function PhaseIndicator({ phase, round }) {
  const { icon, label, pill } = PHASE_CONFIG[phase] ?? PHASE_CONFIG.lobby

  return (
    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold ${pill}`}>
      <span className="text-base leading-none">{icon}</span>
      <span>{label}</span>
      {round > 0 && (
        <span className="opacity-60 text-xs ml-0.5">R{round}</span>
      )}
    </div>
  )
}
