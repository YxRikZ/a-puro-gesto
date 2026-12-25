import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const WORDS_PATH = path.resolve(__dirname, '../src/data/words.json');
const rawWordsData = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf-8'));

export const CATEGORIES = rawWordsData.categories;
export const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const DEFAULT_TEAMS = [
  { id: 'team-1', name: 'Los Mimos Locos', color: '#E11D48' },
  { id: 'team-2', name: 'Caras de Póker', color: '#2563EB' },
  { id: 'team-3', name: 'Gestos Furiosos', color: '#059669' },
  { id: 'team-4', name: 'Sin Palabras', color: '#EA580C' },
];

const FOREHEAD_RULES = ['mime', 'sounds', 'words'];
const ROOM_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours inactivity cleanup

function randomId(bytes = 8) {
  return crypto.randomBytes(bytes).toString('hex');
}

function normalizeWord(w) {
  return w.trim().toLowerCase().replace(/\s+/g, ' ');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getCategoriesMetadata() {
  return CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name,
    emoji: c.emoji,
    description: c.description,
    count: c.words.length,
  }));
}

export class GameManager {
  constructor() {
    this.rooms = new Map();
    this._cleanupInterval = setInterval(() => this.cleanupStaleRooms(), 15 * 60 * 1000);
    if (this._cleanupInterval.unref) this._cleanupInterval.unref();
  }

  generateRoomCode() {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return randomId(2).toUpperCase();
  }

  createRoom(hostSocketId, initialUsedWords = []) {
    const roomCode = this.generateRoomCode();
    const hostSecret = randomId(12);

    const usedWords = new Set();
    if (Array.isArray(initialUsedWords)) {
      for (const w of initialUsedWords) {
        if (typeof w === 'string' && w.trim()) {
          usedWords.add(normalizeWord(w));
        }
      }
    }

    const room = {
      roomCode,
      hostSecret,
      hostSocketId,
      hostConnected: true,
      phase: 'lobby',
      lastActivity: Date.now(),
      settings: {
        participationMode: 'teams',
        teamCount: 2,
        mechanic: 'act',
        foreheadRule: 'mime',
        foreheadDisplayOn: 'phone',
        turnSeconds: 60,
        durationMode: 'rounds',
        targetRounds: 3,
        targetScore: 25,
        passLimit: 3, // -1 unlimited, 0 none, 2, 3
        categories: ['todo'],
        difficulty: 'todas',
        rememberUsedWords: true,
      },
      teams: DEFAULT_TEAMS.slice(0, 2).map((t) => ({ ...t, score: 0 })),
      teamTemplates: DEFAULT_TEAMS.map((t) => ({ ...t })),
      players: [], // { id, socketId, name, avatar, teamId, score, connected, role, stats }
      customWords: [],
      usedWords,
      currentTurn: null,
      // Internal turn engine state
      turnTimers: {
        turnTimeout: null,
        countdownInterval: null,
        rouletteTimeout: null,
        tickInterval: null,
      },
      currentSecretWord: null,
      wordStartedAt: null,
      rotation: {
        teamCursor: 0,
        teamMemberCursors: {},
        individualCursor: 0,
        turnsInCurrentRound: 0,
        roundNumber: 1,
        turnNumber: 0,
        lastMechanics: [],
      },
      awards: [],
      totalWordsGuessed: 0,
      totalWordsSkipped: 0,
    };

    this.rooms.set(roomCode, room);
    return room;
  }

  getRoom(roomCode) {
    if (!roomCode || typeof roomCode !== 'string') return null;
    const room = this.rooms.get(roomCode.trim().toUpperCase());
    if (room) room.lastActivity = Date.now();
    return room || null;
  }

  clearRoomTimers(room) {
    if (!room) return;
    if (room.turnTimers.turnTimeout) {
      clearTimeout(room.turnTimers.turnTimeout);
      room.turnTimers.turnTimeout = null;
    }
    if (room.turnTimers.countdownInterval) {
      clearInterval(room.turnTimers.countdownInterval);
      room.turnTimers.countdownInterval = null;
    }
    if (room.turnTimers.rouletteTimeout) {
      clearTimeout(room.turnTimers.rouletteTimeout);
      room.turnTimers.rouletteTimeout = null;
    }
    if (room.turnTimers.tickInterval) {
      clearInterval(room.turnTimers.tickInterval);
      room.turnTimers.tickInterval = null;
    }
  }

  cleanupStaleRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivity > ROOM_TTL_MS) {
        this.clearRoomTimers(room);
        this.rooms.delete(code);
      }
    }
  }

  rejoinHost(roomCode, hostSecret, socketId) {
    const room = this.getRoom(roomCode);
    if (!room) return { error: 'La sala ya no existe.' };
    if (room.hostSecret !== hostSecret) return { error: 'No tienes autorización para esta sala.' };
    room.hostSocketId = socketId;
    room.hostConnected = true;
    return { room };
  }

  createEmptyStats() {
    return {
      actedCorrect: 0,
      guessedCorrect: 0,
      foreheadCorrect: 0,
      skipped: 0,
      turnsPlayed: 0,
      bestTurnStreak: 0,
      fastestWordMs: null,
    };
  }

  pickSmallestTeamId(room) {
    if (room.teams.length === 0) return null;
    const counts = new Map(room.teams.map((t) => [t.id, 0]));
    for (const p of room.players) {
      if (p.role !== 'spectator' && p.teamId && counts.has(p.teamId)) {
        counts.set(p.teamId, counts.get(p.teamId) + 1);
      }
    }
    let bestId = room.teams[0].id;
    let minCount = Infinity;
    for (const t of room.teams) {
      const c = counts.get(t.id) ?? 0;
      if (c < minCount) {
        minCount = c;
        bestId = t.id;
      }
    }
    return bestId;
  }

  addPlayer(roomCode, socketId, { name, avatar, joinMode = 'auto' }) {
    const room = this.getRoom(roomCode);
    if (!room) return { error: 'Código de sala inválido o expirado.' };

    const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
    if (!cleanName) return { error: 'Escribe tu nombre para unirte.' };
    if (cleanName.length > 20) return { error: 'El nombre debe tener máximo 20 caracteres.' };

    const duplicate = room.players.find(
      (p) => p.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      return { error: `Ya hay alguien llamado "${duplicate.name}" en esta sala. Elige otro nombre.` };
    }

    const inProgress = room.phase !== 'lobby' && room.phase !== 'game_over';
    if (inProgress && joinMode === 'auto') {
      return {
        error: 'PARTIDA_EN_CURSO',
        inProgress: true,
      };
    }

    let role = 'player';
    if (inProgress) {
      role = joinMode === 'spectator' ? 'spectator' : 'queued';
    }

    const teamId =
      room.settings.participationMode === 'teams' && role !== 'spectator'
        ? this.pickSmallestTeamId(room)
        : null;

    const player = {
      id: randomId(8),
      socketId,
      name: cleanName,
      avatar: typeof avatar === 'string' && avatar.trim() ? avatar.trim() : '😎',
      teamId,
      score: 0,
      connected: true,
      role,
      stats: this.createEmptyStats(),
    };

    room.players.push(player);
    return { room, player };
  }

  rejoinPlayer(roomCode, playerId, socketId) {
    const room = this.getRoom(roomCode);
    if (!room) return { error: 'La sala ya no existe.' };
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { error: 'Tu sesión anterior ya no está en esta sala.' };
    player.socketId = socketId;
    player.connected = true;
    return { room, player };
  }

  handleDisconnect(socketId) {
    const affectedRooms = [];
    for (const room of this.rooms.values()) {
      let touched = false;
      if (room.hostSocketId === socketId) {
        room.hostConnected = false;
        touched = true;
      }
      for (const p of room.players) {
        if (p.socketId === socketId) {
          p.connected = false;
          touched = true;
        }
      }
      if (touched) affectedRooms.push(room);
    }
    return affectedRooms;
  }

  updateSettings(room, patch) {
    if (!room || !patch || typeof patch !== 'object') return;
    const s = room.settings;

    if (patch.participationMode === 'teams' || patch.participationMode === 'individual') {
      s.participationMode = patch.participationMode;
      if (s.participationMode === 'teams') {
        for (const p of room.players) {
          if (p.role !== 'spectator' && !room.teams.some((t) => t.id === p.teamId)) {
            p.teamId = this.pickSmallestTeamId(room);
          }
        }
      }
    }

    if (typeof patch.teamCount === 'number' && patch.teamCount >= 2 && patch.teamCount <= 4) {
      s.teamCount = patch.teamCount;
      // Preserve custom names/colors in teamTemplates
      for (const existing of room.teams) {
        const tpl = room.teamTemplates.find((t) => t.id === existing.id);
        if (tpl) {
          tpl.name = existing.name;
          tpl.color = existing.color;
        }
      }
      room.teams = room.teamTemplates.slice(0, s.teamCount).map((tpl) => {
        const prev = room.teams.find((t) => t.id === tpl.id);
        return { ...tpl, score: prev ? prev.score : 0 };
      });
      // Reassign any player whose team was removed
      const validIds = new Set(room.teams.map((t) => t.id));
      for (const p of room.players) {
        if (p.role !== 'spectator' && p.teamId && !validIds.has(p.teamId)) {
          p.teamId = this.pickSmallestTeamId(room);
        }
      }
    }

    if (['act', 'forehead', 'mixed'].includes(patch.mechanic)) {
      s.mechanic = patch.mechanic;
    }
    if (['mime', 'sounds', 'words', 'random'].includes(patch.foreheadRule)) {
      s.foreheadRule = patch.foreheadRule;
    }
    if (['phone', 'tablet'].includes(patch.foreheadDisplayOn)) {
      s.foreheadDisplayOn = patch.foreheadDisplayOn;
    }
    if ([30, 45, 60, 90, 120].includes(patch.turnSeconds)) {
      s.turnSeconds = patch.turnSeconds;
    }
    if (['rounds', 'score'].includes(patch.durationMode)) {
      s.durationMode = patch.durationMode;
    }
    if ([2, 3, 5, 7].includes(patch.targetRounds)) {
      s.targetRounds = patch.targetRounds;
    }
    if ([15, 25, 40].includes(patch.targetScore)) {
      s.targetScore = patch.targetScore;
    }
    if ([-1, 0, 2, 3].includes(patch.passLimit)) {
      s.passLimit = patch.passLimit;
    }
    if (['todas', 'facil', 'medio', 'dificil'].includes(patch.difficulty)) {
      s.difficulty = patch.difficulty;
    }
    if (typeof patch.rememberUsedWords === 'boolean') {
      s.rememberUsedWords = patch.rememberUsedWords;
    }
    if (Array.isArray(patch.categories) && patch.categories.length > 0) {
      const valid = patch.categories.filter(
        (id) => id === 'todo' || id === 'personalizada' || CATEGORY_MAP.has(id)
      );
      if (valid.length > 0) {
        s.categories = valid.includes('todo') ? ['todo'] : Array.from(new Set(valid));
      }
    }
  }

  updateTeam(room, teamId, { name, color }) {
    const team = room.teams.find((t) => t.id === teamId);
    if (!team) return;
    if (typeof name === 'string' && name.trim()) {
      team.name = name.trim().slice(0, 24);
    }
    if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
      team.color = color;
    }
    const tpl = room.teamTemplates.find((t) => t.id === teamId);
    if (tpl) {
      tpl.name = team.name;
      tpl.color = team.color;
    }
  }

  assignPlayerTeam(room, playerId, teamId) {
    const player = room.players.find((p) => p.id === playerId);
    const team = room.teams.find((t) => t.id === teamId);
    if (!player || !team) return;
    player.teamId = team.id;
    if (player.role === 'spectator' && room.phase === 'lobby') {
      player.role = 'player';
    }
  }

  balanceTeams(room) {
    if (room.teams.length === 0) return;
    const active = shuffle(room.players.filter((p) => p.role !== 'spectator'));
    active.forEach((p, idx) => {
      p.teamId = room.teams[idx % room.teams.length].id;
    });
  }

  addCustomWord(room, word) {
    const clean = typeof word === 'string' ? word.trim().replace(/\s+/g, ' ') : '';
    if (!clean) return { error: 'Escribe una palabra o frase válida.' };
    if (clean.length > 48) return { error: 'Máximo 48 caracteres por palabra.' };
    const norm = normalizeWord(clean);
    if (room.customWords.some((w) => normalizeWord(w) === norm)) {
      return { error: 'Esa palabra ya está en la lista personalizada.' };
    }
    room.customWords.push(clean);
    return { ok: true, word: clean };
  }

  removeCustomWord(room, word) {
    const norm = normalizeWord(word || '');
    room.customWords = room.customWords.filter((w) => normalizeWord(w) !== norm);
  }

  resetUsedWords(room) {
    room.usedWords.clear();
  }

  getActiveCategoryIds(room) {
    const selected = room.settings.categories;
    if (selected.includes('todo')) {
      const ids = CATEGORIES.map((c) => c.id);
      if (room.customWords.length > 0) ids.push('personalizada');
      return ids;
    }
    const filtered = selected.filter((id) => {
      if (id === 'personalizada') return room.customWords.length > 0;
      return CATEGORY_MAP.has(id);
    });
    return filtered.length > 0 ? filtered : CATEGORIES.map((c) => c.id);
  }

  getWordsForCategory(room, categoryId) {
    const diff = room.settings.difficulty;
    if (categoryId === 'personalizada') {
      return room.customWords.map((w) => ({
        word: w,
        difficulty: 'medio',
        categoryId: 'personalizada',
        categoryName: 'Palabras personalizadas',
        categoryEmoji: '✨',
      }));
    }
    const cat = CATEGORY_MAP.get(categoryId);
    if (!cat) return [];
    const filtered =
      diff === 'todas' ? cat.words : cat.words.filter((item) => item.difficulty === diff);
    const list = filtered.length > 0 ? filtered : cat.words;
    return list.map((item) => ({
      word: item.word,
      difficulty: item.difficulty,
      categoryId: cat.id,
      categoryName: cat.name,
      categoryEmoji: cat.emoji,
    }));
  }

  getTotalPoolCount(room) {
    const ids = this.getActiveCategoryIds(room);
    let total = 0;
    for (const id of ids) {
      total += this.getWordsForCategory(room, id).length;
    }
    return total;
  }

  drawWordForTurn(room) {
    const turn = room.currentTurn;
    if (!turn) return null;

    // If the turn is locked to a specific category (e.g. from roulette or single category), prefer it;
    // if the turn category is 'todo' (mixed), draw across all active categories.
    const catIds =
      turn.categoryId === 'todo' ? this.getActiveCategoryIds(room) : [turn.categoryId];

    let pool = [];
    for (const id of catIds) {
      pool.push(...this.getWordsForCategory(room, id));
    }

    if (pool.length === 0) {
      // Fallback to all categories
      for (const c of CATEGORIES) {
        pool.push(...this.getWordsForCategory(room, c.id));
      }
    }

    let available = pool.filter((item) => !room.usedWords.has(normalizeWord(item.word)));
    if (available.length === 0) {
      // Pool exhausted: clear only these words from usedWords so the game continues seamlessly
      for (const item of pool) {
        room.usedWords.delete(normalizeWord(item.word));
      }
      available = pool;
    }

    const picked = available[Math.floor(Math.random() * available.length)];
    room.usedWords.add(normalizeWord(picked.word));
    room.currentSecretWord = {
      word: picked.word,
      categoryName: picked.categoryName,
      categoryEmoji: picked.categoryEmoji,
      difficulty: picked.difficulty,
    };
    room.wordStartedAt = Date.now();
    return room.currentSecretWord;
  }

  kickPlayer(room, playerId, onAdvance) {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return null;
    const [removed] = room.players.splice(idx, 1);

    if (
      room.currentTurn &&
      room.currentTurn.activePlayerId === playerId &&
      ['roulette', 'turn_ready', 'countdown', 'turn_playing'].includes(room.phase)
    ) {
      this.clearRoomTimers(room);
      if (this.getEligiblePlayers(room).length === 0) {
        room.phase = 'lobby';
        room.currentTurn = null;
        room.currentSecretWord = null;
      } else if (room.phase === 'turn_playing') {
        this.finishTurn(room, onAdvance);
      } else {
        this.prepareNextTurn(room, onAdvance);
      }
    }

    return removed;
  }

  getEligiblePlayers(room) {
    return room.players.filter((p) => p.role === 'player');
  }

  promoteQueuedPlayers(room) {
    for (const p of room.players) {
      if (p.role === 'queued') {
        p.role = 'player';
        if (room.settings.participationMode === 'teams' && !p.teamId) {
          p.teamId = this.pickSmallestTeamId(room);
        }
      }
    }
  }

  startGame(room, callbacks) {
    this.promoteQueuedPlayers(room);
    const activePlayers = this.getEligiblePlayers(room);
    if (activePlayers.length < 1) {
      return { error: 'Necesitas al menos 1 jugador conectado para empezar.' };
    }

    // In teams mode with >=2 players, auto-balance if fewer than 2 teams have players
    if (room.settings.participationMode === 'teams' && activePlayers.length >= 2) {
      const populatedTeams = new Set(activePlayers.map((p) => p.teamId).filter(Boolean));
      if (populatedTeams.size < 2) {
        this.balanceTeams(room);
      }
    } else if (room.settings.participationMode === 'teams') {
      for (const p of activePlayers) {
        if (!p.teamId) p.teamId = room.teams[0]?.id ?? null;
      }
    }

    this.clearRoomTimers(room);

    // Reset scores & stats
    for (const t of room.teams) t.score = 0;
    for (const p of room.players) {
      p.score = 0;
      p.stats = this.createEmptyStats();
    }
    room.awards = [];
    room.totalWordsGuessed = 0;
    room.totalWordsSkipped = 0;
    room.currentSecretWord = null;
    room.rotation = {
      teamCursor: 0,
      teamMemberCursors: {},
      individualCursor: 0,
      turnsInCurrentRound: 0,
      roundNumber: 1,
      turnNumber: 0,
      lastMechanics: [],
    };

    this.prepareNextTurn(room, callbacks);
    return { ok: true };
  }

  returnToLobby(room) {
    this.clearRoomTimers(room);
    this.promoteQueuedPlayers(room);
    room.phase = 'lobby';
    room.currentTurn = null;
    room.currentSecretWord = null;
    room.awards = [];
  }

  isGameOver(room) {
    const s = room.settings;
    if (s.durationMode === 'score') {
      if (s.participationMode === 'teams') {
        return room.teams.some((t) => t.score >= s.targetScore);
      }
      return room.players.some((p) => p.role === 'player' && p.score >= s.targetScore);
    }
    // Rounds mode: check if completed rounds > targetRounds
    return room.rotation.roundNumber > s.targetRounds;
  }

  selectNextPlayer(room) {
    this.promoteQueuedPlayers(room);
    const activePlayers = this.getEligiblePlayers(room);
    if (activePlayers.length === 0) return null;

    if (room.settings.participationMode === 'teams') {
      const teamsWithPlayers = room.teams.filter((t) =>
        activePlayers.some((p) => p.teamId === t.id)
      );
      if (teamsWithPlayers.length === 0) {
        return { player: activePlayers[0], teamId: null, slotsPerRound: activePlayers.length };
      }
      const team = teamsWithPlayers[room.rotation.teamCursor % teamsWithPlayers.length];
      room.rotation.teamCursor = (room.rotation.teamCursor + 1) % teamsWithPlayers.length;

      const members = activePlayers.filter((p) => p.teamId === team.id);
      const connectedMembers = members.filter((p) => p.connected);
      const pool = connectedMembers.length > 0 ? connectedMembers : members;

      const memberIdx = room.rotation.teamMemberCursors[team.id] ?? 0;
      const player = pool[memberIdx % pool.length];
      room.rotation.teamMemberCursors[team.id] = memberIdx + 1;

      return { player, teamId: team.id, slotsPerRound: teamsWithPlayers.length };
    }

    // Individual mode
    const connected = activePlayers.filter((p) => p.connected);
    const pool = connected.length > 0 ? connected : activePlayers;
    const player = pool[room.rotation.individualCursor % pool.length];
    room.rotation.individualCursor += 1;
    return { player, teamId: null, slotsPerRound: pool.length };
  }

  pickTurnMechanic(room) {
    if (room.settings.mechanic === 'act') return 'act';
    if (room.settings.mechanic === 'forehead') return 'forehead';

    // Mixed / Roulette: avoid 3 identical mechanics in a row
    const last = room.rotation.lastMechanics;
    let choice;
    if (last.length >= 2 && last[last.length - 1] === last[last.length - 2]) {
      choice = last[last.length - 1] === 'act' ? 'forehead' : 'act';
    } else {
      choice = Math.random() < 0.5 ? 'act' : 'forehead';
    }
    last.push(choice);
    if (last.length > 6) last.shift();
    return choice;
  }

  pickTurnCategory(room) {
    const activeIds = this.getActiveCategoryIds(room);
    // In roulette mode or multi-category mode, pick one exciting category for the turn
    if (room.settings.mechanic === 'mixed' || !room.settings.categories.includes('todo')) {
      const pickedId = activeIds[Math.floor(Math.random() * activeIds.length)];
      if (pickedId === 'personalizada') {
        return { id: 'personalizada', name: 'Palabras personalizadas', emoji: '✨' };
      }
      const cat = CATEGORY_MAP.get(pickedId);
      if (cat) return { id: cat.id, name: cat.name, emoji: cat.emoji };
    }
    // If 'todo' is selected in non-roulette mode, keep 'todo' so every word in the turn can come from anywhere!
    return { id: 'todo', name: 'Todo mezclado', emoji: '🎲' };
  }

  pickForeheadRule(room) {
    if (room.settings.foreheadRule === 'random') {
      return FOREHEAD_RULES[Math.floor(Math.random() * FOREHEAD_RULES.length)];
    }
    return room.settings.foreheadRule;
  }

  prepareNextTurn(room, callbacks = {}) {
    this.clearRoomTimers(room);
    room.currentSecretWord = null;

    if (room.rotation.turnNumber > 0 && this.isGameOver(room)) {
      this.endGame(room, callbacks);
      return;
    }

    const selection = this.selectNextPlayer(room);
    if (!selection) {
      room.phase = 'lobby';
      room.currentTurn = null;
      callbacks.onStateChange?.(room);
      return;
    }

    room.rotation.turnNumber += 1;
    const mechanic = this.pickTurnMechanic(room);
    const category = this.pickTurnCategory(room);
    const foreheadRule = mechanic === 'forehead' ? this.pickForeheadRule(room) : null;
    const passLimit = room.settings.passLimit;

    room.currentTurn = {
      turnNumber: room.rotation.turnNumber,
      roundNumber: room.rotation.roundNumber,
      slotsPerRound: selection.slotsPerRound,
      activePlayerId: selection.player.id,
      activeTeamId: selection.teamId,
      mechanic,
      foreheadRule,
      foreheadDisplayOn: room.settings.foreheadDisplayOn,
      categoryId: category.id,
      categoryName: category.name,
      categoryEmoji: category.emoji,
      endsAt: null,
      paused: false,
      remainingMs: room.settings.turnSeconds * 1000,
      countdownEndsAt: null,
      rouletteEndsAt: null,
      passesUsed: 0,
      passesLeft: passLimit < 0 ? null : passLimit,
      wordsPlayed: [],
      turnPoints: 0,
      awaitingGuesserSelection: false,
      pendingWordForGuesser: null,
    };

    if (room.settings.mechanic === 'mixed') {
      const ROULETTE_MS = 3200;
      room.phase = 'roulette';
      room.currentTurn.rouletteEndsAt = Date.now() + ROULETTE_MS;
      callbacks.onStateChange?.(room);

      room.turnTimers.rouletteTimeout = setTimeout(() => {
        room.turnTimers.rouletteTimeout = null;
        if (room.phase === 'roulette' && room.currentTurn) {
          room.phase = 'turn_ready';
          room.currentTurn.rouletteEndsAt = null;
          callbacks.onStateChange?.(room);
        }
      }, ROULETTE_MS);
    } else {
      room.phase = 'turn_ready';
      callbacks.onStateChange?.(room);
    }
  }

  setTurnForeheadDisplay(room, displayOn) {
    if (!room.currentTurn) return;
    if (displayOn !== 'phone' && displayOn !== 'tablet') return;
    room.currentTurn.foreheadDisplayOn = displayOn;
    room.settings.foreheadDisplayOn = displayOn;
  }

  confirmTurnReady(room, callbacks = {}) {
    if (room.phase !== 'turn_ready' || !room.currentTurn) return;
    this.clearRoomTimers(room);

    const COUNTDOWN_SECONDS = 3;
    room.phase = 'countdown';
    room.currentTurn.countdownEndsAt = Date.now() + COUNTDOWN_SECONDS * 1000;
    callbacks.onFeedback?.(room, { type: 'countdown', value: 3 });
    callbacks.onStateChange?.(room);

    let remaining = 2;
    room.turnTimers.countdownInterval = setInterval(() => {
      if (room.phase !== 'countdown' || !room.currentTurn) {
        this.clearRoomTimers(room);
        return;
      }
      if (remaining > 0) {
        callbacks.onFeedback?.(room, { type: 'countdown', value: remaining });
        remaining -= 1;
      } else {
        clearInterval(room.turnTimers.countdownInterval);
        room.turnTimers.countdownInterval = null;
        this.startTurnPlaying(room, callbacks);
      }
    }, 1000);
  }

  startTurnPlaying(room, callbacks = {}) {
    if (!room.currentTurn) return;
    this.clearRoomTimers(room);

    room.phase = 'turn_playing';
    room.currentTurn.countdownEndsAt = null;
    room.currentTurn.paused = false;
    room.currentTurn.remainingMs = room.settings.turnSeconds * 1000;
    room.currentTurn.endsAt = Date.now() + room.currentTurn.remainingMs;

    this.drawWordForTurn(room);
    this.scheduleTurnExpiration(room, callbacks);

    callbacks.onFeedback?.(room, { type: 'turn_start' });
    callbacks.onStateChange?.(room);
  }

  scheduleTurnExpiration(room, callbacks = {}) {
    if (room.turnTimers.turnTimeout) {
      clearTimeout(room.turnTimers.turnTimeout);
      room.turnTimers.turnTimeout = null;
    }
    if (!room.currentTurn || room.currentTurn.paused || !room.currentTurn.endsAt) return;
    const msLeft = Math.max(0, room.currentTurn.endsAt - Date.now());
    room.turnTimers.turnTimeout = setTimeout(() => {
      room.turnTimers.turnTimeout = null;
      if (room.phase === 'turn_playing' && room.currentTurn && !room.currentTurn.paused) {
        this.finishTurn(room, callbacks);
      }
    }, msLeft);
  }

  togglePause(room, callbacks = {}) {
    if (room.phase !== 'turn_playing' || !room.currentTurn) return;
    if (room.currentTurn.awaitingGuesserSelection) return;

    if (!room.currentTurn.paused) {
      room.currentTurn.remainingMs = Math.max(0, (room.currentTurn.endsAt ?? Date.now()) - Date.now());
      room.currentTurn.endsAt = null;
      room.currentTurn.paused = true;
      if (room.turnTimers.turnTimeout) {
        clearTimeout(room.turnTimers.turnTimeout);
        room.turnTimers.turnTimeout = null;
      }
    } else {
      room.currentTurn.paused = false;
      room.currentTurn.endsAt = Date.now() + room.currentTurn.remainingMs;
      this.scheduleTurnExpiration(room, callbacks);
    }
    callbacks.onStateChange?.(room);
  }

  openGuesserSelection(room, callbacks = {}) {
    if (room.phase !== 'turn_playing' || !room.currentTurn || !room.currentSecretWord) return;
    if (
      room.settings.participationMode !== 'individual' ||
      room.currentTurn.mechanic !== 'act'
    ) {
      return;
    }

    // Pause timer while selecting who guessed so players don't lose turn seconds
    if (!room.currentTurn.paused && room.currentTurn.endsAt) {
      room.currentTurn.remainingMs = Math.max(0, room.currentTurn.endsAt - Date.now());
      room.currentTurn.endsAt = null;
      room.currentTurn.paused = true;
      if (room.turnTimers.turnTimeout) {
        clearTimeout(room.turnTimers.turnTimeout);
        room.turnTimers.turnTimeout = null;
      }
    }
    room.currentTurn.awaitingGuesserSelection = true;
    room.currentTurn.pendingWordForGuesser = room.currentSecretWord.word;
    callbacks.onStateChange?.(room);
  }

  cancelGuesserSelection(room, callbacks = {}) {
    if (room.phase !== 'turn_playing' || !room.currentTurn) return;
    if (!room.currentTurn.awaitingGuesserSelection) return;
    room.currentTurn.awaitingGuesserSelection = false;
    room.currentTurn.pendingWordForGuesser = null;
    room.currentTurn.paused = false;
    room.currentTurn.endsAt = Date.now() + room.currentTurn.remainingMs;
    this.scheduleTurnExpiration(room, callbacks);
    callbacks.onStateChange?.(room);
  }

  markCorrect(room, guesserId = null, callbacks = {}) {
    if (room.phase !== 'turn_playing' || !room.currentTurn || !room.currentSecretWord) return;

    const turn = room.currentTurn;
    const actor = room.players.find((p) => p.id === turn.activePlayerId);
    const wordObj = room.currentSecretWord;
    const elapsedMs = Math.max(200, Date.now() - (room.wordStartedAt || Date.now()));

    let pointsAwarded = 1;
    let guesserName = null;
    let validGuesserId = null;

    if (room.settings.participationMode === 'teams') {
      const team = room.teams.find((t) => t.id === turn.activeTeamId);
      if (team) team.score += 1;
      if (actor) {
        if (turn.mechanic === 'forehead') actor.stats.foreheadCorrect += 1;
        else actor.stats.actedCorrect += 1;
      }
    } else if (turn.mechanic === 'forehead') {
      // Individual + En la frente: active player gets +1 per guessed word
      if (actor) {
        actor.score += 1;
        actor.stats.foreheadCorrect += 1;
      }
    } else {
      // Individual + Actúa: +2 guesser, +1 actor
      if (actor) {
        actor.score += 1;
        actor.stats.actedCorrect += 1;
      }
      const guesser = guesserId
        ? room.players.find((p) => p.id === guesserId && p.id !== turn.activePlayerId)
        : null;
      if (guesser) {
        guesser.score += 2;
        guesser.stats.guessedCorrect += 1;
        guesserName = guesser.name;
        validGuesserId = guesser.id;
        pointsAwarded = 3; // +2 guesser & +1 actor combined summary
      }
    }

    if (actor && (actor.stats.fastestWordMs === null || elapsedMs < actor.stats.fastestWordMs)) {
      actor.stats.fastestWordMs = elapsedMs;
    }

    turn.wordsPlayed.push({
      word: wordObj.word,
      categoryName: wordObj.categoryName,
      categoryEmoji: wordObj.categoryEmoji,
      outcome: 'correct',
      guesserId: validGuesserId,
      guesserName,
      pointsAwarded:
        room.settings.participationMode === 'individual' && turn.mechanic === 'act' && guesserName
          ? 2
          : 1,
      elapsedMs,
    });
    turn.turnPoints += 1;
    room.totalWordsGuessed += 1;

    // Resume timer if paused for guesser selection
    if (turn.awaitingGuesserSelection) {
      turn.awaitingGuesserSelection = false;
      turn.pendingWordForGuesser = null;
      turn.paused = false;
      turn.endsAt = Date.now() + turn.remainingMs;
      this.scheduleTurnExpiration(room, callbacks);
    }

    this.drawWordForTurn(room);
    callbacks.onFeedback?.(room, {
      type: 'correct',
      word: wordObj.word,
      guesserName,
      points: pointsAwarded,
    });
    callbacks.onStateChange?.(room);
  }

  markSkip(room, callbacks = {}) {
    if (room.phase !== 'turn_playing' || !room.currentTurn || !room.currentSecretWord) return;
    const turn = room.currentTurn;
    if (turn.awaitingGuesserSelection) return;
    if (turn.passesLeft !== null && turn.passesLeft <= 0) {
      return { error: 'Ya no te quedan pases en este turno.' };
    }

    const actor = room.players.find((p) => p.id === turn.activePlayerId);
    const wordObj = room.currentSecretWord;
    const elapsedMs = Math.max(200, Date.now() - (room.wordStartedAt || Date.now()));

    if (actor) actor.stats.skipped += 1;
    turn.passesUsed += 1;
    if (turn.passesLeft !== null) {
      turn.passesLeft = Math.max(0, turn.passesLeft - 1);
    }

    turn.wordsPlayed.push({
      word: wordObj.word,
      categoryName: wordObj.categoryName,
      categoryEmoji: wordObj.categoryEmoji,
      outcome: 'skip',
      guesserId: null,
      guesserName: null,
      pointsAwarded: 0,
      elapsedMs,
    });
    room.totalWordsSkipped += 1;

    this.drawWordForTurn(room);
    callbacks.onFeedback?.(room, { type: 'skip', word: wordObj.word });
    callbacks.onStateChange?.(room);
    return { ok: true };
  }

  skipWholeTurn(room, callbacks = {}) {
    if (!room.currentTurn) return;
    if (['roulette', 'turn_ready', 'countdown'].includes(room.phase)) {
      this.advanceRoundCounters(room);
      this.prepareNextTurn(room, callbacks);
      return;
    }
    if (room.phase === 'turn_playing') {
      this.finishTurn(room, callbacks);
    }
  }

  advanceRoundCounters(room) {
    const slots = room.currentTurn?.slotsPerRound || 1;
    room.rotation.turnsInCurrentRound += 1;
    if (room.rotation.turnsInCurrentRound >= slots) {
      room.rotation.turnsInCurrentRound = 0;
      room.rotation.roundNumber += 1;
    }
  }

  finishTurn(room, callbacks = {}) {
    this.clearRoomTimers(room);
    if (!room.currentTurn) return;

    const turn = room.currentTurn;
    turn.endsAt = null;
    turn.paused = false;
    turn.remainingMs = 0;
    turn.awaitingGuesserSelection = false;
    turn.pendingWordForGuesser = null;

    // Record the last active unguessed word as skipped? Better: keep wordsPlayed strictly to resolved words,
    // or include the unfinished active word only as "Sin resolver" — user asked for "lista de palabras acertadas y saltadas".
    // Keeping it cleanly to acertadas y saltadas avoids unfairly counting the last half-second word as skipped!
    room.currentSecretWord = null;

    const actor = room.players.find((p) => p.id === turn.activePlayerId);
    if (actor) {
      actor.stats.turnsPlayed += 1;
      const correctInTurn = turn.wordsPlayed.filter((w) => w.outcome === 'correct').length;
      if (correctInTurn > actor.stats.bestTurnStreak) {
        actor.stats.bestTurnStreak = correctInTurn;
      }
    }

    this.advanceRoundCounters(room);
    room.phase = 'turn_summary';

    callbacks.onFeedback?.(room, { type: 'timeup' });
    callbacks.onStateChange?.(room);
  }

  computeAwards(room) {
    const active = room.players.filter((p) => p.role !== 'spectator');
    if (active.length === 0) return [];
    const awards = [];

    const bestActor = [...active].sort(
      (a, b) =>
        b.stats.actedCorrect + b.stats.foreheadCorrect - (a.stats.actedCorrect + a.stats.foreheadCorrect)
    )[0];
    if (bestActor && bestActor.stats.actedCorrect + bestActor.stats.foreheadCorrect > 0) {
      const total = bestActor.stats.actedCorrect + bestActor.stats.foreheadCorrect;
      awards.push({
        id: 'mime-master',
        title: 'Maestro del Escenario',
        emoji: '🎭',
        winnerName: bestActor.name,
        winnerAvatar: bestActor.avatar,
        detail: `${total} ${total === 1 ? 'palabra lograda' : 'palabras logradas'} en sus turnos`,
      });
    }

    const bestGuesser = [...active].sort((a, b) => b.stats.guessedCorrect - a.stats.guessedCorrect)[0];
    if (bestGuesser && bestGuesser.stats.guessedCorrect > 0) {
      awards.push({
        id: 'top-guesser',
        title: 'Mente Telepática',
        emoji: '🧠',
        winnerName: bestGuesser.name,
        winnerAvatar: bestGuesser.avatar,
        detail: `${bestGuesser.stats.guessedCorrect} ${bestGuesser.stats.guessedCorrect === 1 ? 'acierto' : 'aciertos'} adivinando`,
      });
    }

    const bestStreak = [...active].sort((a, b) => b.stats.bestTurnStreak - a.stats.bestTurnStreak)[0];
    if (bestStreak && bestStreak.stats.bestTurnStreak >= 2) {
      awards.push({
        id: 'best-streak',
        title: 'Racha Imparable',
        emoji: '🔥',
        winnerName: bestStreak.name,
        winnerAvatar: bestStreak.avatar,
        detail: `${bestStreak.stats.bestTurnStreak} aciertos en un solo turno`,
      });
    }

    const fastest = active
      .filter((p) => p.stats.fastestWordMs !== null)
      .sort((a, b) => a.stats.fastestWordMs - b.stats.fastestWordMs)[0];
    if (fastest) {
      awards.push({
        id: 'lightning',
        title: 'Velocidad Luz',
        emoji: '⚡',
        winnerName: fastest.name,
        winnerAvatar: fastest.avatar,
        detail: `Acertó una palabra en ${(fastest.stats.fastestWordMs / 1000).toFixed(1)} s`,
      });
    }

    const topSkipper = [...active].sort((a, b) => b.stats.skipped - a.stats.skipped)[0];
    if (topSkipper && topSkipper.stats.skipped > 0) {
      awards.push({
        id: 'skip-king',
        title: 'Rey del "Paso"',
        emoji: '⏭️',
        winnerName: topSkipper.name,
        winnerAvatar: topSkipper.avatar,
        detail: `${topSkipper.stats.skipped} ${topSkipper.stats.skipped === 1 ? 'palabra pasada' : 'palabras pasadas'}`,
      });
    }

    return awards;
  }

  endGame(room, callbacks = {}) {
    this.clearRoomTimers(room);
    room.phase = 'game_over';
    room.currentSecretWord = null;
    room.awards = this.computeAwards(room);
    callbacks.onFeedback?.(room, { type: 'game_over' });
    callbacks.onStateChange?.(room);
  }

  getPublicState(room, { forHost = false } = {}) {
    const canHostSeeWord =
      forHost &&
      room.phase === 'turn_playing' &&
      room.currentTurn?.mechanic === 'forehead' &&
      room.currentTurn?.foreheadDisplayOn === 'tablet';

    return {
      roomCode: room.roomCode,
      phase: room.phase,
      hostConnected: room.hostConnected,
      settings: { ...room.settings },
      teams: room.teams.map((t) => ({ ...t })),
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        teamId: p.teamId,
        score: p.score,
        connected: p.connected,
        role: p.role,
        stats: { ...p.stats },
      })),
      customWords: [...room.customWords],
      usedWordsCount: room.usedWords.size,
      totalPoolCount: this.getTotalPoolCount(room),
      currentTurn: room.currentTurn
        ? {
            turnNumber: room.currentTurn.turnNumber,
            roundNumber: room.currentTurn.roundNumber,
            activePlayerId: room.currentTurn.activePlayerId,
            activeTeamId: room.currentTurn.activeTeamId,
            mechanic: room.currentTurn.mechanic,
            foreheadRule: room.currentTurn.foreheadRule,
            foreheadDisplayOn: room.currentTurn.foreheadDisplayOn,
            categoryId: room.currentTurn.categoryId,
            categoryName: room.currentTurn.categoryName,
            categoryEmoji: room.currentTurn.categoryEmoji,
            endsAt: room.currentTurn.endsAt,
            paused: room.currentTurn.paused,
            remainingMs: room.currentTurn.remainingMs,
            countdownEndsAt: room.currentTurn.countdownEndsAt,
            rouletteEndsAt: room.currentTurn.rouletteEndsAt,
            passesUsed: room.currentTurn.passesUsed,
            passesLeft: room.currentTurn.passesLeft,
            wordsPlayed: room.currentTurn.wordsPlayed,
            turnPoints: room.currentTurn.turnPoints,
            awaitingGuesserSelection: room.currentTurn.awaitingGuesserSelection,
            pendingWordForGuesser: room.currentTurn.pendingWordForGuesser,
          }
        : null,
      hostForeheadWord: canHostSeeWord ? room.currentSecretWord : null,
      awards: room.awards,
      totalWordsGuessed: room.totalWordsGuessed,
      totalWordsSkipped: room.totalWordsSkipped,
      isGameOverPending: room.phase === 'turn_summary' && this.isGameOver(room),
      serverTime: Date.now(),
    };
  }

  getSecretWordForPlayer(room, playerId) {
    if (room.phase !== 'turn_playing' || !room.currentTurn || !room.currentSecretWord) {
      return null;
    }
    if (room.currentTurn.activePlayerId !== playerId) {
      return null;
    }
    if (
      room.currentTurn.mechanic === 'forehead' &&
      room.currentTurn.foreheadDisplayOn === 'tablet'
    ) {
      // Do NOT spoil the word on the guesser's phone when the tablet is displaying it to the group
      return null;
    }
    return room.currentSecretWord;
  }
}
