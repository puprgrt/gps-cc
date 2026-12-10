/**
 * Design System Tokens & Theme Constants
 * Garut Public Service AI Command Center (GPS-CC) — PUPR & Kabupaten Garut Light Theme
 */

export const THEME_COLORS = {
  garutBlue: '#0F4C81',
  garutNavy: '#0B3A63',
  garutGreen: '#2E7D32',
  garutGold: '#F4B400',
  danger: '#DC2626',
  warning: '#D97706',
  success: '#16A34A',
  info: '#0284C7',
  bgLight: '#F4F6F9',
  cardLight: '#FFFFFF',
  bgDark: '#0D1117',
  cardDark: '#161B22',
  glass: 'rgba(255, 255, 255, 0.96)',
  glassBorder: '#E2E8F0',
} as const;

export const THEME_SPACING = {
  xs: '0.25rem', // 4px
  sm: '0.5rem',  // 8px
  md: '1rem',    // 16px
  lg: '1.5rem',  // 24px
  xl: '2rem',    // 32px
  '2xl': '3rem', // 48px
} as const;

export const THEME_RADIUS = {
  none: '0px',
  xs: '0.25rem',  // 4px
  sm: '0.375rem', // 6px
  md: '0.5rem',   // 8px
  lg: '0.75rem',  // 12px
  xl: '1rem',     // 16px
  '2xl': '1.5rem',// 24px
  full: '9999px',
} as const;

export const THEME_SHADOWS = {
  glass: '0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)',
  glow: '0 4px 16px rgba(15, 76, 129, 0.12)',
  card: '0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)',
  panel: '0 4px 20px rgba(15, 23, 42, 0.06)',
} as const;

export const THEME_BADGES = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
} as const;

export const THEME_CONFIG = {
  colors: THEME_COLORS,
  spacing: THEME_SPACING,
  radius: THEME_RADIUS,
  shadows: THEME_SHADOWS,
  badges: THEME_BADGES,
} as const;

export default THEME_CONFIG;
