// DASKIP design tokens — "Baby Blue on Deep Black" (1:1 from the DASKIP web app / tvOS spec).
import { Dimensions, Platform, type TextStyle } from 'react-native';

export const isTV = Platform.isTV;

export const colors = {
  bg: '#070708',
  card: '#111113',
  elevated: '#131316',
  primary: '#61C9FA',
  onPrimary: '#070708',
  live: '#F23636',
  secondary: '#1D1D20',
  accentSurface: '#222225',
  muted: '#A4A4AD',
  border: '#242428',
  field: '#2C2C30',
  destructive: '#E25050',
  star: '#FCD34D',
  warning: '#FBBF24',
  // legacy names used across screens
  surface: '#111113',
  surface2: '#1D1D20',
  text: '#FFFFFF',
  textDim: '#A4A4AD',
  textFaint: 'rgba(255,255,255,0.35)',
  accent: '#61C9FA',
  accentDark: 'rgba(97,201,250,0.16)',
  error: '#E25050',
};

export const white = (o: number) => `rgba(255,255,255,${o})`;
export const primary = (o: number) => `rgba(97,201,250,${o})`;
export const black = (o: number) => `rgba(0,0,0,${o})`;
export const bgA = (o: number) => `rgba(7,7,8,${o})`;

// Web pixels are the base unit. Phones use them 1:1; TVs scale like the web app at 1920 px
// (×1.25): tvOS reports 1920 pt, Android TV 960 dp.
const tvScale = (() => {
  if (!isTV) return 1;
  const { width } = Dimensions.get('window');
  return width / 1536;
})();

export const s = (n: number) => Math.round(n * tvScale * 10) / 10;

export const radius = { sm: s(12), md: s(18), lg: s(26), card: s(20), row: s(14), pill: 999 };

type Weight = 400 | 500 | 600 | 700 | 800;
const SORA: Record<Weight, string> = { 400: 'Sora_400Regular', 500: 'Sora_500Medium', 600: 'Sora_600SemiBold', 700: 'Sora_700Bold', 800: 'Sora_800ExtraBold' };
const MANROPE: Record<Weight, string> = {
  400: 'Manrope_400Regular',
  500: 'Manrope_500Medium',
  600: 'Manrope_600SemiBold',
  700: 'Manrope_700Bold',
  800: 'Manrope_800ExtraBold',
};

/** Sora — titles, numbers, logo-like text */
export const display = (size: number, weight: Weight = 700): TextStyle => ({ fontFamily: SORA[weight], fontSize: s(size) });
/** Manrope — everything else */
export const body = (size: number, weight: Weight = 400): TextStyle => ({ fontFamily: MANROPE[weight], fontSize: s(size) });

export const font = {
  hero: s(isTV ? 72 : 41.6),
  h1: s(30),
  h2: s(18),
  body: s(14),
  small: s(12.5),
  tiny: s(10.5),
};

export const layout = {
  padX: isTV ? s(64) : 20,
  posterW: isTV ? s(208) : 144,
  get posterH() {
    return Math.round(this.posterW * 1.5);
  },
  liveCardW: isTV ? s(248) : 224,
  rowGap: isTV ? s(20) : 16,
};
