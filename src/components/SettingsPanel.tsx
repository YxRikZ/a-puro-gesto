import { RotateCcw, Sparkles } from 'lucide-react';
import type {
  CategoryInfo,
  Difficulty,
  ForeheadRule,
  GameMechanic,
  RoomSettings,
} from '../types/game';
import { getDifficultyLabel, getForeheadRuleLabel, getMechanicLabel } from '../utils/labels';

interface SettingsPanelProps {
  settings: RoomSettings;
  categories: CategoryInfo[];
  customWordsCount: number;
  usedWordsCount: number;
  totalPoolCount: number;
  onUpdate: (patch: Partial<RoomSettings>) => void;
  onOpenCustomWords: () => void;
  onResetUsedWords: () => void;
}

const TURN_TIMES = [30, 45, 60, 90, 120];
const TARGET_ROUNDS = [2, 3, 5, 7];
const TARGET_SCORES = [15, 25, 40];
const PASS_LIMITS = [
  { value: -1, label: 'Ilimitado' },
  { value: 3, label: '3 pases' },
  { value: 2, label: '2 pases' },
  { value: 0, label: 'Sin pases' },
];
const DIFFICULTIES: Difficulty[] = ['todas', 'facil', 'medio', 'dificil'];
const FOREHEAD_RULES: ForeheadRule[] = ['mime', 'sounds', 'words', 'random'];

export function SettingsPanel({
  settings,
  categories,
  customWordsCount,
  usedWordsCount,
  totalPoolCount,
  onUpdate,
  onOpenCustomWords,
  onResetUsedWords,
}: SettingsPanelProps) {
  const isAllCategories = settings.categories.includes('todo');

  const toggleCategory = (catId: string) => {
    if (catId === 'todo') {
      onUpdate({ categories: ['todo'] });
      return;
    }

    const current = isAllCategories ? [] : [...settings.categories];
    const exists = current.includes(catId);
    const next = exists ? current.filter((id) => id !== catId) : [...current, catId];
    onUpdate({ categories: next.length === 0 ? ['todo'] : next });
  };

  return (
    <div className="space-y-5">
      {/* 1. Participación */}
      <div className="space-y-2">
        <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500">
          Formato de participación
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onUpdate({ participationMode: 'teams' })}
            className={`game-btn rounded-xl px-3 py-2.5 text-left text-sm font-extrabold ${
              settings.participationMode === 'teams'
                ? 'bg-[#E11D48] text-white'
                : 'bg-white text-[#18181B]'
            }`}
          >
            👥 Por equipos
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ participationMode: 'individual' })}
            className={`game-btn rounded-xl px-3 py-2.5 text-left text-sm font-extrabold ${
              settings.participationMode === 'individual'
                ? 'bg-[#E11D48] text-white'
                : 'bg-white text-[#18181B]'
            }`}
          >
            🏆 Todos contra todos
          </button>
        </div>

        {settings.participationMode === 'teams' && (
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs font-bold text-zinc-600">Cantidad de equipos:</span>
            {[2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => onUpdate({ teamCount: count })}
                className={`rounded-lg border-2 border-[#18181B] px-3 py-1 text-xs font-extrabold transition ${
                  settings.teamCount === count
                    ? 'bg-[#18181B] text-white'
                    : 'bg-white text-[#18181B] hover:bg-amber-100'
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Mecánica */}
      <div className="space-y-2">
        <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500">
          Mecánica de ronda
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(['act', 'forehead', 'mixed'] as GameMechanic[]).map((mech) => {
            const info = getMechanicLabel(mech);
            const active = settings.mechanic === mech;
            return (
              <button
                key={mech}
                type="button"
                onClick={() => onUpdate({ mechanic: mech })}
                className={`game-btn rounded-xl p-2.5 text-left transition ${
                  active ? 'bg-[#2563EB] text-white' : 'bg-white text-[#18181B]'
                }`}
              >
                <div className="text-base font-extrabold">
                  {info.emoji} {info.short}
                </div>
                <p className={`mt-0.5 text-[11px] leading-snug ${active ? 'text-blue-100' : 'text-zinc-500'}`}>
                  {mech === 'act'
                    ? 'Mímica clásica'
                    : mech === 'forehead'
                    ? 'Estilo Heads Up!'
                    : 'Ruleta por turno'}
                </p>
              </button>
            );
          })}
        </div>

        {(settings.mechanic === 'forehead' || settings.mechanic === 'mixed') && (
          <div className="mt-2 space-y-2 rounded-xl border-2 border-[#18181B]/15 bg-amber-50/70 p-3">
            <div className="text-xs font-extrabold text-[#18181B]">
              Regla para «En la frente»:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FOREHEAD_RULES.map((rule) => {
                const info = getForeheadRuleLabel(rule);
                const active = settings.foreheadRule === rule;
                return (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => onUpdate({ foreheadRule: rule })}
                    className={`rounded-lg border-2 border-[#18181B] px-2.5 py-1 text-xs font-bold transition ${
                      active ? 'bg-[#18181B] text-white' : 'bg-white text-[#18181B]'
                    }`}
                  >
                    {info.emoji} {info.title}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-bold text-zinc-700">Mostrar palabra en:</span>
              <button
                type="button"
                onClick={() => onUpdate({ foreheadDisplayOn: 'phone' })}
                className={`rounded-lg border-2 border-[#18181B] px-2.5 py-1 text-xs font-bold ${
                  settings.foreheadDisplayOn === 'phone'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-[#18181B]'
                }`}
              >
                📱 Celular en la frente
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ foreheadDisplayOn: 'tablet' })}
                className={`rounded-lg border-2 border-[#18181B] px-2.5 py-1 text-xs font-bold ${
                  settings.foreheadDisplayOn === 'tablet'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-[#18181B]'
                }`}
              >
                📺 Gigante en la tablet
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. Tiempo, Duración y Pases */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500">
            Tiempo por turno
          </label>
          <div className="flex flex-wrap gap-1.5">
            {TURN_TIMES.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onUpdate({ turnSeconds: sec })}
                className={`rounded-lg border-2 border-[#18181B] px-2.5 py-1 text-xs font-extrabold ${
                  settings.turnSeconds === sec
                    ? 'bg-[#18181B] text-white'
                    : 'bg-white text-[#18181B]'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500">
            Límite de «Pasar»
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PASS_LIMITS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdate({ passLimit: opt.value })}
                className={`rounded-lg border-2 border-[#18181B] px-2.5 py-1 text-xs font-extrabold ${
                  settings.passLimit === opt.value
                    ? 'bg-[#18181B] text-white'
                    : 'bg-white text-[#18181B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Duración */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
            Duración de partida:
          </label>
          <button
            type="button"
            onClick={() => onUpdate({ durationMode: 'rounds' })}
            className={`rounded-full border-2 border-[#18181B] px-3 py-0.5 text-xs font-extrabold ${
              settings.durationMode === 'rounds'
                ? 'bg-amber-300 text-[#18181B]'
                : 'bg-white text-zinc-600'
            }`}
          >
            Por rondas
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ durationMode: 'score' })}
            className={`rounded-full border-2 border-[#18181B] px-3 py-0.5 text-xs font-extrabold ${
              settings.durationMode === 'score'
                ? 'bg-amber-300 text-[#18181B]'
                : 'bg-white text-zinc-600'
            }`}
          >
            Por puntaje meta
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {settings.durationMode === 'rounds'
            ? TARGET_ROUNDS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdate({ targetRounds: r })}
                  className={`rounded-lg border-2 border-[#18181B] px-3 py-1 text-xs font-extrabold ${
                    settings.targetRounds === r
                      ? 'bg-[#18181B] text-white'
                      : 'bg-white text-[#18181B]'
                  }`}
                >
                  {r} rondas
                </button>
              ))
            : TARGET_SCORES.map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => onUpdate({ targetScore: pts })}
                  className={`rounded-lg border-2 border-[#18181B] px-3 py-1 text-xs font-extrabold ${
                    settings.targetScore === pts
                      ? 'bg-[#18181B] text-white'
                      : 'bg-white text-[#18181B]'
                  }`}
                >
                  {pts} puntos
                </button>
              ))}
        </div>
      </div>

      {/* Dificultad */}
      <div className="space-y-1.5">
        <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-500">
          Dificultad de palabras
        </label>
        <div className="flex flex-wrap gap-1.5">
          {DIFFICULTIES.map((diff) => (
            <button
              key={diff}
              type="button"
              onClick={() => onUpdate({ difficulty: diff })}
              className={`rounded-lg border-2 border-[#18181B] px-3 py-1 text-xs font-extrabold ${
                settings.difficulty === diff
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-[#18181B]'
              }`}
            >
              {getDifficultyLabel(diff)}
            </button>
          ))}
        </div>
      </div>

      {/* Categorías */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
            Categorías activas ({totalPoolCount} palabras disponibles)
          </label>
          <button
            type="button"
            onClick={onOpenCustomWords}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-amber-200 px-3 py-1 text-xs font-extrabold text-[#18181B] hover:bg-amber-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Personalizadas ({customWordsCount})
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => toggleCategory('todo')}
            className={`rounded-xl border-2 border-[#18181B] px-3 py-1.5 text-xs font-extrabold transition ${
              isAllCategories
                ? 'bg-[#E11D48] text-white'
                : 'bg-white text-[#18181B] hover:bg-rose-50'
            }`}
          >
            🎲 Todo mezclado
          </button>

          {categories.map((cat) => {
            const active = !isAllCategories && settings.categories.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className={`rounded-xl border-2 border-[#18181B] px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-[#18181B] text-white'
                    : 'bg-white text-[#18181B] hover:bg-amber-50'
                }`}
              >
                {cat.emoji} {cat.name}
              </button>
            );
          })}

          {customWordsCount > 0 && (
            <button
              type="button"
              onClick={() => toggleCategory('personalizada')}
              className={`rounded-xl border-2 border-[#18181B] px-3 py-1.5 text-xs font-extrabold transition ${
                !isAllCategories && settings.categories.includes('personalizada')
                  ? 'bg-amber-500 text-white'
                  : 'bg-amber-100 text-[#18181B]'
              }`}
            >
              ✨ Solo personalizadas ({customWordsCount})
            </button>
          )}
        </div>
      </div>

      {/* Anti-repetición */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#18181B]/15 bg-zinc-50 px-3 py-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-700">
          <input
            type="checkbox"
            checked={settings.rememberUsedWords}
            onChange={(e) => onUpdate({ rememberUsedWords: e.target.checked })}
            className="h-4 w-4 accent-[#E11D48]"
          />
          <span>No repetir palabras entre partidas ({usedWordsCount} usadas)</span>
        </label>
        <button
          type="button"
          onClick={onResetUsedWords}
          disabled={usedWordsCount === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 hover:border-[#18181B] disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reiniciar historial
        </button>
      </div>
    </div>
  );
}
