import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { CategoryInfo, Player, Team, TurnState } from '../types/game';
import { getForeheadRuleLabel, getMechanicLabel } from '../utils/labels';
import { soundEngine } from '../utils/audio';

interface RouletteOverlayProps {
  turn: TurnState;
  player: Player | undefined;
  team: Team | undefined;
  categories: CategoryInfo[];
}

export function RouletteOverlay({ turn, player, team, categories }: RouletteOverlayProps) {
  const [step, setStep] = useState(0);
  const [locked, setLocked] = useState(false);

  const sampleCats =
    categories.length > 0
      ? categories.map((c) => ({ emoji: c.emoji, name: c.name }))
      : [
          { emoji: '🎬', name: 'Películas' },
          { emoji: '🦁', name: 'Animales' },
          { emoji: '🍕', name: 'Comida' },
          { emoji: '🦸', name: 'Cultura pop' },
        ];

  useEffect(() => {
    setLocked(false);
    setStep(0);
    let count = 0;
    const totalTicks = 14;
    let delay = 85;
    let timerId: ReturnType<typeof setTimeout>;

    const tick = () => {
      count += 1;
      setStep(count);
      if (count < totalTicks) {
        soundEngine.playRouletteTick();
        delay = Math.min(260, Math.round(delay * 1.12));
        timerId = setTimeout(tick, delay);
      } else {
        setLocked(true);
        soundEngine.playRouletteReveal();
      }
    };

    timerId = setTimeout(tick, delay);
    return () => clearTimeout(timerId);
  }, [turn.turnNumber]);

  const shownMechanic = locked
    ? turn.mechanic
    : step % 2 === 0
    ? 'act'
    : 'forehead';

  const shownCat = locked
    ? { emoji: turn.categoryEmoji, name: turn.categoryName }
    : sampleCats[step % sampleCats.length];

  const mechInfo = getMechanicLabel(shownMechanic);
  const foreheadInfo = turn.foreheadRule ? getForeheadRuleLabel(turn.foreheadRule) : null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center py-6 text-center">
      <p className="font-display text-xl font-extrabold uppercase tracking-wider text-rose-600">
        🎰 Ruleta de Turno #{turn.turnNumber}
      </p>

      {player && (
        <div className="mt-3 inline-flex items-center gap-3 rounded-full border-2 border-[#18181B] bg-white px-5 py-2 shadow-[0_3px_0_#18181B]">
          <span className="text-3xl">{player.avatar}</span>
          <span className="font-display text-2xl font-extrabold text-[#18181B]">{player.name}</span>
          {team && (
            <span
              className="rounded-full border border-[#18181B] px-3 py-0.5 text-sm font-extrabold text-white"
              style={{ backgroundColor: team.color }}
            >
              {team.name}
            </span>
          )}
        </div>
      )}

      <div className="mt-8 grid w-full grid-cols-1 gap-5 sm:grid-cols-2">
        {/* Slot 1: Mecánica */}
        <motion.div
          animate={locked ? { scale: [1, 1.06, 1] } : { scale: 1 }}
          transition={{ duration: 0.35 }}
          className={`game-card p-6 ${
            locked
              ? shownMechanic === 'act'
                ? 'bg-rose-500 text-white'
                : 'bg-blue-600 text-white'
              : 'bg-white text-[#18181B]'
          }`}
        >
          <p className={`text-xs font-extrabold uppercase tracking-widest ${locked ? 'text-white/80' : 'text-zinc-400'}`}>
            Mecánica sorteada
          </p>
          <div className="mt-3 text-6xl">{mechInfo.emoji}</div>
          <div className="mt-3 font-display text-3xl font-extrabold">{mechInfo.title}</div>
          {locked && shownMechanic === 'forehead' && foreheadInfo && (
            <div className="mt-2 inline-block rounded-full border-2 border-[#18181B] bg-amber-300 px-3 py-1 text-sm font-extrabold text-[#18181B]">
              {foreheadInfo.badge}
            </div>
          )}
        </motion.div>

        {/* Slot 2: Categoría */}
        <motion.div
          animate={locked ? { scale: [1, 1.06, 1] } : { scale: 1 }}
          transition={{ duration: 0.35 }}
          className={`game-card p-6 ${
            locked ? 'bg-amber-300 text-[#18181B]' : 'bg-white text-[#18181B]'
          }`}
        >
          <p className="text-xs font-extrabold uppercase tracking-widest text-zinc-600">
            Categoría
          </p>
          <div className="mt-3 text-6xl">{shownCat.emoji}</div>
          <div className="mt-3 font-display text-3xl font-extrabold leading-tight">
            {shownCat.name}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
