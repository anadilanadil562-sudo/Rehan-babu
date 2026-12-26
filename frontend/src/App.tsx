import {
  AlertTriangle,
  Download,
  Menu,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { ChatComposer } from './components/ChatComposer';
import { ImageGenModal } from './components/ImageGenModal';
import { InstallGuideModal } from './components/InstallGuideModal';
import { MemoryModal } from './components/MemoryModal';
import { MessageItem } from './components/MessageItem';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { UpdateBanner } from './components/UpdateBanner';
import { WelcomeScreen } from './components/WelcomeScreen';
import { APP_NAME, APP_VERSION } from './config/appConfig';
import { getStrings } from './i18n/strings';
import { api, ApiError } from './services/api';
import { triggerBlobDownload } from './services/export';
import { speakText, stopSpeaking } from './services/speech';
import { consumeSSEStream } from './services/sse';
import { registerSafeServiceWorker } from './services/swUpdate';
import type {
  ChatMessage,
  ChatMode,
  Conversation,
  GroundingMetadata,
  LanguageCode,
  PendingAttachment,
  PublicAppConfig,
  ThemeCode,
  User,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_PUBLIC_CONFIG: PublicAppConfig = {
  appName: APP_NAME,
  version: APP_VERSION,
  defaultModel: 'gemini-3.8-flash',
  allowedModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
  imageGenerationEnabled: false,
  maintenanceMode: false,
  maintenanceMessage: '',
  registrationEnabled: true,
  searchGroundingEnabled: true,
  geminiConfigured: true, // Updated immediately by /api/config
};

const UI_THEME_KEY = 'rehan_ui_theme';
const UI_LANG_KEY = 'rehan_ui_language';
const GUEST_CHATS_KEY = 'rehan_ai_guest_chats_v1';

interface GuestChatEntry {
  conversation: Conversation;
  messages: ChatMessage[];
}

function readGuestChats(): GuestChatEntry[] {
  try {
    const raw = localStorage.getItem(GUEST_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GuestChatEntry[]) : [];
  } catch {
    return [];
  }
}

function writeGuestChats(entries: GuestChatEntry[]): void {
  try {
    // Cap stored guest history to 40 conversations to stay well within browser quota
    localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

function makeGuestTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Chat';
  return clean.length > 48 ? `${clean.slice(0, 45)}...` : clean;
}

function getInitialTheme(): ThemeCode {
  try {
    const saved = localStorage.getItem(UI_THEME_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

function getInitialLang(): LanguageCode {
  try {
    const saved = localStorage.getItem(UI_LANG_KEY);
    if (saved === 'en' || saved === 'hi' || saved === 'hinglish') return saved;
  } catch {
    // ignore
  }
  return 'hinglish';
}

export function App() {
  const [config, setConfig] = useState<PublicAppConfig>(DEFAULT_PUBLIC_CONFIG);
  const [backendOffline, setBackendOffline] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [theme, setTheme] = useState<ThemeCode>(getInitialTheme);
  const [language, setLanguage] = useState<LanguageCode>(getInitialLang);
  const [model, setModel] = useState('gemini-3.8-flash');
  const [mode, setMode] = useState<ChatMode>('chat');
  const [useSearch, setUseSearch] = useState(false);
  const [voiceLang, setVoiceLang] = useState('hi-IN');
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [voiceAutoSpeak, setVoiceAutoSpeak] = useState(false);

  // Conversations & active messages
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Composer & streaming state
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const streamAbortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Speech state
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // UI drawers & modals
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [imageGenOpen, setImageGenOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  // PWA install & update state
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [updateBanner, setUpdateBanner] = useState<{
    visible: boolean;
    newVersion?: string;
    apply: () => void;
  }>({ visible: false, apply: () => {} });

  // Toast feedback
  const [toast, setToast] = useState<{ msg: string; type: 'error' | 'info' } | null>(null);
  const showToast = useCallback((msg: string, type: 'error' | 'info' = 'info') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3600);
  }, []);

  const strings = useMemo(() => getStrings(language), [language]);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(UI_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_LANG_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  // Load config & auth session on startup
  const loadConfig = useCallback(async () => {
    try {
      const cfg = await api.getConfig();
      setConfig(cfg);
      setBackendOffline(false);
      setModel((curr) => (cfg.allowedModels.includes(curr) ? curr : cfg.defaultModel));
    } catch {
      setBackendOffline(true);
    }
  }, []);

  const loadGuestConversations = useCallback((q = '') => {
    const all = readGuestChats();
    const needle = q.trim().toLowerCase();
    const filtered = needle
      ? all.filter(
          (entry) =>
            entry.conversation.title.toLowerCase().includes(needle) ||
            entry.messages.some((m) => m.content.toLowerCase().includes(needle))
        )
      : all;
    setConversations(filtered.map((e) => e.conversation));
  }, []);

  const loadConversations = useCallback(async (q = '') => {
    try {
      const list = await api.listConversations(q);
      setConversations(list);
    } catch {
      // Handled when unauthenticated
    }
  }, []);

  const hydrateUser = useCallback((u: User) => {
    setUser(u);
    setTheme(u.theme);
    setLanguage(u.language);
    setModel(u.preferredModel);
    setVoiceLang(u.voiceLang || 'hi-IN');
    setVoiceName(u.voiceName);
    setVoiceAutoSpeak(u.voiceAutoSpeak);
  }, []);

  useEffect(() => {
    void loadConfig();
    api
      .getMe()
      .then((u) => {
        hydrateUser(u);
        void loadConversations();
      })
      .catch(() => {
        // Login-free guest mode: load local browser chat history
        loadGuestConversations();
      });
  }, [loadConfig, hydrateUser, loadConversations, loadGuestConversations]);

  // Search conversations debounce
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (user) {
        void loadConversations(searchQuery);
      } else {
        loadGuestConversations(searchQuery);
      }
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchQuery, user, loadConversations, loadGuestConversations]);

  // Auto-scroll to bottom on new messages/deltas
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages, isStreaming]);

  // Register safe Service Worker + install prompt detection
  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standalone));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    const cleanupSW = registerSafeServiceWorker((state) => {
      setUpdateBanner({
        visible: true,
        newVersion: state.newVersion,
        apply: state.applyUpdate,
      });
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      cleanupSW();
    };
  }, []);

  const handleNewChat = () => {
    streamAbortRef.current?.abort();
    stopSpeaking();
    setSpeakingMessageId(null);
    setActiveConversationId(null);
    setMessages([]);
    setInput('');
    setAttachments([]);
  };

  const handleSelectConversation = async (id: string) => {
    streamAbortRef.current?.abort();
    stopSpeaking();
    setSpeakingMessageId(null);
    if (!user) {
      const found = readGuestChats().find((e) => e.conversation.id === id);
      if (found) {
        setActiveConversationId(id);
        setMessages(found.messages);
        if (config.allowedModels.includes(found.conversation.model)) {
          setModel(found.conversation.model);
        }
      }
      return;
    }
    try {
      const data = await api.getConversation(id);
      setActiveConversationId(id);
      setMessages(data.messages);
      if (config.allowedModels.includes(data.conversation.model)) {
        setModel(data.conversation.model);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to open chat.', 'error');
    }
  };

  const handleRenameConversation = async (id: string, title: string) => {
    if (!user) {
      const next = readGuestChats().map((e) =>
        e.conversation.id === id
          ? { ...e, conversation: { ...e.conversation, title, updatedAt: new Date().toISOString() } }
          : e
      );
      writeGuestChats(next);
      loadGuestConversations(searchQuery);
      return;
    }
    try {
      const updated = await api.updateConversation(id, { title });
      setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Rename failed.', 'error');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    if (!user) {
      const next = readGuestChats().filter((e) => e.conversation.id !== id);
      writeGuestChats(next);
      loadGuestConversations(searchQuery);
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
      }
      showToast('Conversation deleted.', 'info');
      return;
    }
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
      }
      showToast('Conversation deleted.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleExportConversation = async (id: string, format: 'md' | 'json' | 'txt') => {
    if (!user) {
      const entry = readGuestChats().find((e) => e.conversation.id === id);
      if (!entry) return;
      const safe = entry.conversation.title.replace(/[^a-zA-Z0-9-_ ]+/g, '').trim().replace(/\s+/g, '-') || 'rehan-ai-chat';
      if (format === 'json') {
        const blob = new Blob([JSON.stringify(entry, null, 2)], { type: 'application/json' });
        triggerBlobDownload(blob, `${safe}.json`);
      } else if (format === 'txt') {
        const txt = entry.messages.map((m) => `[${m.role.toUpperCase()}]\n${m.content}`).join('\n\n');
        triggerBlobDownload(new Blob([txt], { type: 'text/plain' }), `${safe}.txt`);
      } else {
        const md = `# ${entry.conversation.title}\n\n` + entry.messages.map((m) => `### ${m.role === 'user' ? 'User' : 'REHAN AI'}\n\n${m.content}`).join('\n\n---\n\n');
        triggerBlobDownload(new Blob([md], { type: 'text/markdown' }), `${safe}.md`);
      }
      showToast(`Exported ${safe}.${format}`, 'info');
      return;
    }
    try {
      const { blob, filename } = await api.exportConversation(id, format);
      triggerBlobDownload(blob, filename);
      showToast(`Exported ${filename}`, 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Export failed.', 'error');
    }
  };

  const handleSpeak = useCallback(
    (text: string, id: string) => {
      const ok = speakText({
        text,
        lang: voiceLang,
        voiceName,
        onStart: () => setSpeakingMessageId(id),
        onEnd: () => setSpeakingMessageId(null),
        onError: () => setSpeakingMessageId(null),
      });
      if (!ok) {
        showToast('Text-to-speech is not supported on this device.', 'error');
      }
    },
    [voiceLang, voiceName, showToast]
  );

  const handleStopSpeaking = () => {
    stopSpeaking();
    setSpeakingMessageId(null);
  };

  const sendMessage = async (opts?: {
    overrideText?: string;
    overrideMode?: ChatMode;
    overrideSearch?: boolean;
    regenerate?: boolean;
  }) => {
    const isRegen = Boolean(opts?.regenerate);
    const isGuest = !user;
    const prevMessages = messages;
    const text = (opts?.overrideText ?? input).trim();
    const activeMode = opts?.overrideMode ?? mode;
    const activeSearch = opts?.overrideSearch ?? useSearch;
    const currentAttachments = isRegen ? [] : [...attachments];

    let promptText = text;
    if (isGuest && isRegen) {
      const lastUser = [...prevMessages].reverse().find((m) => m.role === 'user');
      promptText = lastUser?.content ?? text;
    }

    if (!isRegen && !promptText && currentAttachments.length === 0) return;
    if (isStreaming) return;

    const controller = new AbortController();
    streamAbortRef.current = controller;
    setIsStreaming(true);

    const tempAssistantId = `temp-ai-${Date.now()}`;
    const nowIso = new Date().toISOString();
    let lastUserIdx = -1;
    for (let i = prevMessages.length - 1; i >= 0; i--) {
      if (prevMessages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    const guestHistory = isGuest
      ? (isRegen ? prevMessages.slice(0, Math.max(0, lastUserIdx)) : prevMessages)
          .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim())
          .slice(-20)
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))
      : undefined;

    let userMsgObj: ChatMessage | null = null;
    let nextMessagesSnapshot: ChatMessage[] = [];

    if (!isRegen) {
      userMsgObj = {
        id: `temp-user-${Date.now()}`,
        conversationId: activeConversationId || 'pending',
        role: 'user',
        content: promptText || `[Attached: ${currentAttachments.map((a) => a.name).join(', ')}]`,
        attachments: currentAttachments.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          size: a.size,
          kind: a.kind,
        })),
        status: 'completed',
        createdAt: nowIso,
      };
      const assistantPlaceholder: ChatMessage = {
        id: tempAssistantId,
        conversationId: activeConversationId || 'pending',
        role: 'assistant',
        content: '',
        model,
        mode: activeMode,
        status: 'streaming',
        createdAt: nowIso,
      };
      nextMessagesSnapshot = [...prevMessages, userMsgObj, assistantPlaceholder];
      setInput('');
      setAttachments([]);
      setMessages(nextMessagesSnapshot);
    } else {
      const copy = [...prevMessages];
      if (copy.length > 0 && copy[copy.length - 1].role === 'assistant') {
        copy.pop();
      }
      copy.push({
        id: tempAssistantId,
        conversationId: activeConversationId || 'pending',
        role: 'assistant',
        content: '',
        model,
        mode: activeMode,
        status: 'streaming',
        createdAt: nowIso,
      });
      nextMessagesSnapshot = copy;
      setMessages(nextMessagesSnapshot);
    }

    let streamedText = '';
    let finalGrounding: GroundingMetadata | null = null;
    let finalStatus: 'completed' | 'error' | 'stopped' = 'completed';
    let finalErrorMsg: string | null = null;
    let finalAssistantId = tempAssistantId;
    let resolvedConvId = activeConversationId;

    try {
      const response = await api.streamChat(
        {
          conversationId: activeConversationId ?? undefined,
          message: promptText,
          model,
          mode: activeMode,
          language,
          useSearch: activeSearch,
          regenerate: isRegen,
          history: guestHistory,
          attachments: currentAttachments,
        },
        controller.signal
      );

      await consumeSSEStream(
        response,
        (evt) => {
          if (evt.event === 'meta') {
            const meta = JSON.parse(evt.data) as {
              conversationId: string;
              assistantMessageId: string;
              isNewConversation: boolean;
            };
            resolvedConvId = meta.conversationId;
            setActiveConversationId(meta.conversationId);
          } else if (evt.event === 'delta') {
            const d = JSON.parse(evt.data) as { text: string };
            streamedText += d.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: streamedText } : m
              )
            );
          } else if (evt.event === 'grounding') {
            const g = JSON.parse(evt.data) as GroundingMetadata;
            finalGrounding = g;
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? { ...m, grounding: g } : m))
            );
          } else if (evt.event === 'error') {
            const e = JSON.parse(evt.data) as { message?: string };
            finalStatus = 'error';
            finalErrorMsg = e.message || 'Streaming error occurred.';
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      ...m,
                      status: 'error',
                      errorMessage: finalErrorMsg,
                    }
                  : m
              )
            );
          } else if (evt.event === 'done') {
            const done = JSON.parse(evt.data) as {
              status: 'completed' | 'error' | 'stopped';
              assistantMessageId: string;
              grounding?: GroundingMetadata | null;
            };
            finalStatus = done.status;
            finalAssistantId = done.assistantMessageId || tempAssistantId;
            finalGrounding = done.grounding ?? finalGrounding;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      ...m,
                      id: finalAssistantId,
                      status: done.status,
                      grounding: finalGrounding,
                    }
                  : m
              )
            );
            if (done.status === 'completed' && voiceAutoSpeak && streamedText) {
              handleSpeak(streamedText, finalAssistantId);
            }
          }
        },
        controller.signal
      );

      if (isGuest && resolvedConvId) {
        const finalMsgs = nextMessagesSnapshot.map((m) =>
          m.id === tempAssistantId
            ? {
                ...m,
                id: finalAssistantId,
                conversationId: resolvedConvId!,
                content: streamedText,
                grounding: finalGrounding,
                status: finalStatus,
                errorMessage: finalErrorMsg,
              }
            : { ...m, conversationId: resolvedConvId! }
        );
        const existing = readGuestChats();
        const foundIdx = existing.findIndex((e) => e.conversation.id === resolvedConvId);
        const title =
          foundIdx >= 0
            ? existing[foundIdx].conversation.title
            : makeGuestTitle(promptText || currentAttachments[0]?.name || 'New Chat');
        const entry: GuestChatEntry = {
          conversation: {
            id: resolvedConvId,
            title,
            model,
            mode: activeMode,
            pinned: foundIdx >= 0 ? existing[foundIdx].conversation.pinned : false,
            createdAt: foundIdx >= 0 ? existing[foundIdx].conversation.createdAt : nowIso,
            updatedAt: new Date().toISOString(),
          },
          messages: finalMsgs,
        };
        const updated = [entry, ...existing.filter((e) => e.conversation.id !== resolvedConvId)];
        writeGuestChats(updated);
        loadGuestConversations(searchQuery);
      } else if (resolvedConvId) {
        void loadConversations(searchQuery);
      }
    } catch (err) {
      if (controller.signal.aborted) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId ? { ...m, status: 'stopped' } : m
          )
        );
      } else {
        const message =
          err instanceof ApiError
            ? err.message
            : 'Unable to reach REHAN AI backend. Check your connection and try again.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId
              ? { ...m, status: 'error', errorMessage: message }
              : m
          )
        );
        showToast(message, 'error');
      }
    } finally {
      setIsStreaming(false);
      streamAbortRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const handlePreferencePatch = async (patch: Parameters<typeof api.updatePreferences>[0]) => {
    if (!user) return;
    try {
      const updated = await api.updatePreferences(patch);
      setUser(updated);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to save preference.', 'error');
    }
  };

  const lastAssistantIdx = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  }, [messages]);

  const handleInstallClick = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    const res = await installPromptEvent.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPromptEvent(null);
      setInstallOpen(false);
      showToast('REHAN AI installed!', 'info');
    }
  };

  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  return (
    <div className="ambient-bg flex h-full w-full overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        conversations={conversations}
        activeConversationId={activeConversationId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewChat={handleNewChat}
        onSelectConversation={(id) => void handleSelectConversation(id)}
        onRenameConversation={(id, title) => void handleRenameConversation(id, title)}
        onDeleteConversation={(id) => void handleDeleteConversation(id)}
        onExportConversation={(id, fmt) => void handleExportConversation(id, fmt)}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={() => {
          void api.logout().then(() => {
            setUser(null);
            setConversations([]);
            handleNewChat();
            showToast('Signed out.', 'info');
          });
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenMemory={() => setMemoryOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenInstall={() => setInstallOpen(true)}
        strings={strings}
      />

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col h-full">
        {/* Top Bar */}
        <header
          className="flex items-center justify-between gap-2 border-b px-3 sm:px-5 py-2.5 safe-top backdrop-blur-md"
          style={{
            background: 'rgba(9, 11, 20, 0.35)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-xl p-2 hover:bg-white/10 lg:hidden cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {activeConversation ? activeConversation.title : APP_NAME}
              </div>
              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="font-mono">{model}</span>
                {useSearch && <span className="text-blue-400">• Web Search</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeConversationId && (
              <button
                type="button"
                title={strings.export}
                onClick={() => void handleExportConversation(activeConversationId, 'md')}
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border hover:bg-white/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              title="Toggle theme"
              onClick={() => {
                const next: ThemeCode = theme === 'dark' ? 'light' : 'dark';
                setTheme(next);
                void handlePreferencePatch({ theme: next });
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border hover:bg-white/10 cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              title={strings.newChat}
              onClick={handleNewChat}
              className="flex h-9 w-9 items-center justify-center rounded-xl border hover:bg-white/10 lg:hidden cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* System Status Banners */}
        {(backendOffline || !config.geminiConfigured || config.maintenanceMode) && (
          <div className="space-y-1 px-3 pt-2 sm:px-5">
            {backendOffline && (
              <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>Backend API is unreachable right now. Deploy the Cloudflare Worker and set VITE_API_BASE_URL.</span>
              </div>
            )}
            {!backendOffline && !config.geminiConfigured && (
              <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>{strings.apiMissingBanner}</span>
              </div>
            )}
            {config.maintenanceMode && (
              <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{config.maintenanceMessage || strings.maintenanceBanner}</span>
              </div>
            )}
          </div>
        )}

        {/* Messages Scroll Region */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4">
          {messages.length === 0 ? (
            <WelcomeScreen
              strings={strings}
              language={language}
              onSelectSuggestion={(prompt, chosenMode, search) => {
                setMode(chosenMode);
                if (search) setUseSearch(true);
                setInput(prompt);
              }}
            />
          ) : (
            <div className="mx-auto max-w-3xl space-y-5 pb-4">
              {messages.map((msg, idx) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  strings={strings}
                  isLastAssistant={idx === lastAssistantIdx}
                  isSpeaking={speakingMessageId === msg.id}
                  isStreaming={isStreaming}
                  onRegenerate={() => void sendMessage({ regenerate: true })}
                  onRetry={() => void sendMessage({ regenerate: true })}
                  onSpeak={handleSpeak}
                  onStopSpeaking={handleStopSpeaking}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <ChatComposer
          value={input}
          onChange={setInput}
          attachments={attachments}
          onAddAttachments={(added) => setAttachments((prev) => [...prev, ...added])}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => {
              const target = prev.find((a) => a.id === id);
              if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
              return prev.filter((a) => a.id !== id);
            })
          }
          mode={mode}
          onModeChange={setMode}
          useSearch={useSearch}
          onToggleSearch={() => setUseSearch((v) => !v)}
          searchAvailable={config.searchGroundingEnabled}
          language={language}
          voiceLang={voiceLang}
          strings={strings}
          isStreaming={isStreaming}
          onSend={() => void sendMessage()}
          onStop={handleStopStreaming}
          onOpenImageGen={() => setImageGenOpen(true)}
          onToast={showToast}
        />
      </main>

      {/* Modals */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        language={language}
        registrationEnabled={config.registrationEnabled}
        onSuccess={(u) => {
          hydrateUser(u);
          void loadConversations();
          showToast(`Welcome, ${u.name}!`, 'info');
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        theme={theme}
        language={language}
        model={model}
        allowedModels={config.allowedModels}
        voiceLang={voiceLang}
        voiceName={voiceName}
        voiceAutoSpeak={voiceAutoSpeak}
        serverVersion={config.version}
        onChangeTheme={(t) => {
          setTheme(t);
          void handlePreferencePatch({ theme: t });
        }}
        onChangeLanguage={(l) => {
          setLanguage(l);
          void handlePreferencePatch({ language: l });
        }}
        onChangeModel={(m) => {
          setModel(m);
          void handlePreferencePatch({ preferredModel: m });
        }}
        onChangeVoiceLang={(vl) => {
          setVoiceLang(vl);
          void handlePreferencePatch({ voiceLang: vl });
        }}
        onChangeVoiceName={(vn) => {
          setVoiceName(vn);
          void handlePreferencePatch({ voiceName: vn });
        }}
        onChangeVoiceAutoSpeak={(auto) => {
          setVoiceAutoSpeak(auto);
          void handlePreferencePatch({ voiceAutoSpeak: auto });
        }}
        onToggleMemory={(enabled) => void handlePreferencePatch({ memoryEnabled: enabled })}
      />

      <MemoryModal
        open={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        memoryEnabled={user?.memoryEnabled ?? false}
        onToggleEnabled={(enabled) => void handlePreferencePatch({ memoryEnabled: enabled })}
        onToast={showToast}
      />

      <ImageGenModal
        open={imageGenOpen}
        onClose={() => setImageGenOpen(false)}
        enabled={config.imageGenerationEnabled}
        isAuthenticated={Boolean(user)}
        onRequireAuth={() => {
          setImageGenOpen(false);
          setAuthOpen(true);
        }}
      />

      <InstallGuideModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        canPromptInstall={Boolean(installPromptEvent)}
        isStandalone={isStandalone}
        onInstallClick={() => void handleInstallClick()}
      />

      {user?.role === 'admin' && (
        <AdminDashboard
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          onConfigUpdated={() => void loadConfig()}
          onToast={showToast}
        />
      )}

      {/* Update Notification Banner */}
      <UpdateBanner
        visible={updateBanner.visible}
        newVersion={updateBanner.newVersion}
        strings={strings}
        onUpdate={updateBanner.apply}
        onDismiss={() => setUpdateBanner((prev) => ({ ...prev, visible: false }))}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-[60] max-w-sm animate-fade-up">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
              toast.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
                : 'border-violet-500/40 bg-slate-900/90 text-slate-100'
            }`}
          >
            <span className="flex-1">{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
