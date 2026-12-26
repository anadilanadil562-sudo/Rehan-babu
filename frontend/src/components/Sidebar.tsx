import {
  Brain,
  Check,
  Download,
  LogIn,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  Shield,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { APP_NAME } from '../config/appConfig';
import type { UIStrings } from '../i18n/strings';
import type { Conversation, User } from '../types';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  conversations: Conversation[];
  activeConversationId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onExportConversation: (id: string, format: 'md' | 'json' | 'txt') => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  onOpenMemory: () => void;
  onOpenAdmin: () => void;
  onOpenInstall: () => void;
  strings: UIStrings;
}

export function Sidebar({
  open,
  onClose,
  user,
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onExportConversation,
  onOpenAuth,
  onLogout,
  onOpenSettings,
  onOpenMemory,
  onOpenAdmin,
  onOpenInstall,
  strings,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [exportMenuId, setExportMenuId] = useState<string | null>(null);

  const commitRename = (id: string) => {
    const trimmed = editTitle.trim();
    if (trimmed) onRenameConversation(id, trimmed);
    setEditingId(null);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[285px] flex-col border-r transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{
          background: 'var(--bg-sidebar)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 safe-top">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={32} />
            <div>
              <div className="text-sm font-extrabold tracking-wide" style={{ color: 'var(--text-primary)' }}>
                {APP_NAME}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Gemini Assistant
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 hover:bg-white/10 lg:hidden cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* New Chat Button */}
        <div className="px-3 pb-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="accent-gradient flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {strings.newChat}
          </button>
        </div>

        {/* Search box */}
        {user && (
          <div className="px-3 pb-2">
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border)',
              }}
            >
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={strings.searchChats}
                className="w-full bg-transparent text-xs outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="cursor-pointer opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-1">
          {!user ? (
            <div
              className="m-2 rounded-2xl border p-3.5 text-xs leading-relaxed"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <p>{strings.guestHint}</p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-500/15 py-2 font-semibold text-violet-300 transition hover:bg-violet-500/25 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                {strings.signIn}
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {strings.noChats}
            </div>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === activeConversationId;
              const isEditing = editingId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group relative rounded-xl px-2.5 py-2 text-xs transition ${
                    active ? 'border' : 'hover:bg-white/5 border border-transparent'
                  }`}
                  style={
                    active
                      ? {
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(conv.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 rounded-md border bg-transparent px-1.5 py-1 text-xs outline-none"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(conv.id)}
                        className="p-1 text-emerald-400 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          onClose();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        <span className="truncate font-medium">{conv.title}</span>
                      </button>

                      <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          title={strings.rename}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(conv.id);
                            setEditTitle(conv.title);
                          }}
                          className="rounded p-1 hover:bg-white/10 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={strings.export}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExportMenuId(exportMenuId === conv.id ? null : conv.id);
                          }}
                          className="rounded p-1 hover:bg-white/10 cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={strings.delete}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteConversation(conv.id);
                          }}
                          className="rounded p-1 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {exportMenuId === conv.id && (
                    <div
                      className="mt-1.5 flex items-center gap-1 rounded-lg border p-1"
                      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                    >
                      {(['md', 'json', 'txt'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            onExportConversation(conv.id, fmt);
                            setExportMenuId(null);
                          }}
                          className="flex-1 rounded-md py-1 text-[10px] font-semibold uppercase hover:bg-violet-500/20 cursor-pointer"
                        >
                          .{fmt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer links */}
        <div
          className="border-t p-2.5 space-y-1 safe-bottom"
          style={{ borderColor: 'var(--border)' }}
        >
          {user && (
            <button
              type="button"
              onClick={() => {
                onOpenMemory();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Brain className="h-4 w-4 text-violet-400" />
              {strings.memory}
              {user.memoryEnabled && (
                <span className="ml-auto rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-400">
                  ON
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenInstall();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Smartphone className="h-4 w-4 text-blue-400" />
            {strings.installApp}
          </button>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                onOpenAdmin();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Shield className="h-4 w-4 text-amber-400" />
              {strings.admin}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Settings className="h-4 w-4" />
            {strings.settings}
          </button>

          {user ? (
            <div
              className="mt-1 flex items-center gap-2.5 rounded-xl border px-3 py-2"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            >
              <div className="accent-gradient flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white uppercase">
                {user.name.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {user.name}
                </div>
                <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                title={strings.signOut}
                onClick={onLogout}
                className="rounded-lg p-1.5 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition hover:bg-white/10 cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <LogIn className="h-4 w-4 text-violet-400" />
              {strings.signIn}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
