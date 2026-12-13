'use client';

import React from 'react';
import { AnimatePresence, motion, type HTMLMotionProps } from 'motion/react';
import {
  ENTRANCE_VARIANTS,
  HOVER_PRESETS,
  MOTION_DURATION,
  TRANSITION_PRESETS,
  getMinimalVariants,
  resolveTransition,
} from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { cn } from '@/lib/utils';

interface MotionPageContainerProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  variant?: 'fadeUp' | 'fadeOnly';
}

export function MotionPageContainer({
  children,
  variant = 'fadeUp',
  className,
  ...props
}: MotionPageContainerProps) {
  const { isMinimal } = useMotionPreferences();
  const baseVariant = ENTRANCE_VARIANTS[variant];
  const variants = isMinimal ? getMinimalVariants(baseVariant) : baseVariant;

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={variants}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface StaggerGroupProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  staggerDelay?: number;
}

export function StaggerGroup({
  children,
  staggerDelay = MOTION_DURATION.stagger,
  className,
  ...props
}: StaggerGroupProps) {
  const { isMinimal } = useMotionPreferences();

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: isMinimal
            ? { staggerChildren: 0, delayChildren: 0 }
            : { staggerChildren: staggerDelay, delayChildren: 0.02 },
        },
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface StaggerItemProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  variant?: 'fadeUp' | 'fadeOnly' | 'scaleFade' | 'messageBubble';
}

export function StaggerItem({
  children,
  variant = 'fadeUp',
  className,
  ...props
}: StaggerItemProps) {
  const { isMinimal } = useMotionPreferences();
  const baseVariant = ENTRANCE_VARIANTS[variant];
  const variants = isMinimal ? getMinimalVariants(baseVariant) : baseVariant;

  return (
    <motion.div variants={variants} className={className} {...props}>
      {children}
    </motion.div>
  );
}

interface InteractiveSurfaceProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  hoverEffect?: 'lift' | 'scale' | 'none';
  tapEffect?: boolean;
  disabled?: boolean;
}

export function InteractiveSurface({
  children,
  hoverEffect = 'lift',
  tapEffect = true,
  disabled = false,
  className,
  ...props
}: InteractiveSurfaceProps) {
  const { isMinimal } = useMotionPreferences();

  const whileHover =
    isMinimal || disabled || hoverEffect === 'none'
      ? undefined
      : hoverEffect === 'scale'
        ? HOVER_PRESETS.subtleScale
        : HOVER_PRESETS.subtleLift;

  const whileTap = isMinimal || disabled || !tapEffect ? undefined : HOVER_PRESETS.tactileTap;

  return (
    <motion.div
      whileHover={whileHover}
      whileTap={whileTap}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface CollapsibleSectionProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export function CollapsibleSection({
  open,
  children,
  className,
  id,
}: CollapsibleSectionProps) {
  const { isMinimal } = useMotionPreferences();

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          id={id}
          initial={isMinimal ? { opacity: 0 } : { opacity: 0, height: 0 }}
          animate={isMinimal ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
          exit={isMinimal ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={resolveTransition(TRANSITION_PRESETS.dropdown, isMinimal)}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface StatusIndicatorProps {
  statusKey: string;
  children: React.ReactNode;
  className?: string;
}

export function StatusIndicator({ statusKey, children, className }: StatusIndicatorProps) {
  const { isMinimal } = useMotionPreferences();

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={statusKey}
        initial={isMinimal ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
        animate={isMinimal ? { opacity: 1 } : { opacity: 1, scale: 1 }}
        exit={isMinimal ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
        transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
        className={cn('inline-flex items-center', className)}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}
