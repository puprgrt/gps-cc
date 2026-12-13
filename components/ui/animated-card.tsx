'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { HOVER_PRESETS, TRANSITION_PRESETS, resolveTransition } from '@/lib/motion/tokens';
import { useMotionPreferences } from '@/components/motion/MotionProvider';
import { CollapsibleSection } from '@/components/motion/MotionPrimitives';
import { cn } from '@/lib/utils';

interface AnimatedCardProps {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  morphRadius?: boolean;
  expandableContent?: React.ReactNode;
  expandLabel?: string;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onClick?: () => void;
}

export function AnimatedCard({
  children,
  className,
  interactive = true,
  morphRadius = true,
  expandableContent,
  expandLabel = 'Rincian',
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange,
  onClick,
}: AnimatedCardProps) {
  const { isMinimal } = useMotionPreferences();
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);

  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const toggleExpanded = () => {
    const next = !isExpanded;
    if (controlledExpanded === undefined) {
      setInternalExpanded(next);
    }
    onExpandedChange?.(next);
  };

  return (
    <motion.div
      whileHover={interactive && !isMinimal ? HOVER_PRESETS.subtleLift : undefined}
      whileTap={onClick && !isMinimal ? HOVER_PRESETS.tactileTap : undefined}
      transition={resolveTransition(TRANSITION_PRESETS.hover, isMinimal)}
      onClick={onClick}
      className={cn(
        'relative border bg-white text-slate-900 shadow-xs transition-[border-radius,box-shadow,border-color] duration-200',
        morphRadius ? 'rounded-xl hover:rounded-2xl' : 'rounded-xl',
        interactive && 'hover:shadow-md hover:border-slate-300',
        onClick && 'cursor-pointer',
        className
      )}
    >
      {children}

      {expandableContent && (
        <div className="mt-3 border-t border-slate-100 pt-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleExpanded();
            }}
            aria-expanded={isExpanded}
            className="flex w-full items-center justify-between text-xs font-semibold text-[#0F4C81] hover:text-[#0B3A63] cursor-pointer"
          >
            <span>{expandLabel}</span>
            <motion.span
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={resolveTransition(TRANSITION_PRESETS.micro, isMinimal)}
              className="inline-flex"
            >
              <ChevronDown className="w-4 h-4" />
            </motion.span>
          </button>
          <CollapsibleSection open={isExpanded} className="pt-2">
            {expandableContent}
          </CollapsibleSection>
        </div>
      )}
    </motion.div>
  );
}
