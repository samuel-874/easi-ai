import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { ProductTourService } from './services/product-tour-service';

interface ProductTourContextValue {
  isTourVisible: boolean;
  openTour: (initialStep?: number) => void;
  closeTour: (completed?: boolean) => Promise<void>;
  checkAndAutoPromptTour: () => Promise<boolean>;
  activeStep: number;
  setActiveStep: (step: number) => void;
}

const ProductTourContext = createContext<ProductTourContextValue | undefined>(undefined);

export function ProductTourProvider({ children }: { children: React.ReactNode }) {
  const [isTourVisible, setIsTourVisible] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [service] = useState(() => new ProductTourService());

  const openTour = useCallback((initialStep: number = 0) => {
    setActiveStep(initialStep);
    setIsTourVisible(true);
  }, []);

  const closeTour = useCallback(async (completed: boolean = true) => {
    setIsTourVisible(false);
    if (completed) {
      await service.setTourCompleted();
    }
  }, [service]);

  const checkAndAutoPromptTour = useCallback(async (): Promise<boolean> => {
    const hasSeen = await service.hasSeenTour();
    if (!hasSeen) {
      openTour(0);
      return true;
    }
    return false;
  }, [service, openTour]);

  return (
    <ProductTourContext.Provider
      value={{
        isTourVisible,
        openTour,
        closeTour,
        checkAndAutoPromptTour,
        activeStep,
        setActiveStep,
      }}
    >
      {children}
    </ProductTourContext.Provider>
  );
}

export function useProductTour() {
  const context = useContext(ProductTourContext);
  if (!context) {
    throw new Error('useProductTour must be used within a ProductTourProvider');
  }
  return context;
}
