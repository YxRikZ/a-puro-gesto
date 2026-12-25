import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Check,
  SkipForward,
  Eye,
  EyeOff,
  Sparkles,
  LogOut,
  Compass,
  Play,
  Home,
  Wifi,
  WifiOff,
  Tv,
  Smartphone,
  Users,
} from 'lucide-react';
import { useSocket } from '../hooks/useSocket';
import { useWakeLock } from '../hooks/useWakeLock';
import { useSyncedTimer } from '../hooks/useSyncedTimer';
import type { FeedbackEvent, PublicRoomState, SecretWordPayload } from '../types/game';
import {
  clearPlayerSession,
  loadPlayerSession,
  savePlayerSession,
} from '../utils/storage';
import { soundEngine, vibrateDevice } from '../utils/audio';
import {
  AVATAR_OPTIONS,
  getDifficultyLabel,
  getForeheadRuleLabel,
  getMechanicLabel,
} from '../utils/labels';
import { SoundToggle } from '../components/SoundToggle';
import { CustomWordsModal } from '../components/CustomWordsModal';
import { ForeheadDisplay } from '../components/ForeheadDisplay';
import { GuesserPicker } from '../components/GuesserPicker';
import { TurnSummary } from '../components/TurnSummary';
import { PodiumView } from '../components/PodiumView';

interface DeviceOrientationEventIOS {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function JoinPage() {
  const { code: urlCode } = useParams<{ code?: string }>();
  const { socket, connected } = useSocket();

  const savedSession = loadPlayerSession();
  const [roomCodeInput, setRoomCodeInput] = useState(
    (urlCode || savedSession?.roomCode || '').toUpperCase().slice(0, 4)
  );
  const [nameInput, setNameInput] = useState(savedSession?.name || '');
  const [avatarInput, setAvatarInput] = useState(savedSession?.avatar || AVATAR_OPTIONS[0]);

  const [playerId, setPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [secretWord, setSecretWord] = useState<SecretWordPayload | null>(null);
  const [wordHidden, setWordHidden] = useState(false);

  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inProgressPrompt, setInProgressPrompt] = useState(false);
  const [kickedMsg, setKickedMsg] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [flash, setFlash] = useState<'correct' | 'skip' | null>(null);
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [iosMotionStatus, setIosMotionStatus] = useState<'needed' | 'granted' | 'denied' | 'auto'>(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return 'auto';
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventIOS;
    return typeof ctor.requestPermission === 'function' ? 'needed' : 'auto';
  });

  const attemptedRejoinRef = useRef(false);

  // Keep screen awake once joined to a room
  const wakeLock = useWakeLock(Boolean(room));

  // Auto-rejoin saved session upon connection / reconnection
  useEffect(() => {
    if (!connected) return;
    const session = loadPlayerSession();
    const targetUrlCode = urlCode?.toUpperCase();

    // If we already have an active session in memory, rejoin immediately on socket reconnect
    if (playerId && room) {
      socket.emit(
        'player:rejoin',
        { roomCode: room.roomCode, playerId },
        (res: {
          ok: boolean;
          state?: PublicRoomState;
          secretWord?: SecretWordPayload | null;
        }) => {
          if (res?.ok && res.state) {
            setRoom(res.state);
            setSecretWord(res.secretWord ?? null);
          }
        }
      );
      return;
    }

    // First mount auto-rejoin from localStorage (if no conflicting QR room code)
    if (
      !attemptedRejoinRef.current &&
      session &&
      (!targetUrlCode || targetUrlCode === session.roomCode)
    ) {
      attemptedRejoinRef.current = true;
      setJoining(true);
      socket.emit(
        'player:rejoin',
        { roomCode: session.roomCode, playerId: session.playerId },
        (res: {
          ok: boolean;
          playerId?: string;
          state?: PublicRoomState;
          secretWord?: SecretWordPayload | null;
        }) => {
          setJoining(false);
          if (res?.ok && res.state && res.playerId) {
            setPlayerId(res.playerId);
            setRoom(res.state);
            setSecretWord(res.secretWord ?? null);
          } else {
            // Session expired on server; clear stale session so user can join cleanly
            clearPlayerSession();
          }
        }
      );
    }
  }, [connected, socket, urlCode, playerId, room]);

  // Listen to socket events
  useEffect(() => {
    const onState = (next: PublicRoomState) => {
      setRoom(next);
    };
    const onSecret = (payload: SecretWordPayload | null) => {
      setSecretWord(payload);
    };
    const onKicked = (data: { reason?: string }) => {
      clearPlayerSession();
      setRoom(null);
      setPlayerId(null);
      setSecretWord(null);
      setKickedMsg(data?.reason || 'Fuiste retirado de la sala.');
    };
    const onFeedback = (ev: FeedbackEvent) => {
      if (ev.type === 'countdown' && typeof ev.value === 'number') {
        setCountdownNum(ev.value);
        vibrateDevice(40);
      } else if (ev.type === 'turn_start') {
        vibrateDevice([60, 40, 80]);
      } else if (ev.type === 'correct') {
        soundEngine.playCorrect();
        vibrateDevice(70);
        setFlash('correct');
        setTimeout(() => setFlash(null), 550);
      } else if (ev.type === 'skip') {
        soundEngine.playSkip();
        vibrateDevice([35, 35, 35]);
        setFlash('skip');
        setTimeout(() => setFlash(null), 480);
      } else if (ev.type === 'timeup') {
        soundEngine.playTimeUp();
        vibrateDevice([180, 80, 220]);
      }
    };

    socket.on('room:state', onState);
    socket.on('turn:secret_word', onSecret);
    socket.on('room:kicked', onKicked);
    socket.on('turn:feedback', onFeedback);

    return () => {
      socket.off('room:state', onState);
      socket.off('turn:secret_word', onSecret);
      socket.off('room:kicked', onKicked);
      socket.off('turn:feedback', onFeedback);
    };
  }, [socket]);

  const { secondsLeft } = useSyncedTimer({
    endsAt: room?.currentTurn?.endsAt ?? null,
    paused: room?.currentTurn?.paused ?? false,
    remainingMs: room?.currentTurn?.remainingMs ?? 0,
    serverTime: room?.serverTime ?? Date.now(),
    active: room?.phase === 'turn_playing',
  });

  const submitJoin = (joinMode: 'auto' | 'spectator' | 'next_round' = 'auto') => {
    soundEngine.unlock();
    const cleanCode = roomCodeInput.trim().toUpperCase();
    const cleanName = nameInput.trim();
    if (cleanCode.length !== 4) {
      setErrorMsg('El código de sala debe tener 4 letras.');
      return;
    }
    if (!cleanName) {
      setErrorMsg('Escribe tu nombre para entrar.');
      return;
    }

    setJoining(true);
    setErrorMsg(null);
    setKickedMsg(null);

    socket.emit(
      'player:join',
      {
        roomCode: cleanCode,
        name: cleanName,
        avatar: avatarInput,
        joinMode,
      },
      (res: {
        ok: boolean;
        playerId?: string;
        roomCode?: string;
        state?: PublicRoomState;
        error?: string;
        inProgress?: boolean;
      }) => {
        setJoining(false);
        if (res?.ok && res.playerId && res.state && res.roomCode) {
          savePlayerSession({
            playerId: res.playerId,
            roomCode: res.roomCode,
            name: cleanName,
            avatar: avatarInput,
          });
          setPlayerId(res.playerId);
          setRoom(res.state);
          setInProgressPrompt(false);
        } else if (res?.inProgress) {
          setInProgressPrompt(true);
        } else {
          setErrorMsg(res?.error || 'No se pudo entrar a la sala.');
        }
      }
    );
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitJoin('auto');
  };

  const handleLeaveRoom = () => {
    clearPlayerSession();
    setRoom(null);
    setPlayerId(null);
    setSecretWord(null);
    setInProgressPrompt(false);
  };

  const handleRequestIOSMotion = async () => {
    const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventIOS;
    if (typeof ctor?.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission();
        setIosMotionStatus(res === 'granted' ? 'granted' : 'denied');
      } catch {
        setIosMotionStatus('denied');
      }
    }
  };

  const handleAddCustomWord = (word: string) => {
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      if (!room) return resolve({ ok: false, error: 'Sin sala activa.' });
      socket.emit('room:add_custom_word', { roomCode: room.roomCode, word }, (res: { ok: boolean; error?: string }) => {
        resolve(res || { ok: false, error: 'No se pudo agregar.' });
      });
    });
  };

  const handleCorrect = () => {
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

  const handleSkip = () => {
    if (!room) return;
    soundEngine.unlock();
    socket.emit('turn:skip', { roomCode: room.roomCode });
  };

  // ==================== NOT IN A ROOM YET: JOIN FORM ====================
  if (!room || !playerId) {
    return (
      <div className="fiesta-bg min-h-screen px-4 py-6">
        <div className="mx-auto max-w-md space-y-5">
          <header className="flex items-center justify-between">
            <Link
              to="/"
              className="game-btn inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-extrabold text-[#18181B]"
            >
              <Home className="h-4 w-4" />
              Inicio
            </Link>
            <SoundToggle compact />
          </header>

          <div className="game-card p-6">
            <div className="text-center">
              <span className="text-5xl">{avatarInput}</span>
              <h1 className="font-display mt-2 text-3xl font-extrabold text-[#18181B]">
                Unirse a la partida
              </h1>
              <p className="mt-1 text-sm font-medium text-zinc-600">
                Ingresa el código que aparece en la tablet y elige tu avatar.
              </p>
            </div>

            {kickedMsg && (
              <div className="mt-4 rounded-xl border-2 border-rose-500 bg-rose-50 p-3 text-center text-xs font-extrabold text-rose-800">
                {kickedMsg}
              </div>
            )}

            {errorMsg && (
              <div className="mt-4 rounded-xl border-2 border-rose-500 bg-rose-50 p-3 text-center text-xs font-extrabold text-rose-800">
                ⚠️ {errorMsg}
              </div>
            )}

            {inProgressPrompt ? (
              <div className="mt-5 space-y-3 rounded-2xl border-2 border-[#18181B] bg-amber-50 p-4 text-center">
                <h2 className="font-display text-xl font-extrabold text-[#18181B]">
                  ¡Esta partida ya empezó!
                </h2>
                <p className="text-xs font-semibold text-zinc-700">
                  ¿Cómo prefieres entrar a la sala <strong>{roomCodeInput}</strong>?
                </p>
                <button
                  type="button"
                  onClick={() => submitJoin('next_round')}
                  disabled={joining}
                  className="game-btn w-full rounded-xl bg-emerald-500 py-3 font-display text-base font-extrabold text-white"
                >
                  🙋 Entrar como jugador en el siguiente turno
                </button>
                <button
                  type="button"
                  onClick={() => submitJoin('spectator')}
                  disabled={joining}
                  className="game-btn w-full rounded-xl bg-white py-3 font-display text-base font-extrabold text-[#18181B]"
                >
                  👀 Entrar solo como espectador
                </button>
                <button
                  type="button"
                  onClick={() => setInProgressPrompt(false)}
                  className="text-xs font-bold text-zinc-500 underline"
                >
                  Cambiar código de sala
                </button>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="input-room-code"
                    className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600"
                  >
                    Código de sala (4 letras)
                  </label>
                  <input
                    id="input-room-code"
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) =>
                      setRoomCodeInput(
                        e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
                      )
                    }
                    placeholder="ABCD"
                    maxLength={4}
                    required
                    className="mt-1 w-full rounded-2xl border-2 border-[#18181B] bg-amber-50/70 px-4 py-3 text-center font-display text-3xl font-extrabold tracking-[0.25em] uppercase outline-none focus:bg-white focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="input-player-name"
                    className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600"
                  >
                    Tu nombre o apodo
                  </label>
                  <input
                    id="input-player-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Ej. Ana, Beto, Sofi..."
                    maxLength={20}
                    required
                    className="mt-1 w-full rounded-2xl border-2 border-[#18181B] bg-white px-4 py-3 text-base font-bold outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600">
                    Elige tu avatar
                  </label>
                  <div className="mt-1.5 grid grid-cols-6 gap-2">
                    {AVATAR_OPTIONS.map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        onClick={() => setAvatarInput(emo)}
                        className={`flex h-11 items-center justify-center rounded-xl border-2 text-2xl transition ${
                          avatarInput === emo
                            ? 'scale-105 border-[#18181B] bg-amber-300 shadow-[0_2px_0_#18181B]'
                            : 'border-zinc-200 bg-white hover:border-zinc-400'
                        }`}
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  id="btn-join-submit"
                  type="submit"
                  disabled={!connected || joining}
                  className="game-btn w-full rounded-2xl bg-[#E11D48] py-4 font-display text-xl font-extrabold text-white"
                >
                  {joining ? 'Entrando...' : connected ? '¡Entrar a la sala!' : 'Conectando...'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== IN ROOM ====================
  const me = room.players.find((p) => p.id === playerId);
  const myTeam = me?.teamId ? room.teams.find((t) => t.id === me.teamId) : null;
  const turn = room.currentTurn;
  const isMyTurn = Boolean(turn && turn.activePlayerId === playerId);
  const activePlayer = turn ? room.players.find((p) => p.id === turn.activePlayerId) : null;

  // FULL-SCREEN FOREHEAD VIEW FOR ACTIVE PLAYER WHEN DISPLAYING ON PHONE
  if (
    room.phase === 'turn_playing' &&
    turn &&
    isMyTurn &&
    turn.mechanic === 'forehead' &&
    turn.foreheadDisplayOn === 'phone'
  ) {
    return (
      <ForeheadDisplay
        wordPayload={secretWord}
        secondsLeft={secondsLeft}
        paused={turn.paused}
        rule={turn.foreheadRule}
        passesLeft={turn.passesLeft}
        turnPoints={turn.turnPoints}
        flash={flash}
        onCorrect={handleCorrect}
        onSkip={handleSkip}
      />
    );
  }

  return (
    <div className="fiesta-bg min-h-screen px-4 py-4">
      <div className="mx-auto max-w-lg space-y-4 pb-8">
        {/* Compact Player Topbar */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-white text-2xl shadow-[0_2px_0_#18181B]">
              {me?.avatar || '😎'}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate font-display text-base font-extrabold text-[#18181B]">
                  {me?.name}
                </p>
                <span className="rounded-md border border-[#18181B] bg-amber-300 px-1.5 py-0.5 font-display text-[11px] font-extrabold">
                  {room.roomCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-600">
                {connected ? (
                  <span className="inline-flex items-center gap-0.5 text-emerald-700">
                    <Wifi className="h-3 w-3" /> Conectado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-rose-600">
                    <WifiOff className="h-3 w-3" /> Reconectando...
                  </span>
                )}
                {wakeLock.isActive && <span>· ☀️ Pantalla activa</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <SoundToggle compact />
            <button
              type="button"
              onClick={handleLeaveRoom}
              title="Salir de la sala"
              className="game-btn rounded-full bg-white p-2 text-zinc-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Role banner for spectator or queued player */}
        {me?.role === 'spectator' && (
          <div className="rounded-xl border-2 border-[#18181B] bg-blue-100 px-3.5 py-2 text-center text-xs font-extrabold text-blue-900">
            👀 Estás conectado como espectador.
          </div>
        )}
        {me?.role === 'queued' && (
          <div className="rounded-xl border-2 border-[#18181B] bg-amber-100 px-3.5 py-2 text-center text-xs font-extrabold text-amber-900">
            ⏳ ¡Listo! Entrarás automáticamente en el siguiente turno.
          </div>
        )}

        {/* ==================== PHASE: LOBBY ==================== */}
        {room.phase === 'lobby' && (
          <div className="space-y-4">
            <div className="game-card p-5 text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-emerald-200 px-3 py-1 text-xs font-extrabold text-[#18181B]">
                ✓ ¡Ya estás dentro!
              </div>
              <h2 className="font-display mt-3 text-2xl font-extrabold text-[#18181B]">
                Esperando que inicie la partida...
              </h2>
              <p className="mt-1 text-sm font-medium text-zinc-600">
                Mira la pantalla principal para ver la configuración ({getMechanicLabel(room.settings.mechanic).emoji}{' '}
                {getMechanicLabel(room.settings.mechanic).short} · {room.settings.turnSeconds}s).
              </p>

              {/* Team display & optional team picker */}
              {room.settings.participationMode === 'teams' && (
                <div className="mt-5 space-y-2 text-left">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                    Tu equipo (toca para cambiar):
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {room.teams.map((t) => {
                      const selected = me?.teamId === t.id;
                      const count = room.players.filter(
                        (p) => p.teamId === t.id && p.role !== 'spectator'
                      ).length;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            socket.emit('player:switch_team', {
                              roomCode: room.roomCode,
                              teamId: t.id,
                            })
                          }
                          className={`game-btn flex items-center justify-between rounded-xl px-3.5 py-3 text-left ${
                            selected ? 'bg-amber-200' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="h-4 w-4 rounded-full border-2 border-[#18181B]"
                              style={{ backgroundColor: t.color }}
                            />
                            <span className="font-extrabold text-[#18181B]">{t.name}</span>
                          </div>
                          <span className="text-xs font-bold text-zinc-600">
                            {count} {selected ? '✓' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {room.settings.participationMode === 'individual' && (
                <div className="mt-4 rounded-xl border-2 border-[#18181B]/15 bg-amber-50 p-3 text-sm font-bold text-[#18181B]">
                  🏆 Modalidad: Todos contra todos
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowCustomModal(true)}
                className="game-btn mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 py-3.5 font-display text-base font-extrabold text-[#18181B]"
              >
                <Sparkles className="h-4 w-4" />
                Agregar palabras propias ({room.customWords.length})
              </button>
            </div>

            <div className="game-card-sm flex items-center justify-between px-4 py-3 text-sm font-bold text-zinc-700">
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4 text-rose-600" />
                Jugadores conectados
              </span>
              <span className="font-display text-lg font-extrabold text-[#18181B]">
                {room.players.length}
              </span>
            </div>
          </div>
        )}

        {/* ==================== PHASE: ROULETTE ==================== */}
        {room.phase === 'roulette' && turn && (
          <div className="game-card p-7 text-center">
            <div className="text-6xl">🎰</div>
            <h2 className="font-display mt-3 text-3xl font-extrabold text-[#18181B]">
              ¡Girando la ruleta!
            </h2>
            <p className="mt-2 text-sm font-bold text-zinc-600">
              {isMyTurn
                ? '¡Es tu turno! Mira la tablet para ver qué te toca.'
                : `Mira la tablet: sorteando el turno de ${activePlayer?.name}...`}
            </p>
          </div>
        )}

        {/* ==================== PHASE: TURN READY ==================== */}
        {room.phase === 'turn_ready' && turn && (
          <div className="game-card p-6 text-center">
            {isMyTurn ? (
              <>
                <span className="inline-block rounded-full border-2 border-[#18181B] bg-[#E11D48] px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                  ¡Es tu turno!
                </span>
                <div className="mt-4 text-6xl">{getMechanicLabel(turn.mechanic).emoji}</div>
                <h2 className="font-display mt-2 text-3xl font-extrabold text-[#18181B]">
                  {getMechanicLabel(turn.mechanic).title}
                </h2>
                <p className="mt-1 text-sm font-extrabold text-amber-700">
                  {turn.categoryEmoji} {turn.categoryName}
                </p>

                <p className="mt-4 rounded-2xl border-2 border-[#18181B]/15 bg-amber-50 p-3.5 text-sm font-bold text-zinc-800">
                  {turn.mechanic === 'act'
                    ? 'Recibirás la palabra secreta aquí en tu pantalla. ¡Solo mímica, sin hablar!'
                    : getForeheadRuleLabel(turn.foreheadRule).instruction}
                </p>

                {/* Forehead controls: iOS permission + phone/tablet toggle */}
                {turn.mechanic === 'forehead' && (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          socket.emit('turn:set_forehead_display', {
                            roomCode: room.roomCode,
                            displayOn: 'phone',
                          })
                        }
                        className={`game-btn flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold ${
                          turn.foreheadDisplayOn === 'phone'
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-[#18181B]'
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                        En mi frente
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          socket.emit('turn:set_forehead_display', {
                            roomCode: room.roomCode,
                            displayOn: 'tablet',
                          })
                        }
                        className={`game-btn flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold ${
                          turn.foreheadDisplayOn === 'tablet'
                            ? 'bg-blue-600 text-white'
                            : 'bg-white text-[#18181B]'
                        }`}
                      >
                        <Tv className="h-4 w-4" />
                        En la tablet
                      </button>
                    </div>

                    {turn.foreheadDisplayOn === 'phone' && iosMotionStatus === 'needed' && (
                      <button
                        type="button"
                        onClick={handleRequestIOSMotion}
                        className="game-btn flex w-full items-center justify-center gap-2 rounded-xl bg-amber-300 py-3 text-sm font-extrabold text-[#18181B]"
                      >
                        <Compass className="h-4 w-4" />
                        Activar sensor de inclinación (iOS)
                      </button>
                    )}
                    {iosMotionStatus === 'granted' && (
                      <p className="text-xs font-bold text-emerald-700">
                        ✓ Giroscopio activado: inclina abajo = Acierto, arriba = Paso.
                      </p>
                    )}
                    {iosMotionStatus === 'denied' && (
                      <p className="text-xs font-bold text-zinc-500">
                        Sensor no disponible: usa los botones táctiles gigantes laterales.
                      </p>
                    )}
                  </div>
                )}

                <button
                  id="btn-player-turn-ready"
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    socket.emit('turn:ready', { roomCode: room.roomCode });
                  }}
                  className="game-btn mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-5 font-display text-2xl font-extrabold text-white"
                >
                  <Play className="h-6 w-6 fill-current" />
                  ¡Estoy Listo!
                </button>
              </>
            ) : (
              <>
                <div className="text-5xl">{activePlayer?.avatar || '🎭'}</div>
                <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-zinc-500">
                  Siguiente turno
                </p>
                <h2 className="font-display mt-1 text-3xl font-extrabold text-[#18181B]">
                  Le toca a {activePlayer?.name}
                </h2>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <span className="rounded-full border-2 border-[#18181B] bg-amber-200 px-3 py-1 text-xs font-extrabold">
                    {getMechanicLabel(turn.mechanic).emoji} {getMechanicLabel(turn.mechanic).title}
                  </span>
                  <span className="rounded-full border-2 border-[#18181B] bg-white px-3 py-1 text-xs font-extrabold">
                    {turn.categoryEmoji} {turn.categoryName}
                  </span>
                </div>
                <p className="mt-4 text-sm font-semibold text-zinc-600">
                  Esperando a que {activePlayer?.name} pulse «¡Listo!» para arrancar el reloj...
                </p>
              </>
            )}
          </div>
        )}

        {/* ==================== PHASE: COUNTDOWN ==================== */}
        {room.phase === 'countdown' && turn && (
          <div className="game-card flex min-h-[55vh] flex-col items-center justify-center p-8 text-center">
            <p className="font-display text-xl font-extrabold text-zinc-700">
              {isMyTurn ? '¡Prepárate!' : `Turno de ${activePlayer?.name}`}
            </p>
            <div className="mt-5 flex h-40 w-40 items-center justify-center rounded-full border-4 border-[#18181B] bg-[#E11D48] font-display text-8xl font-extrabold text-white shadow-[0_6px_0_#18181B]">
              {countdownNum}
            </div>
          </div>
        )}

        {/* ==================== PHASE: TURN PLAYING ==================== */}
        {room.phase === 'turn_playing' && turn && (
          <>
            {isMyTurn ? (
              turn.mechanic === 'act' ? (
                /* ACTIVE ACTOR VIEW: SECRET WORD + PRIVACY COVER + BIG BUTTONS */
                <div className="space-y-4">
                  {/* Timer + Turn Stats */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`font-display rounded-2xl border-2 border-[#18181B] px-5 py-2 text-3xl font-extrabold shadow-[0_3px_0_#18181B] ${
                        turn.paused
                          ? 'bg-zinc-200 text-zinc-700'
                          : secondsLeft <= 10
                          ? 'animate-urgent bg-[#E11D48] text-white'
                          : 'bg-amber-300 text-[#18181B]'
                      }`}
                    >
                      {turn.paused ? 'PAUSA' : `${secondsLeft}s`}
                    </div>

                    <div className="flex items-center gap-2 text-sm font-extrabold">
                      <span className="rounded-xl border-2 border-[#18181B] bg-emerald-100 px-3 py-1.5 text-emerald-900">
                        ✓ {turn.turnPoints}
                      </span>
                      <span className="rounded-xl border-2 border-[#18181B] bg-amber-100 px-3 py-1.5 text-amber-900">
                        ⏭️ {turn.passesLeft === null ? '∞' : turn.passesLeft}
                      </span>
                    </div>
                  </div>

                  {/* Secret Word Card (Tap to hide/show) */}
                  <button
                    id="btn-secret-word-card"
                    type="button"
                    onClick={() => setWordHidden((v) => !v)}
                    className={`game-card relative flex min-h-[250px] w-full flex-col items-center justify-center p-6 text-center transition-colors ${
                      flash === 'correct'
                        ? 'bg-emerald-400'
                        : flash === 'skip'
                        ? 'bg-amber-300'
                        : wordHidden
                        ? 'bg-[#18181B] text-white'
                        : 'bg-[#FFFDF9] text-[#18181B]'
                    }`}
                  >
                    {secretWord && !wordHidden && (
                      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
                        <span className="rounded-full border border-[#18181B] bg-amber-200 px-3 py-0.5 text-xs font-extrabold text-[#18181B]">
                          {secretWord.categoryEmoji} {secretWord.categoryName}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-bold text-zinc-600">
                          {getDifficultyLabel(secretWord.difficulty)}
                        </span>
                      </div>
                    )}

                    {wordHidden ? (
                      <div className="space-y-2">
                        <Eye className="mx-auto h-10 w-10 text-amber-300" />
                        <p className="font-display text-2xl font-extrabold">Palabra oculta</p>
                        <p className="text-xs font-semibold text-zinc-300">
                          Toca aquí para volver a verla
                        </p>
                      </div>
                    ) : (
                      <div className="font-display break-words text-4xl font-extrabold leading-tight sm:text-5xl">
                        {secretWord?.word || 'Cargando...'}
                      </div>
                    )}

                    <span
                      className={`mt-5 inline-flex items-center gap-1.5 text-xs font-bold ${
                        wordHidden ? 'text-zinc-400' : 'text-zinc-400'
                      }`}
                    >
                      {wordHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {wordHidden ? 'Toca para mostrar' : 'Toca la tarjeta para ocultar'}
                    </span>
                  </button>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      id="btn-player-skip"
                      type="button"
                      onClick={handleSkip}
                      disabled={turn.paused || (turn.passesLeft !== null && turn.passesLeft <= 0)}
                      className="game-btn flex flex-col items-center justify-center gap-1 rounded-2xl bg-amber-300 py-5 font-display text-xl font-extrabold text-[#18181B]"
                    >
                      <SkipForward className="h-7 w-7" />
                      <span>Pasar</span>
                    </button>

                    <button
                      id="btn-player-correct"
                      type="button"
                      onClick={handleCorrect}
                      disabled={turn.paused && !turn.awaitingGuesserSelection}
                      className="game-btn flex flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-500 py-5 font-display text-xl font-extrabold text-white"
                    >
                      <Check className="h-7 w-7 stroke-[3]" />
                      <span>¡Acertó!</span>
                    </button>
                  </div>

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
                </div>
              ) : (
                /* ACTIVE PLAYER IN FOREHEAD-ON-TABLET MODE: SPOILER-FREE REMOTE CONTROLLER */
                <div className="space-y-4">
                  <div className="game-card bg-blue-600 p-6 text-center text-white">
                    <div
                      className={`font-display mx-auto inline-block rounded-2xl border-2 border-[#18181B] px-6 py-2 text-4xl font-extrabold ${
                        secondsLeft <= 10
                          ? 'animate-urgent bg-rose-500 text-white'
                          : 'bg-amber-300 text-[#18181B]'
                      }`}
                    >
                      {turn.paused ? 'PAUSA' : `${secondsLeft}s`}
                    </div>
                    <h2 className="font-display mt-4 text-2xl font-extrabold">
                      ¡Adivina la palabra de la tablet!
                    </h2>
                    <p className="mt-1 text-sm font-semibold text-blue-100">
                      (No mires la tablet — la palabra está oculta aquí para no hacer trampa)
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleSkip}
                      disabled={turn.paused || (turn.passesLeft !== null && turn.passesLeft <= 0)}
                      className="game-btn flex flex-col items-center justify-center gap-1 rounded-2xl bg-amber-300 py-8 font-display text-2xl font-extrabold text-[#18181B]"
                    >
                      <SkipForward className="h-8 w-8" />
                      Pasar
                    </button>
                    <button
                      type="button"
                      onClick={handleCorrect}
                      disabled={turn.paused}
                      className="game-btn flex flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-500 py-8 font-display text-2xl font-extrabold text-white"
                    >
                      <Check className="h-8 w-8 stroke-[3]" />
                      ¡Acerté!
                    </button>
                  </div>
                </div>
              )
            ) : (
              /* NON-ACTIVE PLAYER VIEW (NEVER RECEIVES SECRET WORD!) */
              <div className="space-y-4">
                <div className="game-card p-6 text-center">
                  <div
                    className={`font-display mx-auto inline-flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#18181B] text-4xl font-extrabold shadow-[0_4px_0_#18181B] ${
                      turn.paused
                        ? 'bg-zinc-200 text-zinc-700'
                        : secondsLeft <= 10
                        ? 'animate-urgent bg-[#E11D48] text-white'
                        : 'bg-amber-300 text-[#18181B]'
                    }`}
                  >
                    {turn.paused ? '⏸' : secondsLeft}
                  </div>

                  <div className="mt-4 text-4xl">{activePlayer?.avatar || '🎭'}</div>
                  <h2 className="font-display mt-1 text-2xl font-extrabold text-[#18181B]">
                    {turn.mechanic === 'act'
                      ? `${activePlayer?.name} está actuando`
                      : `${activePlayer?.name} está adivinando`}
                  </h2>

                  <p className="mt-2 inline-block rounded-full border-2 border-[#18181B] bg-amber-100 px-3.5 py-1 text-xs font-extrabold text-[#18181B]">
                    {turn.categoryEmoji} {turn.categoryName}
                  </p>

                  <p className="mt-4 rounded-xl bg-zinc-100 p-3 text-sm font-bold text-zinc-700">
                    {turn.mechanic === 'act'
                      ? '👀 ¡Mira a quien actúa y grita tu respuesta antes de que acabe el tiempo!'
                      : `🎯 Dale pistas siguiendo la regla: ${getForeheadRuleLabel(turn.foreheadRule).badge}`}
                  </p>

                  <p className="mt-3 text-sm font-extrabold text-emerald-700">
                    Aciertos en este turno: {turn.turnPoints}
                  </p>
                </div>

                {/* Mini scoreboard on phone */}
                <div className="game-card-sm p-4">
                  <h3 className="font-display mb-2 text-sm font-extrabold uppercase tracking-wider text-zinc-500">
                    Marcador
                  </h3>
                  {room.settings.participationMode === 'teams' ? (
                    <div className="grid grid-cols-2 gap-2">
                      {room.teams.map((t) => (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between rounded-xl border-2 px-3 py-2 text-sm font-extrabold ${
                            myTeam?.id === t.id
                              ? 'border-[#18181B] bg-amber-100'
                              : 'border-zinc-200 bg-white'
                          }`}
                        >
                          <span className="truncate">{t.name}</span>
                          <span>{t.score}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {[...room.players]
                        .filter((p) => p.role === 'player')
                        .sort((a, b) => b.score - a.score)
                        .slice(0, 6)
                        .map((p) => (
                          <div
                            key={p.id}
                            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm font-bold ${
                              p.id === playerId ? 'bg-amber-100' : 'bg-zinc-50'
                            }`}
                          >
                            <span>
                              {p.avatar} {p.name}
                            </span>
                            <span>{p.score} pts</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ==================== PHASE: TURN SUMMARY ==================== */}
        {room.phase === 'turn_summary' && <TurnSummary room={room} isHost={false} />}

        {/* ==================== PHASE: GAME OVER ==================== */}
        {room.phase === 'game_over' && <PodiumView room={room} isHost={false} />}
      </div>

      <CustomWordsModal
        open={showCustomModal}
        words={room.customWords}
        canDelete={false}
        onClose={() => setShowCustomModal(false)}
        onAddWord={handleAddCustomWord}
      />
    </div>
  );
}
