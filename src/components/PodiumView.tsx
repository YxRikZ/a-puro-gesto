import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { RotateCcw, Home, Trophy } from 'lucide-react';
import type { PublicRoomState } from '../types/game';

interface PodiumViewProps {
  room: PublicRoomState;
  isHost: boolean;
  onPlayAgain?: () => void;
  onReturnLobby?: () => void;
}

export function PodiumView({ room, isHost, onPlayAgain, onReturnLobby }: PodiumViewProps) {
  useEffect(() => {
    const end = Date.now() + 2400;
    const colors = ['#E11D48', '#F59E0B', '#059669', '#2563EB', '#EA580C'];

    const burst = () => {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 60,
        origin: { x: 0, y: 0.7 },
        colors,
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 60,
        origin: { x: 1, y: 0.7 },
        colors,
      });
      if (Date.now() < end) {
        requestAnimationFrame(burst);
      }
    };
    burst();
  }, []);

  const isTeams = room.settings.participationMode === 'teams';

  const rankings = isTeams
    ? [...room.teams]
        .sort((a, b) => b.score - a.score)
        .map((t) => ({
          id: t.id,
          name: t.name,
          badge: room.players
            .filter((p) => p.teamId === t.id && p.role !== 'spectator')
            .map((p) => p.avatar)
            .join(' '),
          score: t.score,
          color: t.color,
        }))
    : [...room.players]
        .filter((p) => p.role === 'player')
        .sort((a, b) => b.score - a.score)
        .map((p) => ({
          id: p.id,
          name: p.name,
          badge: p.avatar,
          score: p.score,
          color: '#E11D48',
        }));

  const top3 = rankings.slice(0, 3);
  const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-6">
      {/* Winner Banner */}
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="game-card bg-amber-300 p-6 text-center"
      >
        <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#18181B] bg-white px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-[#18181B]">
          <Trophy className="h-4 w-4 text-amber-500" />
          ¡Fin de la partida!
        </div>
        {top3[0] && (
          <>
            <h2 className="font-display mt-3 text-4xl font-extrabold text-[#18181B] sm:text-5xl">
              🏆 ¡Gana {top3[0].name}!
            </h2>
            <p className="mt-1 text-lg font-bold text-[#18181B]/80">
              {top3[0].badge} · {top3[0].score} puntos · {room.totalWordsGuessed} palabras acertadas
              en total
            </p>
          </>
        )}
      </motion.div>

      {/* Podium Steps */}
      {top3.length > 0 && (
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3">
          {podiumOrder.map((entry) => {
            const rank = rankings.findIndex((r) => r.id === entry.id) + 1;
            const heightClass =
              rank === 1 ? 'sm:min-h-[210px] bg-amber-100' : rank === 2 ? 'sm:min-h-[168px] bg-white' : 'sm:min-h-[140px] bg-orange-50';
            const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉';

            return (
              <motion.div
                key={entry.id}
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: rank * 0.12 }}
                className={`game-card flex flex-col items-center justify-center p-5 text-center ${heightClass}`}
              >
                <span className="text-4xl">{medal}</span>
                <div className="mt-2 text-2xl">{entry.badge || '🎉'}</div>
                <h3 className="font-display mt-1 text-xl font-extrabold text-[#18181B]">
                  {entry.name}
                </h3>
                <div
                  className="mt-2 rounded-full border-2 border-[#18181B] px-4 py-1 font-display text-xl font-extrabold text-white"
                  style={{ backgroundColor: entry.color }}
                >
                  {entry.score} pts
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Fun Awards */}
      {room.awards.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display text-2xl font-extrabold text-[#18181B]">
            Premios y estadísticas divertidas
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {room.awards.map((award) => (
              <div key={award.id} className="game-card-sm flex items-start gap-3 p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-amber-100 text-2xl">
                  {award.emoji}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-rose-600">
                    {award.title}
                  </p>
                  <p className="font-display truncate text-lg font-extrabold text-[#18181B]">
                    {award.winnerAvatar} {award.winnerName}
                  </p>
                  <p className="text-xs font-semibold text-zinc-600">{award.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Host Actions */}
      {isHost && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            id="btn-play-again"
            type="button"
            onClick={onPlayAgain}
            className="game-btn inline-flex items-center gap-2 rounded-2xl bg-[#E11D48] px-7 py-4 font-display text-xl font-extrabold text-white"
          >
            <RotateCcw className="h-5 w-5" />
            ¡Jugar otra vez!
          </button>
          <button
            id="btn-return-lobby"
            type="button"
            onClick={onReturnLobby}
            className="game-btn inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-4 font-display text-xl font-extrabold text-[#18181B]"
          >
            <Home className="h-5 w-5" />
            Volver al Lobby
          </button>
        </div>
      )}
    </div>
  );
}
