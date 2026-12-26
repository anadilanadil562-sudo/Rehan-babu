import {
  BookOpen,
  Calculator,
  Code2,
  FileText,
  Globe,
  Languages,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { APP_NAME } from '../config/appConfig';
import type { UIStrings } from '../i18n/strings';
import type { ChatMode, LanguageCode } from '../types';
import { BrandLogo } from './BrandLogo';

interface WelcomeScreenProps {
  strings: UIStrings;
  language: LanguageCode;
  onSelectSuggestion: (prompt: string, mode: ChatMode, useSearch?: boolean) => void;
}

const SUGGESTION_CARDS: Array<{
  mode: ChatMode;
  icon: typeof Code2;
  color: string;
  title: Record<LanguageCode, string>;
  subtitle: Record<LanguageCode, string>;
  prompt: string;
  useSearch?: boolean;
}> = [
  {
    mode: 'code',
    icon: Code2,
    color: 'text-violet-400 bg-violet-500/15',
    title: { en: 'Code Assistant', hi: 'कोड असिस्टेंट', hinglish: 'Code Assistant' },
    subtitle: {
      en: 'Build, refactor & explain code',
      hi: 'कोड लिखें, सुधारें और समझें',
      hinglish: 'Code likhein, debug & explain karein',
    },
    prompt: 'Write a clean TypeScript fetch wrapper with timeout, retries, and typed errors.',
  },
  {
    mode: 'file',
    icon: FileText,
    color: 'text-blue-400 bg-blue-500/15',
    title: { en: 'PDF & File Analysis', hi: 'PDF और फ़ाइल विश्लेषण', hinglish: 'PDF & File Analysis' },
    subtitle: {
      en: 'Attach docs or images below',
      hi: 'नीचे PDF या इमेज जोड़ें',
      hinglish: 'PDF, code ya image analyze karein',
    },
    prompt: 'Explain how I can summarize a multi-page PDF accurately and extract key action items.',
  },
  {
    mode: 'chat',
    icon: Globe,
    color: 'text-cyan-400 bg-cyan-500/15',
    title: { en: 'Web Search Grounding', hi: 'वेब सर्च', hinglish: 'Live Web Search' },
    subtitle: {
      en: 'Real-time answers with sources',
      hi: 'ताज़ा जानकारी और स्रोत',
      hinglish: 'Latest info with clickable sources',
    },
    prompt: 'What are the latest free-tier limits for Cloudflare Workers and D1?',
    useSearch: true,
  },
  {
    mode: 'math',
    icon: Calculator,
    color: 'text-emerald-400 bg-emerald-500/15',
    title: { en: 'Step-by-Step Math', hi: 'गणित हल', hinglish: 'Step-by-Step Math' },
    subtitle: {
      en: 'Algebra, calculus & logic',
      hi: 'आसान चरणों में समाधान',
      hinglish: 'Har step clear explanation ke saath',
    },
    prompt: 'Solve step-by-step: Find the roots of 2x² - 5x - 3 = 0 and verify them.',
  },
  {
    mode: 'translate',
    icon: Languages,
    color: 'text-amber-400 bg-amber-500/15',
    title: { en: 'Hindi / Hinglish / EN', hi: 'अनुवाद', hinglish: 'Translate & Rewrite' },
    subtitle: {
      en: 'Natural multilingual replies',
      hi: 'सटीक और स्वाभाविक अनुवाद',
      hinglish: 'English, Hindi & Hinglish',
    },
    prompt: 'Translate to natural Hinglish and Devanagari Hindi: "Great software is built one reliable iteration at a time."',
  },
  {
    mode: 'troubleshoot',
    icon: Wrench,
    color: 'text-rose-400 bg-rose-500/15',
    title: { en: 'Tech Troubleshooting', hi: 'तकनीकी मदद', hinglish: 'Tech Troubleshooting' },
    subtitle: {
      en: 'Fix bugs, APIs & deployment',
      hi: 'एरर और डिप्लॉय समस्याएं हल करें',
      hinglish: 'Errors & deployment bugs fix karein',
    },
    prompt: 'My Cloudflare Worker returns a CORS error when called from Cloudflare Pages. How do I fix it cleanly?',
  },
];

export function WelcomeScreen({ strings, language, onSelectSuggestion }: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center px-4 py-8 sm:py-14 text-center animate-fade-up">
      <div className="relative mb-5">
        <div className="absolute -inset-4 rounded-full bg-violet-500/20 blur-2xl" aria-hidden="true" />
        <BrandLogo size={68} className="relative shadow-2xl" />
      </div>

      <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight accent-text">
        {APP_NAME}
      </h1>
      <p
        className="mt-2.5 text-sm sm:text-lg font-medium max-w-xl"
        style={{ color: 'var(--text-secondary)' }}
      >
        {strings.tagline}
      </p>

      <div
        className="mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          color: 'var(--text-muted)',
        }}
      >
        <Sparkles className="h-3.5 w-3.5 text-violet-400" />
        <span>Google Gemini • Free Tier Ready • EN / हिंदी / Hinglish</span>
      </div>

      <div className="mt-8 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-left">
        {SUGGESTION_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title.en}
              type="button"
              onClick={() => onSelectSuggestion(card.prompt, card.mode, card.useSearch)}
              className="group flex flex-col gap-2 rounded-2xl border p-3.5 transition-all hover:-translate-y-0.5 cursor-pointer"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border)',
              }}
            >
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {card.title[language]}
                </div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {card.subtitle[language]}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div
        className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <span className="inline-flex items-center gap-1">
          <BookOpen className="h-3.5 w-3.5 text-indigo-400" />
          Multi-turn memory (with consent)
        </span>
        <span className="inline-flex items-center gap-1">
          <FileText className="h-3.5 w-3.5 text-blue-400" />
          PDF, Image & Code analysis
        </span>
      </div>
    </div>
  );
}
