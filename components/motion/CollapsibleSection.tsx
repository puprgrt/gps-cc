'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MOTION_EASE, TRANSITION_PRESETS } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';

interface CollapsibleSectionProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export function CollapsibleSection({
  open,
  children,
  className = '',
  id,
}: CollapsibleSectionProps) {
  const { isMinimal } = useMotionPreferences();

  if (isMinimal) {
    return open ? (
      <div id={id} className={className}>
        {children}
      </div>
    ) : null;
  }

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          id={id}
          initial={{ opacity: 0, height: 0 }}
          animate={{
            opacity: 1,
            height: 'auto',
            transition: {
              height: TRANSITION_PRESETS.dropdown,
              opacity: { duration: 0.18, ease: MOTION_EASE.entrance, delay: 0.03 },
            },
          }}
          exit={{
            opacity: 0,
            height: 0,
            transition: {
              opacity: { duration: 0.12, ease: MOTION_EASE.exit },
              height: { duration: 0.18, ease: MOTION_EASE.exit },
            },
          }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
