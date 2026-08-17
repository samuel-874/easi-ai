import { LightColors, DarkColors } from '@/constants/colors';
import { useTheme } from '@/lib/theme-context';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof LightColors
) {
  const { theme } = useTheme();
  const colorFromProps = props[theme];

  if (colorFromProps) {
    return colorFromProps;
  } else {
    return theme === 'dark' ? DarkColors[colorName] : LightColors[colorName];
  }
}
