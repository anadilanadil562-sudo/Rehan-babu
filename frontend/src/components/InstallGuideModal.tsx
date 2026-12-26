import { CheckCircle2, Download, Smartphone, X } from 'lucide-react';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  canPromptInstall: boolean;
  isStandalone: boolean;
  onInstallClick: () => void;
}

export function InstallGuideModal({
  open,
  onClose,
  canPromptInstall,
  isStandalone,
  onInstallClick,
}: InstallGuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className="relative w-full max-w-md rounded-3xl border p-5 shadow-2xl animate-fade-up"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="accent-gradient flex h-11 w-11 items-center justify-center rounded-2xl text-white">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              Install REHAN AI on Android
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Progressive Web App (PWA) • Works great on Vivo Chrome
            </p>
          </div>
        </div>

        {isStandalone ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>REHAN AI is already installed and running in standalone app mode!</span>
          </div>
        ) : (
          <>
            {canPromptInstall && (
              <button
                type="button"
                onClick={onInstallClick}
                className="accent-gradient mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-lg cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Install App Now
              </button>
            )}

            <ol
              className="mt-4 space-y-2.5 text-xs leading-relaxed list-decimal list-inside"
              style={{ color: 'var(--text-secondary)' }}
            >
              <li>Open the deployed <strong>HTTPS</strong> URL of REHAN AI in <strong>Google Chrome</strong> on your Vivo Android phone.</li>
              <li>Tap the <strong>three dots menu (⋮)</strong> at the top-right corner.</li>
              <li>Select <strong>&ldquo;Add to Home screen&rdquo;</strong> or <strong>&ldquo;Install app&rdquo;</strong>.</li>
              <li>Tap <strong>Install</strong> to place REHAN AI on your home screen with full-screen standalone display and splash icon.</li>
              <li>Updates arrive automatically with a non-intrusive banner — your chat history & settings stay intact.</li>
            </ol>

            <div
              className="mt-4 rounded-xl border p-3 text-[11px]"
              style={{
                background: 'var(--bg-surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              <strong>Note:</strong> This is an installable <strong>PWA</strong>, not a native APK file. For a future Play Store / APK build, use the included optional <code>capacitor/</code> configuration.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
