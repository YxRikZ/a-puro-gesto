import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Tv, Smartphone, ArrowRight, Sparkles, HelpCircle, X } from 'lucide-react';
import { SoundToggle } from '../components/SoundToggle';
import { soundEngine } from '../utils/audio';

export function HomePage() {
  const navigate = useNavigate();
  const [quickCode, setQuickCode] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const handleQuickJoin = (e: FormEvent) => {
    e.preventDefault();
    soundEngine.unlock();
    const cleaned = quickCode.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (cleaned.length === 4) {
      navigate(`/join/${cleaned}`);
    } else {
      navigate('/join');
    }
  };

  return (
    <div className="fiesta-bg min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        {/* Top bar */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#E11D48] text-2xl shadow-[0_3px_0_#18181B]">
              🎭
            </span>
            <span className="font-display text-xl font-extrabold text-[#18181B]">
              ¡A Puro Gesto!
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-how-to-play"
              type="button"
              onClick={() => setShowHelp(true)}
              className="game-btn inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-bold text-[#18181B]"
            >
              <HelpCircle className="h-4 w-4 text-rose-600" />
              <span className="hidden sm:inline">¿Cómo se juega?</span>
            </button>
            <SoundToggle />
          </div>
        </header>

        {/* Hero */}
        <main className="mt-10 sm:mt-14">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="font-display text-4xl font-extrabold leading-[1.04] text-[#18181B] sm:text-6xl">
              Caras, gestos y mimos en vivo con tu tablet y celulares
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base font-medium text-zinc-700 sm:text-lg">
              Abre la pantalla principal en una tablet o TV, escanea el código QR desde cada
              celular y juega mímica clásica, <strong>En la frente</strong> o ruleta loca sin
              instalar nada.
            </p>
          </div>

          {/* Two primary device role cards */}
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Tablet / Host */}
            <div className="game-card flex flex-col justify-between bg-[#FFFDF9] p-6 sm:p-8">
              <div>
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#E11D48] text-white shadow-[0_3px_0_#18181B]">
                  <Tv className="h-7 w-7" />
                </div>
                <h2 className="font-display mt-5 text-3xl font-extrabold text-[#18181B]">
                  Pantalla Principal
                </h2>
                <p className="mt-2 text-sm font-medium leading-relaxed text-zinc-600 sm:text-base">
                  Ideal para <strong>tablet, laptop o TV en horizontal</strong>. Crea la sala con
                  código QR gigante, marcador en vivo, temporizador, ruleta y podio final.
                </p>
              </div>

              <button
                id="btn-go-host"
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  navigate('/host');
                }}
                className="game-btn mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#E11D48] px-6 py-4 font-display text-xl font-extrabold text-white"
              >
                Crear sala en Tablet / TV
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>

            {/* Phone / Player */}
            <div className="game-card flex flex-col justify-between bg-[#FFFDF9] p-6 sm:p-8">
              <div>
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#2563EB] text-white shadow-[0_3px_0_#18181B]">
                  <Smartphone className="h-7 w-7" />
                </div>
                <h2 className="font-display mt-5 text-3xl font-extrabold text-[#18181B]">
                  Control en Celular
                </h2>
                <p className="mt-2 text-sm font-medium leading-relaxed text-zinc-600 sm:text-base">
                  Escanea el QR de la tablet o escribe el <strong>código de 4 letras</strong> para
                  recibir tu palabra secreta o poner el celular en tu frente.
                </p>

                <form onSubmit={handleQuickJoin} className="mt-5 flex gap-2">
                  <input
                    id="input-quick-code"
                    type="text"
                    value={quickCode}
                    onChange={(e) =>
                      setQuickCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
                    }
                    placeholder="CÓDIGO (EJ. ABCD)"
                    maxLength={4}
                    className="w-full rounded-xl border-2 border-[#18181B] bg-amber-50/70 px-4 py-3 font-display text-lg font-extrabold tracking-widest uppercase outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    id="btn-quick-join"
                    type="submit"
                    className="game-btn shrink-0 rounded-xl bg-amber-300 px-5 py-3 font-display text-base font-extrabold text-[#18181B]"
                  >
                    Entrar
                  </button>
                </form>
              </div>

              <button
                id="btn-go-join"
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  navigate('/join');
                }}
                className="game-btn mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-4 font-display text-xl font-extrabold text-white"
              >
                Unirme desde celular
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Highlights strip */}
          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="game-card-sm flex items-center gap-3 p-4">
              <span className="text-3xl">🎭</span>
              <div>
                <p className="font-display font-extrabold text-[#18181B]">3 mecánicas en una</p>
                <p className="text-xs font-semibold text-zinc-600">
                  Mímica clásica, En la frente y Modo Ruleta.
                </p>
              </div>
            </div>
            <div className="game-card-sm flex items-center gap-3 p-4">
              <span className="text-3xl">📚</span>
              <div>
                <p className="font-display font-extrabold text-[#18181B]">+580 palabras en español</p>
                <p className="text-xs font-semibold text-zinc-600">
                  10 categorías curadas + palabras propias del grupo.
                </p>
              </div>
            </div>
            <div className="game-card-sm flex items-center gap-3 p-4">
              <span className="text-3xl">⚡</span>
              <div>
                <p className="font-display font-extrabold text-[#18181B]">Equipos o Todos contra todos</p>
                <p className="text-xs font-semibold text-zinc-600">
                  Con reconexión automática, giroscopio y sonidos en vivo.
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* How to play modal */}
      {showHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="game-card max-h-[85vh] w-full max-w-xl overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b-2 border-[#18181B]/10 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-rose-600" />
                <h3 className="font-display text-2xl font-extrabold text-[#18181B]">
                  ¿Cómo se juega?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="rounded-xl border-2 border-[#18181B] bg-white p-1.5"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-sm font-medium text-zinc-700">
              <li className="rounded-xl bg-amber-50 p-3">
                <strong className="text-[#18181B]">1. Abre la pantalla principal:</strong> Entra a{' '}
                <strong>Crear sala en Tablet / TV</strong> y colócala donde todos puedan verla.
              </li>
              <li className="rounded-xl bg-blue-50 p-3">
                <strong className="text-[#18181B]">2. Conecten sus celulares:</strong> Cada jugador
                escanea el código QR (o escribe las 4 letras), elige su nombre y avatar.
              </li>
              <li className="rounded-xl bg-rose-50 p-3">
                <strong className="text-[#18181B]">3. Actúa o pon el celular en la frente:</strong>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  <li>
                    <strong>Actúa la palabra:</strong> solo el celular del actor recibe la palabra
                    secreta. ¡Solo mímica, sin hablar!
                  </li>
                  <li>
                    <strong>En la frente:</strong> coloca tu celular horizontal en la frente e
                    inclina hacia abajo al acertar o hacia arriba para pasar (o usa los botones
                    gigantes laterales).
                  </li>
                  <li>
                    <strong>Modo Mixto:</strong> una ruleta sortea mecánica y categoría en cada
                    turno.
                  </li>
                </ul>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="game-btn mt-5 w-full rounded-xl bg-[#18181B] py-3 font-display text-base font-extrabold text-white"
            >
              ¡Entendido, a jugar!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
