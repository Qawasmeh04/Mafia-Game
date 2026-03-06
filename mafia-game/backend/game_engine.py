"""
Mafia Card Game — Core Game Engine
===================================
Handles role assignment, phase transitions, night actions, day voting,
and win-condition checks.

Card Mapping
------------
  Black cards  → Mafia  (20 % of players)
    ♠ Ace  — primary assassin
    ♠ King — backup assassin #1
    ♠ Jack — backup assassin #2

  Red cards    → Town   (80 % of players)
    ♥ King  — Detective  (one query per night)
    ♥ Queen — Doctor     (one save per night)
    ♥ *     — Citizen    (no special ability)

Phases
------
  LOBBY → start_game() → NIGHT → resolve_night() → DAY
                                                     ↓
                                             resolve_votes()
                                                     ↓
                                        NIGHT  ←→  (repeat)
                                                     ↓
                                               GAME_OVER
"""

import random
import uuid
from enum import Enum
from dataclasses import dataclass, field
from typing import Optional, Dict, List


# ── Enumerations ──────────────────────────────────────────────────────────────

class Role(str, Enum):
    # Black Cards (Mafia)
    MAFIA_ACE   = "Mafia Ace"    # ♠ A — primary killer
    MAFIA_KING  = "Mafia King"   # ♠ K — backup #1
    MAFIA_JACK  = "Mafia Jack"   # ♠ J — backup #2
    MAFIA       = "Mafia"        # ♠ * — generic (4th+ mafia)

    # Red Cards (Town)
    DETECTIVE   = "Detective"    # ♥ K — one investigation per night
    DOCTOR      = "Doctor"       # ♥ Q — one protection per night
    CITIZEN     = "Citizen"      # ♥ * — vote only


class Phase(str, Enum):
    LOBBY     = "lobby"
    NIGHT     = "night"
    DAY       = "day"
    GAME_OVER = "game_over"


class Team(str, Enum):
    MAFIA = "mafia"
    TOWN  = "town"


# ── Data Classes ──────────────────────────────────────────────────────────────

@dataclass
class Player:
    """Represents a single participant in the game."""
    id:           str
    name:         str
    role:         Optional[Role] = None
    team:         Optional[Team] = None
    is_alive:     bool = True
    is_connected: bool = True

    def to_public_dict(self, reveal_all: bool = False) -> dict:
        """
        Serialise for broadcast.
        Role/team are hidden while the player is alive (unless reveal_all is True,
        which is used at game-over to show everyone's cards).
        """
        reveal = not self.is_alive or reveal_all
        return {
            "id":           self.id,
            "name":         self.name,
            "is_alive":     self.is_alive,
            "is_connected": self.is_connected,
            "role":         self.role.value  if reveal and self.role  else None,
            "team":         self.team.value  if reveal and self.team  else None,
        }

    def to_private_dict(self) -> dict:
        """Serialise including the player's own secret role (sent privately)."""
        d = self.to_public_dict(reveal_all=True)
        # Always include role for private view
        d["role"] = self.role.value if self.role else None
        d["team"] = self.team.value if self.team else None
        return d


@dataclass
class NightResult:
    """Outcome of a resolved night phase."""
    eliminated_id:           Optional[str]  = None
    was_saved:               bool           = False
    investigation_target_id: Optional[str]  = None
    investigation_is_mafia:  Optional[bool] = None


# ── Game Engine ───────────────────────────────────────────────────────────────

class GameEngine:
    """
    Manages the full lifecycle of a single Mafia room.

    Usage:
        engine = GameEngine(room_id, host_id)
        engine.add_player(pid, name)
        engine.start_game()              # → NIGHT phase

        # Night phase
        engine.submit_night_action(pid, "kill",        target_id)
        engine.submit_night_action(pid, "protect",     target_id)
        engine.submit_night_action(pid, "investigate", target_id)
        result = engine.resolve_night()  # → DAY phase

        # Day phase
        engine.submit_vote(voter_id, target_id)
        engine.resolve_votes()           # → NIGHT or GAME_OVER
    """

    def __init__(self, room_id: str, host_id: str):
        self.room_id:  str   = room_id
        self.host_id:  str   = host_id
        self.phase:    Phase = Phase.LOBBY
        self.round:    int   = 0

        self.players: Dict[str, Player] = {}

        # Night action targets (reset each night)
        self._kill_target:        Optional[str] = None
        self._protect_target:     Optional[str] = None
        self._investigate_target: Optional[str] = None

        # Day vote map: voter_id → target_id (reset each day)
        self._votes: Dict[str, str] = {}

        # Audit log (last N entries are broadcast publicly)
        self.log: List[str] = []

        self.last_night_result: Optional[NightResult] = None
        self.winner:            Optional[Team]         = None

    # ── Player Management ─────────────────────────────────────────────────────

    def add_player(self, player_id: str, name: str) -> Player:
        """Add or re-connect a player. Returns the Player instance."""
        if player_id in self.players:
            self.players[player_id].is_connected = True
            return self.players[player_id]
        player = Player(id=player_id, name=name)
        self.players[player_id] = player
        self.log.append(f"{name} joined the room.")
        return player

    def set_disconnected(self, player_id: str) -> None:
        if player_id in self.players:
            self.players[player_id].is_connected = False

    # ── Role Assignment ───────────────────────────────────────────────────────

    def assign_roles(self) -> None:
        """
        80 / 20 split:
          • 20 % → Black cards (Mafia) with Ace → King → Jack hierarchy
          • 80 % → Red  cards (Town) with Detective, Doctor, then Citizens

        Minimum 3 players required (guarantees at least 1 mafia + 2 town).
        Special town roles (Detective, Doctor) are only given when there are
        at least 4 town members — otherwise all town are Citizens.
        """
        players_list = list(self.players.values())
        n = len(players_list)
        if n < 3:
            raise ValueError("Need at least 3 players to start.")

        # Calculate split
        mafia_count = max(1, round(n * 0.2))
        town_count  = n - mafia_count

        random.shuffle(players_list)
        mafia_group = players_list[:mafia_count]
        town_group  = players_list[mafia_count:]

        # Assign mafia roles (hierarchy order)
        mafia_role_ladder = [Role.MAFIA_ACE, Role.MAFIA_KING, Role.MAFIA_JACK]
        for i, player in enumerate(mafia_group):
            player.role = mafia_role_ladder[i] if i < len(mafia_role_ladder) else Role.MAFIA
            player.team = Team.MAFIA

        # Assign town roles
        # Only distribute special roles when town is large enough to be meaningful
        town_role_ladder = [Role.DETECTIVE, Role.DOCTOR] if town_count >= 4 else []
        for i, player in enumerate(town_group):
            player.role = town_role_ladder[i] if i < len(town_role_ladder) else Role.CITIZEN
            player.team = Team.TOWN

        self.log.append("Roles have been assigned. Night falls…")

    # ── Phase Control ─────────────────────────────────────────────────────────

    def start_game(self) -> None:
        self.assign_roles()
        self.phase = Phase.NIGHT
        self.round = 1
        self._reset_night()

    def _reset_night(self) -> None:
        self._kill_target        = None
        self._protect_target     = None
        self._investigate_target = None

    def _reset_day(self) -> None:
        self._votes = {}

    def _advance_to_night(self) -> None:
        self.round += 1
        self.phase  = Phase.NIGHT
        self._reset_night()
        self._reset_day()
        self.log.append(f"Night {self.round} begins…")

    # ── Night Phase ───────────────────────────────────────────────────────────

    def submit_night_action(self, actor_id: str, action: str, target_id: str) -> str:
        """
        Record a night action.

        action — one of: "kill" | "protect" | "investigate"

        Any living Mafia member may submit the kill target (last write wins,
        allowing the team to agree on a victim).  Only the Doctor / Detective
        may submit their respective actions.
        """
        if self.phase != Phase.NIGHT:
            raise ValueError("Night actions can only be submitted during the night phase.")

        actor  = self.players.get(actor_id)
        target = self.players.get(target_id)

        if not actor or not actor.is_alive:
            raise ValueError("Actor is not in the game or has been eliminated.")
        if not target or not target.is_alive:
            raise ValueError("Target is not in the game or has been eliminated.")
        if actor_id == target_id and action != "protect":
            raise ValueError("You cannot target yourself with this action.")

        if action == "kill":
            if actor.team != Team.MAFIA:
                raise ValueError("Only Mafia members can submit a kill.")
            self._kill_target = target_id
            return f"Mafia targets {target.name}."

        elif action == "protect":
            if actor.role != Role.DOCTOR:
                raise ValueError("Only the Doctor can protect a player.")
            self._protect_target = target_id
            return f"Doctor protects {target.name}."

        elif action == "investigate":
            if actor.role != Role.DETECTIVE:
                raise ValueError("Only the Detective can investigate a player.")
            self._investigate_target = target_id
            return f"Detective investigates {target.name}."

        raise ValueError(f"Unknown action type: '{action}'.")

    def resolve_night(self) -> NightResult:
        """
        Apply all queued night actions and return a NightResult.
        Transitions the game to DAY (or GAME_OVER on win condition).
        """
        result = NightResult()

        # ── Mafia kill (blocked by Doctor protection) ─────────────────────
        if self._kill_target:
            if self._kill_target != self._protect_target:
                self.players[self._kill_target].is_alive = False
                result.eliminated_id = self._kill_target
                victim_name = self.players[self._kill_target].name
                self.log.append(f"Night {self.round}: {victim_name} was eliminated by the Mafia.")
            else:
                result.was_saved = True
                self.log.append(f"Night {self.round}: The Doctor saved someone. No one was eliminated.")
        else:
            self.log.append(f"Night {self.round}: The Mafia chose not to act.")

        # ── Detective investigation ────────────────────────────────────────
        if self._investigate_target:
            target = self.players[self._investigate_target]
            result.investigation_target_id = self._investigate_target
            result.investigation_is_mafia  = (target.team == Team.MAFIA)

        self.last_night_result = result

        # ── Check win condition ────────────────────────────────────────────
        winner = self._check_win()
        if winner:
            self.phase  = Phase.GAME_OVER
            self.winner = winner
        else:
            self.phase = Phase.DAY
            self._reset_night()

        return result

    # ── Day Phase ─────────────────────────────────────────────────────────────

    def submit_vote(self, voter_id: str, target_id: str) -> None:
        """Record or overwrite a player's elimination vote."""
        if self.phase != Phase.DAY:
            raise ValueError("Votes can only be submitted during the day phase.")

        voter  = self.players.get(voter_id)
        target = self.players.get(target_id)

        if not voter or not voter.is_alive:
            raise ValueError("Voter is not in the game or has been eliminated.")
        if not target or not target.is_alive:
            raise ValueError("Target is not in the game or has been eliminated.")
        if voter_id == target_id:
            raise ValueError("You cannot vote to eliminate yourself.")

        self._votes[voter_id] = target_id

    def resolve_votes(self) -> Optional[str]:
        """
        Tally votes and eliminate the player with the most.
        Ties are broken randomly.
        Returns the eliminated player's ID, or None if no votes were cast.
        """
        if not self._votes:
            self.log.append(f"Day {self.round}: No votes cast. No one is eliminated.")
            self._advance_to_night()
            return None

        # Count votes per candidate
        tally: Dict[str, int] = {}
        for target_id in self._votes.values():
            tally[target_id] = tally.get(target_id, 0) + 1

        max_votes = max(tally.values())
        top       = [pid for pid, v in tally.items() if v == max_votes]

        # Random tiebreak
        eliminated_id = random.choice(top)
        eliminated    = self.players[eliminated_id]
        eliminated.is_alive = False

        vote_count = tally[eliminated_id]
        self.log.append(
            f"Day {self.round}: {eliminated.name} was voted out "
            f"({vote_count} vote{'s' if vote_count != 1 else ''})."
        )

        winner = self._check_win()
        if winner:
            self.phase  = Phase.GAME_OVER
            self.winner = winner
        else:
            self._advance_to_night()

        return eliminated_id

    # ── Win Condition ─────────────────────────────────────────────────────────

    def _check_win(self) -> Optional[Team]:
        """
        Town wins when all Mafia are eliminated.
        Mafia wins when their count equals or exceeds the Town's count
        (they can no longer be voted out).
        """
        alive  = [p for p in self.players.values() if p.is_alive]
        mafia  = [p for p in alive if p.team == Team.MAFIA]
        town   = [p for p in alive if p.team == Team.TOWN]

        if not mafia:
            self.log.append("🏆 Town wins! All Mafia have been eliminated.")
            return Team.TOWN

        if len(mafia) >= len(town):
            self.log.append("💀 Mafia wins! They have taken control of the town.")
            return Team.MAFIA

        return None

    # ── State Serialisation ───────────────────────────────────────────────────

    def public_state(self) -> dict:
        """
        Build the shared state dict that is broadcast to every player.
        Roles are revealed automatically at game-over.
        """
        reveal_all = (self.phase == Phase.GAME_OVER)

        return {
            "room_id":   self.room_id,
            "host_id":   self.host_id,
            "phase":     self.phase.value,
            "round":     self.round,
            "winner":    self.winner.value if self.winner else None,
            "players": {
                pid: p.to_public_dict(reveal_all=reveal_all)
                for pid, p in self.players.items()
            },
            # Last 20 log entries (newest last)
            "log":   self.log[-20:],
            # Which night-action slots have been filled
            "night_actions_submitted": {
                "kill":        bool(self._kill_target),
                "protect":     bool(self._protect_target),
                "investigate": bool(self._investigate_target),
            },
            # Current vote map (voter_id → target_id)
            "votes": self._votes if self.phase == Phase.DAY else {},
        }
