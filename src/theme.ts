import { Dimensions, Platform } from 'react-native';

export const isTV = Platform.isTV;

export const colors = {
  bg: '#050608',
  surface: '#101318',
  surface2: '#171B22',
  border: '#232833',
  text: '#FFFFFF',
  textDim: '#9AA1AC',
  textFaint: '#5D6470',
  accent: '#5CC8FA',
  accentDark: '#0E3A52',
  live: '#FF4D4D',
  star: '#FFC83D',
  error: '#FF7A7A',
};

// TV screens are viewed from a distance: scale everything up.
const tvScale = (() => {
  if (!isTV) return 1;
  const { width } = Dimensions.get('window');
  // tvOS reports 1920 points, Android TV usually 960 dp
  return width >= 1600 ? 1.6 : 0.9;
})();

export const s = (n: number) => Math.round(n * tvScale);

export const radius = { sm: s(10), md: s(14), lg: s(20), pill: 999 };

export const font = {
  hero: s(isTV ? 40 : 36),
  h1: s(26),
  h2: s(20),
  body: s(15),
  small: s(13),
  tiny: s(11),
};

export const layout = {
  padX: isTV ? s(48) : 18,
  posterW: isTV ? s(150) : 118,
  get posterH() {
    return Math.round(this.posterW * 1.5);
  },
  liveCardW: isTV ? s(220) : 170,
};
