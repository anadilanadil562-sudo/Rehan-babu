import { AlertCircle, Download, ImagePlus, Info, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError } from '../services/api';

interface ImageGenModalProps {
  open: boolean;
  onClose: () => void;
  enabled: boolean;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export function ImageGenModal({
  open,
  onClose,
  enabled,
  isAuthenticated,
  onRequireAuth,
}: ImageGenModalProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    model: string;
    mimeType: string;
    dataBase64: string;
    note: string | null;
  } | null>(null);

  if (!open) return null;

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!prompt.trim()) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await api.generateImage(prompt.trim());
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Image generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className="relative flex max-h-[88vh] w-full max-w-lg flex-col rounded-3xl border shadow-2xl animate-fade-up overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <ImagePlus className="h-5 w-5 text-violet-400" />
            <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              Image Generation (Optional)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 text-xs">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-200">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
            <div>
              <p className="font-semibold">Billing / Model Notice</p>
              <p className="mt-0.5 opacity-90">
                Gemini API image generation models (e.g. <code>gemini-nano-banana-2.1</code>) typically
                do <strong>not</strong> include a permanent free-tier API quota and require billing enabled on Google AI Studio.
                {!enabled && ' Currently IMAGE_MODEL is not configured on the backend.'}
              </p>
            </div>
          </div>

          <form onSubmit={generate} className="space-y-3">
            <textarea
              rows={3}
              maxLength={1500}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the image you want to create..."
              className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none resize-none"
              style={{
                background: 'var(--bg-input)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="accent-gradient flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Generate Image
            </button>
          </form>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-2.5">
              <img
                src={`data:${result.mimeType};base64,${result.dataBase64}`}
                alt={prompt}
                className="w-full rounded-2xl border"
                style={{ borderColor: 'var(--border)' }}
              />
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Model: {result.model}
                </span>
                <a
                  href={`data:${result.mimeType};base64,${result.dataBase64}`}
                  download={`rehan-ai-${Date.now()}.png`}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold hover:bg-white/10"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </div>
              {result.note && <p style={{ color: 'var(--text-secondary)' }}>{result.note}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
