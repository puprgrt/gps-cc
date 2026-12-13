'use client';

import React from 'react';
import { motion } from 'motion/react';
import { HOVER_PRESETS, TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { StatusIndicator } from '@/components/motion/MotionPrimitives';

export function formatNumber(val: number | string | null | undefined): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('id-ID').format(num);
}

export function formatClock(iso?: string | Date | null): string {
  if (!iso) return '—';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatDateTime(iso?: string | Date | null): string {
  if (!iso) return '—';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDuration(totalSeconds?: number | null): string {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}h ${hours}j ${mins}m`;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins}m ${sec % 60}d`;
}

export function CcPanel({
  title,
  description,
  action,
  className = '',
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] p-4 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-[var(--cc-border-strong)] sm:p-5 ${className}`}
    >
      <header className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold tracking-tight text-[var(--cc-text)] sm:text-[15px]">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--cc-text-muted)]">{description}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}

const METRIC_TONE: Record<
  'blue' | 'gold' | 'green' | 'red',
  { accent: string; iconBg: string; iconText: string }
> = {
  blue: {
    accent: 'border-t-[#0F4C81]',
    iconBg: 'bg-[#0F4C81]/20',
    iconText: 'text-[var(--cc-pupr-sky)]',
  },
  gold: {
    accent: 'border-t-[#F4B400]',
    iconBg: 'bg-[#F4B400]/15',
    iconText: 'text-[#F4B400]',
  },
  green: {
    accent: 'border-t-emerald-500',
    iconBg: 'bg-emerald-500/15',
    iconText: 'text-[var(--cc-pupr-green)]',
  },
  red: {
    accent: 'border-t-red-500',
    iconBg: 'bg-red-500/15',
    iconText: 'text-[var(--cc-pupr-red)]',
  },
};

export function CcMetricCard({
  label,
  value,
  numericValue,
  helper,
  tone = 'blue',
  icon,
}: {
  label: string;
  value: string | number;
  numericValue?: number;
  helper?: string;
  tone?: 'blue' | 'gold' | 'green' | 'red';
  icon?: React.ReactNode;
}) {
  const { isMinimal } = useMotionPreferences();
  const styles = METRIC_TONE[tone];
  const rawStr = typeof value === 'string' ? value.trim() : '';
  const isPureNumeric =
    typeof value === 'number' || (/^\d[\d.]*$/.test(rawStr) && Number.isFinite(Number(rawStr.replace(/\./g, ''))));
  const numericVal =
    numericValue !== undefined
      ? numericValue
      : typeof value === 'number'
        ? value
        : isPureNumeric
          ? Number(rawStr.replace(/\./g, ''))
          : 0;

  return (
    <motion.div
      whileHover={isMinimal ? undefined : HOVER_PRESETS.subtleLift}
      transition={resolveTransition(TRANSITION_PRESETS.hover, isMinimal)}
      className={`rounded-xl hover:rounded-2xl border border-[var(--cc-border)] hover:border-[var(--cc-border-strong)] border-t-[3px] ${styles.accent} bg-[var(--cc-surface)] p-4 shadow-sm hover:shadow-md transition-[border-radius,border-color,box-shadow] duration-200`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase leading-snug tracking-wide text-[var(--cc-text-muted)] sm:text-[11px] sm:tracking-wider">
            {label}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight text-[var(--cc-text)] tabular-nums sm:text-[28px]">
            {isPureNumeric ? <AnimatedNumber value={numericVal} /> : value}
          </p>
        </div>
        {icon && (
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg sm:h-9 sm:w-9 ${styles.iconBg} ${styles.iconText}`}
          >
            {icon}
          </span>
        )}
      </div>
      {helper && (
        <p className="mt-2 truncate text-xs text-[var(--cc-text-muted)]">{helper}</p>
      )}
    </motion.div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'border-amber-500/35 bg-amber-500/15 text-[var(--cc-pupr-amber)]',
  VERIFIKASI: 'border-amber-400/35 bg-amber-400/15 text-[#F4B400]',
  DIDISPOSISIKAN: 'border-sky-500/35 bg-sky-500/15 text-[var(--cc-pupr-sky)]',
  DIPROSES: 'border-blue-500/35 bg-blue-500/15 text-[var(--cc-pupr-sky)]',
  MENUNGGU_PERSETUJUAN: 'border-amber-500/45 bg-amber-500/20 text-[#F4B400]',
  SELESAI: 'border-emerald-500/35 bg-emerald-500/15 text-[var(--cc-pupr-green)]',
  DITOLAK: 'border-red-500/35 bg-red-500/15 text-[var(--cc-pupr-red)]',
  ONLINE: 'border-emerald-500/35 bg-emerald-500/15 text-[var(--cc-pupr-green)]',
  OFFLINE: 'border-red-500/35 bg-red-500/15 text-[var(--cc-pupr-red)]',
  DEGRADED: 'border-amber-500/35 bg-amber-500/15 text-[var(--cc-pupr-amber)]',
  MAINTENANCE: 'border-amber-500/35 bg-amber-500/15 text-[var(--cc-pupr-amber)]',
};

export function CcStatusBadge({ status }: { status?: string | null }) {
  const key = String(status || 'PENDING').trim().toUpperCase();
  const cls =
    STATUS_STYLE[key] ||
    'border-[var(--cc-border-strong)] bg-[var(--cc-surface-2)] text-[var(--cc-text-secondary)]';
  return (
    <StatusIndicator statusKey={key}>
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide transition-colors duration-200 ${cls}`}
      >
        {key}
      </span>
    </StatusIndicator>
  );
}

const PRIORITY_STYLE: Record<string, string> = {
  KRITIS: 'border-red-500/40 bg-red-500/15 text-[var(--cc-pupr-red)]',
  TINGGI: 'border-amber-500/40 bg-amber-500/15 text-[var(--cc-pupr-amber)]',
  NORMAL: 'border-sky-500/35 bg-sky-500/10 text-[var(--cc-pupr-sky)]',
  RENDAH: 'border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-[var(--cc-text-muted)]',
};

export function CcPriorityBadge({ priority }: { priority?: string | null }) {
  const key = String(priority || 'NORMAL').trim().toUpperCase();
  const cls =
    PRIORITY_STYLE[key] ||
    'border-[var(--cc-border)] bg-[var(--cc-surface-2)] text-[var(--cc-text-muted)]';
  return (
    <StatusIndicator statusKey={key}>
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide transition-colors duration-200 ${cls}`}
      >
        {key}
      </span>
    </StatusIndicator>
  );
}

export function CcEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--cc-border-strong)] bg-[var(--cc-surface-2)]/60 px-6 py-10 text-center">
      {icon && (
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-full border border-[var(--cc-border)] bg-[var(--cc-surface)] text-[#F4B400]">
          {icon}
        </div>
      )}
      <p className="text-sm font-extrabold text-[var(--cc-text)]">{title}</p>
      <p className="mt-1.5 w-full max-w-[440px] text-xs leading-relaxed text-[var(--cc-text-muted)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
