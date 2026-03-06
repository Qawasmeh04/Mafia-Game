/**
 * VotingPanel.jsx
 *
 * Shown during the DAY phase. Lets living players cast or update their
 * elimination vote. Displays live vote bars so everyone can see the tally.
 * The host can force-resolve at any time.
 */

import { useState } from 'react'

export default function VotingPanel({
  players,
  playerId,
  isAlive,
  votes,
  isHost,
  onVote,
  onResolveDay,
}) {
  const [target,  setTarget]  = useState('')
  const [loading, setLoading] = useState(false)
  const [resolving, setResolving] = useState(false)

  const living   = players.filter((p) => p.is_alive)
  const myVote   = votes?.[playerId]
  const castVotes = Object.keys(votes ?? {}).length

  // ── Tally votes ───────────────────────────────────────────────────────────
  const tally = {}
  for (const tid of Object.values(votes ?? {})) {
    tally[tid] = (tally[tid] ?? 0) + 1
  }
  const maxTally = Math.max(0, ...Object.values(tally))

  const handleVote = async () => {
    if (!target) return
    setLoading(true)
    try {
      await onVote(target)
    } finally {
      setLoading(false)
      setTarget('')
    }
  }

  const handleResolve = async () => {
    setResolving(true)
    try { await onResolveDay() } finally { setResolving(false) }
  }

  return (
    <div className="space-y-4">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-amber-400 text-lg">☀️</span>
          <h3 className="font-semibold text-amber-300">Town Vote</h3>
        </div>
        <span className="text-xs text-gray-500">
          {castVotes} / {living.length} votes cast
        </span>
      </div>

      {/* ── Vote bars ── */}
      <div className="card p-3 space-y-2">
        {living.map((p) => {
          const count  = tally[p.id] ?? 0
          const pct    = living.length > 0 ? (count / living.length) * 100 : 0
          const isTop  = count > 0 && count === maxTally
          const iVoted = myVote === p.id

          return (
            <div key={p.id} className="flex items-center gap-2 text-sm">
              {/* Name */}
              <span className={`w-24 truncate ${iVoted ? 'text-amber-300' : 'text-gray-300'}`}>
                {p.name}
              </span>

              {/* Bar */}
              <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isTop ? 'bg-amber-500' : 'bg-gray-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Count */}
              <span className={`w-4 text-right text-xs ${isTop ? 'text-amber-400' : 'text-gray-500'}`}>
                {count || ''}
              </span>

              {/* My vote marker */}
              {iVoted && (
                <span className="text-amber-400 text-xs">✓</span>
              )}
            </div>
          )
        })}
      </div>

      {/* ── Vote action ── */}
      {isAlive && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <select
              className="select-field flex-1"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">
                {myVote ? '— Change vote —' : '— Vote to eliminate —'}
              </option>
              {living
                .filter((p) => p.id !== playerId)
                .map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
            </select>
            <button
              onClick={handleVote}
              disabled={!target || loading}
              className="btn-amber px-5"
            >
              {loading ? '…' : myVote ? 'Change' : 'Vote'}
            </button>
          </div>

          {myVote && (
            <p className="text-xs text-gray-500 text-center">
              You voted for{' '}
              <span className="text-amber-300">
                {players.find((p) => p.id === myVote)?.name ?? '?'}
              </span>
              . You can change your vote until the host resolves.
            </p>
          )}
        </div>
      )}

      {!isAlive && (
        <p className="text-center text-gray-500 text-sm py-1">
          💀 Eliminated players may not vote.
        </p>
      )}

      {/* ── Host resolve ── */}
      {isHost && (
        <div className="text-center pt-1">
          <button
            onClick={handleResolve}
            disabled={resolving}
            className="btn-amber px-10"
          >
            {resolving ? 'Resolving…' : 'Resolve Vote (Host)'}
          </button>
        </div>
      )}
    </div>
  )
}
