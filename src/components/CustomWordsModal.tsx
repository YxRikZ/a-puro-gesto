import { useState, type FormEvent } from 'react';
import { Plus, Trash2, X, Sparkles } from 'lucide-react';

interface CustomWordsModalProps {
  open: boolean;
  words: string[];
  canDelete: boolean;
  onClose: () => void;
  onAddWord: (word: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveWord?: (word: string) => void;
}

export function CustomWordsModal({
  open,
  words,
  canDelete,
  onClose,
  onAddWord,
  onRemoveWord,
}: CustomWordsModalProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    const res = await onAddWord(input.trim());
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'No se pudo agregar la palabra.');
    } else {
      setInput('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="game-card flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-amber-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#18181B]" />
            <h3 className="font-display text-xl font-extrabold text-[#18181B]">
              Palabras personalizadas ({words.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border-2 border-[#18181B] bg-white p-1.5 text-[#18181B]"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <p className="text-sm text-zinc-600">
            Agrega bromas internas, apodos, anécdotas o temas especiales de tu grupo. Todos los
            jugadores conectados pueden aportar palabras.
          </p>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={48}
              placeholder="Ej. El perro del vecino, bailar cumbia..."
              className="flex-1 rounded-xl border-2 border-[#18181B] bg-white px-3.5 py-2.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="submit"
              disabled={!input.trim() || submitting}
              className="game-btn inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-white"
            >
              <Plus className="h-4 w-4" />
              Agregar
            </button>
          </form>

          {error && (
            <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              {error}
            </p>
          )}

          {words.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-sm text-zinc-500">
              Todavía no hay palabras personalizadas en esta sala.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {words.map((w) => (
                <span
                  key={w}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#18181B] bg-amber-50 px-3 py-1.5 text-sm font-bold text-[#18181B]"
                >
                  <span>{w}</span>
                  {canDelete && onRemoveWord && (
                    <button
                      type="button"
                      onClick={() => onRemoveWord(w)}
                      aria-label={`Eliminar ${w}`}
                      className="rounded-md p-0.5 text-zinc-500 hover:bg-rose-100 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="border-t-2 border-[#18181B]/10 bg-zinc-50 px-5 py-3 text-right">
          <button
            type="button"
            onClick={onClose}
            className="game-btn rounded-xl bg-[#18181B] px-5 py-2 text-sm font-extrabold text-white"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
