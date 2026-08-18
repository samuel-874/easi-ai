import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { ProductTourProvider, useProductTour } from '@/lib/product-tour-context';

jest.mock('@/lib/services/product-tour-service', () => {
  let hasSeen = false;
  return {
    ProductTourService: jest.fn().mockImplementation(() => ({
      hasSeenTour: jest.fn(async () => hasSeen),
      setTourCompleted: jest.fn(async () => {
        hasSeen = true;
      }),
      resetTour: jest.fn(async () => {
        hasSeen = false;
      }),
    })),
  };
});

function ConsumerComponent() {
  const { isTourVisible, openTour, closeTour, activeStep, setActiveStep } = useProductTour();
  return (
    <>
      <Text testID="tour-status">{isTourVisible ? 'visible' : 'hidden'}</Text>
      <Text testID="active-step">{activeStep}</Text>
      <TouchableOpacity testID="open-btn" onPress={() => openTour(2)} />
      <TouchableOpacity testID="close-btn" onPress={() => closeTour(true)} />
      <TouchableOpacity testID="set-step-btn" onPress={() => setActiveStep(1)} />
    </>
  );
}

describe('ProductTourProvider (lib/product-tour-context.tsx)', () => {
  it('should provide tour visibility state and open/close controls', async () => {
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(
        <ProductTourProvider>
          <ConsumerComponent />
        </ProductTourProvider>
      );
    });

    const statusText = root!.root.findByProps({ testID: 'tour-status' });
    expect(statusText.props.children).toBe('hidden');

    const openBtn = root!.root.findByProps({ testID: 'open-btn' });
    act(() => {
      openBtn.props.onPress();
    });

    expect(root!.root.findByProps({ testID: 'tour-status' }).props.children).toBe('visible');
    expect(root!.root.findByProps({ testID: 'active-step' }).props.children).toBe(2);

    const closeBtn = root!.root.findByProps({ testID: 'close-btn' });
    await act(async () => {
      await closeBtn.props.onPress();
    });

    expect(root!.root.findByProps({ testID: 'tour-status' }).props.children).toBe('hidden');
  });

  it('should allow manually updating activeStep', () => {
    let root: renderer.ReactTestRenderer;

    act(() => {
      root = renderer.create(
        <ProductTourProvider>
          <ConsumerComponent />
        </ProductTourProvider>
      );
    });

    const setStepBtn = root!.root.findByProps({ testID: 'set-step-btn' });
    act(() => {
      setStepBtn.props.onPress();
    });

    expect(root!.root.findByProps({ testID: 'active-step' }).props.children).toBe(1);
  });
});
