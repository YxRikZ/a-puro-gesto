import { useState } from 'react';
import { Shuffle, UserX, Pencil, Check, GripVertical, WifiOff, ArrowRightLeft } from 'lucide-react';
import type { Player, Team, ParticipationMode } from '../types/game';
import { TEAM_COLOR_PALETTE } from '../utils/labels';

interface TeamManagerProps {
  mode: ParticipationMode;
  teams: Team[];
  players: Player[];
  onUpdateTeam: (teamId: string, data: { name?: string; color?: string }) => void;
  onAssignTeam: (playerId: string, teamId: string) => void;
  onBalanceTeams: () => void;
  onKickPlayer: (playerId: string) => void;
}

export function TeamManager({
  mode,
  teams,
  players,
  onUpdateTeam,
  onAssignTeam,
  onBalanceTeams,
  onKickPlayer,
}: TeamManagerProps) {
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [dragOverTeamId, setDragOverTeamId] = useState<string | null>(null);

  const activePlayers = players.filter((p) => p.role !== 'spectator');
  const spectators = players.filter((p) => p.role === 'spectator');

  const startEditing = (team: Team) => {
    setEditingTeamId(team.id);
    setDraftName(team.name);
  };

  const commitEditing = (teamId: string) => {
    if (draftName.trim()) {
      onUpdateTeam(teamId, { name: draftName.trim() });
    }
    setEditingTeamId(null);
  };

  const cycleTeam = (player: Player) => {
    if (teams.length < 2) return;
    const idx = teams.findIndex((t) => t.id === player.teamId);
    const nextTeam = teams[(idx + 1) % teams.length];
    onAssignTeam(player.id, nextTeam.id);
  };

  if (mode === 'individual') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-xl font-extrabold text-[#18181B]">
              Jugadores ({activePlayers.length})
            </h3>
            <p className="text-sm text-zinc-600">
              Todos contra todos — cada quien acumula sus propios puntos.
            </p>
          </div>
        </div>

        {activePlayers.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-zinc-400 bg-white/60 p-8 text-center">
            <p className="font-display text-lg font-bold text-zinc-700">
              Esperando jugadores...
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              Escanea el código QR desde los celulares para entrar a la sala.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {activePlayers.map((player) => (
              <div
                key={player.id}
                className="game-card-sm flex items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="text-2xl">{player.avatar}</span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#18181B]">{player.name}</p>
                    {!player.connected && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                        <WifiOff className="h-3 w-3" /> Reconectando
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onKickPlayer(player.id)}
                  title={`Expulsar a ${player.name}`}
                  className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-100 hover:text-rose-600"
                >
                  <UserX className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {spectators.length > 0 && (
          <p className="text-xs font-semibold text-zinc-500">
            Espectadores: {spectators.map((s) => `${s.avatar} ${s.name}`).join(', ')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-extrabold text-[#18181B]">
            Equipos ({activePlayers.length} {activePlayers.length === 1 ? 'jugador' : 'jugadores'})
          </h3>
          <p className="text-xs sm:text-sm text-zinc-600">
            Arrastra jugadores entre equipos o toca el botón de cambio para moverlos.
          </p>
        </div>
        <button
          id="btn-balance-teams"
          type="button"
          onClick={onBalanceTeams}
          disabled={activePlayers.length < 2}
          className="game-btn inline-flex items-center gap-2 rounded-xl bg-amber-300 px-3.5 py-2 text-sm font-extrabold text-[#18181B]"
        >
          <Shuffle className="h-4 w-4" />
          Mezclar equilibrado
        </button>
      </div>

      <div
        className={`grid gap-3 ${
          teams.length === 2
            ? 'grid-cols-1 md:grid-cols-2'
            : teams.length === 3
            ? 'grid-cols-1 md:grid-cols-3'
            : 'grid-cols-1 md:grid-cols-2'
        }`}
      >
        {teams.map((team) => {
          const members = activePlayers.filter((p) => p.teamId === team.id);
          const isDropTarget = dragOverTeamId === team.id;

          return (
            <div
              key={team.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverTeamId(team.id);
              }}
              onDragLeave={() => {
                if (dragOverTeamId === team.id) setDragOverTeamId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const pid = e.dataTransfer.getData('text/plain') || draggedPlayerId;
                if (pid) onAssignTeam(pid, team.id);
                setDraggedPlayerId(null);
                setDragOverTeamId(null);
              }}
              className={`rounded-2xl border-2 border-[#18181B] bg-[#FFFDF9] p-3.5 transition-all ${
                isDropTarget ? 'scale-[1.01] ring-4 ring-amber-400/60' : ''
              }`}
              style={{ boxShadow: `0 4px 0 #18181B` }}
            >
              {/* Team header */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-[#18181B]"
                    style={{ backgroundColor: team.color }}
                  />
                  {editingTeamId === team.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEditing(team.id);
                      }}
                      className="flex flex-1 items-center gap-1"
                    >
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        maxLength={24}
                        autoFocus
                        className="w-full rounded-lg border-2 border-[#18181B] bg-white px-2 py-0.5 text-sm font-bold outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-emerald-500 p-1 text-white"
                        aria-label="Guardar nombre"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startEditing(team)}
                      className="group flex min-w-0 items-center gap-1.5 text-left"
                      title="Editar nombre del equipo"
                    >
                      <span className="truncate font-display text-lg font-extrabold text-[#18181B]">
                        {team.name}
                      </span>
                      <Pencil className="h-3.5 w-3.5 shrink-0 text-zinc-400 opacity-70 group-hover:text-[#18181B]" />
                    </button>
                  )}
                </div>

                {/* Color quick picker */}
                <div className="flex items-center gap-1">
                  {TEAM_COLOR_PALETTE.slice(0, 6).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdateTeam(team.id, { color: hex })}
                      aria-label={`Color ${hex}`}
                      className={`h-4 w-4 rounded-full border border-[#18181B] transition-transform ${
                        team.color === hex ? 'scale-125 ring-2 ring-[#18181B]' : 'opacity-60 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Members */}
              <div className="min-h-[82px] space-y-2">
                {members.length === 0 ? (
                  <div className="flex h-[76px] items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 px-3 text-center text-xs font-semibold text-zinc-400">
                    Arrastra o asigna jugadores aquí
                  </div>
                ) : (
                  members.map((player) => (
                    <div
                      key={player.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedPlayerId(player.id);
                        e.dataTransfer.setData('text/plain', player.id);
                      }}
                      onDragEnd={() => {
                        setDraggedPlayerId(null);
                        setDragOverTeamId(null);
                      }}
                      className="flex cursor-grab items-center justify-between gap-2 rounded-xl border-2 border-[#18181B]/15 bg-white px-2.5 py-2 active:cursor-grabbing"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <GripVertical className="h-4 w-4 shrink-0 text-zinc-300" />
                        <span className="text-xl">{player.avatar}</span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#18181B]">{player.name}</p>
                          {!player.connected && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <WifiOff className="h-3 w-3" /> Desconectado
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => cycleTeam(player)}
                          title="Cambiar de equipo"
                          className="rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 text-zinc-600 transition hover:border-[#18181B] hover:bg-amber-100 hover:text-[#18181B]"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onKickPlayer(player.id)}
                          title={`Expulsar a ${player.name}`}
                          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-100 hover:text-rose-600"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
