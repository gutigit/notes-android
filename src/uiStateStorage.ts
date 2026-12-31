// src/uiStateStorage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';

export const UI_STATE_STORAGE_KEY = 'notes_editor_ui_v1';

export type PersistedViewMode = 'heads' | 'compact' | 'all';

export interface PersistedUiState {
  selId: string;
  viewMode: PersistedViewMode;
  scrollY: number;
}

function isViewMode(value: unknown): value is PersistedViewMode {
  return value === 'heads' || value === 'compact' || value === 'all';
}

function isPersistedUiState(value: unknown): value is PersistedUiState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.selId === 'string' &&
    isViewMode(v.viewMode) &&
    typeof v.scrollY === 'number' &&
    Number.isFinite(v.scrollY) &&
    v.scrollY >= 0
  );
}

export async function loadUiState(): Promise<PersistedUiState | null> {
  try {
    const raw = await AsyncStorage.getItem(UI_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isPersistedUiState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveUiState(state: PersistedUiState): Promise<void> {
  const safeScrollY = Number.isFinite(state.scrollY) && state.scrollY >= 0 ? state.scrollY : 0;
  const payload: PersistedUiState = {
    selId: state.selId,
    viewMode: state.viewMode,
    scrollY: safeScrollY,
  };
  await AsyncStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(payload));
}

