import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Check,
  SkipForward,
  FastForward,
  Copy,
  ExternalLink,
  RefreshCw,
  Settings,
  Users,
  Sparkles,
  Wifi,
  WifiOff,
  Home,
  Lock,
  UserX,
} from 'lucide-react';
import { useSocket } from '../hooks/useSocket';
import { useWakeLock } from '../hooks/useWakeLock';
import { useSyncedTimer } from '../hooks/useSyncedTimer';
import type {
  CategoryInfo,
  FeedbackEvent,
  PublicRoomState,
  RoomSettings,
  ServerInfo,
} from '../types/game';
import {
  addPersistentUsedWords,
  clearHostSession,
  clearPersistentUsedWords,
  loadHostSession,
  loadPersistentUsedWords,
  saveHostSession,
} from '../utils/storage';
import { soundEngine } from '../utils/audio';
import { getForeheadRuleLabel, getMechanicLabel } from '../utils/labels';
import { SoundToggle } from '../components/SoundToggle';
import { TeamManager } from '../components/TeamManager';
import { SettingsPanel } from '../components/SettingsPanel';
import { CustomWordsModal } from '../components/CustomWordsModal';
import { RouletteOverlay } from '../components/RouletteOverlay';
import { ForeheadDisplay } from '../components/ForeheadDisplay';
import { GuesserPicker } from '../components/GuesserPicker';
import { TurnSummary } from '../components/TurnSummary';
import { PodiumView } from '../components/PodiumView';

export function HostPage() {
  const { socket, connected } = useSocket();
  const wakeLock = useWakeLock(true);

  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [selectedInterfaceIp, setSelectedInterfaceIp] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [lobbyTab, setLobbyTab] = useState<'teams' | 'settings'>('teams');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [flashBanner, setFlashBanner] = useState<{
    type: 'correct' | 'skip';
    label: string;
  } | null>(null);
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [showManagePlayers, setShowManagePlayers] = useState(false);

  const initializedRef = useRef(false);
  const persistedTurnRef = useRef<number | null>(null);

  // Fetch server-info (LAN IP) and categories metadata
  useEffect(() => {
    fetch('/api/server-info')
      .then((r) => r.json())
      .then((data: ServerInfo) => {
        setServerInfo(data);
        setSelectedInterfaceIp(data.localIp);
      })
      .catch(() => {});

    fetch('/api/categories')
      .then((r) => r.json())
      .then((data: { categories: CategoryInfo[] }) => {
        setCategories(data.categories || []);
      })
      .catch(() => {});
  }, []);

  const createNewRoom = useCallback(() => {
    clearHostSession();
    const savedUsed = loadPersistentUsedWords();
    socket.emit(
      'host:create_room',
      { usedWords: savedUsed },
      (res: { ok: boolean; roomCode: string; hostSecret: string; state: PublicRoomState }) => {
        if (res?.ok) {
          saveHostSession({ roomCode: res.roomCode, hostSecret: res.hostSecret });
          setRoom(res.state);
          setErrorBanner(null);
        }
      }
    );
  }, [socket]);

  // Create or recover host room upon Socket connection
  useEffect(() => {
    if (!connected) return;

    const existing = loadHostSession();
    if (existing) {
      socket.emit(
        'host:rejoin_room',
        existing,
        (res: { ok: boolean; state?: PublicRoomState }) => {
          if (res?.ok && res.state) {
            setRoom(res.state);
            initializedRef.current = true;
          } else {
            createNewRoom();
            initializedRef.current = true;
          }
        }
      );
    } else if (!initializedRef.current) {
      createNewRoom();
      initializedRef.current = true;
    }
  }, [connected, socket, createNewRoom]);

  // Listen to room updates and feedback events
  useEffect(() => {
    const onState = (nextState: PublicRoomState) => {
      setRoom(nextState);
    };

    const onFeedback = (ev: FeedbackEvent) => {
      if (ev.type === 'countdown' && typeof ev.value === 'number') {
        setCountdownNum(ev.value);
        soundEngine.playCountdown(false);
      } else if (ev.type === 'turn_start') {
        soundEngine.playCountdown(true);
      } else if (ev.type === 'correct') {
        soundEngine.playCorrect();
        setFlashBanner({
          type: 'correct',
          label: ev.guesserName
            ? `¡ACIERTO! ${ev.guesserName} (+2)`
            : '¡ACIERTO! +1',
        });
        setTimeout(() => setFlashBanner(null), 900);
      } else if (ev.type === 'skip') {
        soundEngine.playSkip();
        setFlashBanner({ type: 'skip', label: 'PASO ⏭️' });
        setTimeout(() => setFlashBanner(null), 700);
      } else if (ev.type === 'timeup') {
        soundEngine.playTimeUp();
      } else if (ev.type === 'game_over') {
        soundEngine.playFanfare();
      }
    };

    socket.on('room:state', onState);
    socket.on('turn:feedback', onFeedback);
    return () => {
      socket.off('room:state', onState);
      socket.off('turn:feedback', onFeedback);
    };
  }, [socket]);

  // Persist played words to localStorage across consecutive matches when enabled
  useEffect(() => {
    if (
      room &&
      room.phase === 'turn_summary' &&
      room.settings.rememberUsedWords &&
      room.currentTurn &&
      persistedTurnRef.current !== room.currentTurn.turnNumber
    ) {
      persistedTurnRef.current = room.currentTurn.turnNumber;
      const played = room.currentTurn.wordsPlayed.map((w) => w.word);
      addPersistentUsedWords(played);
    }
  }, [room]);

  // Synced timer with tick sounds in last 10 seconds
  const { secondsLeft } = useSyncedTimer({
    endsAt: room?.currentTurn?.endsAt ?? null,
    paused: room?.currentTurn?.paused ?? false,
    remainingMs: room?.currentTurn?.remainingMs ?? 0,
    serverTime: room?.serverTime ?? Date.now(),
    active: room?.phase === 'turn_playing',
    onTickSecond: (sec) => {
      if (sec > 0 && sec <= 10) {
        soundEngine.playTick(sec <= 3);
      }
    },
  });

  // Compute LAN-aware QR join URL
  const joinUrl = useMemo(() => {
    if (!room) return '';
    const { protocol, hostname, port, origin } = window.location;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
    if (isLocalhost && selectedInterfaceIp) {
      const targetPort = port || String(serverInfo?.port || 8080);
      return `${protocol}//${selectedInterfaceIp}:${targetPort}/join/${room.roomCode}`;
    }
    return `${origin}/join/${room.roomCode}`;
  }, [room, selectedInterfaceIp, serverInfo]);

  const copyJoinUrl = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Host actions
  const updateSettings = (patch: Partial<RoomSettings>) => {
    if (!room) return;
    socket.emit('host:update_settings', { roomCode: room.roomCode, settings: patch });
  };

  const updateTeam = (teamId: string, data: { name?: string; color?: string }) => {
    if (!room) return;
    socket.emit('host:update_team', { roomCode: room.roomCode, teamId, ...data });
  };

  const assignTeam = (playerId: string, teamId: string) => {
    if (!room) return;
    socket.emit('host:assign_team', { roomCode: room.roomCode, playerId, teamId });
  };

  const balanceTeams = () => {
    if (!room) return;
    socket.emit('host:balance_teams', { roomCode: room.roomCode });
  };

  const kickPlayer = (playerId: string) => {
    if (!room) return;
    socket.emit('host:kick_player', { roomCode: room.roomCode, playerId });
  };

  const resetUsedWords = () => {
    if (!room) return;
    clearPersistentUsedWords();
    socket.emit('host:reset_used_words', { roomCode: room.roomCode });
  };

  const handleAddCustomWord = (word: string) => {
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      if (!room) return resolve({ ok: false, error: 'Sala no lista.' });
      socket.emit('room:add_custom_word', { roomCode: room.roomCode, word }, (res: { ok: boolean; error?: string }) => {
        resolve(res || { ok: false, error: 'Error al guardar.' });
      });
    });
  };

  const handleRemoveCustomWord = (word: string) => {
    if (!room) return;
    socket.emit('room:remove_custom_word', { roomCode: room.roomCode, word });
  };

  const handleStartGame = () => {
    if (!room) return;
    soundEngine.unlock();
    setErrorBanner(null);
    socket.emit('host:start_game', { roomCode: room.roomCode }, (res: { ok: boolean; error?: string }) => {
      if (res && !res.ok) {
        setErrorBanner(res.error || 'No se pudo iniciar la partida.');
      }
    });
  };

  const handleCorrectAction = () => {
    if (!room || !room.currentTurn) return;
    soundEngine.unlock();
    if (
      room.settings.participationMode === 'individual' &&
      room.currentTurn.mechanic === 'act'
    ) {
      socket.emit('turn:open_guesser_picker', { roomCode: room.roomCode });
    } else {
      socket.emit('turn:correct', { roomCode: room.roomCode });
    }
  };

  const handleSkipAction = () => {
    if (!room) return;
    soundEngine.unlock();
    socket.emit('turn:skip', { roomCode: room.roomCode });
  };

  if (!room) {
    return (
      <div className="fiesta-bg flex min-h-screen items-center justify-center p-6">
        <div className="game-card max-w-md p-8 text-center">
          <div className="text-5xl">🎭</div>
          <h1 className="font-display mt-3 text-2xl font-extrabold text-[#18181B]">
            Preparando tu sala...
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            {connected ? 'Generando código QR y banco de palabras...' : 'Conectando con el servidor en tiempo real...'}
          </p>
        </div>
      </div>
    );
  }

  const turn = room.currentTurn;
  const activePlayer = turn ? room.players.find((p) => p.id === turn.activePlayerId) : undefined;
  const activeTeam = turn?.activeTeamId
    ? room.teams.find((t) => t.id === turn.activeTeamId)
    : undefined;
  const activePlayerCount = room.players.filter((p) => p.role !== 'spectator').length;

  return (
    <div className="fiesta-bg min-h-screen px-4 py-4 sm:px-6 sm:py-5">
      <div className="mx-auto max-w-7xl space-y-4">
        {/* Top Persistent Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              title="Inicio"
              className="game-btn flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#18181B]"
            >
              <Home className="h-5 w-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl font-extrabold text-[#18181B] sm:text-2xl">
                  ¡A Puro Gesto!
                </h1>
                <span className="rounded-lg border-2 border-[#18181B] bg-amber-300 px-2.5 py-0.5 font-display text-sm font-extrabold tracking-widest text-[#18181B]">
                  {room.roomCode}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                    connected ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {connected ? 'En línea' : 'Reconectando'}
                </span>
              </div>
              {room.phase !== 'lobby' && turn && (
                <p className="text-xs font-bold text-zinc-600">
                  Ronda {turn.roundNumber}
                  {room.settings.durationMode === 'rounds'
                    ? ` de ${room.settings.targetRounds}`
                    : ` · Meta: ${room.settings.targetScore} pts`}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {room.phase !== 'lobby' && room.phase !== 'game_over' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowManagePlayers(true)}
                  className="game-btn inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-[#18181B]"
                >
                  <Users className="h-3.5 w-3.5" />
                  Jugadores ({room.players.length})
                </button>
                <button
                  type="button"
                  onClick={() => socket.emit('host:return_lobby', { roomCode: room.roomCode })}
                  className="game-btn rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-zinc-700"
                >
                  Volver al lobby
                </button>
              </>
            )}
            <SoundToggle wakeLockActive={wakeLock.isActive} />
          </div>
        </header>

        {errorBanner && (
          <div className="rounded-2xl border-2 border-[#18181B] bg-rose-100 px-4 py-3 text-sm font-extrabold text-rose-900">
            ⚠️ {errorBanner}
          </div>
        )}

        {/* ==================== PHASE: LOBBY ==================== */}
        {room.phase === 'lobby' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: QR + Room Code + Start */}
            <div className="space-y-4 lg:col-span-4">
              <div className="game-card flex flex-col items-center p-5 text-center">
                <span className="text-xs font-extrabold uppercase tracking-widest text-rose-600">
                  Escanea con tu celular
                </span>
                <div className="mt-1 font-display text-5xl font-extrabold tracking-[0.18em] text-[#18181B]">
                  {room.roomCode}
                </div>

                <div className="mt-4 rounded-2xl border-[3px] border-[#18181B] bg-white p-3.5 shadow-[0_4px_0_#18181B]">
                  <QRCodeSVG
                    value={joinUrl}
                    size={200}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#18181B"
                  />
                </div>

                <div className="mt-4 w-full rounded-xl border-2 border-[#18181B]/15 bg-amber-50/70 px-3 py-2 text-xs font-bold break-all text-zinc-700">
                  {joinUrl}
                </div>

                {serverInfo && serverInfo.interfaces.length > 1 && window.location.hostname === 'localhost' && (
                  <div className="mt-2 flex w-full items-center justify-center gap-2 text-xs">
                    <span className="font-bold text-zinc-500">Red Wi-Fi:</span>
                    <select
                      value={selectedInterfaceIp || ''}
                      onChange={(e) => setSelectedInterfaceIp(e.target.value)}
                      className="rounded-lg border border-zinc-300 bg-white px-2 py-1 font-bold text-[#18181B]"
                    >
                      {serverInfo.interfaces.map((iface) => (
                        <option key={iface.address} value={iface.address}>
                          {iface.address} ({iface.name})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mt-3 flex w-full gap-2">
                  <button
                    type="button"
                    onClick={copyJoinUrl}
                    className="game-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-extrabold text-[#18181B]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedUrl ? '¡Copiado!' : 'Copiar enlace'}
                  </button>
                  <a
                    href={`/join/${room.roomCode}`}
                    target="_blank"
                    rel="noreferrer"
                    className="game-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-50 py-2 text-xs font-extrabold text-blue-900"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir pestaña
                  </a>
                </div>

                <button
                  type="button"
                  onClick={createNewRoom}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-zinc-500 hover:text-[#18181B]"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generar nuevo código de sala
                </button>
              </div>

              {/* Start CTA */}
              <div className="game-card space-y-3 bg-emerald-50 p-4">
                <button
                  id="btn-start-game"
                  type="button"
                  onClick={handleStartGame}
                  disabled={activePlayerCount < 1}
                  className="game-btn flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#E11D48] py-4 font-display text-2xl font-extrabold text-white"
                >
                  <Play className="h-6 w-6 fill-current" />
                  ¡Empezar Partida!
                </button>
                <p className="text-center text-xs font-bold text-zinc-600">
                  {activePlayerCount === 0
                    ? 'Conecta al menos 1 celular (recomendado 2+ jugadores).'
                    : activePlayerCount === 1
                    ? '1 jugador listo (puedes probar ya o sumar más celulares).'
                    : `${activePlayerCount} jugadores listos para empezar.`}
                </p>

                <button
                  type="button"
                  onClick={() => setShowCustomModal(true)}
                  className="game-btn flex w-full items-center justify-center gap-2 rounded-xl bg-amber-300 py-2.5 text-sm font-extrabold text-[#18181B]"
                >
                  <Sparkles className="h-4 w-4" />
                  Palabras personalizadas ({room.customWords.length})
                </button>
              </div>
            </div>

            {/* RIGHT COLUMN: Teams & Settings */}
            <div className="game-card flex flex-col overflow-hidden lg:col-span-8">
              <div className="flex border-b-2 border-[#18181B] bg-amber-100/70 p-2">
                <button
                  id="tab-lobby-teams"
                  type="button"
                  onClick={() => setLobbyTab('teams')}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 font-display text-base font-extrabold transition ${
                    lobbyTab === 'teams'
                      ? 'border-2 border-[#18181B] bg-white text-[#18181B] shadow-[0_2px_0_#18181B]'
                      : 'text-zinc-600 hover:text-[#18181B]'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  Jugadores y Equipos ({activePlayerCount})
                </button>
                <button
                  id="tab-lobby-settings"
                  type="button"
                  onClick={() => setLobbyTab('settings')}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 font-display text-base font-extrabold transition ${
                    lobbyTab === 'settings'
                      ? 'border-2 border-[#18181B] bg-white text-[#18181B] shadow-[0_2px_0_#18181B]'
                      : 'text-zinc-600 hover:text-[#18181B]'
                  }`}
                >
                  <Settings className="h-4 w-4" />
                  Reglas y Categorías
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5">
                {lobbyTab === 'teams' ? (
                  <TeamManager
                    mode={room.settings.participationMode}
                    teams={room.teams}
                    players={room.players}
                    onUpdateTeam={updateTeam}
                    onAssignTeam={assignTeam}
                    onBalanceTeams={balanceTeams}
                    onKickPlayer={kickPlayer}
                  />
                ) : (
                  <SettingsPanel
                    settings={room.settings}
                    categories={categories}
                    customWordsCount={room.customWords.length}
                    usedWordsCount={room.usedWordsCount}
                    totalPoolCount={room.totalPoolCount}
                    onUpdate={updateSettings}
                    onOpenCustomWords={() => setShowCustomModal(true)}
                    onResetUsedWords={resetUsedWords}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== PHASE: ROULETTE ==================== */}
        {room.phase === 'roulette' && turn && (
          <RouletteOverlay
            turn={turn}
            player={activePlayer}
            team={activeTeam}
            categories={categories}
          />
        )}

        {/* ==================== PHASE: TURN READY ==================== */}
        {room.phase === 'turn_ready' && turn && (
          <div className="mx-auto max-w-4xl py-3">
            <div className="game-card p-6 text-center sm:p-10">
              <div className="inline-flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-full border-2 border-[#18181B] bg-amber-300 px-4 py-1 text-sm font-extrabold text-[#18181B]">
                  {getMechanicLabel(turn.mechanic).emoji} {getMechanicLabel(turn.mechanic).title}
                </span>
                <span className="rounded-full border-2 border-[#18181B] bg-white px-4 py-1 text-sm font-extrabold text-[#18181B]">
                  {turn.categoryEmoji} {turn.categoryName}
                </span>
                {turn.mechanic === 'forehead' && turn.foreheadRule && (
                  <span className="rounded-full border-2 border-[#18181B] bg-blue-600 px-4 py-1 text-sm font-extrabold text-white">
                    {getForeheadRuleLabel(turn.foreheadRule).badge}
                  </span>
                )}
              </div>

              <div className="mt-6 text-7xl">{activePlayer?.avatar || '🎭'}</div>
              <h2 className="font-display mt-3 text-4xl font-extrabold text-[#18181B] sm:text-6xl">
                ¡Prepárate, {activePlayer?.name || 'Jugador'}!
              </h2>

              {activeTeam && (
                <div className="mt-3">
                  <span
                    className="inline-block rounded-full border-2 border-[#18181B] px-5 py-1.5 font-display text-xl font-extrabold text-white"
                    style={{ backgroundColor: activeTeam.color }}
                  >
                    Equipo: {activeTeam.name}
                  </span>
                </div>
              )}

              <p className="mx-auto mt-5 max-w-2xl rounded-2xl border-2 border-[#18181B]/15 bg-amber-50 px-5 py-3.5 text-base font-bold text-zinc-800 sm:text-lg">
                {turn.mechanic === 'act'
                  ? '🤫 Mira tu celular para ver la palabra secreta. ¡Solo mímica y gestos, sin hablar ni hacer sonidos!'
                  : `${getForeheadRuleLabel(turn.foreheadRule).instruction} ${
                      turn.foreheadDisplayOn === 'tablet'
                        ? 'La palabra gigante aparecerá en esta tablet.'
                        : 'Coloca tu celular horizontal en tu frente hacia el grupo.'
                    }`}
              </p>

              {turn.mechanic === 'forehead' && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs font-extrabold uppercase text-zinc-500">
                    Mostrar palabra en:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      socket.emit('turn:set_forehead_display', {
                        roomCode: room.roomCode,
                        displayOn: 'phone',
                      })
                    }
                    className={`rounded-xl border-2 border-[#18181B] px-3.5 py-1.5 text-xs font-extrabold ${
                      turn.foreheadDisplayOn === 'phone'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-[#18181B]'
                    }`}
                  >
                    📱 Celular en la frente
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      socket.emit('turn:set_forehead_display', {
                        roomCode: room.roomCode,
                        displayOn: 'tablet',
                      })
                    }
                    className={`rounded-xl border-2 border-[#18181B] px-3.5 py-1.5 text-xs font-extrabold ${
                      turn.foreheadDisplayOn === 'tablet'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-[#18181B]'
                    }`}
                  >
                    📺 Gigante en la tablet
                  </button>
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  id="btn-host-turn-ready"
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    socket.emit('turn:ready', { roomCode: room.roomCode });
                  }}
                  className="game-btn inline-flex items-center gap-3 rounded-2xl bg-emerald-500 px-10 py-5 font-display text-2xl font-extrabold text-white sm:text-3xl"
                >
                  <Play className="h-7 w-7 fill-current" />
                  ¡Listo! Empezar ({room.settings.turnSeconds}s)
                </button>

                <button
                  type="button"
                  onClick={() => socket.emit('turn:skip_turn', { roomCode: room.roomCode })}
                  className="game-btn inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-4 text-sm font-extrabold text-zinc-700"
                >
                  <FastForward className="h-4 w-4" />
                  Saltar turno
                </button>
              </div>

              <p className="mt-3 text-xs font-bold text-zinc-500">
                {activePlayer?.name} también puede pulsar «¡Estoy listo!» desde su celular.
              </p>
            </div>
          </div>
        )}

        {/* ==================== PHASE: COUNTDOWN ==================== */}
        {room.phase === 'countdown' && turn && (
          <div className="flex min-h-[62vh] flex-col items-center justify-center text-center">
            <p className="font-display text-2xl font-extrabold text-zinc-700">
              {activePlayer?.avatar} ¡Turno de {activePlayer?.name}!
            </p>
            <motion.div
              key={countdownNum}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18 }}
              className="mt-6 flex h-52 w-52 items-center justify-center rounded-full border-[5px] border-[#18181B] bg-[#E11D48] font-display text-9xl font-extrabold text-white shadow-[0_10px_0_#18181B]"
            >
              {countdownNum}
            </motion.div>
            <p className="mt-6 text-lg font-bold text-zinc-700">
              {turn.mechanic === 'forehead'
                ? turn.foreheadDisplayOn === 'tablet'
                  ? '¡Giren la tablet hacia el grupo!'
                  : '¡Coloca el celular en tu frente!'
                : '¡Atentos a la mímica!'}
            </p>
          </div>
        )}

        {/* ==================== PHASE: TURN PLAYING ==================== */}
        {room.phase === 'turn_playing' && turn && (
          <>
            {turn.mechanic === 'forehead' && turn.foreheadDisplayOn === 'tablet' ? (
              <div className="space-y-3">
                <ForeheadDisplay
                  wordPayload={room.hostForeheadWord}
                  secondsLeft={secondsLeft}
                  paused={turn.paused}
                  rule={turn.foreheadRule}
                  passesLeft={turn.passesLeft}
                  turnPoints={turn.turnPoints}
                  flash={flashBanner?.type ?? null}
                  isTabletMode
                  onCorrect={handleCorrectAction}
                  onSkip={handleSkipAction}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-lg font-extrabold text-[#18181B]">
                    Adivinando: {activePlayer?.avatar} {activePlayer?.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => socket.emit('turn:toggle_pause', { roomCode: room.roomCode })}
                      className="game-btn inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-[#18181B]"
                    >
                      {turn.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      {turn.paused ? 'Reanudar' : 'Pausar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => socket.emit('turn:skip_turn', { roomCode: room.roomCode })}
                      className="game-btn inline-flex items-center gap-1.5 rounded-xl bg-amber-200 px-4 py-2 text-sm font-extrabold text-[#18181B]"
                    >
                      <FastForward className="h-4 w-4" />
                      Terminar turno
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Main Giant Stage */}
                <div className="game-card relative flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-8">
                  {/* Flash feedback banner */}
                  <AnimatePresence>
                    {flashBanner && (
                      <motion.div
                        initial={{ opacity: 0, y: -24 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -24 }}
                        className={`absolute inset-x-4 top-4 z-20 rounded-2xl border-2 border-[#18181B] py-3 text-center font-display text-2xl font-extrabold shadow-[0_4px_0_#18181B] ${
                          flashBanner.type === 'correct'
                            ? 'bg-emerald-400 text-[#18181B]'
                            : 'bg-amber-300 text-[#18181B]'
                        }`}
                      >
                        {flashBanner.label}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Top turn info */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-amber-100 text-3xl">
                        {activePlayer?.avatar || '🎭'}
                      </span>
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                          {turn.mechanic === 'act' ? 'Actuando ahora' : 'Adivinando en la frente'}
                        </p>
                        <h2 className="font-display text-2xl font-extrabold text-[#18181B] sm:text-3xl">
                          {activePlayer?.name}
                        </h2>
                      </div>
                      {activeTeam && (
                        <span
                          className="rounded-full border-2 border-[#18181B] px-3.5 py-1 text-sm font-extrabold text-white"
                          style={{ backgroundColor: activeTeam.color }}
                        >
                          {activeTeam.name}
                        </span>
                      )}
                    </div>

                    <span className="rounded-2xl border-2 border-[#18181B] bg-amber-200 px-4 py-2 font-display text-base font-extrabold text-[#18181B]">
                      {turn.categoryEmoji} {turn.categoryName}
                    </span>
                  </div>

                  {/* Giant Timer */}
                  <div className="my-6 flex flex-col items-center justify-center text-center">
                    <div
                      className={`font-display flex h-44 w-44 items-center justify-center rounded-full border-[5px] border-[#18181B] text-7xl font-extrabold shadow-[0_8px_0_#18181B] sm:h-56 sm:w-56 sm:text-8xl ${
                        turn.paused
                          ? 'bg-zinc-200 text-zinc-700'
                          : secondsLeft <= 10
                          ? 'animate-urgent bg-[#E11D48] text-white'
                          : 'bg-amber-300 text-[#18181B]'
                      }`}
                    >
                      {turn.paused ? '⏸' : secondsLeft}
                    </div>

                    {/* Rule & Privacy reminder (NEVER shows secret word!) */}
                    <div className="mt-5 inline-flex items-center gap-2 rounded-2xl border-2 border-[#18181B] bg-white px-5 py-2.5 text-sm font-extrabold text-[#18181B] sm:text-base">
                      {turn.mechanic === 'act' ? (
                        <>
                          <Lock className="h-4 w-4 text-rose-600" />
                          <span>Solo mímica — ¡sin hablar ni hacer sonidos!</span>
                        </>
                      ) : (
                        <>
                          <span>{getForeheadRuleLabel(turn.foreheadRule).badge}</span>
                          <span className="text-zinc-400">·</span>
                          <span className="text-zinc-700">Mira el celular en su frente</span>
                        </>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-4 text-sm font-extrabold text-zinc-600">
                      <span className="text-emerald-700">✓ Aciertos del turno: {turn.turnPoints}</span>
                      <span>·</span>
                      <span className="text-amber-700">
                        ⏭️ Pases restantes: {turn.passesLeft === null ? '∞' : turn.passesLeft}
                      </span>
                    </div>
                  </div>

                  {/* Auxiliary Host Controls */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <button
                      id="btn-host-correct"
                      type="button"
                      onClick={handleCorrectAction}
                      disabled={turn.paused && !turn.awaitingGuesserSelection}
                      className="game-btn col-span-2 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-4 font-display text-xl font-extrabold text-white sm:col-span-2"
                    >
                      <Check className="h-6 w-6 stroke-[3]" />
                      ¡Acierto!
                    </button>

                    <button
                      id="btn-host-skip"
                      type="button"
                      onClick={handleSkipAction}
                      disabled={turn.paused || (turn.passesLeft !== null && turn.passesLeft <= 0)}
                      className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-amber-300 py-4 font-display text-lg font-extrabold text-[#18181B]"
                    >
                      <SkipForward className="h-5 w-5" />
                      Pasar
                    </button>

                    <button
                      id="btn-host-pause"
                      type="button"
                      onClick={() => socket.emit('turn:toggle_pause', { roomCode: room.roomCode })}
                      className="game-btn flex items-center justify-center gap-1.5 rounded-2xl bg-white py-4 font-display text-lg font-extrabold text-[#18181B]"
                    >
                      {turn.paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
                      {turn.paused ? 'Seguir' : 'Pausa'}
                    </button>
                  </div>
                </div>

                {/* Live Scoreboard Sidebar */}
                <div className="game-card flex flex-col justify-between p-5 lg:col-span-4">
                  <div>
                    <h3 className="font-display mb-3 text-xl font-extrabold text-[#18181B]">
                      Marcador en vivo
                    </h3>

                    {room.settings.participationMode === 'teams' ? (
                      <div className="space-y-2.5">
                        {[...room.teams]
                          .sort((a, b) => b.score - a.score)
                          .map((team) => {
                            const isCurrent = team.id === turn.activeTeamId;
                            return (
                              <div
                                key={team.id}
                                className={`flex items-center justify-between rounded-2xl border-2 border-[#18181B] px-4 py-3 ${
                                  isCurrent ? 'bg-amber-100' : 'bg-white'
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className="h-4 w-4 shrink-0 rounded-full border-2 border-[#18181B]"
                                    style={{ backgroundColor: team.color }}
                                  />
                                  <span className="truncate font-extrabold text-[#18181B]">
                                    {team.name}
                                  </span>
                                </div>
                                <span className="font-display text-2xl font-extrabold text-[#18181B]">
                                  {team.score}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    ) : (
                      <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                        {[...room.players]
                          .filter((p) => p.role === 'player')
                          .sort((a, b) => b.score - a.score)
                          .map((p) => (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between rounded-xl border-2 border-[#18181B] px-3.5 py-2.5 ${
                                p.id === turn.activePlayerId ? 'bg-amber-100' : 'bg-white'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="text-xl">{p.avatar}</span>
                                <span className="truncate font-bold text-[#18181B]">{p.name}</span>
                              </div>
                              <span className="font-display text-xl font-extrabold text-[#18181B]">
                                {p.score}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 border-t-2 border-[#18181B]/10 pt-3">
                    <button
                      type="button"
                      onClick={() => socket.emit('turn:skip_turn', { roomCode: room.roomCode })}
                      className="game-btn flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 py-2.5 text-xs font-extrabold text-zinc-700"
                    >
                      <FastForward className="h-4 w-4" />
                      Saltar / Terminar este turno
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Individual Mode Guesser Picker */}
            <GuesserPicker
              open={turn.awaitingGuesserSelection}
              word={turn.pendingWordForGuesser}
              players={room.players}
              activePlayerId={turn.activePlayerId}
              onSelect={(guesserId) => {
                socket.emit('turn:correct', { roomCode: room.roomCode, guesserId });
              }}
              onCancel={() => {
                socket.emit('turn:cancel_guesser_picker', { roomCode: room.roomCode });
              }}
            />
          </>
        )}

        {/* ==================== PHASE: TURN SUMMARY ==================== */}
        {room.phase === 'turn_summary' && (
          <TurnSummary
            room={room}
            isHost
            onNextTurn={() => {
              soundEngine.unlock();
              socket.emit('turn:next', { roomCode: room.roomCode });
            }}
          />
        )}

        {/* ==================== PHASE: GAME OVER / PODIUM ==================== */}
        {room.phase === 'game_over' && (
          <PodiumView
            room={room}
            isHost
            onPlayAgain={() => {
              soundEngine.unlock();
              socket.emit('host:play_again', { roomCode: room.roomCode });
            }}
            onReturnLobby={() => {
              socket.emit('host:return_lobby', { roomCode: room.roomCode });
            }}
          />
        )}
      </div>

      {/* Custom Words Modal */}
      <CustomWordsModal
        open={showCustomModal}
        words={room.customWords}
        canDelete
        onClose={() => setShowCustomModal(false)}
        onAddWord={handleAddCustomWord}
        onRemoveWord={handleRemoveCustomWord}
      />

      {/* Mid-game Players / Kick Management Modal */}
      {showManagePlayers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="game-card max-h-[80vh] w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-amber-200 px-5 py-3.5">
              <h3 className="font-display text-lg font-extrabold text-[#18181B]">
                Jugadores en la sala ({room.players.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowManagePlayers(false)}
                className="rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 text-xs font-extrabold"
              >
                Cerrar
              </button>
            </div>
            <div className="max-h-[55vh] space-y-2 overflow-y-auto p-4">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border-2 border-[#18181B]/15 bg-white px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">{p.avatar}</span>
                    <div>
                      <p className="text-sm font-extrabold text-[#18181B]">{p.name}</p>
                      <p className="text-[11px] font-bold text-zinc-500">
                        {p.role === 'spectator'
                          ? 'Espectador'
                          : p.role === 'queued'
                          ? 'Entra en el siguiente turno'
                          : `${p.score} pts`}
                        {!p.connected ? ' · Desconectado' : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => kickPlayer(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Expulsar
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
