/**
 * NightResultModal.jsx
 *
 * Full-screen overlay shown when the host resolves the night phase.
 * Three possible outcomes:
 *   1. Someone was killed   — show who and (if already dead) their role
 *   2. Doctor saved someone — no elimination
 *   3. Mafia did not act    — quiet night
 */

export default function NightResultModal({ result, players, onClose }) {
  const eliminated = result.eliminated_id ? players[result.eliminated_id] : null

  return (
    <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-40 p-4">
      <div className="card p-8 max-w-sm w-full text-center space-y-5 animate-fade-in">

        {/* ── Case 1: Someone eliminated ── */}
        {eliminated ? (
          <>
            <div className="text-5xl">🌅</div>
            <div>
              <h2 className="text-2xl font-black text-white mb-1">Dawn breaks…</h2>
              <p className="text-gray-400 text-sm">The town discovered a body.</p>
            </div>

            <div className="bg-gray-900/80 border border-gray-700 rounded-xl p-4 space-y-1">
              <p className="text-3xl font-black text-white">{eliminated.name}</p>
              <p className="text-gray-400 text-sm">was found dead at dawn.</p>

              {eliminated.role && (
                <div className={`inline-block mt-2 px-3 py-1 rounded-full text-sm font-semibold ${
                  eliminated.team === 'mafia'
                    ? 'bg-red-900/60 text-red-300 border border-red-700'
                    : 'bg-green-900/60 text-green-300 border border-green-700'
                }`}>
                  {eliminated.team === 'mafia' ? '♠' : '♥'} {eliminated.role}
                </div>
              )}
            </div>
          </>
        ) : result.was_saved ? (

          /* ── Case 2: Doctor save ── */
          <>
            <div className="text-5xl">💊</div>
            <div>
              <h2 className="text-2xl font-black text-white mb-1">A close call!</h2>
              <p className="text-gray-400">The Doctor was busy last night.</p>
              <p className="text-gray-300 font-semibold mt-1">No one was eliminated.</p>
            </div>
          </>

        ) : (

          /* ── Case 3: Quiet night ── */
          <>
            <div className="text-5xl">🌙</div>
            <div>
              <h2 className="text-2xl font-black text-white mb-1">A quiet night.</h2>
              <p className="text-gray-400">The Mafia chose not to act.</p>
              <p className="text-gray-300 font-semibold mt-1">No one was eliminated.</p>
            </div>
          </>
        )}

        <button
          onClick={onClose}
          className="btn-primary w-full py-3 text-base mt-2"
        >
          Continue to Day Phase ☀️
        </button>
      </div>
    </div>
  )
}
