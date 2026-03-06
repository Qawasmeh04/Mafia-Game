/**
 * App.jsx — Root component
 *
 * Owns:
 *   • WebSocket lifecycle (connect / disconnect / keep-alive ping)
 *   • Global game state (public + private)
 *   • All API action helpers (exposed to child components via props)
 *   • Top-level screen routing: lobby ↔ game board
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import LobbyScreen from './components/LobbyScreen'
import GameBoard   from './components/GameBoard'

// In development the Vite proxy rewrites these automatically.
// Override via VITE_API_URL / VITE_WS_URL env-vars for production.
const API_BASE = import.meta.env.VITE_API_URL ?? ''
const WS_BASE  = import.meta.env.VITE_WS_URL  ?? `ws://${window.location.host}`

export default function App() {
  // ── Identity ──────────────────────────────────────────────────────────────
  const [roomId,   setRoomId]   = useState(null)
  const [playerId, setPlayerId] = useState(null)

  // ── Game state ────────────────────────────────────────────────────────────
  const [gameState,           setGameState]           = useState(null)
  const [privateInfo,         setPrivateInfo]         = useState(null)
  const [investigationResult, setInvestigationResult] = useState(null)
  const [nightResult,         setNightResult]         = useState(null)

  // ── UI state ──────────────────────────────────────────────────────────────
  const [error,       setError]       = useState(null)
  const [wsConnected, setWsConnected] = useState(false)

  const wsRef   = useRef(null)
  const pingRef = useRef(null)

  // ── WebSocket ─────────────────────────────────────────────────────────────

  const connectWS = useCallback((rId, pId) => {
    // Close any existing socket before opening a new one
    wsRef.current?.close()

    const ws = new WebSocket(`${WS_BASE}/ws/${rId}/${pId}`)
    wsRef.current = ws

    ws.onopen = () => {
      setWsConnected(true)
      // Keep-alive ping every 25 s to prevent idle timeouts
      pingRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('ping')
      }, 25_000)
    }

    ws.onmessage = ({ data }) => {
      if (data === 'pong') return         // keep-alive reply

      let msg
      try { msg = JSON.parse(data) } catch { return }

      switch (msg.type) {
        case 'game_state':
          setGameState(msg.data)
          break
        case 'private_info':
          setPrivateInfo(msg.data)
          break
        case 'investigation_result':
          setInvestigationResult(msg.data)
          break
        case 'night_resolved':
          setNightResult(msg.data)
          break
        // player_connected / player_disconnected / action_submitted are
        // implicitly handled by the next game_state broadcast
        default:
          break
      }
    }

    ws.onclose = () => {
      setWsConnected(false)
      clearInterval(pingRef.current)
    }

    ws.onerror = () => setError('WebSocket connection error. Is the backend running?')
  }, [])

  // Cleanup on unmount
  useEffect(() => () => {
    wsRef.current?.close()
    clearInterval(pingRef.current)
  }, [])

  // ── API helper ────────────────────────────────────────────────────────────

  const api = async (path, opts = {}) => {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.detail ?? `Request failed (${res.status})`)
    }
    return res.json()
  }

  // ── Game actions (passed to child components) ─────────────────────────────

  const actions = {
    /** Create a new room. Stores credentials and opens the WebSocket. */
    createGame: async (hostName) => {
      const data = await api('/game/create', {
        method: 'POST',
        body:   JSON.stringify({ host_name: hostName }),
      })
      setRoomId(data.room_id)
      setPlayerId(data.player_id)
      connectWS(data.room_id, data.player_id)
      return data
    },

    /** Join an existing room by code. */
    joinGame: async (rId, playerName) => {
      const data = await api(`/game/${rId}/join`, {
        method: 'POST',
        body:   JSON.stringify({ player_name: playerName }),
      })
      setRoomId(rId)
      setPlayerId(data.player_id)
      connectWS(rId, data.player_id)
    },

    /** Host-only: deal cards and begin. */
    startGame: () =>
      api(`/game/${roomId}/start?host_id=${playerId}`, { method: 'POST' }),

    /** Mafia kill / Doctor protect / Detective investigate. */
    submitNightAction: (action, targetId) =>
      api(`/game/${roomId}/night-action`, {
        method: 'POST',
        body:   JSON.stringify({ player_id: playerId, action, target_id: targetId }),
      }),

    /** Host-only: apply night actions, advance to Day. */
    resolveNight: () =>
      api(`/game/${roomId}/resolve-night?host_id=${playerId}`, { method: 'POST' }),

    /** Cast or overwrite a day vote. */
    submitVote: (targetId) =>
      api(`/game/${roomId}/vote`, {
        method: 'POST',
        body:   JSON.stringify({ voter_id: playerId, target_id: targetId }),
      }),

    /** Host-only: tally votes, eliminate, advance to Night. */
    resolveDay: () =>
      api(`/game/${roomId}/resolve-day?host_id=${playerId}`, { method: 'POST' }),
  }

  // ── Render ────────────────────────────────────────────────────────────────

  // Show the game board once the game has started (phase != lobby)
  const inGame = gameState?.phase && gameState.phase !== 'lobby'

  return (
    <div className="min-h-screen bg-gray-950 text-white">

      {/* Global error toast */}
      {error && (
        <div className="fixed top-4 right-4 z-50 animate-slide-up
                        bg-red-900/90 border border-red-700 text-white
                        px-4 py-3 rounded-xl shadow-xl max-w-sm flex items-start gap-3">
          <span className="flex-1 text-sm">{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-red-300 hover:text-white transition-colors mt-0.5"
          >✕</button>
        </div>
      )}

      {/* WebSocket disconnection banner (subtle) */}
      {!wsConnected && roomId && (
        <div className="fixed top-0 inset-x-0 z-40 bg-yellow-900/80 text-yellow-200
                        text-xs text-center py-1 tracking-wide">
          Reconnecting…
        </div>
      )}

      {!inGame ? (
        <LobbyScreen
          gameState={gameState}
          playerId={playerId}
          roomId={roomId}
          actions={actions}
          setError={setError}
        />
      ) : (
        <GameBoard
          gameState={gameState}
          privateInfo={privateInfo}
          playerId={playerId}
          investigationResult={investigationResult}
          nightResult={nightResult}
          onDismissNightResult={() => setNightResult(null)}
          onDismissInvestigation={() => setInvestigationResult(null)}
          actions={actions}
          setError={setError}
        />
      )}
    </div>
  )
}
