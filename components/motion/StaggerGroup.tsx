'use client';

import React from 'react';
import { motion } from 'motion/react';
import { ENTRANCE_VARIANTS, TRANSITION_PRESETS } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

export function StaggerGroup({
  children,
  className = '',
  staggerDelay = 0.04,
}: {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}) {
  const { isMinimal } = useMotionPreferences();

  if (isMinimal) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: { opacity: 1 },
        visible: {
          opacity: 1,
          transition: {
            staggerChildren: staggerDelay,
            delayChildren: 0.01,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { isMinimal } = useMotionPreferences();

  if (isMinimal) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={ENTRANCE_VARIANTS.staggerItem}
      transition={TRANSITION_PRESETS.page}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function FadeSection({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { isMinimal } = useMotionPreferences();

  if (isMinimal) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={ENTRANCE_VARIANTS.fadeUp}
      className={className}
    >
      {children}
    </motion.div>
  );
}
