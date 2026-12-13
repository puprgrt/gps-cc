'use client';

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ENTRANCE_VARIANTS,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { cn } from '@/lib/utils';

interface AnimatedDialogProps {
  open: boolean;
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  children: React.ReactNode;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  overlayClassName?: string;
  panelClassName?: string;
  className?: string;
  zIndexClass?: string;
  zIndexClassName?: string;
}

export function AnimatedDialog({
  open,
  onClose,
  closeOnBackdrop = true,
  closeOnEscape = true,
  children,
  ariaLabel,
  ariaLabelledBy,
  overlayClassName,
  panelClassName,
  className,
  zIndexClass,
  zIndexClassName,
}: AnimatedDialogProps) {
  const finalPanelClass = panelClassName || className;
  const finalZIndexClass = zIndexClassName || zIndexClass || 'z-[1000]';

  const { isMinimal } = useMotionPreferences();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (!panel.contains(document.activeElement)) {
        const focusable = panel.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable) {
          focusable.focus({ preventScroll: true });
        } else {
          panel.focus({ preventScroll: true });
        }
      }
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape && onClose) {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [open, closeOnEscape, onClose]);

  const panelVariants = isMinimal
    ? getMinimalVariants(ENTRANCE_VARIANTS.scaleFade)
    : ENTRANCE_VARIANTS.scaleFade;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={resolveTransition(TRANSITION_PRESETS.modal, isMinimal)}
          onClick={(e) => {
            if (closeOnBackdrop && onClose && e.target === e.currentTarget) {
              onClose();
            }
          }}
          className={cn(
            'fixed inset-0 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto',
            finalZIndexClass,
            overlayClassName
          )}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className={cn('outline-none', finalPanelClass)}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface AnimatedDrawerProps {
  open: boolean;
  onClose?: () => void;
  side?: 'right' | 'left';
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  children: React.ReactNode;
  ariaLabel?: string;
  overlayClassName?: string;
  panelClassName?: string;
  zIndexClass?: string;
}

export function AnimatedDrawer({
  open,
  onClose,
  side = 'right',
  closeOnBackdrop = true,
  closeOnEscape = true,
  children,
  ariaLabel,
  overlayClassName,
  panelClassName,
  zIndexClass = 'z-[950]',
}: AnimatedDrawerProps) {
  const { isMinimal } = useMotionPreferences();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (!panel.contains(document.activeElement)) {
        const focusable = panel.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable) {
          focusable.focus({ preventScroll: true });
        } else {
          panel.focus({ preventScroll: true });
        }
      }
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape && onClose) {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [open, closeOnEscape, onClose]);

  const baseVariant =
    side === 'left' ? ENTRANCE_VARIANTS.slideLeft : ENTRANCE_VARIANTS.slideRight;
  const panelVariants = isMinimal ? getMinimalVariants(baseVariant) : baseVariant;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={resolveTransition(TRANSITION_PRESETS.modal, isMinimal)}
          onClick={(e) => {
            if (closeOnBackdrop && onClose && e.target === e.currentTarget) {
              onClose();
            }
          }}
          className={cn(
            'fixed inset-0 flex bg-black/55 backdrop-blur-[1px]',
            side === 'left' ? 'justify-start' : 'justify-end',
            zIndexClass,
            overlayClassName
          )}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className={cn('h-full outline-none', panelClassName)}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
