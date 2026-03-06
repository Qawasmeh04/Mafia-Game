"""
Mafia Card Game — FastAPI Backend
==================================
Provides REST endpoints for game lifecycle management and a WebSocket
endpoint for real-time updates.

REST Endpoints
--------------
  POST /game/create                        — Create a room, returns room_id + host player_id
  POST /game/{room_id}/join               — Join a room, returns player_id
  POST /game/{room_id}/start?host_id=...  — Host starts the game
  POST /game/{room_id}/night-action       — Submit a night action (kill/protect/investigate)
  POST /game/{room_id}/resolve-night?host_id=... — Host resolves the night
  POST /game/{room_id}/vote               — Submit a day vote
  POST /game/{room_id}/resolve-day?host_id=...   — Host tallies votes
  GET  /game/{room_id}/state              — Poll current public state

WebSocket
---------
  WS /ws/{room_id}/{player_id}

  Server → Client message types:
    game_state          — full public state (broadcast to all)
    private_info        — player's secret role (unicast)
    night_resolved      — eliminated_id + was_saved (broadcast)
    investigation_result — is_mafia flag (unicast to Detective)
    action_submitted    — acknowledgement of night action (broadcast)
    player_connected    — a player reconnected (broadcast)
    player_disconnected — a player disconnected (broadcast)

  Client → Server:
    "ping"  → server replies "pong" (keep-alive)
"""

import uuid
from typing import Dict

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from game_engine import GameEngine, Phase


# ── Pydantic request bodies ───────────────────────────────────────────────────

class CreateGameRequest(BaseModel):
    host_name: str

class JoinGameRequest(BaseModel):
    player_name: str

class NightActionRequest(BaseModel):
    player_id: str
    action:    str       # "kill" | "protect" | "investigate"
    target_id: str

class VoteRequest(BaseModel):
    voter_id:  str
    target_id: str


# ── WebSocket connection manager ──────────────────────────────────────────────

class ConnectionManager:
    """
    Keeps track of all active WebSocket connections, keyed by
    room_id → player_id → WebSocket.
    """

    def __init__(self):
        self._rooms: Dict[str, Dict[str, WebSocket]] = {}

    async def connect(self, room_id: str, player_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._rooms.setdefault(room_id, {})[player_id] = ws

    def disconnect(self, room_id: str, player_id: str) -> None:
        if room_id in self._rooms:
            self._rooms[room_id].pop(player_id, None)

    async def broadcast(self, room_id: str, message: dict) -> None:
        """Send a message to every connected player in the room."""
        for ws in list(self._rooms.get(room_id, {}).values()):
            try:
                await ws.send_json(message)
            except Exception:
                pass  # Stale connection — ignore; disconnect handled by WS handler

    async def send_to(self, room_id: str, player_id: str, message: dict) -> None:
        """Unicast a private message to a specific player."""
        ws = self._rooms.get(room_id, {}).get(player_id)
        if ws:
            try:
                await ws.send_json(message)
            except Exception:
                pass


# ── Application setup ─────────────────────────────────────────────────────────

games:   Dict[str, GameEngine] = {}   # Active game rooms
manager: ConnectionManager     = ConnectionManager()

app = FastAPI(title="Mafia Card Game API", version="1.0.0")

# Allow all origins in development; tighten this in production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_game(room_id: str) -> GameEngine:
    """Fetch a game room or raise 404."""
    game = games.get(room_id)
    if not game:
        raise HTTPException(status_code=404, detail=f"Room '{room_id}' not found.")
    return game


async def _broadcast_state(game: GameEngine) -> None:
    """
    Push the public game state to all players, then send each player
    their private role information.
    """
    public = game.public_state()
    await manager.broadcast(game.room_id, {"type": "game_state", "data": public})

    # Private role info — sent only to the individual player
    for player in game.players.values():
        await manager.send_to(
            game.room_id,
            player.id,
            {"type": "private_info", "data": player.to_private_dict()},
        )


# ── REST Endpoints ────────────────────────────────────────────────────────────

@app.post("/game/create", summary="Create a new game room")
async def create_game(req: CreateGameRequest):
    """
    Creates a new room with a short uppercase room code.
    The creating player becomes the host.
    """
    room_id   = str(uuid.uuid4())[:6].upper()
    host_id   = str(uuid.uuid4())
    game      = GameEngine(room_id=room_id, host_id=host_id)
    game.add_player(host_id, req.host_name)
    games[room_id] = game
    return {"room_id": room_id, "player_id": host_id}


@app.post("/game/{room_id}/join", summary="Join an existing room")
async def join_game(room_id: str, req: JoinGameRequest):
    """Join an open lobby. Returns a unique player_id."""
    game = _get_game(room_id)
    if game.phase != Phase.LOBBY:
        raise HTTPException(status_code=400, detail="This game has already started.")

    player_id = str(uuid.uuid4())
    game.add_player(player_id, req.player_name)
    await _broadcast_state(game)
    return {"player_id": player_id}


@app.post("/game/{room_id}/start", summary="Start the game (host only)")
async def start_game(room_id: str, host_id: str):
    """Assigns roles and transitions to the first Night phase."""
    game = _get_game(room_id)
    if game.host_id != host_id:
        raise HTTPException(status_code=403, detail="Only the host can start the game.")
    if len(game.players) < 3:
        raise HTTPException(status_code=400, detail="Need at least 3 players to start.")
    try:
        game.start_game()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    await _broadcast_state(game)
    return {"status": "game started", "phase": game.phase}


@app.post("/game/{room_id}/night-action", summary="Submit a night action")
async def night_action(room_id: str, req: NightActionRequest):
    """
    Submit one of: "kill" (Mafia), "protect" (Doctor), "investigate" (Detective).
    Night actions can be updated until the host resolves the night.
    """
    game = _get_game(room_id)
    try:
        message = game.submit_night_action(req.player_id, req.action, req.target_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # Notify all players that an action was submitted (without revealing who/what)
    await manager.broadcast(game.room_id, {
        "type": "action_submitted",
        "data": {
            "message":              message,
            "night_actions_submitted": game.public_state()["night_actions_submitted"],
        },
    })
    return {"status": message}


@app.post("/game/{room_id}/resolve-night", summary="Resolve night actions (host only)")
async def resolve_night(room_id: str, host_id: str):
    """
    Apply all night actions, eliminate victims, and advance to Day.
    The Detective's investigation result is sent privately.
    """
    game = _get_game(room_id)
    if game.host_id != host_id:
        raise HTTPException(status_code=403, detail="Only the host can resolve the night.")

    result = game.resolve_night()

    # Broadcast the public outcome (who died / was saved)
    await manager.broadcast(game.room_id, {
        "type": "night_resolved",
        "data": {
            "eliminated_id": result.eliminated_id,
            "was_saved":     result.was_saved,
        },
    })

    # Send private investigation result to the Detective only
    if result.investigation_target_id:
        detective = next(
            (p for p in game.players.values()
             if p.role and p.role.value == "Detective" and p.is_alive),
            None,
        )
        if detective:
            target_player = game.players[result.investigation_target_id]
            await manager.send_to(game.room_id, detective.id, {
                "type": "investigation_result",
                "data": {
                    "target_id":   result.investigation_target_id,
                    "target_name": target_player.name,
                    "is_mafia":    result.investigation_is_mafia,
                },
            })

    await _broadcast_state(game)
    return {"status": "night resolved", "eliminated_id": result.eliminated_id}


@app.post("/game/{room_id}/vote", summary="Submit a day vote")
async def submit_vote(room_id: str, req: VoteRequest):
    """Record or overwrite a player's elimination vote."""
    game = _get_game(room_id)
    try:
        game.submit_vote(req.voter_id, req.target_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    await _broadcast_state(game)
    return {"status": "vote recorded"}


@app.post("/game/{room_id}/resolve-day", summary="Tally votes and eliminate (host only)")
async def resolve_day(room_id: str, host_id: str):
    """Eliminate the player with the most votes and advance to Night."""
    game = _get_game(room_id)
    if game.host_id != host_id:
        raise HTTPException(status_code=403, detail="Only the host can resolve voting.")

    eliminated_id = game.resolve_votes()
    await _broadcast_state(game)
    return {"status": "day resolved", "eliminated_id": eliminated_id}


@app.get("/game/{room_id}/state", summary="Poll the current public state")
async def get_state(room_id: str):
    """Fallback REST poll — prefer the WebSocket for live updates."""
    return _get_game(room_id).public_state()


# ── WebSocket Endpoint ────────────────────────────────────────────────────────

@app.websocket("/ws/{room_id}/{player_id}")
async def websocket_endpoint(ws: WebSocket, room_id: str, player_id: str):
    """
    Persistent WebSocket connection for a player in a room.

    On connect: sends current game_state + private_info.
    On message: handles "ping" keep-alive; all other game actions go through REST.
    On disconnect: marks the player as disconnected and notifies the room.
    """
    game = games.get(room_id)
    if not game or player_id not in game.players:
        await ws.close(code=4004, reason="Room or player not found.")
        return

    # Register connection
    await manager.connect(room_id, player_id, ws)
    game.players[player_id].is_connected = True

    # Immediately push current state to the newly connected player
    await ws.send_json({"type": "game_state",   "data": game.public_state()})
    await ws.send_json({"type": "private_info", "data": game.players[player_id].to_private_dict()})

    # Notify the room
    player_name = game.players[player_id].name
    await manager.broadcast(room_id, {
        "type": "player_connected",
        "data": {"player_id": player_id, "player_name": player_name},
    })

    try:
        while True:
            text = await ws.receive_text()
            if text == "ping":
                await ws.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(room_id, player_id)
        game.set_disconnected(player_id)
        await manager.broadcast(room_id, {
            "type": "player_disconnected",
            "data": {"player_id": player_id, "player_name": player_name},
        })
