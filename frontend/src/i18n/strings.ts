import type { LanguageCode } from '../types';

export interface UIStrings {
  tagline: string;
  newChat: string;
  searchChats: string;
  noChats: string;
  composerPlaceholder: string;
  send: string;
  stop: string;
  attachFile: string;
  attachImage: string;
  voiceInput: string;
  listening: string;
  webSearch: string;
  imageGen: string;
  settings: string;
  memory: string;
  admin: string;
  installApp: string;
  signIn: string;
  signOut: string;
  copy: string;
  copied: string;
  regenerate: string;
  retry: string;
  speak: string;
  stopSpeaking: string;
  rename: string;
  delete: string;
  export: string;
  sources: string;
  thinking: string;
  updateAvailable: string;
  updateNow: string;
  dismiss: string;
  apiMissingBanner: string;
  maintenanceBanner: string;
  guestHint: string;
  disclaimer: string;
}

const EN: UIStrings = {
  tagline: 'Your AI. Your Assistant. Your Intelligence.',
  newChat: 'New Chat',
  searchChats: 'Search conversations...',
  noChats: 'No conversations yet',
  composerPlaceholder: 'Ask REHAN AI anything — text, code, math, Hindi, Hinglish, PDF or image...',
  send: 'Send',
  stop: 'Stop',
  attachFile: 'Attach File / PDF',
  attachImage: 'Attach Image',
  voiceInput: 'Voice Input',
  listening: 'Listening...',
  webSearch: 'Web Search',
  imageGen: 'Generate Image',
  settings: 'Settings',
  memory: 'Memory',
  admin: 'Admin Dashboard',
  installApp: 'Install Android App',
  signIn: 'Sign In',
  signOut: 'Sign Out',
  copy: 'Copy',
  copied: 'Copied',
  regenerate: 'Regenerate',
  retry: 'Retry',
  speak: 'Listen',
  stopSpeaking: 'Stop',
  rename: 'Rename',
  delete: 'Delete',
  export: 'Export',
  sources: 'Web Sources',
  thinking: 'REHAN AI is thinking...',
  updateAvailable: 'A new version of REHAN AI is ready. Your chats & settings will stay safe.',
  updateNow: 'Update & Reload',
  dismiss: 'Later',
  apiMissingBanner: 'Backend GEMINI_API_KEY is not set yet. Configure it on Cloudflare Workers to start chatting.',
  maintenanceBanner: 'Maintenance mode is active.',
  guestHint: 'Sign in to sync chats, memory & preferences securely across devices.',
  disclaimer: 'REHAN AI uses Google Gemini. Verify critical info. Never share passwords or API keys in chat.',
};

const HI: UIStrings = {
  tagline: 'आपका AI। आपका असिस्टेंट। आपकी इंटेलिजेंस।',
  newChat: 'नई चैट',
  searchChats: 'चैट खोजें...',
  noChats: 'अभी कोई चैट नहीं है',
  composerPlaceholder: 'REHAN AI से कुछ भी पूछें — टेक्स्ट, कोड, गणित, हिंदी, PDF या इमेज...',
  send: 'भेजें',
  stop: 'रोकें',
  attachFile: 'फ़ाइल / PDF जोड़ें',
  attachImage: 'इमेज जोड़ें',
  voiceInput: 'वॉइस इनपुट',
  listening: 'सुन रहा हूँ...',
  webSearch: 'वेब सर्च',
  imageGen: 'इमेज बनाएं',
  settings: 'सेटिंग्स',
  memory: 'मेमोरी',
  admin: 'एडमिन डैशबोर्ड',
  installApp: 'Android ऐप इंस्टॉल करें',
  signIn: 'साइन इन',
  signOut: 'साइन आउट',
  copy: 'कॉपी',
  copied: 'कॉपी हुआ',
  regenerate: 'दोबारा बनाएं',
  retry: 'फिर से कोशिश करें',
  speak: 'सुनें',
  stopSpeaking: 'रोकें',
  rename: 'नाम बदलें',
  delete: 'हटाएं',
  export: 'एक्सपोर्ट',
  sources: 'वेब स्रोत',
  thinking: 'REHAN AI सोच रहा है...',
  updateAvailable: 'REHAN AI का नया वर्ज़न उपलब्ध है। आपकी चैट सुरक्षित रहेगी।',
  updateNow: 'अपडेट करें',
  dismiss: 'बाद में',
  apiMissingBanner: 'सर्वर पर GEMINI_API_KEY सेट नहीं है। चैट शुरू करने के लिए Cloudflare Workers में सेट करें।',
  maintenanceBanner: 'मेंटेनेंस मोड चालू है।',
  guestHint: 'सभी डिवाइस पर चैट हिस्ट्री और मेमोरी सिंक करने के लिए साइन इन करें।',
  disclaimer: 'REHAN AI Google Gemini का उपयोग करता है। ज़रूरी जानकारी की पुष्टि अवश्य करें।',
};

const HINGLISH: UIStrings = {
  tagline: 'Your AI. Your Assistant. Your Intelligence.',
  newChat: 'New Chat',
  searchChats: 'Chats search karein...',
  noChats: 'Abhi koi chat nahi hai',
  composerPlaceholder: 'REHAN AI se kuch bhi poochhein — text, code, math, Hinglish, PDF ya image...',
  send: 'Send',
  stop: 'Stop',
  attachFile: 'File / PDF attach karein',
  attachImage: 'Image attach karein',
  voiceInput: 'Voice input',
  listening: 'Sun raha hoon...',
  webSearch: 'Web Search',
  imageGen: 'Image Generate',
  settings: 'Settings',
  memory: 'Memory',
  admin: 'Admin Dashboard',
  installApp: 'Install Android App',
  signIn: 'Sign In',
  signOut: 'Sign Out',
  copy: 'Copy',
  copied: 'Copied!',
  regenerate: 'Regenerate',
  retry: 'Retry',
  speak: 'Listen',
  stopSpeaking: 'Stop',
  rename: 'Rename',
  delete: 'Delete',
  export: 'Export',
  sources: 'Web Sources',
  thinking: 'REHAN AI soch raha hai...',
  updateAvailable: 'REHAN AI ka naya update available hai. Aapki chats aur settings safe rahengi.',
  updateNow: 'Update & Reload',
  dismiss: 'Later',
  apiMissingBanner: 'Server par GEMINI_API_KEY abhi set nahi hai. Live chat ke liye Cloudflare Workers secret set karein.',
  maintenanceBanner: 'Maintenance mode active hai.',
  guestHint: 'Cross-device chat history, memory aur settings sync ke liye Sign In karein.',
  disclaimer: 'REHAN AI Google Gemini par based hai. Important info verify karein aur passwords chat me na bhejein.',
};

const MAP: Record<LanguageCode, UIStrings> = {
  en: EN,
  hi: HI,
  hinglish: HINGLISH,
};

export function getStrings(lang: LanguageCode): UIStrings {
  return MAP[lang] ?? HINGLISH;
}
