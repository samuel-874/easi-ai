import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity, Modal } from 'react-native';
import ProductTourModal from '@/components/product-tour-modal';
import * as Haptics from 'expo-haptics';

// Mock theme context
jest.mock('@/lib/theme-context', () => {
  const { LightColors } = require('@/constants/colors');
  return {
    useTheme: () => ({
      theme: 'light',
      resolvedTheme: 'light',
      colors: LightColors,
      setTheme: jest.fn(),
      toggleTheme: jest.fn(),
    }),
  };
});

// Mock auth context
jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'test-user-id' },
    profile: {
      first_name: 'John',
      last_name: 'Doe',
      account_number: '9153065907',
      bank_name: 'Easi Bank',
      tier: 'Tier 1',
    },
  }),
}));

// Mock Clipboard
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
  getStringAsync: jest.fn().mockResolvedValue('9153065907'),
}));

describe('ProductTourModal Component (components/product-tour-modal.tsx)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('should render modal with first step (Hold Account Number to Copy)', () => {
    const onClose = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(<ProductTourModal visible={true} onClose={onClose} />);
    });

    const modal = root!.root.findByType(Modal);
    expect(modal.props.visible).toBe(true);

    const texts = root!.root.findAllByType(Text).map((t: any) => t.props.children);
    const hasStep1Title = texts.some((t: any) =>
      typeof t === 'string' && t.includes('Hold Account Number to Copy')
    );
    expect(hasStep1Title).toBe(true);

    act(() => {
      root.unmount();
    });
  });

  it('should not render anything when visible is false', () => {
    const onClose = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(<ProductTourModal visible={false} onClose={onClose} />);
    });

    const modals = root!.root.findAllByType(Modal);
    expect(modals.length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('should call onClose(true) when Skip button is pressed', () => {
    const onClose = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(<ProductTourModal visible={true} onClose={onClose} />);
    });

    // Find skip button
    const skipBtn = root!.root.findByProps({ testID: 'tour-skip-btn' });
    expect(skipBtn).toBeDefined();

    act(() => {
      skipBtn.props.onPress();
    });

    expect(onClose).toHaveBeenCalledWith(true);

    act(() => {
      root.unmount();
    });
  });

  it('should advance to next step when Next button is pressed', () => {
    const onClose = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(<ProductTourModal visible={true} onClose={onClose} />);
    });

    const nextBtn = root!.root.findByProps({ testID: 'tour-next-btn' });
    expect(nextBtn).toBeDefined();

    act(() => {
      nextBtn.props.onPress();
    });

    const textsAfterNext = root!.root.findAllByType(Text).map((t: any) => t.props.children);
    const hasStep2Title = textsAfterNext.some((t: any) =>
      typeof t === 'string' && t.includes('Natural Language Transfers')
    );
    expect(hasStep2Title).toBe(true);

    act(() => {
      root.unmount();
    });
  });

  it('should trigger onTryPrompt when demo prompt is tapped on step 2', () => {
    const onClose = jest.fn();
    const onTryPrompt = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(
        <ProductTourModal
          visible={true}
          initialStep={1}
          onClose={onClose}
          onTryPrompt={onTryPrompt}
        />
      );
    });

    const tryPromptBtn = root!.root.findByProps({ testID: 'tour-try-prompt-btn' });
    expect(tryPromptBtn).toBeDefined();

    act(() => {
      tryPromptBtn.props.onPress();
    });

    expect(onClose).toHaveBeenCalledWith(true);
    expect(onTryPrompt).toHaveBeenCalledWith('send 2k to 9153065907 opay');

    act(() => {
      root.unmount();
    });
  });
});
