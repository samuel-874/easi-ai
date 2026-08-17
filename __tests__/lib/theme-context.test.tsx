import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { ThemeProvider, useTheme } from '@/lib/theme-context';
import { LightColors } from '@/constants/colors';

const mockSetTheme = jest.fn().mockResolvedValue(undefined);

jest.mock('../../lib/services/settings-service', () => {
  return {
    SettingsService: class MockSettingsService {
      getThemeSync() {
        return 'light';
      }
      getTheme() {
        return Promise.resolve('light');
      }
      setTheme(theme: string) {
        return mockSetTheme(theme);
      }
    },
  };
});

function ConsumerComponent() {
  const { theme, resolvedTheme, colors, toggleTheme } = useTheme();
  return (
    <Text testID="theme-consumer" onPress={() => toggleTheme()}>
      {JSON.stringify({ theme, resolvedTheme, primaryColor: colors.primary })}
    </Text>
  );
}

describe('Theme Context (lib/theme-context.tsx)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should provide default theme values and colors to consumers', async () => {
    let root: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(
        <ThemeProvider>
          <ConsumerComponent />
        </ThemeProvider>
      );
    });

    const textNode = root!.root.findByType(Text);
    const data = JSON.parse(textNode.props.children);
    expect(data.theme).toBe('light');
    expect(data.resolvedTheme).toBe('light');
    expect(data.primaryColor).toBe(LightColors.primary);
  });

  it('should toggle theme when toggleTheme is called', async () => {
    let root: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(
        <ThemeProvider>
          <ConsumerComponent />
        </ThemeProvider>
      );
    });

    const textNode = root!.root.findByType(Text);
    await act(async () => {
      await textNode.props.onPress();
    });

    expect(mockSetTheme).toHaveBeenCalledWith('dark');
  });

  it('should throw error when useTheme hook is consumed outside ThemeProvider', () => {
    let thrownError: any = null;
    const ComponentOutside = () => {
      try {
        useTheme();
      } catch (e) {
        thrownError = e;
      }
      return null;
    };

    act(() => {
      renderer.create(<ComponentOutside />);
    });

    expect(thrownError).toBeDefined();
    expect(thrownError?.message).toBe('useTheme must be used within ThemeProvider');
  });
});
