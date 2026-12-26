interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export interface RecognitionHandle {
  stop: () => void;
  abort: () => void;
}

export function startSpeechRecognition(options: {
  lang: string;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): RecognitionHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError(
      'Voice input is not supported in this browser. Try Chrome on Android or desktop.'
    );
    return null;
  }

  const rec = new Ctor();
  rec.lang = options.lang || 'hi-IN';
  rec.interimResults = true;
  rec.continuous = false;

  rec.onresult = (event) => {
    let interim = '';
    let finalText = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const text = res[0]?.transcript ?? '';
      if (res.isFinal) finalText += text;
      else interim += text;
    }
    if (finalText) options.onTranscript(finalText.trim(), true);
    else if (interim) options.onTranscript(interim.trim(), false);
  };

  rec.onerror = (ev) => {
    if (ev.error === 'no-speech') return;
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
      options.onError('Microphone permission denied. Please allow mic access in browser settings.');
      return;
    }
    options.onError(`Voice recognition error: ${ev.error}`);
  };

  rec.onend = () => {
    options.onEnd();
  };

  try {
    rec.start();
  } catch (err) {
    options.onError(err instanceof Error ? err.message : 'Unable to start voice recognition.');
    return null;
  }

  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
    abort: () => {
      try {
        rec.abort();
      } catch {
        // ignore
      }
    },
  };
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakText(options: {
  text: string;
  lang: string;
  voiceName?: string | null;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  window.speechSynthesis.cancel();

  const cleaned = stripMarkdownForSpeech(options.text);
  if (!cleaned) return false;

  const utterance = new SpeechSynthesisUtterance(cleaned.slice(0, 4000));
  utterance.lang = options.lang || 'hi-IN';
  utterance.rate = 1.0;

  const voices = window.speechSynthesis.getVoices();
  if (options.voiceName) {
    const chosen = voices.find((v) => v.name === options.voiceName);
    if (chosen) utterance.voice = chosen;
  } else {
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === utterance.lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(utterance.lang.split('-')[0].toLowerCase()));
    if (preferred) utterance.voice = preferred;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onError?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}
