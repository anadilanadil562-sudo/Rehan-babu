import type { ChatMode } from '../types';

export const APP_NAME = (import.meta.env.VITE_APP_NAME as string | undefined) || 'REHAN AI';
export const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) || '1.0.0';
export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
).replace(/\/+$/, '');

export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_ATTACHMENTS = 4;
export const MAX_MESSAGE_CHARS = 16000;

export interface ModeMeta {
  id: ChatMode;
  label: string;
  labelHi: string;
  labelHinglish: string;
  samplePrompt: string;
}

export const CHAT_MODES: ModeMeta[] = [
  {
    id: 'chat',
    label: 'Chat',
    labelHi: 'चैट',
    labelHinglish: 'Chat',
    samplePrompt: 'Help me plan a productive study schedule for learning full-stack web dev.',
  },
  {
    id: 'code',
    label: 'Code',
    labelHi: 'कोड',
    labelHinglish: 'Code',
    samplePrompt: 'Write a clean TypeScript rate limiter middleware with comments.',
  },
  {
    id: 'explain',
    label: 'Explain',
    labelHi: 'समझाओ',
    labelHinglish: 'Samjhao',
    samplePrompt: 'Explain how Cloudflare Workers and D1 work together in simple terms.',
  },
  {
    id: 'math',
    label: 'Math',
    labelHi: 'गणित',
    labelHinglish: 'Math',
    samplePrompt: 'Solve step by step: If 3x + 7 = 28, find x and verify your answer.',
  },
  {
    id: 'translate',
    label: 'Translate',
    labelHi: 'अनुवाद',
    labelHinglish: 'Translate',
    samplePrompt: 'Translate this into natural Hindi and Hinglish: "Consistency beats intensity every single day."',
  },
  {
    id: 'summarize',
    label: 'Summarize',
    labelHi: 'सारांश',
    labelHinglish: 'Summarize',
    samplePrompt: 'Summarize the key takeaways of the document I attach.',
  },
  {
    id: 'writing',
    label: 'Writing',
    labelHi: 'लेखन',
    labelHinglish: 'Writing',
    samplePrompt: 'Write a crisp, professional email asking for a project deadline extension.',
  },
  {
    id: 'troubleshoot',
    label: 'Debug',
    labelHi: 'डिबग',
    labelHinglish: 'Debug',
    samplePrompt: 'My React PWA service worker is caching an old version. How do I debug and fix it?',
  },
];

export const VOICE_LANG_OPTIONS = [
  { code: 'hi-IN', label: 'Hindi / Hinglish (hi-IN)' },
  { code: 'en-IN', label: 'English - India (en-IN)' },
  { code: 'en-US', label: 'English - US (en-US)' },
  { code: 'en-GB', label: 'English - UK (en-GB)' },
];
