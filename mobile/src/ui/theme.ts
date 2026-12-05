// The one place colours are defined for the app UI. Screens read them with useTheme(); nothing else hard-codes a colour.
// Redesign (Taha's decision, 2026-12-05): solid "Clinical Studio" light palette (default) and "Obsidian Clinical" dark palette,
// from the references in docs/design. No translucent glass: surfaces are solid with 1px borders.
// "scene" is kept for the unused result card. The 3D body sits on `stageBg`, which now follows light or dark mode.
import type { ViewStyle } from 'react-native';

export interface Palette {
  /** gradient behind every screen: top-left -> bottom-right */
  /** gradient behind every screen, left to right (light) or top to bottom (dark) */
  gradient: readonly [string, string, string];
  /** true when the cards are (nearly) opaque, so a drop shadow can be drawn without showing through them */
  opaqueCards: boolean;
  text: string;
  muted: string;
  /** brand colour for icons and decoration */
  accent: string;
  /** brand colour for filled buttons: from -> to (text on it is onAccent) */
  accentFrom: string;
  accentFill: string;
  /** brand colour for text on a glass card */
  accentText: string;
  accentTint: string;
  onAccent: string;
  /** the selected body region: its chip, the tap label and the dot on the body */
  pin: string;
  glassFill: string;
  glassBorder: string;
  /** flat card fill (no blur): used for everything that is not a floating layer */
  cardFill: string;
  /** more transparent card fill of the dashboard: the colours of the background show through */
  dashFill: string;
  surface: string;
  /** frosted fill of the chat sheet: translucent, drawn over a blur (as the glass cards of the dark reference) */
  sheet: string;
  /** the same sheet when no blur can be drawn: nearly solid, so the text stays clear */
  sheetFallback: string;
  /** solid fill of small popovers (language menu, colour guide) and of the banner on the body */
  menuFill: string;
  /** fill of a bot message bubble (neutral) */
  bubble: string;
  /** fill of the pills of the bottom bar: solid grey (light) or deep blue (dark); opaque, so the coloured outline behind does not tint it */
  navFill: string;
  /** fill of the floating controls that sit over the 3D body */
  controlFill: string;
  page: string;
  /** background of the top bar and of a selected chip */
  chrome: string;
  line: string;
  lineStrong: string;
  track: string;
  /** RED: red flag, SOS and emergency only. Used nowhere else. */
  danger: string;
  dangerDark: string;
  dangerTint: string;
  dangerBorder: string;
  /** WARNING: safety and instruction notes, "not sure" clarifiers, the demo notice, errors. Always with a warning icon. */
  caution: string;
  cautionBase: string;
  cautionTint: string;
  cautionBorder: string;
  /** muscles that may be involved (never red or orange, never a score) */
  involved: string;
  involvedTint: string;
  /** AI-generated content */
  ai: string;
  aiTint: string;
  safe: string;
  /** SAFE / ROUTINE / synced: icons, dots and borders (text uses `safe`) */
  safeBase: string;
  safeTint: string;
  safeBorder: string;
  neutral: string;
  disabled: string;
  disabledText: string;
  scrim: string;
  shadow: string;
  blurTint: 'light' | 'dark';
  /** solid background behind the 3D body (Taha's decision 2026-12-05: replaces the old fixed studio gradient) */
  stageBg: string;
  /** the solid chat/question sheet over the 3D stage */
  sheetSurface: string;
  sheetBorder: string;
  /** assistant message bubble and its 1px border */
  botBubble: string;
  botBubbleBorder: string;
  /** the patient's own reply bubble and the text on it */
  userBubble: string;
  onUserBubble: string;
}

export const lightPalette: Palette = {
  // "Clinical Studio" (Taha's redesign, 2026-12-05): solid off-white canvas, solid white surfaces with 1px borders, clinical teal
  gradient: ['#F4F6F8', '#F4F6F8', '#F4F6F8'],
  opaqueCards: true,
  text: '#0F172A',
  muted: '#475569',
  accent: '#0F766E',
  accentFrom: '#0F766E',
  accentFill: '#0F766E',
  accentText: '#0F766E',
  accentTint: '#E6F4F2',
  onAccent: '#FFFFFF',
  pin: '#0F766E',
  glassFill: '#FFFFFF',
  glassBorder: '#E2E8F0',
  cardFill: '#FFFFFF',
  dashFill: '#FFFFFF',
  surface: '#FFFFFF',
  sheet: '#FFFFFF',
  sheetFallback: '#FFFFFF',
  menuFill: '#FFFFFF',
  bubble: '#F8FAFC',
  navFill: '#EEF2F5',
  controlFill: '#FFFFFF',
  page: '#F4F6F8',
  chrome: '#0F172A',
  line: '#E2E8F0',
  lineStrong: '#CBD5E1',
  track: '#E2E8F0',
  danger: '#DC2626',
  dangerDark: '#B91C1C',
  dangerTint: '#FEF2F2',
  dangerBorder: '#FECACA',
  // warning: #D97706 for icons, borders and fills; text on the warning fill uses the darker amber so it stays readable (4.5:1)
  caution: '#92400E',
  cautionBase: '#D97706',
  cautionTint: '#FFFBEB',
  cautionBorder: '#FDE68A',
  involved: '#0E7490',
  involvedTint: '#ECFEFF',
  ai: '#5B3FC4',
  aiTint: '#F3F0FF',
  safe: '#047857',
  safeBase: '#059669',
  safeTint: '#ECFDF5',
  safeBorder: '#A7F3D0',
  neutral: '#F1F5F9',
  disabled: '#E2E8F0',
  disabledText: '#475569',
  scrim: 'rgba(15,23,42,0.45)',
  shadow: '#0F172A',
  blurTint: 'light',
  stageBg: '#F4F6F8',
  sheetSurface: '#FFFFFF',
  sheetBorder: '#E2E8F0',
  botBubble: '#F8FAFC',
  botBubbleBorder: '#E2E8F0',
  userBubble: '#111827',
  onUserBubble: '#FFFFFF',
};

export const darkPalette: Palette = {
  // "Obsidian Clinical": deep obsidian canvas, solid elevated slate cards, medical teal; no translucent glass
  gradient: ['#0B0F17', '#0B0F17', '#0B0F17'],
  opaqueCards: true,
  text: '#F8FAFC',
  muted: '#94A3B8',
  accent: '#14B8A6',
  accentFrom: '#14B8A6',
  accentFill: '#14B8A6',
  accentText: '#2DD4BF',
  accentTint: '#0F2E2C',
  onAccent: '#042F2E',
  pin: '#14B8A6',
  glassFill: '#131A26',
  glassBorder: '#1F2937',
  cardFill: '#131A26',
  dashFill: '#131A26',
  surface: '#1A2232',
  sheet: '#131A26',
  sheetFallback: '#131A26',
  menuFill: '#1A2232',
  bubble: '#1E293B',
  navFill: '#1A2232',
  controlFill: '#131A26',
  page: '#0B0F17',
  chrome: '#14B8A6',
  line: '#1F2937',
  lineStrong: '#334155',
  track: '#1F2937',
  danger: '#F87171',
  dangerDark: '#FCA5A5',
  dangerTint: '#450A0A',
  dangerBorder: '#7F1D1D',
  caution: '#FBBF24',
  cautionBase: '#FBBF24',
  cautionTint: '#451A03',
  cautionBorder: '#78350F',
  involved: '#67E8F9',
  involvedTint: '#0C2A33',
  ai: '#C4B5FD',
  aiTint: '#241D3D',
  safe: '#34D399',
  safeBase: '#34D399',
  safeTint: '#064E3B',
  safeBorder: '#065F46',
  neutral: '#1E293B',
  disabled: '#1F2937',
  disabledText: '#94A3B8',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
  blurTint: 'dark',
  stageBg: '#0B0F17',
  sheetSurface: '#131A26',
  sheetBorder: '#1F2937',
  botBubble: '#1E293B',
  botBubbleBorder: '#334155',
  userBubble: '#14B8A6',
  onUserBubble: '#042F2E',
};

/** Kept for the unused result card; the symptom flow itself follows the app's light or dark palette. */
export const scenePalette: Palette = { ...darkPalette };

/** The 3D body's light background as a gradient stop list (kept for older callers); screens should use `colors.stageBg`. */
export const studio = ['#F4F6F8', '#F4F6F8', '#F4F6F8'] as const;

export type Scheme = 'light' | 'dark' | 'scene';
export const palettes: Record<Scheme, Palette> = { light: lightPalette, dark: darkPalette, scene: scenePalette };

/** 8pt grid. */
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
/** Corner radii: 20 to 28 for surfaces. */
export const corner = { card: 26, sheet: 28, pill: 999, tile: 20, button: 999 } as const;
export const MIN_TOUCH = 48;
/** Three text sizes per screen: title, body, caption. */
export const font = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: '800' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '500' },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
} as const;

/** Soft drop shadow. Android draws its elevation shadow through translucent fills as an ugly inner rectangle, so it is only used with opaque cards. */
export function softShadow(p: Palette, strength = 1): ViewStyle {
  return { shadowColor: p.shadow, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1 * strength, shadowRadius: 18, elevation: p.opaqueCards ? Math.round(3 * strength) : 0 };
}
