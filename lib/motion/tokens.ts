import type { Transition, Variants } from 'motion/react';

export type MotionMode = 'standard' | 'minimal';

export const MOTION_MODE_STORAGE_KEY = 'gpscc_motion_mode';

/**
 * Standar durasi animasi GPS-CC (dalam detik) sesuai pedoman:
 * - micro:    120–180 ms -> 0.15s
 * - hover:    150–200 ms -> 0.18s
 * - dropdown: 180–250 ms -> 0.21s
 * - modal:    220–320 ms -> 0.26s
 * - morph:    250–400 ms -> 0.32s
 * - page:     180–280 ms -> 0.22s
 */
export const MOTION_DURATION = {
  micro: 0.15,
  hover: 0.18,
  dropdown: 0.21,
  modal: 0.26,
  morph: 0.32,
  page: 0.22,
  stagger: 0.035,
} as const;

export const MOTION_DURATION_MS = {
  micro: 150,
  hover: 180,
  dropdown: 210,
  modal: 260,
  morph: 320,
  page: 220,
  stagger: 35,
} as const;

export const MOTION_EASING = {
  /** Deceleration halus untuk elemen masuk / morph UI */
  standard: [0.22, 1, 0.36, 1] as const,
  entrance: [0.22, 1, 0.36, 1] as const,
  /** Acceleration cepat saat elemen keluar */
  exit: [0.4, 0, 1, 1] as const,
  /** Linear-like subtle ease untuk mikro interaksi */
  tactile: [0.25, 0.1, 0.25, 1] as const,
  /** Snappy spring ease untuk alert dan dialog highlight */
  springSnappy: [0.34, 1.56, 0.64, 1] as const,
} as const;

export const MOTION_EASE = MOTION_EASING;

export const TRANSITION_PRESETS = {
  micro: {
    duration: MOTION_DURATION.micro,
    ease: MOTION_EASING.tactile,
  } satisfies Transition,
  hover: {
    duration: MOTION_DURATION.hover,
    ease: MOTION_EASING.standard,
  } satisfies Transition,
  dropdown: {
    duration: MOTION_DURATION.dropdown,
    ease: MOTION_EASING.standard,
  } satisfies Transition,
  modal: {
    duration: MOTION_DURATION.modal,
    ease: MOTION_EASING.standard,
  } satisfies Transition,
  morph: {
    duration: MOTION_DURATION.morph,
    ease: MOTION_EASING.standard,
  } satisfies Transition,
  page: {
    duration: MOTION_DURATION.page,
    ease: MOTION_EASING.standard,
  } satisfies Transition,
  instant: {
    duration: 0,
  } satisfies Transition,
} as const;

export const REDUCED_MOTION_TRANSITION = TRANSITION_PRESETS.instant;

export const HOVER_PRESETS = {
  subtleLift: { y: -2, transition: TRANSITION_PRESETS.hover },
  subtleScale: { scale: 1.01, transition: TRANSITION_PRESETS.hover },
  tactileTap: { scale: 0.985, transition: TRANSITION_PRESETS.micro },
  buttonHover: { scale: 1.015, transition: TRANSITION_PRESETS.micro },
  buttonTap: { scale: 0.975, transition: TRANSITION_PRESETS.micro },
} as const;

export const ENTRANCE_VARIANTS = {
  fadeUp: {
    hidden: { opacity: 0, y: 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: TRANSITION_PRESETS.page,
    },
    exit: {
      opacity: 0,
      y: -6,
      transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,

  fadeOnly: {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: TRANSITION_PRESETS.page,
    },
    exit: {
      opacity: 0,
      transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,

  scaleFade: {
    hidden: { opacity: 0, scale: 0.97 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: TRANSITION_PRESETS.modal,
    },
    exit: {
      opacity: 0,
      scale: 0.98,
      transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,

  slideRight: {
    hidden: { opacity: 0, x: 24 },
    visible: {
      opacity: 1,
      x: 0,
      transition: TRANSITION_PRESETS.modal,
    },
    exit: {
      opacity: 0,
      x: 24,
      transition: { duration: MOTION_DURATION.dropdown, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,

  slideLeft: {
    hidden: { opacity: 0, x: -16 },
    visible: {
      opacity: 1,
      x: 0,
      transition: TRANSITION_PRESETS.page,
    },
    exit: {
      opacity: 0,
      x: -12,
      transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,

  messageBubble: {
    hidden: { opacity: 0, y: 8, scale: 0.985 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: TRANSITION_PRESETS.dropdown,
    },
    exit: {
      opacity: 0,
      transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,

  staggerItem: {
    hidden: { opacity: 0, y: 8 },
    visible: {
      opacity: 1,
      y: 0,
      transition: TRANSITION_PRESETS.page,
    },
    exit: {
      opacity: 0,
      y: -4,
      transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASING.exit },
    },
  } satisfies Variants,
} as const;

export const DRAWER_SIDE_VARIANTS = {
  right: {
    hidden: { x: '100%', opacity: 0 },
    visible: { x: 0, opacity: 1, transition: TRANSITION_PRESETS.modal },
    exit: { x: '100%', opacity: 0, transition: { duration: MOTION_DURATION.dropdown, ease: MOTION_EASING.exit } },
  },
  left: {
    hidden: { x: '-100%', opacity: 0 },
    visible: { x: 0, opacity: 1, transition: TRANSITION_PRESETS.modal },
    exit: { x: '-100%', opacity: 0, transition: { duration: MOTION_DURATION.dropdown, ease: MOTION_EASING.exit } },
  },
} as const;

export const INTERACTION_PRESETS = HOVER_PRESETS;

export type MotionPresetKey = keyof typeof TRANSITION_PRESETS;

export function getMinimalVariants(variants: Variants): Variants {
  const hidden = variants.hidden;
  const visible = variants.visible;
  const exit = variants.exit;
  return {
    hidden: typeof hidden === 'object' ? { opacity: 0 } : hidden,
    visible: typeof visible === 'object' ? { opacity: 1, transition: TRANSITION_PRESETS.instant } : visible,
    exit: typeof exit === 'object' ? { opacity: 0, transition: TRANSITION_PRESETS.instant } : exit,
  };
}

export function resolveTransition(preset: Transition, isMinimal: boolean): Transition {
  return isMinimal ? TRANSITION_PRESETS.instant : preset;
}

export function getMotionPreferenceProps(isMinimal: boolean) {
  return isMinimal ? { initial: false, animate: false, transition: TRANSITION_PRESETS.instant } : {};
}

export function interpolateCountUp(progress: number, target: number): number {
  return Math.round(target * Math.min(1, Math.max(0, progress)));
}

export function sanitizeMotionMode(raw: string | null | undefined): MotionMode {
  return raw === 'minimal' ? 'minimal' : 'standard';
}
