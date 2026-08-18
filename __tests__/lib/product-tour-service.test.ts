import { ProductTourService, PRODUCT_TOUR_COMPLETED_KEY } from '@/lib/services/product-tour-service';
import * as SecureStore from 'expo-secure-store';

const mockSettingsStore = new Map<string, string>();
jest.mock('@/lib/repositories/settings-repository', () => {
  return {
    SettingsRepository: jest.fn().mockImplementation(() => ({
      getSetting: jest.fn(async (key: string, defaultValue: string = '') => {
        return mockSettingsStore.get(key) ?? defaultValue;
      }),
      setSetting: jest.fn(async (key: string, value: string) => {
        mockSettingsStore.set(key, value);
      }),
    })),
  };
});

describe('ProductTourService (lib/services/product-tour-service.ts)', () => {
  let service: ProductTourService;

  beforeEach(() => {
    mockSettingsStore.clear();
    service = new ProductTourService();
  });

  it('should default hasSeenTour to false when key is not set', async () => {
    const hasSeen = await service.hasSeenTour();
    expect(hasSeen).toBe(false);
  });

  it('should mark tour as completed and return true on hasSeenTour', async () => {
    await service.setTourCompleted();
    const hasSeen = await service.hasSeenTour();
    expect(hasSeen).toBe(true);
  });

  it('should reset tour status back to false', async () => {
    await service.setTourCompleted();
    expect(await service.hasSeenTour()).toBe(true);

    await service.resetTour();
    const hasSeen = await service.hasSeenTour();
    expect(hasSeen).toBe(false);
  });

  it('should fallback to SQLite when SecureStore returns null', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(null);
    mockSettingsStore.set(PRODUCT_TOUR_COMPLETED_KEY, 'true');

    const hasSeen = await service.hasSeenTour();
    expect(hasSeen).toBe(true);
  });
});
