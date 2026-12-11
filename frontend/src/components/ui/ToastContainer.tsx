import { AlertOctagon, CheckCircle2, Info, X } from 'lucide-react';
import { useReliefData } from '../../hooks/useReliefData';

const TONE_CLASSES = {
  info: 'border-[#1C231A] border-l-4 border-l-[#A6C0DA] bg-white text-[#1C231A]',
  success: 'border-[#1C231A] border-l-4 border-l-[#AEE76E] bg-white text-[#1C231A]',
  warning: 'border-[#1C231A] border-l-4 border-l-[#F7B519] bg-white text-[#1C231A]',
  error: 'border-[#1C231A] border-l-4 border-l-[#EF2D11] bg-white text-[#1C231A]',
};

const ICON_CLASSES = {
  info: 'text-[#1C231A]',
  success: 'text-[#18271B]',
  warning: 'text-[#694102]',
  error: 'text-[#EF2D11]',
};

export function ToastContainer() {
  const { toasts, dismissToast } = useReliefData();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error' || t.tone === 'warning'
              ? AlertOctagon
              : Info;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 border p-3.5 shadow-[0_20px_50px_rgba(28,35,26,0.16)] ${TONE_CLASSES[t.tone]}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ICON_CLASSES[t.tone]}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#1C231A]">
                {t.title}
              </p>
              {t.description && <p className="mt-1 text-xs text-[#5C635A]">{t.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="p-1 text-[#5C635A] transition-colors hover:bg-[#EBECDA] hover:text-[#1C231A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
