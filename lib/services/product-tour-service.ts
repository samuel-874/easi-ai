import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { SettingsRepository } from '../repositories/settings-repository';

export const PRODUCT_TOUR_COMPLETED_KEY = 'easi_product_tour_completed';

export class ProductTourService {
  private repo = new SettingsRepository();

  /**
   * Checks if the user has completed or dismissed the product tour.
   */
  public async hasSeenTour(): Promise<boolean> {
    try {
      if (Platform.OS === 'web') {
        const val = typeof localStorage !== 'undefined' ? localStorage.getItem(PRODUCT_TOUR_COMPLETED_KEY) : null;
        if (val !== null) return val === 'true';
      } else {
        const val = await SecureStore.getItemAsync(PRODUCT_TOUR_COMPLETED_KEY);
        if (val !== null) return val === 'true';
      }
    } catch (e) {
      console.warn('[PRODUCT_TOUR_SERVICE] hasSeenTour SecureStore error:', e);
    }

    try {
      const dbVal = await this.repo.getSetting(PRODUCT_TOUR_COMPLETED_KEY, 'false');
      return dbVal === 'true';
    } catch (e) {
      console.warn('[PRODUCT_TOUR_SERVICE] hasSeenTour SQLite error:', e);
      return false;
    }
  }

  /**
   * Marks the product tour as completed.
   */
  public async setTourCompleted(): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(PRODUCT_TOUR_COMPLETED_KEY, 'true');
        }
      } else {
        await SecureStore.setItemAsync(PRODUCT_TOUR_COMPLETED_KEY, 'true');
      }
    } catch (e) {
      console.warn('[PRODUCT_TOUR_SERVICE] setTourCompleted SecureStore error:', e);
    }

    try {
      await this.repo.setSetting(PRODUCT_TOUR_COMPLETED_KEY, 'true');
    } catch (e) {
      console.warn('[PRODUCT_TOUR_SERVICE] setTourCompleted SQLite error:', e);
    }
  }

  /**
   * Resets the product tour status so it can be replayed.
   */
  public async resetTour(): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(PRODUCT_TOUR_COMPLETED_KEY);
        }
      } else {
        await SecureStore.deleteItemAsync(PRODUCT_TOUR_COMPLETED_KEY);
      }
    } catch (e) {
      console.warn('[PRODUCT_TOUR_SERVICE] resetTour SecureStore error:', e);
    }

    try {
      await this.repo.setSetting(PRODUCT_TOUR_COMPLETED_KEY, 'false');
    } catch (e) {
      console.warn('[PRODUCT_TOUR_SERVICE] resetTour SQLite error:', e);
    }
  }
}
