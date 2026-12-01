import React, { type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

type FormTone = 'blue' | 'emerald' | 'indigo' | 'purple';

interface AdminFormShellProps {
  tone: FormTone;
  title: string;
  subtitle: string;
  onVolver: () => void;
  headerAction?: ReactNode;
  children: ReactNode;
  aside: ReactNode;
  belowGrid?: ReactNode;
  wide?: boolean;
}

const TONES: Record<FormTone, { header: string; subtitle: string; badge: string }> = {
  blue: {
    header: 'bg-blue-700',
    subtitle: 'text-blue-200',
    badge: 'border-blue-100 bg-blue-50 text-blue-700'
  },
  emerald: {
    header: 'bg-emerald-700',
    subtitle: 'text-emerald-200',
    badge: 'border-emerald-100 bg-emerald-50 text-emerald-700'
  },
  indigo: {
    header: 'bg-indigo-700',
    subtitle: 'text-indigo-200',
    badge: 'border-indigo-100 bg-indigo-50 text-indigo-700'
  },
  purple: {
    header: 'bg-purple-700',
    subtitle: 'text-purple-200',
    badge: 'border-purple-100 bg-purple-50 text-purple-700'
  }
};

export const AdminFormShell: React.FC<AdminFormShellProps> = ({
  tone,
  title,
  subtitle,
  onVolver,
  headerAction,
  children,
  aside,
  belowGrid,
  wide = false
}) => {
  const colors = TONES[tone];

  return (
    <div className="relative flex-1 w-full min-h-0 bg-slate-50 lg:h-screen lg:overflow-y-auto lg:overscroll-contain">
      {/* Header móvil */}
      <header
        className={`fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-3 p-4 pt-[calc(1.25rem+env(safe-area-inset-top))] text-white shadow-md lg:hidden ${colors.header}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onVolver}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/20 transition hover:bg-white/30 active:scale-95"
            title="Volver"
            aria-label="Volver"
          >
            <ArrowLeft className="h-5 w-5 text-white" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-base font-black leading-tight text-white">{title}</h2>
            <p className={`truncate text-[10px] ${colors.subtitle}`}>{subtitle}</p>
          </div>
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </header>

      {/* Header desktop */}
      <header className="sticky top-0 z-20 hidden items-center justify-between gap-6 border-b border-slate-200 bg-white/95 px-6 py-4 backdrop-blur lg:flex lg:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={onVolver}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-slate-100 text-slate-700 transition hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 active:scale-95"
            title="Volver al panel"
            aria-label="Volver al panel"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-black tracking-tight text-slate-900 xl:text-2xl">{title}</h1>
            <p className="truncate text-xs font-medium text-slate-500 xl:text-sm">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {headerAction}
          <span className={`hidden shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold xl:inline-flex ${colors.badge}`}>
            Panel Colmadero
          </span>
        </div>
      </header>

      <div
        className={`mx-auto w-full px-4 pb-28 pt-[calc(5rem+env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-8 lg:pt-6 ${
          wide ? 'max-w-[1680px]' : 'max-w-6xl'
        }`}
      >
        <div
          className={`grid grid-cols-1 gap-5 xl:items-start xl:gap-6 ${
            wide
              ? 'xl:grid-cols-[minmax(0,1fr)_370px] 2xl:grid-cols-[minmax(0,1fr)_400px]'
              : 'xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-8'
          }`}
        >
          <div className="min-w-0">{children}</div>
          <aside className="hidden space-y-4 xl:sticky xl:top-20 xl:block">{aside}</aside>
        </div>
        {belowGrid && <div className="mt-5">{belowGrid}</div>}
      </div>
    </div>
  );
};
