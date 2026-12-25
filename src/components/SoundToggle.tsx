import { useEffect, useState } from 'react';
import { Volume2, VolumeX, Sun } from 'lucide-react';
import { soundEngine } from '../utils/audio';

interface SoundToggleProps {
  wakeLockActive?: boolean;
  compact?: boolean;
}

export function SoundToggle({ wakeLockActive, compact = false }: SoundToggleProps) {
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  useEffect(() => {
    return soundEngine.subscribe(setMuted);
  }, []);

  const handleToggle = () => {
    soundEngine.unlock();
    const next = soundEngine.toggleMute();
    if (!next) {
      soundEngine.playTick(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {wakeLockActive && !compact && (
        <span
          title="La pantalla permanecerá encendida durante la partida"
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-amber-100 px-3 py-1 text-xs font-bold text-[#18181B]"
        >
          <Sun className="h-3.5 w-3.5 text-amber-600" />
          <span className="hidden sm:inline">Pantalla activa</span>
        </span>
      )}
      <button
        id="btn-sound-toggle"
        type="button"
        onClick={handleToggle}
        aria-label={muted ? 'Activar sonidos' : 'Silenciar sonidos'}
        className={`game-btn inline-flex items-center gap-2 rounded-full font-bold transition-colors ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'
        } ${muted ? 'bg-zinc-200 text-zinc-700' : 'bg-[#FFFDF9] text-[#18181B]'}`}
      >
        {muted ? <VolumeX className="h-4 w-4 text-rose-600" /> : <Volume2 className="h-4 w-4 text-emerald-600" />}
        {!compact && <span>{muted ? 'Silenciado' : 'Sonidos'}</span>}
      </button>
    </div>
  );
}
