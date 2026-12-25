import { X, UserCheck } from 'lucide-react';
import type { Player } from '../types/game';

interface GuesserPickerProps {
  open: boolean;
  word: string | null;
  players: Player[];
  activePlayerId: string;
  onSelect: (guesserId: string | null) => void;
  onCancel: () => void;
}

export function GuesserPicker({
  open,
  word,
  players,
  activePlayerId,
  onSelect,
  onCancel,
}: GuesserPickerProps) {
  if (!open) return null;

  const candidates = players.filter(
    (p) => p.id !== activePlayerId && p.role === 'player'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="game-card w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-emerald-400 px-5 py-4">
          <div className="flex items-center gap-2">
            <UserCheck className="h-6 w-6 text-[#18181B]" />
            <div>
              <h3 className="font-display text-xl font-extrabold text-[#18181B]">
                ¿Quién adivinó?
              </h3>
              <p className="text-xs font-bold text-[#18181B]/80">
                +2 pts para quien adivinó · +1 pt para quien actuó (reloj en pausa)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B]"
            aria-label="Cancelar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {word && (
            <div className="rounded-xl border-2 border-[#18181B] bg-amber-100 px-4 py-2 text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                Palabra acertada:
              </span>
              <p className="font-display text-2xl font-extrabold text-[#18181B]">{word}</p>
            </div>
          )}

          {candidates.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {candidates.map((player) => (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onSelect(player.id)}
                  className="game-btn flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-3 text-left hover:bg-emerald-50"
                >
                  <span className="text-2xl">{player.avatar}</span>
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-[#18181B]">{player.name}</p>
                    <p className="text-xs font-bold text-emerald-700">+2 pts</p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-zinc-600">
              No hay otros jugadores activos registrados.
            </p>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-zinc-200 pt-3">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border-2 border-zinc-300 px-4 py-2 text-xs font-bold text-zinc-600 hover:border-[#18181B]"
            >
              Volver al turno
            </button>
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="game-btn rounded-xl bg-amber-300 px-4 py-2 text-xs font-extrabold text-[#18181B]"
            >
              Solo sumar al actor (+1 pt)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
