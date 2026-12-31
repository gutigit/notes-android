// src/dom.ts
import React from 'react';
import { Platform, TextInput } from 'react-native';
import { FontKey } from './model';

export const COMPACT_MAX_H = 140;

export function fontOf(f?: FontKey) {
  return f === 'serif'
    ? Platform.select({ web: 'Georgia, serif', android: 'serif', default: 'Georgia' })
    : f === 'mono'
      ? Platform.select({ web: 'monospace', android: 'monospace', default: 'Courier' })
      : undefined;
}

export function syncWebTextareaHeight(el: unknown, expand: boolean) {
  if (Platform.OS !== 'web' || !el) return;
  const dom = el as { style?: { height: string; overflowY: string }; scrollHeight?: number };
  if (!dom.style) return;
  dom.style.height = 'auto';
  const raw = Math.max(32, dom.scrollHeight ?? 32);
  if (expand || raw <= COMPACT_MAX_H) {
    dom.style.height = `${raw}px`;
    dom.style.overflowY = 'hidden';
  } else {
    dom.style.height = `${COMPACT_MAX_H}px`;
    dom.style.overflowY = 'auto';
  }
}

export function focusInput(el: React.ComponentRef<typeof TextInput>) {
  if (Platform.OS === 'web') {
    (el as unknown as { focus: (opts?: { preventScroll?: boolean }) => void }).focus({
      preventScroll: true,
    });
    return;
  }
  el.focus();
}

