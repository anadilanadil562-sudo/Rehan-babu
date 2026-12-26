import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import type { UIStrings } from '../i18n/strings';
import { formatFileSize } from '../services/files';
import type { ChatMessage } from '../types';
import { BrandLogo } from './BrandLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  strings: UIStrings;
  isLastAssistant: boolean;
  isSpeaking: boolean;
  isStreaming: boolean;
  onRegenerate: () => void;
  onRetry: () => void;
  onSpeak: (text: string, id: string) => void;
  onStopSpeaking: () => void;
}

export function MessageItem({
  message,
  strings,
  isLastAssistant,
  isSpeaking,
  isStreaming,
  onRegenerate,
  onRetry,
  onSpeak,
  onStopSpeaking,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end animate-fade-up">
        <div className="max-w-[88%] sm:max-w-[76%]">
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-1.5 flex flex-wrap justify-end gap-1.5">
              {message.attachments.map((att, idx) => (
                <span
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs border"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {att.kind === 'image' ? (
                    <ImageIcon className="h-3.5 w-3.5 text-violet-400" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-blue-400" />
                  )}
                  <span className="max-w-[160px] truncate">{att.name}</span>
                  <span className="opacity-65">{formatFileSize(att.size)}</span>
                </span>
              ))}
            </div>
          )}
          <div
            className="rounded-2xl rounded-tr-sm px-4 py-3 text-[0.95rem] leading-relaxed text-white shadow-md whitespace-pre-wrap break-words"
            style={{ background: 'var(--bg-user-bubble)' }}
          >
            {message.content}
          </div>
        </div>
      </div>
    );
  }

  const isError = message.status === 'error';
  const showThinking = message.status === 'streaming' && !message.content;

  return (
    <div className="flex items-start gap-3 animate-fade-up">
      <BrandLogo size={32} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            REHAN AI
          </span>
          {message.model && (
            <span
              className="rounded-md px-1.5 py-0.5 font-mono text-[10px] border"
              style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
            >
              {message.model}
            </span>
          )}
          {message.status === 'stopped' && (
            <span className="text-amber-400 text-[11px]">• Stopped</span>
          )}
        </div>

        {showThinking ? (
          <div
            className="inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="flex items-center gap-1">
              <span className="typing-dot h-2 w-2 rounded-full bg-violet-400" />
              <span className="typing-dot h-2 w-2 rounded-full bg-indigo-400" />
              <span className="typing-dot h-2 w-2 rounded-full bg-blue-400" />
            </div>
            <span>{strings.thinking}</span>
          </div>
        ) : isError && !message.content ? (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-sm text-rose-300">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-400" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-rose-200">{message.errorMessage || 'Failed to generate response.'}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={isStreaming}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-100 transition cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {strings.retry}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="rounded-2xl rounded-tl-sm border px-4 py-3"
            style={{
              background: 'var(--bg-surface)',
              borderColor: isError ? 'rgba(244, 63, 94, 0.4)' : 'var(--border)',
            }}
          >
            <MarkdownRenderer content={message.content} />
            {message.status === 'streaming' && (
              <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-violet-400 align-middle" />
            )}
            {isError && message.errorMessage && (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{message.errorMessage}</span>
              </div>
            )}
          </div>
        )}

        {/* Grounding / Web Search Sources */}
        {message.grounding && message.grounding.sources.length > 0 && (
          <div className="mt-2.5">
            <div
              className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Globe className="h-3 w-3 text-blue-400" />
              {strings.sources}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {message.grounding.sources.map((src, i) => (
                <a
                  key={`${src.uri}-${i}`}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition hover:border-blue-400/60"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="max-w-[180px] truncate">{src.title}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Message action buttons */}
        {message.content && message.status !== 'streaming' && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? strings.copied : strings.copy}
            </button>

            <button
              type="button"
              onClick={() => (isSpeaking ? onStopSpeaking() : onSpeak(message.content, message.id))}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition hover:bg-white/10 cursor-pointer"
              style={{ color: isSpeaking ? '#a78bfa' : 'var(--text-muted)' }}
            >
              {isSpeaking ? <Square className="h-3 w-3 fill-current" /> : <Volume2 className="h-3.5 w-3.5" />}
              {isSpeaking ? strings.stopSpeaking : strings.speak}
            </button>

            {isLastAssistant && (
              <button
                type="button"
                onClick={isError ? onRetry : onRegenerate}
                disabled={isStreaming}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition hover:bg-white/10 cursor-pointer disabled:opacity-50"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isError ? strings.retry : strings.regenerate}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
