import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, SkipForward, Compass, RefreshCw, Smartphone } from 'lucide-react';
import type { ActiveForeheadRule, SecretWordPayload } from '../types/game';
import { getForeheadRuleLabel } from '../utils/labels';
import { useTiltControls } from '../hooks/useTiltControls';

interface ForeheadDisplayProps {
  wordPayload: SecretWordPayload | null;
  secondsLeft: number;
  paused: boolean;
  rule: ActiveForeheadRule | null;
  passesLeft: number | null;
  turnPoints: number;
  flash: 'correct' | 'skip' | null;
  isTabletMode?: boolean;
  onCorrect: () => void;
  onSkip: () => void;
}

export function ForeheadDisplay({
  wordPayload,
  secondsLeft,
  paused,
  rule,
  passesLeft,
  turnPoints,
  flash,
  isTabletMode = false,
  onCorrect,
  onSkip,
}: ForeheadDisplayProps) {
  const [invertedTilt, setInvertedTilt] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const wordContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(720);

  const canSkip = passesLeft === null || passesLeft > 0;

  const tilt = useTiltControls({
    enabled: !isTabletMode && !paused && Boolean(wordPayload),
    inverted: invertedTilt,
    onTiltDown: () => {
      if (!paused) onCorrect();
    },
    onTiltUp: () => {
      if (!paused && canSkip) onSkip();
    },
  });

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth * 1.05);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  useEffect(() => {
    const el = wordContainerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    obs.observe(el);
    setContainerWidth(el.clientWidth || 720);
    return () => obs.disconnect();
  }, []);

  // Dynamically compute giant font size so the word fills almost the entire width without clipping
  const dynamicFontSize = useMemo(() => {
    const text = wordPayload?.word || '';
    if (!text) return 64;
    const words = text.split(/\s+/);
    const longestWordLen = Math.max(...words.map((w) => w.length), 1);
    const totalLen = text.length;

    // Fit longest word on a single line cleanly + keep total lines <= 2
    const maxByLongestWord = (containerWidth * 0.92) / (longestWordLen * 0.62);
    const maxByTotalLength =
      totalLen > 16
        ? (containerWidth * 1.65) / (totalLen * 0.58)
        : (containerWidth * 0.92) / (totalLen * 0.62);

    const maxCap = isTabletMode ? 148 : 112;
    const minCap = isTabletMode ? 44 : 32;
    return Math.round(Math.max(minCap, Math.min(maxCap, maxByLongestWord, maxByTotalLength)));
  }, [wordPayload?.word, containerWidth, isTabletMode]);

  const ruleInfo = getForeheadRuleLabel(rule);

  const bgClass =
    flash === 'correct'
      ? 'bg-emerald-500'
      : flash === 'skip'
      ? 'bg-amber-400'
      : 'bg-[#1D4ED8]';

  const textClass = flash === 'skip' ? 'text-[#18181B]' : 'text-white';

  return (
    <div
      className={`relative flex w-full flex-col justify-between overflow-hidden transition-colors duration-150 select-none ${bgClass} ${textClass} ${
        isTabletMode ? 'min-h-[68vh] rounded-3xl border-[3px] border-[#18181B] shadow-[0_6px_0_#18181B]' : 'fixed inset-0 z-40 h-[100dvh]'
      }`}
    >
      {/* Top status bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="rounded-full border-2 border-[#18181B] bg-[#FFFDF9] px-3 py-1 text-xs font-extrabold text-[#18181B] sm:text-sm">
            {ruleInfo.badge}
          </span>
          {wordPayload && (
            <span className="hidden rounded-full bg-black/25 px-3 py-1 text-xs font-bold text-white sm:inline-block sm:text-sm">
              {wordPayload.categoryEmoji} {wordPayload.categoryName}
            </span>
          )}
        </div>

        {/* Giant synced countdown pill */}
        <div
          className={`font-display rounded-2xl border-2 border-[#18181B] px-4 py-1 text-2xl font-extrabold sm:text-4xl ${
            secondsLeft <= 10
              ? 'animate-urgent bg-rose-500 text-white'
              : 'bg-amber-300 text-[#18181B]'
          }`}
        >
          {paused ? 'PAUSA' : `${secondsLeft}s`}
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-extrabold sm:text-sm">
            ✓ {turnPoints}
          </span>
          {!isTabletMode && tilt.needsExplicitPrompt && (
            <button
              type="button"
              onClick={tilt.requestPermission}
              className="game-btn inline-flex items-center gap-1 rounded-full bg-amber-300 px-3 py-1 text-xs font-extrabold text-[#18181B]"
            >
              <Compass className="h-3.5 w-3.5" />
              Activar giroscopio
            </button>
          )}
          {!isTabletMode && tilt.permission === 'granted' && (
            <button
              type="button"
              onClick={() => setInvertedTilt((v) => !v)}
              title="Invertir dirección de inclinación"
              className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-xs font-bold text-white hover:bg-black/40"
            >
              <RefreshCw className="h-3 w-3" />
              {tilt.sensorWorking ? 'Giroscopio OK' : 'Sensor listo'}
            </button>
          )}
        </div>
      </div>

      {/* Gentle landscape orientation hint on mobile portrait */}
      {!isTabletMode && isPortrait && (
        <div className="relative z-20 mx-auto -mt-1 flex items-center gap-2 rounded-full bg-black/30 px-3.5 py-1 text-xs font-bold text-white">
          <Smartphone className="h-3.5 w-3.5 rotate-90" />
          Gira tu celular en horizontal y ponlo en tu frente
        </div>
      )}

      {/* Main stage: Giant left/right backup buttons + auto-fit giant word */}
      <div className="relative z-10 flex flex-1 items-stretch">
        {/* LEFT giant tactile button: PASAR */}
        <button
          id="btn-forehead-skip"
          type="button"
          onClick={onSkip}
          disabled={paused || !canSkip}
          className="group flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 border-r-2 border-white/15 bg-amber-400/20 px-2 text-center transition active:bg-amber-400/50 disabled:opacity-30 sm:w-28 md:w-36"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-amber-300 text-[#18181B] shadow-[0_3px_0_#18181B] group-active:translate-y-0.5 sm:h-16 sm:w-16">
            <SkipForward className="h-6 w-6 sm:h-8 sm:w-8" />
          </span>
          <span className="font-display text-xs font-extrabold uppercase tracking-wide sm:text-base">
            Pasar
          </span>
          {passesLeft !== null && (
            <span className="rounded-full bg-black/25 px-2 py-0.5 text-[11px] font-bold">
              {passesLeft}
            </span>
          )}
        </button>

        {/* CENTER giant auto-fit word */}
        <div
          ref={wordContainerRef}
          className="flex flex-1 flex-col items-center justify-center px-3 py-4 text-center sm:px-8"
        >
          {flash === 'correct' ? (
            <div className="font-display text-5xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-7xl">
              ¡ACIERTO! ✓
            </div>
          ) : flash === 'skip' ? (
            <div className="font-display text-5xl font-extrabold tracking-tight text-[#18181B] sm:text-7xl">
              ¡PASO! ⏭️
            </div>
          ) : (
            <div
              className="font-display w-full break-words font-extrabold leading-[1.06] tracking-tight drop-shadow-[0_4px_0_rgba(0,0,0,0.28)]"
              style={{ fontSize: `${dynamicFontSize}px` }}
            >
              {wordPayload?.word || '...'}
            </div>
          )}
        </div>

        {/* RIGHT giant tactile button: ACIERTO */}
        <button
          id="btn-forehead-correct"
          type="button"
          onClick={onCorrect}
          disabled={paused}
          className="group flex w-20 shrink-0 flex-col items-center justify-center gap-1.5 border-l-2 border-white/15 bg-emerald-400/20 px-2 text-center transition active:bg-emerald-400/50 disabled:opacity-30 sm:w-28 md:w-36"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-emerald-400 text-[#18181B] shadow-[0_3px_0_#18181B] group-active:translate-y-0.5 sm:h-16 sm:w-16">
            <Check className="h-7 w-7 stroke-[3] sm:h-9 sm:w-9" />
          </span>
          <span className="font-display text-xs font-extrabold uppercase tracking-wide sm:text-base">
            ¡Acierto!
          </span>
        </button>
      </div>

      {/* Bottom subtle hint */}
      <div className="relative z-20 flex items-center justify-center gap-4 bg-black/20 px-4 py-2 text-center text-[11px] font-bold text-white/90 sm:text-xs">
        {isTabletMode ? (
          <span>Gira la tablet hacia el grupo · Usa los botones laterales para Acierto / Pasar</span>
        ) : (
          <span>
            Inclina abajo = ¡Acierto! · Inclina arriba = Pasar · O usa los botones laterales
          </span>
        )}
      </div>
    </div>
  );
}
