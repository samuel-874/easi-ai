// Easi Design System — Light & Dark Mode Token Palettes

export const LightColors = {
  // Brand
  primary: '#2D1F8F',
  primaryDark: '#1E1464',
  primaryLight: '#4B3BC7',
  primaryMuted: '#EDE9FF',
  primarySurface: '#F3F1FF',

  // Accent — lime/chartreuse
  accent: '#BDFA2A',
  accentDark: '#9CCF00',

  // Backgrounds
  bg: '#FFFFFF',
  bgSurface: '#F8F7FD',
  bgCard: '#FFFFFF',
  bgMuted: '#F3F1FF',
  bgInput: '#F5F4FB',
  background: '#FFFFFF',

  // Text
  textPrimary: '#0F0D1E',
  textSecondary: '#6B6888',
  textMuted: '#A8A5C0',
  textInverse: '#FFFFFF',
  text: '#0F0D1E',

  // Borders
  border: '#ECEAF5',
  borderMedium: '#D8D5EE',

  // Chat bubbles
  bubbleUser: '#2D1F8F',
  bubbleAI: '#F3F1FF',

  // Status
  accentGreen: '#00B870',
  accentGreenLight: '#E6F9F2',
  accentAmber: '#F59E0B',
  accentAmberLight: '#FFF8E7',
  accentRed: '#EF4444',
  accentRedLight: '#FEF2F2',

  // Misc
  white: '#FFFFFF',
  black: '#0F0D1E',
  shadow: 'rgba(45, 31, 143, 0.08)',
};

export const DarkColors: typeof LightColors = {
  // Brand
  primary: '#6C5CE7',
  primaryDark: '#4834D4',
  primaryLight: '#A29BFE',
  primaryMuted: '#1E1A3A',
  primarySurface: '#242047',

  // Accent — lime/chartreuse
  accent: '#BDFA2A',
  accentDark: '#9CCF00',

  // Backgrounds
  bg: '#0B0A16',
  bgSurface: '#121124',
  bgCard: '#181630',
  bgMuted: '#242047',
  bgInput: '#181630',
  background: '#0B0A16',

  // Text
  textPrimary: '#FFFFFF',
  textSecondary: '#A8A5C0',
  textMuted: '#6B6888',
  textInverse: '#0F0D1E',
  text: '#FFFFFF',

  // Borders
  border: '#242047',
  borderMedium: '#383363',

  // Chat bubbles
  bubbleUser: '#6C5CE7',
  bubbleAI: '#242047',

  // Status
  accentGreen: '#00D682',
  accentGreenLight: '#103328',
  accentAmber: '#FBBF24',
  accentAmberLight: '#3B2F14',
  accentRed: '#F87171',
  accentRedLight: '#3B1E1E',

  // Misc
  white: '#FFFFFF',
  black: '#0F0D1E',
  shadow: 'rgba(0, 0, 0, 0.4)',
};

export const Colors = {
  light: LightColors,
  dark: DarkColors,
  ...LightColors,
};
