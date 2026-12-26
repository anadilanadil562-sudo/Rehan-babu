import {
  FileText,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CHAT_MODES, MAX_MESSAGE_CHARS } from '../config/appConfig';
import type { UIStrings } from '../i18n/strings';
import { formatFileSize, processSelectedFiles } from '../services/files';
import {
  isSpeechRecognitionSupported,
  startSpeechRecognition,
  type RecognitionHandle,
} from '../services/speech';
import type { ChatMode, LanguageCode, PendingAttachment } from '../types';

interface ChatComposerProps {
  value: string;
  onChange: (val: string) => void;
  attachments: PendingAttachment[];
  onAddAttachments: (items: PendingAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  useSearch: boolean;
  onToggleSearch: () => void;
  searchAvailable: boolean;
  language: LanguageCode;
  voiceLang: string;
  strings: UIStrings;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
  onOpenImageGen: () => void;
  onToast: (msg: string, type?: 'error' | 'info') => void;
}

export function ChatComposer({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  mode,
  onModeChange,
  useSearch,
  onToggleSearch,
  searchAvailable,
  language,
  voiceLang,
  strings,
  isStreaming,
  onSend,
  onStop,
  onOpenImageGen,
  onToast,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<RecognitionHandle | null>(null);
  const [listening, setListening] = useState(false);

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const { added, errors } = await processSelectedFiles(fileList, attachments.length);
    if (added.length > 0) onAddAttachments(added);
    for (const err of errors) onToast(err, 'error');
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      onToast('Voice input is not supported in this browser. Try Chrome on Android.', 'error');
      return;
    }

    const baseText = value ? `${value.trim()} ` : '';
    const handle = startSpeechRecognition({
      lang: voiceLang || (language === 'en' ? 'en-IN' : 'hi-IN'),
      onTranscript: (transcript, isFinal) => {
        onChange(`${baseText}${transcript}`.slice(0, MAX_MESSAGE_CHARS));
        if (isFinal) {
          textareaRef.current?.focus();
        }
      },
      onError: (msg) => {
        onToast(msg, 'error');
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
      },
    });
    if (handle) {
      recognitionRef.current = handle;
      setListening(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-3 sm:px-4 safe-bottom pt-2">
      {/* Mode selector strip */}
      <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {CHAT_MODES.map((m) => {
          const active = mode === m.id;
          const label =
            language === 'hi' ? m.labelHi : language === 'hinglish' ? m.labelHinglish : m.label;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer border ${
                active ? 'accent-gradient text-white border-transparent shadow-sm' : ''
              }`}
              style={
                active
                  ? undefined
                  : {
                      background: 'var(--bg-surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              {label}
            </button>
          );
        })}

        {searchAvailable && (
          <button
            type="button"
            onClick={onToggleSearch}
            className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer border ${
              useSearch ? 'border-blue-400/70 bg-blue-500/20 text-blue-300' : ''
            }`}
            style={
              useSearch
                ? undefined
                : {
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Globe className="h-3.5 w-3.5" />
            {strings.webSearch}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenImageGen}
          className="shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer border hover:border-violet-400/60"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <ImagePlus className="h-3.5 w-3.5 text-violet-400" />
          {strings.imageGen}
        </button>
      </div>

      {/* Main Composer Card */}
      <div
        className="rounded-3xl border p-2.5 sm:p-3 transition-shadow focus-within:shadow-xl"
        style={{
          background: 'var(--bg-input)',
          borderColor: listening ? 'rgba(244, 63, 94, 0.6)' : 'var(--border)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Attachment previews */}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  background: 'var(--bg-surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-8 w-8 rounded-lg object-cover"
                  />
                ) : (
                  <FileText className="h-5 w-5 text-blue-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="max-w-[140px] truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                    {att.name}
                  </div>
                  <div className="text-[10px] opacity-70">{formatFileSize(att.size)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label="Remove attachment"
                  className="ml-1 rounded-full p-0.5 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, MAX_MESSAGE_CHARS))}
          onKeyDown={handleKeyDown}
          placeholder={listening ? strings.listening : strings.composerPlaceholder}
          className="w-full resize-none bg-transparent px-2 py-1 text-[0.95rem] leading-relaxed outline-none placeholder:opacity-60"
          style={{ color: 'var(--text-primary)' }}
          aria-label="Message input"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1">
            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.toml,.sh,.log,.java,.kt,.c,.cpp,.go,.rs"
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={imageInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={strings.attachFile}
              aria-label={strings.attachFile}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-violet-500/15 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Paperclip className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              title={strings.attachImage}
              aria-label={strings.attachImage}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-violet-500/15 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ImageIcon className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={toggleVoice}
              title={listening ? strings.stop : strings.voiceInput}
              aria-label={listening ? strings.stop : strings.voiceInput}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                listening
                  ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                  : 'hover:bg-violet-500/15'
              }`}
              style={listening ? undefined : { color: 'var(--text-secondary)' }}
            >
              {listening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
            </button>

            {value.length > MAX_MESSAGE_CHARS * 0.85 && (
              <span className="ml-1 text-[11px] font-mono text-amber-400">
                {value.length}/{MAX_MESSAGE_CHARS}
              </span>
            )}
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-rose-500 px-4 text-sm font-semibold text-white shadow-md transition hover:bg-rose-600 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              {strings.stop}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              aria-label={strings.send}
              className="accent-gradient inline-flex h-10 items-center gap-1.5 rounded-2xl px-4 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{strings.send}</span>
            </button>
          )}
        </div>
      </div>

      <p
        className="mt-2 text-center text-[11px] leading-snug"
        style={{ color: 'var(--text-muted)' }}
      >
        {strings.disclaimer}
      </p>
    </div>
  );
}
