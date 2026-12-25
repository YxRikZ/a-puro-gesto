import { CheckCircle2, SkipForward, ArrowRight, Trophy, Clock } from 'lucide-react';
import type { PublicRoomState } from '../types/game';

interface TurnSummaryProps {
  room: PublicRoomState;
  isHost: boolean;
  onNextTurn?: () => void;
}

export function TurnSummary({ room, isHost, onNextTurn }: TurnSummaryProps) {
  const turn = room.currentTurn;
  if (!turn) return null;

  const actor = room.players.find((p) => p.id === turn.activePlayerId);
  const activeTeam = room.teams.find((t) => t.id === turn.activeTeamId);
  const guessed = turn.wordsPlayed.filter((w) => w.outcome === 'correct');
  const skipped = turn.wordsPlayed.filter((w) => w.outcome === 'skip');
  const queuedCount = room.players.filter((p) => p.role === 'queued').length;

  const sortedTeams = [...room.teams].sort((a, b) => b.score - a.score);
  const sortedPlayers = [...room.players]
    .filter((p) => p.role === 'player')
    .sort((a, b) => b.score - a.score);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Header */}
      <div className="game-card flex flex-wrap items-center justify-between gap-4 bg-amber-200 p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-white text-4xl shadow-[0_3px_0_#18181B]">
            {actor?.avatar || '🎭'}
          </span>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-zinc-700">
              ¡Tiempo terminado! · Turno #{turn.turnNumber}
            </p>
            <h2 className="font-display text-2xl font-extrabold text-[#18181B] sm:text-3xl">
              Resumen de {actor?.name || 'Jugador'}
            </h2>
            {activeTeam && (
              <span
                className="mt-1 inline-block rounded-full border border-[#18181B] px-3 py-0.5 text-xs font-extrabold text-white"
                style={{ backgroundColor: activeTeam.color }}
              >
                {activeTeam.name}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-2xl border-2 border-[#18181B] bg-emerald-400 px-5 py-2.5 text-center shadow-[0_3px_0_#18181B]">
            <div className="font-display text-3xl font-extrabold text-[#18181B]">
              +{guessed.length}
            </div>
            <div className="text-[11px] font-extrabold uppercase text-[#18181B]/80">
              Acertadas
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[#18181B] bg-white px-4 py-2.5 text-center shadow-[0_3px_0_#18181B]">
            <div className="font-display text-3xl font-extrabold text-amber-600">
              {skipped.length}
            </div>
            <div className="text-[11px] font-extrabold uppercase text-zinc-500">
              Pasadas
            </div>
          </div>
        </div>
      </div>

      {/* Main grid: Words list + Live Scoreboard */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Words list */}
        <div className="game-card p-5 lg:col-span-7">
          <h3 className="font-display mb-3 text-xl font-extrabold text-[#18181B]">
            Palabras del turno ({turn.wordsPlayed.length})
          </h3>
          {turn.wordsPlayed.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-sm font-semibold text-zinc-500">
              ¡Uy! No se alcanzó a completar ninguna palabra en este turno. ¡La siguiente será mejor!
            </div>
          ) : (
            <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
              {turn.wordsPlayed.map((item, idx) => (
                <div
                  key={`${item.word}-${idx}`}
                  className={`flex items-center justify-between gap-3 rounded-xl border-2 border-[#18181B] px-3.5 py-2.5 ${
                    item.outcome === 'correct' ? 'bg-emerald-50' : 'bg-amber-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.outcome === 'correct' ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <SkipForward className="h-5 w-5 shrink-0 text-amber-600" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-[#18181B]">{item.word}</p>
                      <p className="text-xs font-semibold text-zinc-500">
                        {item.categoryEmoji} {item.categoryName}
                        {item.guesserName ? ` · Adivinó: ${item.guesserName} (+2)` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-zinc-500">
                      <Clock className="h-3.5 w-3.5" />
                      {(item.elapsedMs / 1000).toFixed(1)}s
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                        item.outcome === 'correct'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-300 text-[#18181B]'
                      }`}
                    >
                      {item.outcome === 'correct' ? 'Acierto' : 'Paso'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Updated live scoreboard */}
        <div className="game-card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <h3 className="font-display mb-3 text-xl font-extrabold text-[#18181B]">
              Marcador actualizado
            </h3>

            {room.settings.participationMode === 'teams' ? (
              <div className="space-y-2.5">
                {sortedTeams.map((team, idx) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between rounded-xl border-2 border-[#18181B] bg-white px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-display text-lg font-extrabold text-zinc-400">
                        #{idx + 1}
                      </span>
                      <span
                        className="h-4 w-4 rounded-full border-2 border-[#18181B]"
                        style={{ backgroundColor: team.color }}
                      />
                      <span className="font-extrabold text-[#18181B]">{team.name}</span>
                    </div>
                    <span className="font-display text-2xl font-extrabold text-[#18181B]">
                      {team.score} pts
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                {sortedPlayers.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border-2 border-[#18181B] bg-white px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-display text-sm font-extrabold text-zinc-400">
                        #{idx + 1}
                      </span>
                      <span className="text-xl">{p.avatar}</span>
                      <span className="font-bold text-[#18181B]">{p.name}</span>
                    </div>
                    <span className="font-display text-xl font-extrabold text-[#18181B]">
                      {p.score} pts
                    </span>
                  </div>
                ))}
              </div>
            )}

            {queuedCount > 0 && (
              <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">
                ✨ {queuedCount}{' '}
                {queuedCount === 1
                  ? 'nuevo jugador entrará en el siguiente turno.'
                  : 'nuevos jugadores entrarán en el siguiente turno.'}
              </p>
            )}
          </div>

          {isHost && onNextTurn && (
            <button
              id="btn-next-turn"
              type="button"
              onClick={onNextTurn}
              className={`game-btn mt-5 flex w-full items-center justify-center gap-2 rounded-2xl py-4 font-display text-xl font-extrabold text-white ${
                room.isGameOverPending ? 'bg-[#E11D48]' : 'bg-[#18181B]'
              }`}
            >
              {room.isGameOverPending ? (
                <>
                  <Trophy className="h-6 w-6 text-amber-300" />
                  ¡Ver Podio Final!
                </>
              ) : (
                <>
                  Siguiente turno
                  <ArrowRight className="h-6 w-6" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
