/**
 * GameBoard.jsx
 *
 * Main in-game view. Composed of:
 *   • Header bar      — room code, phase indicator, own role badge
 *   • Night overlay   — NightResultModal shown when night resolves
 *   • Investigation   — private Detective result modal
 *   • Player grid     — PlayerCard for each participant
 *   • Action dock     — ActionPanel (night) | VotingPanel (day) | summary (game_over)
 *   • Game log        — last N log entries
 */

import PhaseIndicator    from './PhaseIndicator'
import PlayerCard        from './PlayerCard'
import ActionPanel       from './ActionPanel'
import VotingPanel       from './VotingPanel'
import NightResultModal  from './NightResultModal'

// Maps role name → playing-card symbol
const ROLE_SYMBOL = {
  'Mafia Ace':  '♠ A',
  'Mafia King': '♠ K',
  'Mafia Jack': '♠ J',
  'Mafia':      '♠',
  'Detective':  '♥ K',
  'Doctor':     '♥ Q',
  'Citizen':    '♥',
}

export default function GameBoard({
  gameState,
  privateInfo,
  playerId,
  investigationResult,
  nightResult,
  onDismissNightResult,
  onDismissInvestigation,
  actions,
  setError,
}) {
  const players  = Object.values(gameState.players)
  const myPlayer = gameState.players[playerId]
  const isHost   = gameState.host_id === playerId
  const isAlive  = myPlayer?.is_alive ?? false
  const myRole   = privateInfo?.role
  const myTeam   = privateInfo?.team
  const phase    = gameState.phase

  // Wrap async actions with error propagation
  const wrap = async (fn) => {
    try { await fn() } catch (err) { setError(err.message) }
  }

  // Phase-based background tint transitions
  const phaseBg = {
    night:     'bg-indigo-950/20',
    day:       'bg-amber-950/10',
    game_over: 'bg-gray-950',
  }

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-700 ${phaseBg[phase] ?? ''}`}>

      {/* ── Night Result Modal ── */}
      {nightResult && (
        <NightResultModal
          result={nightResult}
          players={gameState.players}
          onClose={onDismissNightResult}
        />
      )}

      {/* ── Detective investigation result (private) ── */}
      {investigationResult && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-40 p-4">
          <div className="card p-8 max-w-sm w-full text-center space-y-4 animate-fade-in">
            <div className="text-5xl">🔍</div>
            <h2 className="text-xl font-bold text-white">Investigation Complete</h2>
            <p className="text-gray-400 text-sm">Your findings on:</p>
            <p className="text-white text-2xl font-bold">{investigationResult.target_name}</p>
            <div className={`text-3xl font-black rounded-xl py-3 ${
              investigationResult.is_mafia
                ? 'bg-red-950/80 text-red-400 border border-red-700'
                : 'bg-green-950/80 text-green-400 border border-green-700'
            }`}>
              {investigationResult.is_mafia ? '♠ MAFIA' : '♥ INNOCENT'}
            </div>
            <p className="text-gray-500 text-xs">Only you can see this result.</p>
            <button onClick={onDismissInvestigation} className="btn-secondary w-full">
              Got it
            </button>
          </div>
        </div>
      )}

      {/* ── Header bar ── */}
      <header className="flex items-center justify-between gap-2
                         px-4 py-3 border-b border-gray-800/60 bg-gray-900/50 sticky top-0 z-10">
        {/* Room ID */}
        <div className="text-sm font-mono">
          <span className="text-gray-500">Room </span>
          <span className="text-white font-bold tracking-wider">{gameState.room_id}</span>
        </div>

        {/* Phase pill */}
        <PhaseIndicator phase={phase} round={gameState.round} />

        {/* Own role badge */}
        <div className={`text-sm font-semibold ${
          myTeam === 'mafia' ? 'text-red-400' : 'text-green-400'
        }`}>
          {myRole ? (ROLE_SYMBOL[myRole] ?? myRole) : '—'}
        </div>
      </header>

      {/* ── My role banner ── */}
      {privateInfo && (
        <div className={`mx-3 mt-3 px-4 py-2 rounded-xl border text-sm flex items-center gap-2
                         ${myTeam === 'mafia'
                           ? 'bg-red-950/40 border-red-800/60 text-red-300'
                           : 'bg-green-950/40 border-green-800/60 text-green-300'}`}>
          <span className="text-lg">{myTeam === 'mafia' ? '♠' : '♥'}</span>
          <span>
            You are the <strong>{myRole}</strong>
            {!isAlive && <span className="text-gray-500 ml-2">(eliminated)</span>}
          </span>
        </div>
      )}

      {/* ── Game-over banner ── */}
      {phase === 'game_over' && (
        <div className={`mx-3 mt-3 p-6 rounded-2xl border text-center animate-fade-in ${
          gameState.winner === 'town'
            ? 'bg-green-950/60 border-green-700'
            : 'bg-red-950/60 border-red-700'
        }`}>
          <div className="text-6xl mb-2">
            {gameState.winner === 'town' ? '🏆' : '💀'}
          </div>
          <h2 className="text-3xl font-black text-white mb-1">
            {gameState.winner === 'town' ? 'Town Wins!' : 'Mafia Wins!'}
          </h2>
          <p className="text-gray-400">
            {gameState.winner === 'town'
              ? 'All Mafia members have been eliminated.'
              : 'The Mafia now controls the town.'}
          </p>
        </div>
      )}

      {/* ── Player grid ── */}
      <main className="flex-1 p-3">
        <p className="text-xs text-gray-600 uppercase tracking-widest mb-3">
          {players.filter(p => p.is_alive).length} alive
          &nbsp;·&nbsp;
          {players.filter(p => !p.is_alive).length} eliminated
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
          {players.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              isMe={player.id === playerId}
              myTeam={myTeam}
              myVote={gameState.votes?.[playerId]}
              phase={phase}
            />
          ))}
        </div>
      </main>

      {/* ── Action dock ── */}
      <footer className="border-t border-gray-800/60 bg-gray-900/40 p-4 space-y-4">
        {phase === 'night' && (
          <ActionPanel
            myRole={myRole}
            myTeam={myTeam}
            isAlive={isAlive}
            players={players}
            playerId={playerId}
            nightDone={gameState.night_actions_submitted}
            isHost={isHost}
            onAction={(action, targetId) => wrap(() => actions.submitNightAction(action, targetId))}
            onResolveNight={() => wrap(actions.resolveNight)}
          />
        )}

        {phase === 'day' && (
          <VotingPanel
            players={players}
            playerId={playerId}
            isAlive={isAlive}
            votes={gameState.votes}
            isHost={isHost}
            onVote={(targetId) => wrap(() => actions.submitVote(targetId))}
            onResolveDay={() => wrap(actions.resolveDay)}
          />
        )}

        {phase === 'game_over' && (
          <div className="text-center space-y-2">
            <p className="text-xs text-gray-500 uppercase tracking-widest">Final Roles</p>
            <div className="flex flex-wrap gap-2 justify-center">
              {players.map((p) => (
                <span
                  key={p.id}
                  className={`text-xs px-2 py-1 rounded-full border ${
                    p.team === 'mafia'
                      ? 'border-red-700/60 text-red-300 bg-red-950/30'
                      : 'border-green-700/60 text-green-300 bg-green-950/30'
                  }`}
                >
                  {p.name}: {p.role ?? '?'}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* ── Scrollable game log ── */}
        <div className="max-h-20 overflow-y-auto space-y-0.5">
          {[...gameState.log].reverse().slice(0, 8).map((entry, i) => (
            <p key={i} className={`text-xs text-gray-500 ${i === 0 ? 'text-gray-300' : ''}`}>
              {entry}
            </p>
          ))}
        </div>
      </footer>
    </div>
  )
}
