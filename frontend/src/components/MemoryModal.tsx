import { Brain, Loader2, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../services/api';
import type { MemoryItem } from '../types';

interface MemoryModalProps {
  open: boolean;
  onClose: () => void;
  memoryEnabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onToast: (msg: string, type?: 'error' | 'info') => void;
}

const CATEGORIES: MemoryItem['category'][] = ['general', 'preference', 'fact', 'project', 'language'];

export function MemoryModal({
  open,
  onClose,
  memoryEnabled,
  onToggleEnabled,
  onToast,
}: MemoryModalProps) {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryItem['category']>('preference');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.listMemories();
      setMemories(data.memories);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to load memories.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  if (!open) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSaving(true);
    try {
      const created = await api.createMemory({ content: content.trim(), category });
      setMemories((prev) => [created, ...prev]);
      setContent('');
      onToast('Memory saved.', 'info');
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Could not save memory.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleItem = async (item: MemoryItem) => {
    try {
      const updated = await api.updateMemory(item.id, { approved: !item.approved });
      setMemories((prev) => prev.map((m) => (m.id === item.id ? updated : m)));
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className="relative flex max-h-[86vh] w-full max-w-lg flex-col rounded-3xl border shadow-2xl animate-fade-up overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Brain className="h-5 w-5 text-violet-400" />
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Personal Memory
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Stored in Cloudflare D1 • Only used with your explicit consent
              </p>
            </div>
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

        <div className="overflow-y-auto p-5 space-y-4">
          <label
            className="flex items-center justify-between rounded-xl border p-3.5 cursor-pointer"
            style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border)' }}
          >
            <div>
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Enable Memory in AI Replies
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                When off, none of these entries are sent to Gemini.
              </div>
            </div>
            <input
              type="checkbox"
              checked={memoryEnabled}
              onChange={(e) => onToggleEnabled(e.target.checked)}
              className="h-4 w-4 accent-violet-500 shrink-0 ml-3"
            />
          </label>

          <form onSubmit={handleAdd} className="space-y-2">
            <textarea
              rows={2}
              maxLength={500}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="e.g., I prefer Hinglish explanations with TypeScript examples."
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none resize-none"
              style={{
                background: 'var(--bg-input)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex items-center gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MemoryItem['category'])}
                className="rounded-xl border px-3 py-2 text-xs outline-none capitalize"
                style={{
                  background: 'var(--bg-surface-2)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={saving || !content.trim()}
                className="accent-gradient ml-auto inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Save Memory
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading...
              </div>
            ) : memories.length === 0 ? (
              <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No saved memories yet.
              </p>
            ) : (
              memories.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-2.5 rounded-xl border p-3 text-xs"
                  style={{
                    background: 'var(--bg-surface-2)',
                    borderColor: 'var(--border)',
                    opacity: m.approved ? 1 : 0.55,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={m.approved}
                    onChange={() => void handleToggleItem(m)}
                    title="Include in context"
                    className="mt-0.5 accent-violet-500"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-violet-300 mb-1">
                      {m.category}
                    </span>
                    <p style={{ color: 'var(--text-primary)' }}>{m.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m.id)}
                    className="rounded-lg p-1 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
