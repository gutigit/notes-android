// src/model.ts
export type FontKey = 'system' | 'serif' | 'mono';

export type DividerVariant = 'plain' | 'start' | 'end';

export type PaletteColorName =
  | 'blue'
  | 'sky'
  | 'teal'
  | 'green'
  | 'orange'
  | 'red'
  | 'pink'
  | 'purple'
  | 'white';

export type HeadingColor = {
  name: PaletteColorName;
  value: string;
};

export type BlockStyle = {
  font?: FontKey;
  color?: string;
  underline?: boolean;
};

export type Block =
  | ({ id: string; type: 'heading'; text: string; font: FontKey; color: string } & BlockStyle)
  | ({ id: string; type: 'text'; text: string } & BlockStyle)
  | ({ id: string; type: 'divider'; variant?: DividerVariant; label?: string } & BlockStyle);

export type Note = {
  id: string;
  title?: string;
  folder?: string;
  blocks: Block[];
};

export type StorageScope = 'saf' | 'local' | 'cache';

export type NoteFileBinding = {
  noteId: string;
  storageScope: StorageScope;
  fileName?: string;
  fileUri?: string;
  updatedAt: number;
};

export type SheetIndexItem = {
  noteId: string;
  fileName: string;
  fileUri?: string;
  title: string;
  titleColor?: string;
  titleFont?: FontKey;
  updatedAt: number;
  storageScope: StorageScope;
  headings: string[];
};

export type SafFolderStatus = 'unset' | 'ready' | 'revoked';

export type SafFolderState = {
  status: SafFolderStatus;
  folderUri?: string;
  lastSyncedAt?: number;
};

export const STORAGE_KEY = 'notes_editor_v2';
export const PALETTE_STORAGE_KEY = 'notes_editor_palette_v1';
export const SAF_FOLDER_STORAGE_KEY = 'notes_editor_saf_folder_v1';
export const FILE_BINDINGS_STORAGE_KEY = 'notes_editor_file_bindings_v1';
export const SHEET_INDEX_STORAGE_KEY = 'notes_editor_sheet_index_v1';
export const DEFAULT_FOLDER = 'Общее';

export const FONTS: FontKey[] = ['system', 'serif', 'mono'];

export const HEADING_COLORS: HeadingColor[] = [
  { name: 'red', value: '#BE123C' },
  { name: 'green', value: '#047857' },
  { name: 'orange', value: '#B45309' },
  { name: 'white', value: '#FFFFFF' },
];

export const SAFE_PALETTE: HeadingColor[] = [
  { name: 'blue', value: '#2563EB' },
  { name: 'sky', value: '#0284C7' },
  { name: 'teal', value: '#0D9488' },
  { name: 'green', value: '#059669' },
  { name: 'orange', value: '#D97706' },
  { name: 'red', value: '#DC2626' },
  { name: 'pink', value: '#DB2777' },
  { name: 'purple', value: '#7C3AED' },
  { name: 'white', value: '#FFFFFF' },
];

export function isColorSlots(value: unknown): value is HeadingColor[] {
  const validNames = new Set<string>(SAFE_PALETTE.map((c) => c.name));
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as HeadingColor).name === 'string' &&
        validNames.has((item as HeadingColor).name) &&
        typeof (item as HeadingColor).value === 'string'
    )
  );
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function createNote(folder?: string, title?: string): Note {
  const cleanFolder = folder?.trim();
  const cleanTitle = title?.trim();
  return {
    id: uid(),
    folder: cleanFolder || DEFAULT_FOLDER,
    title: cleanTitle || '',
    blocks: [
      { id: uid(), type: 'heading', text: '', font: 'system', color: '#111827' },
      { id: uid(), type: 'divider' },
      { id: uid(), type: 'text', text: '' },
    ],
  };
}

export function getHeadings(note: Note): string[] {
  return note.blocks
    .filter((b): b is Extract<Block, { type: 'heading' }> => b.type === 'heading')
    .map((b) => b.text.trim())
    .filter(Boolean);
}

export function getNoteFolder(note: Note): string {
  return note.folder?.trim() || DEFAULT_FOLDER;
}

export function getNoteTitle(note: Note): string {
  return note.title?.trim() || getHeadings(note)[0] || 'Без названия';
}

export function getFolders(notes: Note[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const n of notes) {
    const f = getNoteFolder(n);
    if (!seen.has(f)) {
      seen.add(f);
      list.push(f);
    }
  }
  return list;
}

export function isNotesArray(value: unknown): value is Note[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Note).id === 'string' &&
        Array.isArray((item as Note).blocks)
    )
  );
}
