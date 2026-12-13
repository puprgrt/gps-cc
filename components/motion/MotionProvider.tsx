'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { MotionConfig } from 'motion/react';
import {
  MOTION_MODE_STORAGE_KEY,
  sanitizeMotionMode,
  type MotionMode,
} from '@/lib/motion/tokens';

export type MotionIntensityMode = MotionMode;

const MOTION_MODE_SYNC_EVENT = 'gpscc-motion-mode-change';

interface MotionContextValue {
  mode: MotionMode;
  prefersReducedMotion: boolean;
  isMinimal: boolean;
  setMode: (mode: MotionMode) => void;
  toggleMode: () => void;
}

const MotionContext = createContext<MotionContextValue>({
  mode: 'standard',
  prefersReducedMotion: false,
  isMinimal: false,
  setMode: () => {},
  toggleMode: () => {},
});

function readStoredMotionMode(): MotionMode {
  if (typeof window === 'undefined') return 'standard';
  try {
    return sanitizeMotionMode(window.localStorage.getItem(MOTION_MODE_STORAGE_KEY));
  } catch {
    return 'standard';
  }
}

function getServerMotionMode(): MotionMode {
  return 'standard';
}

function subscribeMotionMode(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener(MOTION_MODE_SYNC_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(MOTION_MODE_SYNC_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', callback);
    return () => mql.removeEventListener('change', callback);
  }
  return () => {};
}

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const mode = useSyncExternalStore(
    subscribeMotionMode,
    readStoredMotionMode,
    getServerMotionMode
  );

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const isMinimal = mode === 'minimal' || prefersReducedMotion;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.motionMode = isMinimal ? 'minimal' : 'standard';
  }, [isMinimal]);

  const setMode = useCallback((nextMode: MotionMode) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MOTION_MODE_STORAGE_KEY, nextMode);
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event(MOTION_MODE_SYNC_EVENT));
    }
  }, []);

  const toggleMode = useCallback(() => {
    const next: MotionMode = mode === 'standard' ? 'minimal' : 'standard';
    setMode(next);
  }, [mode, setMode]);

  const value = useMemo<MotionContextValue>(
    () => ({
      mode,
      prefersReducedMotion,
      isMinimal,
      setMode,
      toggleMode,
    }),
    [mode, prefersReducedMotion, isMinimal, setMode, toggleMode]
  );

  return (
    <MotionContext.Provider value={value}>
      <MotionConfig reducedMotion={isMinimal ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </MotionContext.Provider>
  );
}

export function useMotionPreferences(): MotionContextValue {
  return useContext(MotionContext);
}
