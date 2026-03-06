/**
 * ActionPanel.jsx
 *
 * Shown during the NIGHT phase. Renders a role-appropriate action widget:
 *
 *   Mafia (any)  — choose a player to kill
 *   Detective    — choose a player to investigate
 *   Doctor       — choose a player to protect (can target self)
 *   Citizen      — passive waiting message
 *   Dead player  — eliminated message
 *
 * The host always sees a "Resolve Night" button they can press once satisfied
 * that all active roles have acted.
 */

import { useState } from 'react'

// Role → action metadata
const ROLE_ACTION = {
  'Mafia Ace':  { action: 'kill',        label: 'Choose Kill Target',       icon: '🗡️',  color: 'red'   },
  'Mafia King': { action: 'kill',        label: 'Choose Kill Target',       icon: '🗡️',  color: 'red'   },
  'Mafia Jack': { action: 'kill',        label: 'Choose Kill Target',       icon: '🗡️',  color: 'red'   },
  'Mafia':      { action: 'kill',        label: 'Choose Kill Target',       icon: '🗡️',  color: 'red'   },
  'Detective':  { action: 'investigate', label: 'Choose Player to Reveal',  icon: '🔍',  color: 'blue'  },
  'Doctor':     { action: 'protect',     label: 'Choose Player to Protect', icon: '💊',  color: 'green' },
}

// Tailwind colour tokens per action colour key
const COLOR_TOKENS = {
  red:   { border: 'border-red-800',   bg: 'bg-red-950/50',   text: 'text-red-300',   btn: 'bg-red-700   hover:bg-red-600'   },
  blue:  { border: 'border-blue-800',  bg: 'bg-blue-950/50',  text: 'text-blue-300',  btn: 'bg-blue-700  hover:bg-blue-600'  },
  green: { border: 'border-green-800', bg: 'bg-green-950/50', text: 'text-green-300', btn: 'bg-green-700 hover:bg-green-600' },
}

export default function ActionPanel({
  myRole,
  myTeam,
  isAlive,
  players,
  playerId,
  nightDone,
  isHost,
  onAction,
  onResolveNight,
}) {
  const [target,    setTarget]    = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading,   setLoading]   = useState(false)

  const config = ROLE_ACTION[myRole]

  // Players available to target (alive; exclude self unless Doctor)
  const targets = players.filter(
    (p) => p.is_alive && (config?.action === 'protect' || p.id !== playerId),
  )

  // Has this role's slot already been filled on the server?
  const slotFilled =
    (myTeam === 'mafia'        && nightDone?.kill)        ||
    (myRole  === 'Detective'   && nightDone?.investigate) ||
    (myRole  === 'Doctor'      && nightDone?.protect)

  const isDone = slotFilled || submitted

  const handleSubmit = async () => {
    if (!target) return
    setLoading(true)
    try {
      await onAction(config.action, target)
      setSubmitted(true)
    } finally {
      setLoading(false)
      setTarget('')
    }
  }

  // ── Dead player ───────────────────────────────────────────────────────────
  if (!isAlive) {
    return (
      <div className="text-center py-4 space-y-1">
        <div className="text-3xl">💀</div>
        <p className="text-gray-500 text-sm">You have been eliminated.</p>
        <p className="text-gray-600 text-xs">Watch silently while the living decide their fate.</p>
      </div>
    )
  }

  // ── Citizen — no night action ──────────────────────────────────────────────
  if (!config) {
    return (
      <div className="text-center py-4 space-y-1">
        <div className="text-3xl">🌙</div>
        <p className="text-gray-300 font-medium">The night is long.</p>
        <p className="text-gray-500 text-sm">
          As a Citizen, you wait for dawn…
        </p>
        {isHost && <HostResolveButton nightDone={nightDone} onResolveNight={onResolveNight} />}
      </div>
    )
  }

  // ── Active role (Mafia / Detective / Doctor) ───────────────────────────────
  const tok = COLOR_TOKENS[config.color]

  return (
    <div className="space-y-3">

      {/* Action card */}
      <div className={`rounded-xl border p-4 ${tok.border} ${tok.bg}`}>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xl">{config.icon}</span>
          <h3 className={`font-semibold ${tok.text}`}>{config.label}</h3>
        </div>

        {isDone ? (
          <p className={`text-sm ${tok.text} opacity-70`}>
            ✓ Action submitted — waiting for the night to end…
          </p>
        ) : (
          <div className="space-y-2">
            <select
              className="select-field"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">— Select a player —</option>
              {targets.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <button
              onClick={handleSubmit}
              disabled={!target || loading}
              className={`w-full py-2 rounded-lg text-white font-semibold
                          transition-colors disabled:opacity-40 disabled:cursor-not-allowed
                          ${tok.btn}`}
            >
              {loading
                ? 'Submitting…'
                : `Confirm ${config.action.charAt(0).toUpperCase()}${config.action.slice(1)}`}
            </button>
          </div>
        )}
      </div>

      {/* Host controls */}
      {isHost && <HostResolveButton nightDone={nightDone} onResolveNight={onResolveNight} />}
    </div>
  )
}

// ── Sub-component: host night-resolve button ──────────────────────────────────

function HostResolveButton({ nightDone, onResolveNight }) {
  const [loading, setLoading] = useState(false)

  const handleResolve = async () => {
    setLoading(true)
    try { await onResolveNight() } finally { setLoading(false) }
  }

  return (
    <div className="border border-gray-700/60 rounded-xl p-3 space-y-2 bg-gray-900/40">
      {/* Status indicators */}
      <div className="flex justify-center gap-4 text-xs text-gray-500">
        <span>Kill {nightDone?.kill        ? '✓' : '…'}</span>
        <span>Protect {nightDone?.protect  ? '✓' : '…'}</span>
        <span>Invest. {nightDone?.investigate ? '✓' : '…'}</span>
      </div>
      <div className="text-center">
        <button
          onClick={handleResolve}
          disabled={loading}
          className="btn-primary text-sm px-8"
        >
          {loading ? 'Resolving…' : 'Resolve Night (Host)'}
        </button>
      </div>
    </div>
  )
}
