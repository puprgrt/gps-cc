'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  locale?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  durationMs = 550,
  prefix = '',
  suffix = '',
  locale = 'id-ID',
  className,
}: AnimatedNumberProps) {
  const { isMinimal } = useMotionPreferences();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const previousRef = useRef<number>(safeTarget);

  useEffect(() => {
    const startVal = previousRef.current;
    previousRef.current = safeTarget;

    if (isMinimal || durationMs <= 0 || startVal === safeTarget) {
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Natural ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (safeTarget - startVal) * eased;
      setDisplayValue(progress >= 1 ? safeTarget : current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [safeTarget, durationMs, isMinimal]);

  const renderedValue = isMinimal || durationMs <= 0 ? safeTarget : displayValue;

  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(decimals > 0 ? Number(renderedValue.toFixed(decimals)) : Math.round(renderedValue));

  return (
    <span className={className} data-value={safeTarget}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
