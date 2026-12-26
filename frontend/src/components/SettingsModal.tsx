import { Monitor, Moon, Sun, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_VERSION, VOICE_LANG_OPTIONS } from '../config/appConfig';
import { getAvailableVoices, isSpeechSynthesisSupported } from '../services/speech';
import type { LanguageCode, ThemeCode, User } from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  theme: ThemeCode;
  language: LanguageCode;
  model: string;
  allowedModels: string[];
  voiceLang: string;
  voiceName: string | null;
  voiceAutoSpeak: boolean;
  serverVersion?: string;
  onChangeTheme: (t: ThemeCode) => void;
  onChangeLanguage: (l: LanguageCode) => void;
  onChangeModel: (m: string) => void;
  onChangeVoiceLang: (vl: string) => void;
  onChangeVoiceName: (vn: string | null) => void;
  onChangeVoiceAutoSpeak: (auto: boolean) => void;
  onToggleMemory: (enabled: boolean) => void;
}

export function SettingsModal({
  open,
  onClose,
  user,
  theme,
  language,
  model,
  allowedModels,
  voiceLang,
  voiceName,
  voiceAutoSpeak,
  serverVersion,
  onChangeTheme,
  onChangeLanguage,
  onChangeModel,
  onChangeVoiceLang,
  onChangeVoiceName,
  onChangeVoiceAutoSpeak,
  onToggleMemory,
}: SettingsModalProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!open || !isSpeechSynthesisSupported()) return;
    const load = () => setVoices(getAvailableVoices());
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', load);
    };
  }, [open]);

  if (!open) return null;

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
          <div>
            <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              Settings
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Theme, language, Gemini model & voice preferences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-sm">
          {/* Theme */}
          <section>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Appearance
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTheme(opt.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                      active ? 'accent-gradient text-white border-transparent' : ''
                    }`}
                    style={active ? undefined : { borderColor: 'var(--border)', background: 'var(--bg-surface-2)' }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Language */}
          <section>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Interface & AI Reply Language
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'hinglish', label: 'Hinglish' },
                { id: 'en', label: 'English' },
                { id: 'hi', label: 'हिंदी' },
              ] as const).map((opt) => {
                const active = language === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeLanguage(opt.id)}
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                      active ? 'accent-gradient text-white border-transparent' : ''
                    }`}
                    style={active ? undefined : { borderColor: 'var(--border)', background: 'var(--bg-surface-2)' }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Gemini Model */}
          <section>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Gemini Model
            </label>
            <select
              value={model}
              onChange={(e) => onChangeModel(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 text-xs font-mono outline-none"
              style={{
                background: 'var(--bg-surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              {allowedModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              API key is stored securely on Cloudflare Workers (never in browser localStorage).
            </p>
          </section>

          {/* Voice Settings */}
          <section className="space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <Volume2 className="h-3.5 w-3.5" />
              Voice Assistant (STT & TTS)
            </label>
            <div>
              <span className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                Recognition & Speech Language
              </span>
              <select
                value={voiceLang}
                onChange={(e) => onChangeVoiceLang(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  background: 'var(--bg-surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                {VOICE_LANG_OPTIONS.map((v) => (
                  <option key={v.code} value={v.code}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {voices.length > 0 && (
              <div>
                <span className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Preferred Spoken Voice
                </span>
                <select
                  value={voiceName ?? ''}
                  onChange={(e) => onChangeVoiceName(e.target.value || null)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    background: 'var(--bg-surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="">Auto (match language)</option>
                  {voices.map((v) => (
                    <option key={`${v.name}-${v.lang}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-center justify-between rounded-xl border px-3 py-2.5 cursor-pointer" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface-2)' }}>
              <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                Auto-speak AI replies
              </span>
              <input
                type="checkbox"
                checked={voiceAutoSpeak}
                onChange={(e) => onChangeVoiceAutoSpeak(e.target.checked)}
                className="h-4 w-4 accent-violet-500"
              />
            </label>
          </section>

          {/* Memory Consent */}
          {user && (
            <section>
              <label className="flex items-center justify-between rounded-xl border px-3 py-3 cursor-pointer" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface-2)' }}>
                <div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Conversation Memory Consent
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Allow REHAN AI to use your approved saved memories in replies.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={user.memoryEnabled}
                  onChange={(e) => onToggleMemory(e.target.checked)}
                  className="h-4 w-4 accent-violet-500 shrink-0 ml-3"
                />
              </label>
            </section>
          )}

          {/* Version Info */}
          <div
            className="rounded-xl border px-3.5 py-2.5 text-[11px] flex items-center justify-between"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <span>Frontend v{APP_VERSION}</span>
            <span>API v{serverVersion || APP_VERSION}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
