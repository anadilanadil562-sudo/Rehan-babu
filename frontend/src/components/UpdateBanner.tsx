import { RefreshCw, X } from 'lucide-react';
import type { UIStrings } from '../i18n/strings';

interface UpdateBannerProps {
  visible: boolean;
  newVersion?: string;
  strings: UIStrings;
  onUpdate: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ visible, newVersion, strings, onUpdate, onDismiss }: UpdateBannerProps) {
  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-lg animate-fade-up">
      <div
        className="flex items-center gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md"
        style={{
          background: 'rgba(18, 22, 38, 0.96)',
          borderColor: 'rgba(139, 92, 246, 0.5)',
          color: '#f1f5f9',
        }}
      >
        <div className="accent-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white">
          <RefreshCw className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 text-xs leading-relaxed">
          <p className="font-medium text-white">
            {newVersion ? `Update v${newVersion} ready` : 'Update available'}
          </p>
          <p className="text-slate-300">{strings.updateAvailable}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUpdate}
            className="accent-gradient rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 cursor-pointer"
          >
            {strings.updateNow}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={strings.dismiss}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
