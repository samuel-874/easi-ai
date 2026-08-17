import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import { PinInput, PinInputRef } from '@/components/ui/pin-input';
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

describe('PinInput Component (components/ui/pin-input.tsx)', () => {
  it('should render hidden TextInput and visual dots', () => {
    const onChange = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(<PinInput value="" onChange={onChange} length={6} />);
    });

    const inputs = root!.root.findAllByType(TextInput);
    expect(inputs.length).toBe(1);
    expect(inputs[0].props.maxLength).toBe(6);
  });

  it('should call onChange and onComplete when full pin is entered', () => {
    const onChange = jest.fn();
    const onComplete = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(
        <PinInput
          value=""
          onChange={onChange}
          onComplete={onComplete}
          length={4}
        />
      );
    });

    const input = root!.root.findByType(TextInput);
    act(() => {
      input.props.onChangeText('1234');
    });

    expect(onChange).toHaveBeenCalledWith('1234');
    expect(onComplete).toHaveBeenCalledWith('1234');
  });

  it('should sanitize non-numeric characters from input', () => {
    const onChange = jest.fn();
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(
        <PinInput value="" onChange={onChange} length={4} />
      );
    });

    const input = root!.root.findByType(TextInput);
    act(() => {
      input.props.onChangeText('12ab34');
    });

    expect(onChange).toHaveBeenCalledWith('1234');
  });

  it('should trigger error haptic when error prop is true', () => {
    const onChange = jest.fn();

    act(() => {
      renderer.create(<PinInput value="123456" onChange={onChange} error={true} />);
    });

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Error
    );
  });

  it('should support imperative handle via inputRef (clear, focus, blur)', () => {
    const onChange = jest.fn();
    const ref = { current: null as PinInputRef | null };

    act(() => {
      renderer.create(<PinInput value="123" onChange={onChange} inputRef={ref} />);
    });

    expect(ref.current).toBeDefined();
    expect(typeof ref.current?.focus).toBe('function');
    expect(typeof ref.current?.blur).toBe('function');
    expect(typeof ref.current?.clear).toBe('function');

    act(() => {
      ref.current?.clear();
    });
    expect(onChange).toHaveBeenCalledWith('');
  });
});
