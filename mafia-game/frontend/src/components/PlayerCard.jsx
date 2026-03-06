/**
 * PlayerCard.jsx
 *
 * Displays one player as a playing card.
 *
 * Visibility rules:
 *   • While alive  — suit symbol hidden (shown as ?)
 *   • After death  — suit + role revealed (card "flips")
 *   • Game over    — all roles revealed by the server in public_state
 *
 * Visual states:
 *   • Alive / unknown  — neutral dark card
 *   • Me               — faint white ring highlight
 *   • Dead             — greyed out, struck-through name
 *   • Revealed Mafia   — red tint + ♠
 *   • Revealed Town    — green tint + ♥
 *   • Voted-for        — amber ring (I voted for this person)
 */

export default function PlayerCard({ player, isMe, myTeam, myVote, phase }) {
  const isDead      = !player.is_alive
  const revealed    = isDead && player.role        // role only present when revealed by server
  const isMafia     = player.team === 'mafia'
  const isVotedFor  = myVote === player.id

  // ── Card container class ──────────────────────────────────────────────────
  let containerCls =
    'relative rounded-xl border p-3 text-center transition-all duration-300 select-none '

  if (isDead) {
    containerCls += 'opacity-45 bg-gray-900/40 border-gray-700/40 '
  } else if (isMafia && revealed) {
    containerCls += 'bg-red-950/50 border-red-700 '
  } else if (!isMafia && revealed) {
    containerCls += 'bg-green-950/50 border-green-700 '
  } else if (isMe) {
    containerCls += 'bg-gray-800/80 border-gray-500 ring-1 ring-white/20 '
  } else {
    containerCls += 'bg-gray-800/50 border-gray-700/60 hover:border-gray-500 '
  }

  if (isVotedFor && !isDead) {
    containerCls += 'ring-2 ring-amber-400 '
  }

  return (
    <div className={containerCls}>

      {/* ── Dead badge ── */}
      {isDead && (
        <div className="absolute -top-2 -right-2 w-6 h-6 rounded-full
                        bg-gray-800 border border-gray-600 flex items-center justify-center text-xs">
          💀
        </div>
      )}

      {/* ── "You" badge ── */}
      {isMe && !isDead && (
        <div className="absolute -top-2 -left-2 text-xs px-1.5 py-0.5
                        bg-gray-700 border border-gray-600 rounded-full text-gray-300">
          you
        </div>
      )}

      {/* ── Suit symbol ── */}
      <div className={`text-2xl font-bold mb-1 ${
        revealed
          ? (isMafia ? 'text-red-400' : 'text-green-400')
          : isDead
            ? 'text-gray-700'
            : 'text-gray-600'
      }`}>
        {revealed ? (isMafia ? '♠' : '♥') : '?'}
      </div>

      {/* ── Player name ── */}
      <p className={`font-semibold text-sm leading-tight truncate ${
        isDead ? 'text-gray-600 line-through' : 'text-white'
      }`}>
        {player.name}
      </p>

      {/* ── Role label (only after reveal) ── */}
      {revealed && (
        <p className={`text-xs mt-1 font-medium ${
          isMafia ? 'text-red-400' : 'text-green-400'
        }`}>
          {player.role}
        </p>
      )}

      {/* ── Voted-for indicator ── */}
      {isVotedFor && !isDead && (
        <p className="text-xs text-amber-400 mt-1">your vote</p>
      )}

      {/* ── Online dot ── */}
      <div className={`absolute bottom-2 right-2 w-1.5 h-1.5 rounded-full ${
        player.is_connected && !isDead ? 'bg-green-500' : 'bg-gray-700'
      }`} />
    </div>
  )
}
