import type { ActiveForeheadRule, Difficulty, ForeheadRule, GameMechanic, TurnMechanic } from '../types/game';

export const AVATAR_OPTIONS = [
  '😎', '🤠', '🥳', '🦊', '🐸', '🦁',
  '🐼', '🐙', '🦄', '🦖', '👻', '🤖',
  '🧙', '🦸', '🥷', '🧑‍🚀', '🤡', '😈',
  '🔥', '⚡', '🌟', '🍕', '🌮', '🎸',
];

export const TEAM_COLOR_PALETTE = [
  '#E11D48', // Rojo Sandía
  '#2563EB', // Azul Cobalto
  '#059669', // Verde Esmeralda
  '#EA580C', // Naranja Mandarina
  '#D97706', // Ámbar Dorado
  '#0891B2', // Turquesa Vivo
  '#DB2777', // Rosa Fiesta
  '#4F46E5', // Índigo
];

export function getMechanicLabel(mechanic: GameMechanic | TurnMechanic): {
  title: string;
  short: string;
  emoji: string;
  description: string;
} {
  switch (mechanic) {
    case 'act':
      return {
        title: 'Actúa la palabra',
        short: 'Mímica',
        emoji: '🎭',
        description: 'Solo mímica y gestos — ¡prohibido hablar o hacer sonidos!',
      };
    case 'forehead':
      return {
        title: 'En la frente',
        short: 'En la frente',
        emoji: '📱',
        description: 'Coloca la pantalla en tu frente y adivina con las pistas del grupo.',
      };
    case 'mixed':
      return {
        title: 'Modo Mixto (Ruleta)',
        short: 'Ruleta',
        emoji: '🎰',
        description: 'Al inicio de cada turno la ruleta sortea la mecánica y categoría.',
      };
  }
}

export function getForeheadRuleLabel(rule: ForeheadRule | ActiveForeheadRule | null): {
  title: string;
  badge: string;
  emoji: string;
  instruction: string;
} {
  switch (rule) {
    case 'sounds':
      return {
        title: 'Solo sonidos',
        badge: '🔊 Solo sonidos',
        emoji: '🔊',
        instruction: 'El grupo solo puede hacer efectos de sonido u onomatopeyas (sin palabras ni gestos).',
      };
    case 'words':
      return {
        title: 'Pistas con palabras',
        badge: '💬 Pistas con palabras',
        emoji: '💬',
        instruction: 'El grupo da pistas habladas sin decir la palabra secreta ni sus derivados.',
      };
    case 'random':
      return {
        title: 'Regla aleatoria',
        badge: '🎲 Aleatoria',
        emoji: '🎲',
        instruction: 'En cada turno cambia al azar entre mímica, sonidos o palabras.',
      };
    case 'mime':
    default:
      return {
        title: 'Solo mímica y gestos',
        badge: '🙌 Solo mímica',
        emoji: '🙌',
        instruction: 'El grupo actúa la palabra en silencio para que quien tiene el turno adivine.',
      };
  }
}

export function getDifficultyLabel(diff: Difficulty): string {
  switch (diff) {
    case 'facil':
      return 'Fácil';
    case 'medio':
      return 'Media';
    case 'dificil':
      return 'Difícil';
    case 'todas':
    default:
      return 'Todas mezcladas';
  }
}
