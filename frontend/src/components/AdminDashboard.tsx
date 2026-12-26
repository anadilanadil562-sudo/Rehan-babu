import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../services/api';
import type { AdminStatsResponse, ModelVerifyResponse } from '../types';

interface AdminDashboardProps {
  open: boolean;
  onClose: () => void;
  onConfigUpdated: () => void;
  onToast: (msg: string, type?: 'error' | 'info') => void;
}

export function AdminDashboard({
  open,
  onClose,
  onConfigUpdated,
  onToast,
}: AdminDashboardProps) {
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ModelVerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Editable config fields
  const [defaultModel, setDefaultModel] = useState('');
  const [allowedModelsText, setAllowedModelsText] = useState('');
  const [imageModel, setImageModel] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [searchGroundingEnabled, setSearchGroundingEnabled] = useState(true);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminStats();
      setStats(data);
      setDefaultModel(data.config.defaultModel);
      setAllowedModelsText(data.config.allowedModels.join(', '));
      setImageModel(data.config.imageModel);
      setAppVersion(data.config.appVersion);
      setMaintenanceMode(data.config.maintenanceMode);
      setMaintenanceMessage(data.config.maintenanceMessage);
      setRegistrationEnabled(data.config.registrationEnabled);
      setSearchGroundingEnabled(data.config.searchGroundingEnabled);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void loadStats();
  }, [open]);

  if (!open) return null;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const allowedModels = allowedModelsText
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      await api.updateAdminConfig({
        defaultModel: defaultModel.trim(),
        allowedModels: allowedModels.length > 0 ? allowedModels : [defaultModel.trim()],
        imageModel: imageModel.trim(),
        appVersion: appVersion.trim(),
        maintenanceMode,
        maintenanceMessage: maintenanceMessage.trim(),
        registrationEnabled,
        searchGroundingEnabled,
      });
      onToast('Admin configuration saved.', 'info');
      onConfigUpdated();
      await loadStats();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Failed to update config.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyModels = async () => {
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await api.verifyModels();
      setVerifyResult(res);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : 'Model verification failed.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-sm">
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl border shadow-2xl animate-fade-up overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Owner Admin Dashboard
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Analytics, Gemini quota/model health, maintenance & configuration
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadStats()}
              className="rounded-lg p-2 hover:bg-white/10 cursor-pointer"
              title="Refresh"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-xs">
          {error ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-200">
              {error}
            </div>
          ) : loading && !stats ? (
            <div className="flex items-center justify-center py-14" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading dashboard...
            </div>
          ) : stats ? (
            <>
              {/* Overview metric cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Total Users', value: stats.overview.totalUsers, icon: Users },
                  { label: 'Daily Active', value: stats.overview.dailyActiveUsers, icon: Activity },
                  { label: 'API Requests (24h)', value: stats.overview.apiRequests24h, icon: CheckCircle2 },
                  { label: 'Errors (24h)', value: stats.overview.apiErrors24h, icon: AlertTriangle },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.label}
                      className="rounded-2xl border p-3.5"
                      style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
                        <span>{card.label}</span>
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                        {card.value}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* System health & live model check */}
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-1">
                  <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Gemini Status:{' '}
                    <span
                      className={
                        stats.overview.quotaStatus === 'healthy'
                          ? 'text-emerald-400'
                          : stats.overview.quotaStatus === 'rate_limited'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }
                    >
                      {stats.overview.quotaStatus.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    Conversations: {stats.overview.totalConversations} • Messages: {stats.overview.totalMessages} • Quota errors (24h): {stats.overview.quotaErrors24h}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleVerifyModels()}
                  disabled={verifying}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/50 bg-violet-500/15 px-3.5 py-2 font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer disabled:opacity-50"
                >
                  {verifying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  Verify Live Gemini Models
                </button>
              </div>

              {verifyResult && (
                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Live Model Check ({verifyResult.totalModelsReturned} models accessible)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {verifyResult.configuredModels.map((m) => (
                      <span
                        key={m.id}
                        className={`rounded-full px-2.5 py-1 font-mono text-[11px] border ${
                          m.available
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {m.id}: {m.available ? 'AVAILABLE' : 'NOT FOUND'}
                      </span>
                    ))}
                  </div>
                  {verifyResult.geminiFlashModels.length > 0 && (
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Flash/Image models returned:{' '}
                      <span className="font-mono">
                        {verifyResult.geminiFlashModels.map((m) => m.id).join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Runtime configuration form */}
              <form
                onSubmit={handleSaveConfig}
                className="rounded-2xl border p-4 space-y-3"
                style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border)' }}
              >
                <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Model & App Configuration
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block" style={{ color: 'var(--text-muted)' }}>
                      Default Model
                    </label>
                    <input
                      value={defaultModel}
                      onChange={(e) => setDefaultModel(e.target.value)}
                      className="w-full rounded-xl border bg-transparent px-3 py-2 font-mono outline-none"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block" style={{ color: 'var(--text-muted)' }}>
                      App Version
                    </label>
                    <input
                      value={appVersion}
                      onChange={(e) => setAppVersion(e.target.value)}
                      className="w-full rounded-xl border bg-transparent px-3 py-2 font-mono outline-none"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block" style={{ color: 'var(--text-muted)' }}>
                    Allowed Models (comma-separated)
                  </label>
                  <input
                    value={allowedModelsText}
                    onChange={(e) => setAllowedModelsText(e.target.value)}
                    className="w-full rounded-xl border bg-transparent px-3 py-2 font-mono outline-none"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block" style={{ color: 'var(--text-muted)' }}>
                    Optional Image Model (leave blank to disable)
                  </label>
                  <input
                    value={imageModel}
                    onChange={(e) => setImageModel(e.target.value)}
                    placeholder="e.g. gemini-nano-banana-2.1"
                    className="w-full rounded-xl border bg-transparent px-3 py-2 font-mono outline-none"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                    <input
                      type="checkbox"
                      checked={maintenanceMode}
                      onChange={(e) => setMaintenanceMode(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Maintenance Mode</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                    <input
                      type="checkbox"
                      checked={registrationEnabled}
                      onChange={(e) => setRegistrationEnabled(e.target.checked)}
                      className="accent-violet-500"
                    />
                    <span>Allow Signups</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer" style={{ borderColor: 'var(--border)' }}>
                    <input
                      type="checkbox"
                      checked={searchGroundingEnabled}
                      onChange={(e) => setSearchGroundingEnabled(e.target.checked)}
                      className="accent-blue-500"
                    />
                    <span>Web Search Tool</span>
                  </label>
                </div>

                {maintenanceMode && (
                  <input
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    placeholder="Maintenance banner message"
                    className="w-full rounded-xl border bg-transparent px-3 py-2 outline-none"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="accent-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2 font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save Configuration
                </button>
              </form>

              {/* Daily stats table */}
              {stats.dailyStats.length > 0 && (
                <div
                  className="rounded-2xl border p-4 overflow-x-auto"
                  style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border)' }}
                >
                  <div className="mb-2 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    7-Day Usage Statistics
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                        <th className="py-1.5 pr-3">Day</th>
                        <th className="py-1.5 pr-3">Requests</th>
                        <th className="py-1.5 pr-3">Errors</th>
                        <th className="py-1.5 pr-3">In Chars</th>
                        <th className="py-1.5">Out Chars</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.dailyStats.map((d) => (
                        <tr key={d.day} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                          <td className="py-1.5 pr-3 font-mono">{d.day}</td>
                          <td className="py-1.5 pr-3">{d.requests}</td>
                          <td className="py-1.5 pr-3 text-rose-400">{d.errors}</td>
                          <td className="py-1.5 pr-3">{d.input_chars}</td>
                          <td className="py-1.5">{d.output_chars}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Recent errors */}
              {stats.recentErrors.length > 0 && (
                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{ background: 'var(--bg-surface-2)', borderColor: 'var(--border)' }}
                >
                  <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Recent API Errors
                  </div>
                  {stats.recentErrors.map((e, i) => (
                    <div
                      key={`${e.created_at}-${i}`}
                      className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-2.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-mono text-rose-300">
                        <span>
                          {e.status_code} {e.error_code} ({e.endpoint})
                        </span>
                        <span className="opacity-70">{e.created_at}</span>
                      </div>
                      {e.error_message && <div className="mt-0.5 text-slate-300">{e.error_message}</div>}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
