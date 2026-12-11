import { forwardRef } from 'react';
import { AlertOctagon, ArrowRight } from 'lucide-react';
import type { AlternativeVillage } from '../../types/db';
import { StatusBadge } from './StatusBadge';

interface ErrorAlertProps {
  title?: string;
  message: string | null;
  alternatives?: AlternativeVillage[];
  unit?: string;
  onSelectAlternative?: (alt: AlternativeVillage) => void;
}

export const ErrorAlert = forwardRef<HTMLDivElement, ErrorAlertProps>(function ErrorAlert(
  { title = 'Action blocked', message, alternatives, unit = 'units', onSelectAlternative },
  ref,
) {
  if (!message) return null;

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="border border-[#EF2D11] border-l-4 bg-[#FFF5F3] p-4 text-sm text-[#1C231A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1C231A]"
    >
      <div className="flex items-start gap-3">
        <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#EF2D11]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#EF2D11]">
            {title}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[#1C231A]">{message}</p>

          {alternatives && alternatives.length > 0 && (
            <div className="mt-3 border-t border-[#EF2D11]/25 pt-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#5C635A]">
                Suggested underserved alternatives
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {alternatives.map((alt) => (
                  <button
                    key={alt.village_id}
                    type="button"
                    onClick={() => onSelectAlternative?.(alt)}
                    className="flex flex-col items-start gap-1.5 border border-[#1C231A]/25 bg-white p-2.5 text-left transition-colors hover:border-[#1C231A] hover:bg-[#AEE76E]"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-medium text-[#1C231A]">{alt.village_name}</span>
                      <StatusBadge status={alt.band} />
                    </div>
                    <div className="flex w-full items-center justify-between text-xs text-[#5C635A]">
                      <span className="font-mono tabular-nums text-[#1C231A]">
                        {alt.uncommitted_qty} {unit} needed
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium uppercase tracking-wider text-[#1C231A]">
                        Select <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
