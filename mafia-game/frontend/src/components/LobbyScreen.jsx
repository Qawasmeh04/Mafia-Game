/**
 * LobbyScreen.jsx
 *
 * Two views:
 *   1. Pre-join  — tab-switcher between "Create Game" and "Join Game" forms
 *   2. In-lobby  — player list, room code display, host Start button
 */

import { useState } from 'react'

export default function LobbyScreen({ gameState, playerId, roomId, actions, setError }) {
  const [tab,        setTab]        = useState('create')  // 'create' | 'join'
  const [hostName,   setHostName]   = useState('')
  const [joinName,   setJoinName]   = useState('')
  const [joinRoomId, setJoinRoomId] = useState('')
  const [loading,    setLoading]    = useState(false)

  const players = gameState ? Object.values(gameState.players) : []
  const isHost  = gameState?.host_id === playerId

  // ── Form handlers ─────────────────────────────────────────────────────────

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!hostName.trim()) return
    setLoading(true)
    try {
      await actions.createGame(hostName.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleJoin = async (e) => {
    e.preventDefault()
    if (!joinName.trim() || !joinRoomId.trim()) return
    setLoading(true)
    try {
      await actions.joinGame(joinRoomId.trim().toUpperCase(), joinName.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleStart = async () => {
    try {
      await actions.startGame()
    } catch (err) {
      setError(err.message)
    }
  }

  // ── In-lobby view (player has joined a room) ──────────────────────────────

  if (roomId && gameState) {
    const needMore = Math.max(0, 3 - players.length)

    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md space-y-5 animate-fade-in">

          {/* Room Code */}
          <div className="text-center">
            <p className="text-gray-500 text-xs uppercase tracking-[0.25em] mb-2">
              Room Code — share with friends
            </p>
            <div className="inline-block bg-gray-900 border border-gray-700 rounded-2xl px-8 py-4">
              <span className="text-5xl font-black tracking-[0.2em] text-red-400 font-mono">
                {roomId}
              </span>
            </div>
          </div>

          {/* Player list */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs text-gray-400 uppercase tracking-widest">
                Players
              </h2>
              <span className="text-xs text-gray-500">{players.length} joined</span>
            </div>

            <ul className="space-y-2">
              {players.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-1">
                  {/* Online indicator */}
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    p.is_connected ? 'bg-green-400' : 'bg-gray-600'
                  }`} />

                  <span className="text-white flex-1">{p.name}</span>

                  {p.id === gameState.host_id && (
                    <span className="text-xs font-semibold text-yellow-400 px-2 py-0.5
                                     bg-yellow-400/10 rounded-full border border-yellow-400/30">
                      HOST
                    </span>
                  )}
                  {p.id === playerId && p.id !== gameState.host_id && (
                    <span className="text-xs text-gray-500">you</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Role preview */}
          <div className="card p-3 text-xs text-gray-500 flex gap-4 justify-center">
            <span>♠ 20% Mafia</span>
            <span className="text-gray-700">|</span>
            <span>♥ 80% Town</span>
            <span className="text-gray-700">|</span>
            <span>Min 3 players</span>
          </div>

          {/* Start button (host only) */}
          {isHost ? (
            <button
              onClick={handleStart}
              disabled={players.length < 3}
              className="btn-primary w-full py-3 text-base"
            >
              {needMore > 0
                ? `Waiting for ${needMore} more player${needMore !== 1 ? 's' : ''}…`
                : 'Start Game ▶'}
            </button>
          ) : (
            <p className="text-center text-gray-500 text-sm py-2 animate-pulse-slow">
              Waiting for the host to start the game…
            </p>
          )}
        </div>
      </div>
    )
  }

  // ── Pre-join view ─────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6 animate-fade-in">

        {/* Header */}
        <div className="text-center">
          <div className="text-7xl mb-3 select-none">🂡</div>
          <h1 className="text-4xl font-black tracking-tight text-white">MAFIA</h1>
          <p className="text-gray-500 text-sm mt-1">The Social Deduction Card Game</p>
        </div>

        {/* Tab switcher */}
        <div className="flex rounded-xl bg-gray-900 p-1 border border-gray-800">
          {['create', 'join'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                tab === t
                  ? 'bg-gray-700 text-white shadow'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {t === 'create' ? 'Create Room' : 'Join Room'}
            </button>
          ))}
        </div>

        {/* Create Game */}
        {tab === 'create' && (
          <form onSubmit={handleCreate} className="card p-6 space-y-4 animate-fade-in">
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">
                Your Name
              </label>
              <input
                className="input-field"
                placeholder="Enter your name"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                maxLength={20}
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={loading || !hostName.trim()}
              className="btn-primary w-full py-3"
            >
              {loading ? 'Creating room…' : 'Create Room'}
            </button>
          </form>
        )}

        {/* Join Game */}
        {tab === 'join' && (
          <form onSubmit={handleJoin} className="card p-6 space-y-4 animate-fade-in">
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">
                Room Code
              </label>
              <input
                className="input-field font-mono text-center text-xl tracking-[0.3em] uppercase"
                placeholder="XXXXXX"
                value={joinRoomId}
                onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
                maxLength={6}
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 uppercase tracking-wider mb-1.5">
                Your Name
              </label>
              <input
                className="input-field"
                placeholder="Enter your name"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                maxLength={20}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !joinName.trim() || joinRoomId.length < 6}
              className="btn-primary w-full py-3"
            >
              {loading ? 'Joining…' : 'Join Room'}
            </button>
          </form>
        )}

        {/* Quick rules reference */}
        <div className="card p-4 text-sm space-y-2">
          <p className="text-gray-300 font-semibold text-xs uppercase tracking-wider mb-2">
            How to Play
          </p>
          <p className="text-gray-400">
            <span className="text-gray-200">♠ Mafia (20%)</span> — eliminate town each night.
            Ace leads; King &amp; Jack are backups if caught.
          </p>
          <p className="text-gray-400">
            <span className="text-red-400">♥ Detective</span> — investigate one player each night.
          </p>
          <p className="text-gray-400">
            <span className="text-green-400">♥ Doctor</span> — protect one player from death each night.
          </p>
          <p className="text-gray-400">
            <span className="text-gray-300">♥ Citizens</span> — vote out Mafia during the day.
          </p>
          <p className="text-gray-600 text-xs mt-1">
            Town wins when all Mafia are eliminated.
            Mafia wins when they match or outnumber Town.
          </p>
        </div>
      </div>
    </div>
  )
}
