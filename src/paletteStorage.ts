// src/paletteStorage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HeadingColor, isColorSlots, PALETTE_STORAGE_KEY } from './model';

export async function loadColorSlots(): Promise<HeadingColor[] | null> {
  try {
    const raw = await AsyncStorage.getItem(PALETTE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isColorSlots(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveColorSlots(slots: HeadingColor[]): Promise<void> {
  await AsyncStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(slots));
}
