'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ENTRANCE_VARIANTS, getMinimalVariants } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

interface MorphingPanelProps {
  activeKey: string;
  children: React.ReactNode;
  className?: string;
  variant?: 'fadeUp' | 'fadeOnly' | 'scaleFade';
  mode?: 'wait' | 'popLayout' | 'sync';
}

export function MorphingPanel({
  activeKey,
  children,
  className,
  variant = 'fadeUp',
  mode = 'wait',
}: MorphingPanelProps) {
  const { isMinimal } = useMotionPreferences();
  const baseVariant = ENTRANCE_VARIANTS[variant];
  const variants = isMinimal ? getMinimalVariants(baseVariant) : baseVariant;

  return (
    <AnimatePresence mode={mode}>
      <motion.div
        key={activeKey}
        initial="hidden"
        animate="visible"
        exit="exit"
        variants={variants}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
