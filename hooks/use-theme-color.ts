import { LightColors, DarkColors } from '@/constants/colors';
import { useTheme } from '@/lib/theme-context';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof LightColors
) {
  const { resolvedTheme } = useTheme();
  const colorFromProps = props[resolvedTheme];

  if (colorFromProps) {
    return colorFromProps;
  } else {
    return resolvedTheme === 'dark' ? DarkColors[colorName] : LightColors[colorName];
  }
}
