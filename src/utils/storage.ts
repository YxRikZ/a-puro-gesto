const PLAYER_SESSION_KEY = 'apurogesto_player_session_v1';
const HOST_SESSION_KEY = 'apurogesto_host_session_v1';
const USED_WORDS_KEY = 'apurogesto_used_words_v1';

export interface PlayerSession {
  playerId: string;
  roomCode: string;
  name: string;
  avatar: string;
}

export interface HostSession {
  roomCode: string;
  hostSecret: string;
}

export function savePlayerSession(session: PlayerSession) {
  try {
    localStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function loadPlayerSession(): PlayerSession | null {
  try {
    const raw = localStorage.getItem(PLAYER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.playerId && parsed?.roomCode && parsed?.name) {
      return parsed as PlayerSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPlayerSession() {
  try {
    localStorage.removeItem(PLAYER_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function saveHostSession(session: HostSession) {
  try {
    localStorage.setItem(HOST_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function loadHostSession(): HostSession | null {
  try {
    const raw = localStorage.getItem(HOST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.roomCode && parsed?.hostSecret) {
      return parsed as HostSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearHostSession() {
  try {
    localStorage.removeItem(HOST_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function loadPersistentUsedWords(): string[] {
  try {
    const raw = localStorage.getItem(USED_WORDS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function addPersistentUsedWords(words: string[]) {
  if (!words.length) return;
  try {
    const existing = new Set(loadPersistentUsedWords());
    for (const w of words) {
      const clean = w.trim().toLowerCase();
      if (clean) existing.add(clean);
    }
    localStorage.setItem(USED_WORDS_KEY, JSON.stringify(Array.from(existing)));
  } catch {
    // ignore
  }
}

export function clearPersistentUsedWords() {
  try {
    localStorage.removeItem(USED_WORDS_KEY);
  } catch {
    // ignore
  }
}
