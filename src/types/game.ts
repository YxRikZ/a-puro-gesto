export type ParticipationMode = 'teams' | 'individual';
export type GameMechanic = 'act' | 'forehead' | 'mixed';
export type TurnMechanic = 'act' | 'forehead';
export type ForeheadRule = 'mime' | 'sounds' | 'words' | 'random';
export type ActiveForeheadRule = 'mime' | 'sounds' | 'words';
export type ForeheadDisplayOn = 'phone' | 'tablet';
export type Difficulty = 'todas' | 'facil' | 'medio' | 'dificil';
export type WordDifficulty = 'facil' | 'medio' | 'dificil';
export type DurationMode = 'rounds' | 'score';
export type RoomPhase =
  | 'lobby'
  | 'roulette'
  | 'turn_ready'
  | 'countdown'
  | 'turn_playing'
  | 'turn_summary'
  | 'game_over';

export interface WordEntry {
  word: string;
  difficulty: WordDifficulty;
}

export interface CategoryInfo {
  id: string;
  name: string;
  emoji: string;
  description: string;
  count: number;
}

export interface Team {
  id: string;
  name: string;
  color: string;
  score: number;
}

export interface PlayerStats {
  actedCorrect: number;
  guessedCorrect: number;
  foreheadCorrect: number;
  skipped: number;
  turnsPlayed: number;
  bestTurnStreak: number;
  fastestWordMs: number | null;
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  teamId: string | null;
  score: number;
  connected: boolean;
  role: 'player' | 'spectator' | 'queued';
  stats: PlayerStats;
}

export interface RoomSettings {
  participationMode: ParticipationMode;
  teamCount: number;
  mechanic: GameMechanic;
  foreheadRule: ForeheadRule;
  foreheadDisplayOn: ForeheadDisplayOn;
  turnSeconds: number;
  durationMode: DurationMode;
  targetRounds: number;
  targetScore: number;
  passLimit: number; // -1 = unlimited, 0 = none, 2, 3
  categories: string[]; // ['todo'] or list of category IDs (can include 'personalizada')
  difficulty: Difficulty;
  rememberUsedWords: boolean;
}

export interface PlayedWordResult {
  word: string;
  categoryName: string;
  categoryEmoji: string;
  outcome: 'correct' | 'skip';
  guesserId: string | null;
  guesserName: string | null;
  pointsAwarded: number;
  elapsedMs: number;
}

export interface TurnState {
  turnNumber: number;
  roundNumber: number;
  activePlayerId: string;
  activeTeamId: string | null;
  mechanic: TurnMechanic;
  foreheadRule: ActiveForeheadRule | null;
  foreheadDisplayOn: ForeheadDisplayOn;
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
  endsAt: number | null;
  paused: boolean;
  remainingMs: number;
  countdownEndsAt: number | null;
  rouletteEndsAt: number | null;
  passesUsed: number;
  passesLeft: number | null; // null = unlimited
  wordsPlayed: PlayedWordResult[];
  turnPoints: number;
  awaitingGuesserSelection: boolean;
  pendingWordForGuesser: string | null;
}

export interface SecretWordPayload {
  word: string;
  categoryName: string;
  categoryEmoji: string;
  difficulty: WordDifficulty;
}

export interface GameAward {
  id: string;
  title: string;
  emoji: string;
  winnerName: string;
  winnerAvatar: string;
  detail: string;
}

export interface PublicRoomState {
  roomCode: string;
  phase: RoomPhase;
  hostConnected: boolean;
  settings: RoomSettings;
  teams: Team[];
  players: Player[];
  customWords: string[];
  usedWordsCount: number;
  totalPoolCount: number;
  currentTurn: TurnState | null;
  // Only populated for host when mechanic === 'forehead' && foreheadDisplayOn === 'tablet'
  hostForeheadWord: SecretWordPayload | null;
  awards: GameAward[];
  totalWordsGuessed: number;
  totalWordsSkipped: number;
  isGameOverPending: boolean;
  serverTime: number;
}

export interface ServerInfo {
  localIp: string | null;
  interfaces: { name: string; address: string }[];
  port: number;
  isProduction: boolean;
}

export interface FeedbackEvent {
  type: 'correct' | 'skip' | 'timeup' | 'countdown' | 'turn_start' | 'game_over';
  word?: string;
  guesserName?: string | null;
  points?: number;
  value?: number;
}
