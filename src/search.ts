// src/search.ts
import { getNoteTitle, Note } from './model';

export type SearchHit = {
  noteId: string;
  blockId: string;
  kind: 'heading' | 'text';
  text: string;
  noteTitle: string;
};

function makeSnippet(raw: string, needle: string): string {
  const flat = raw.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const idx = flat.toLowerCase().indexOf(needle);
  if (idx < 0 || flat.length <= 90) return flat;
  const start = Math.max(0, idx - 30);
  const end = Math.min(flat.length, idx + needle.length + 50);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < flat.length ? '…' : '';
  return prefix + flat.slice(start, end) + suffix;
}

export function findSearchHits(notes: Note[], rawQuery: string): SearchHit[] {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return [];
  const hits: SearchHit[] = [];
  for (const note of notes) {
    const noteTitle = getNoteTitle(note);
    for (const b of note.blocks) {
      if (b.type !== 'heading' && b.type !== 'text') continue;
      if (!b.text.toLowerCase().includes(trimmed)) continue;
      hits.push({
        noteId: note.id,
        blockId: b.id,
        kind: b.type,
        text:
          b.type === 'heading'
            ? b.text.trim() || 'Без заголовка'
            : makeSnippet(b.text, trimmed),
        noteTitle,
      });
    }
  }
  return hits;
}

export function getAllHeadings(notes: Note[]): SearchHit[] {
  const list: SearchHit[] = [];
  for (const note of notes) {
    const noteTitle = getNoteTitle(note);
    for (const b of note.blocks) {
      if (b.type !== 'heading') continue;
      list.push({
        noteId: note.id,
        blockId: b.id,
        kind: 'heading',
        text: b.text.trim() || 'Без заголовка',
        noteTitle,
      });
    }
  }
  return list;
}

