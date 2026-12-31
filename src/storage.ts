// src/storage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  Block,
  FILE_BINDINGS_STORAGE_KEY,
  Note,
  SAF_FOLDER_STORAGE_KEY,
  SHEET_INDEX_STORAGE_KEY,
  STORAGE_KEY,
  SheetIndexItem,
  StorageScope,
} from './model';

export const SHEET_BLOB_KEY_PREFIX = 'notes_editor_sheet_blob_v1:';
const DIVIDER_LINE = '-'.repeat(70);
const DEFAULT_HEADING_COLOR = '#f1f5f9';

type TextualBlock = Extract<Block, { type: 'heading' | 'text' }>;

export interface SheetFileBinding {
  noteId: string;
  fileName: string;
  fileUri?: string;
  storageScope: StorageScope;
  updatedAt: number;
}

export interface SheetHeadingSummary {
  blockId: string;
  text: string;
  color?: string;
  font?: string;
}

export interface SaveSheetResult {
  exported: boolean;
  fileName: string;
  binding?: SheetFileBinding;
  indexItem?: SheetIndexItem;
}

export interface ImportedNotesPayload {
  notes: Note[];
  fileName: string;
  fileUri?: string;
}

function isTextualBlock(block: Block): block is TextualBlock {
  return block.type === 'heading' || block.type === 'text';
}

function isHeadingBlock(block: Block): block is TextualBlock {
  return block.type === 'heading';
}

function getBlockStyleField(block: Block, key: 'color' | 'font'): string | undefined {
  const style = (block as unknown as { style?: Record<string, unknown> }).style;
  const val = style ? style[key] : undefined;
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function getSheetBlobKey(noteId: string): string {
  return `${SHEET_BLOB_KEY_PREFIX}${noteId}`;
}

function getFirstHeading(note: Note): TextualBlock | undefined {
  return note.blocks.find((b): b is TextualBlock => isHeadingBlock(b) && b.text.trim().length > 0);
}

function getNoteDisplayTitle(note: Note): string {
  const rawTitle = typeof note.title === 'string' ? note.title.trim() : '';
  if (rawTitle) {
    return rawTitle;
  }
  const firstHeading = getFirstHeading(note);
  return firstHeading ? firstHeading.text.trim() : note.id;
}

function sanitizeFileBaseName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function formatDateSuffix(timestampMs: number): string {
  const d = new Date(timestampMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function buildSheetFileName(note: Note): string {
  const base = sanitizeFileBaseName(getNoteDisplayTitle(note), `note-${note.id}`);
  return `${base}.json`;
}

export function buildBackupFileName(note: Note, nowMs: number = Date.now()): string {
  const base = sanitizeFileBaseName(getNoteDisplayTitle(note), `note-${note.id}`);
  return `${base}-${formatDateSuffix(nowMs)}.json`;
}

function normalizeBlockLocal(raw: unknown, idx: number): Block {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const id = typeof rec.id === 'string' && rec.id ? rec.id : `b-${idx}`;
  if (rec.type === 'divider') {
    return { ...(rec as object), id, type: 'divider' } as Block;
  }
  const type: 'heading' | 'text' = rec.type === 'heading' ? 'heading' : 'text';
  const text = typeof rec.text === 'string' ? rec.text : '';
  return { ...(rec as object), id, type, text } as Block;
}

function normalizeNoteLocal(raw: unknown, idx: number): Note {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const id = typeof rec.id === 'string' && rec.id ? rec.id : `n-${idx}`;
  const rawBlocks = Array.isArray(rec.blocks) ? rec.blocks : [];
  const blocks = rawBlocks.map((b, i) => normalizeBlockLocal(b, i));
  return { ...(rec as object), id, blocks } as Note;
}

function buildHeadingSummaries(note: Note): SheetHeadingSummary[] {
  const out: SheetHeadingSummary[] = [];
  for (const block of note.blocks) {
    if (!isHeadingBlock(block)) {
      continue;
    }
    const text = block.text.trim();
    if (!text) {
      continue;
    }
    out.push({
      blockId: block.id,
      text,
      color: getBlockStyleField(block, 'color'),
      font: getBlockStyleField(block, 'font'),
    });
  }
  return out;
}

export function buildSheetIndexItem(
  note: Note,
  fileName: string,
  updatedAt: number = Date.now(),
  storageScope: StorageScope = 'local'
): SheetIndexItem {
  const firstHeading = getFirstHeading(note);
  const item = {
    noteId: note.id,
    title: getNoteDisplayTitle(note),
    fileName,
    storageScope,
    updatedAt,
    titleColor: (firstHeading && getBlockStyleField(firstHeading, 'color')) || DEFAULT_HEADING_COLOR,
    titleFont: firstHeading ? getBlockStyleField(firstHeading, 'font') : undefined,
    headings: buildHeadingSummaries(note),
  };
  return item as unknown as SheetIndexItem;
}

function parseNotesPayload(rawText: string): Note[] {
  const parsed: unknown = JSON.parse(rawText);
  if (Array.isArray(parsed)) {
    return parsed.map((item, idx) => normalizeNoteLocal(item, idx));
  }
  if (parsed && typeof parsed === 'object') {
    const rec = parsed as Record<string, unknown>;
    if (Array.isArray(rec.notes)) {
      return rec.notes.map((item, idx) => normalizeNoteLocal(item, idx));
    }
    if (Array.isArray(rec.blocks)) {
      return [normalizeNoteLocal(rec, 0)];
    }
  }
  return [];
}

function serializeBlocksToPlainText(blocks: Block[], asMarkdown: boolean): string {
  const normalized = blocks.map((b, idx) => normalizeBlockLocal(b, idx));
  let output = '';

  for (let i = 0; i < normalized.length; i += 1) {
    const block = normalized[i];
    const chunk =
      block.type === 'divider'
        ? DIVIDER_LINE
        : asMarkdown && isHeadingBlock(block)
          ? `# ${block.text}`
          : isTextualBlock(block)
            ? block.text
            : '';

    if (i === 0) {
      output = chunk;
      continue;
    }

    const prev = normalized[i - 1];
    const separator = prev.type === 'divider' || block.type === 'divider' ? '\n' : '\n\n';
    output += `${separator}${chunk}`;
  }

  return output;
}

export async function loadNotes(): Promise<Note[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    return parseNotesPayload(raw);
  } catch {
    return [];
  }
}

export async function saveNotes(notes: Note[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

export async function loadFileBindings(): Promise<Record<string, SheetFileBinding>> {
  const raw = await AsyncStorage.getItem(FILE_BINDINGS_STORAGE_KEY);
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SheetFileBinding>) : {};
  } catch {
    return {};
  }
}

export async function saveFileBinding(noteId: string, binding: SheetFileBinding): Promise<void> {
  const current = await loadFileBindings();
  current[noteId] = binding;
  await AsyncStorage.setItem(FILE_BINDINGS_STORAGE_KEY, JSON.stringify(current));
}

export async function loadSheetIndexCache(): Promise<SheetIndexItem[]> {
  const raw = await AsyncStorage.getItem(SHEET_INDEX_STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SheetIndexItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveSheetIndexCache(items: SheetIndexItem[]): Promise<void> {
  await AsyncStorage.setItem(SHEET_INDEX_STORAGE_KEY, JSON.stringify(items));
}

export async function upsertSheetIndexItem(item: SheetIndexItem): Promise<SheetIndexItem[]> {
  const existing = await loadSheetIndexCache();
  const next = [item, ...existing.filter((entry) => entry.noteId !== item.noteId)];
  await saveSheetIndexCache(next);
  return next;
}

export async function saveSheetBlob(note: Note): Promise<void> {
  await AsyncStorage.setItem(getSheetBlobKey(note.id), JSON.stringify([note]));
}

export async function loadSafFolderUri(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(SAF_FOLDER_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as { uri?: unknown };
    return typeof parsed?.uri === 'string' && parsed.uri ? parsed.uri : null;
  } catch {
    return raw.trim() || null;
  }
}

export async function changeSafFolder(): Promise<string | null> {
  try {
    const prevUri = await loadSafFolderUri();
    const dir = await Directory.pickDirectoryAsync(prevUri ?? undefined);
    if (!dir || !dir.uri) {
      return null;
    }
    await AsyncStorage.setItem(SAF_FOLDER_STORAGE_KEY, JSON.stringify({ uri: dir.uri }));
    return dir.uri;
  } catch {
    return null;
  }
}

async function shareTempTextFile(
  fileName: string,
  content: string,
  mimeType: string
): Promise<boolean> {
  try {
    const file = new File(Paths.cache, fileName);
    await file.write(content);
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(file.uri, { mimeType });
    }
    return true;
  } catch {
    return false;
  }
}

async function writeSheetToStorage(
  noteId: string,
  fileName: string,
  content: string
): Promise<{ fileUri?: string; storageScope: StorageScope } | null> {
  const bindings = await loadFileBindings();
  const prev = bindings[noteId];

  if (prev?.fileUri && prev.storageScope === 'saf') {
    try {
      const existingFile = new File(prev.fileUri);
      await existingFile.write(content);
      return { fileUri: existingFile.uri, storageScope: 'saf' };
    } catch {
      // Fallback to SAF folder or local document directory
    }
  }

  const safUri = await loadSafFolderUri();
  if (safUri) {
    try {
      const safDir = new Directory(safUri);
      const created = safDir.createFile(fileName, 'application/json');
      await created.write(content);
      return { fileUri: created.uri, storageScope: 'saf' };
    } catch {
      // Fallback to local document directory
    }
  }

  try {
    const localFile = new File(Paths.document, fileName);
    await localFile.write(content);
    return { fileUri: localFile.uri, storageScope: 'local' };
  } catch {
    return null;
  }
}

export async function readSheetFromIndexItem(item: SheetIndexItem): Promise<Note | null> {
  const bindings = await loadFileBindings();
  const binding = bindings[item.noteId];
  if (binding?.fileUri) {
    try {
      const file = new File(binding.fileUri);
      const text = await file.text();
      const parsed = parseNotesPayload(text);
      const matched = parsed.find((n) => n.id === item.noteId) ?? parsed[0];
      if (matched) {
        return matched;
      }
    } catch {
      // Fallback to AsyncStorage blob cache
    }
  }

  const rawBlob = await AsyncStorage.getItem(getSheetBlobKey(item.noteId));
  if (!rawBlob) {
    return null;
  }
  try {
    const parsed = parseNotesPayload(rawBlob);
    return parsed.find((n) => n.id === item.noteId) ?? parsed[0] ?? null;
  } catch {
    return null;
  }
}

export async function saveSheetFile(note: Note): Promise<SaveSheetResult> {
  const fileName = buildSheetFileName(note);
  const content = JSON.stringify([note], null, 2);
  const target = await writeSheetToStorage(note.id, fileName, content);
  if (!target) {
    return { exported: false, fileName };
  }

  const now = Date.now();
  await saveSheetBlob(note);

  const binding: SheetFileBinding = {
    noteId: note.id,
    fileName,
    fileUri: target.fileUri,
    storageScope: target.storageScope,
    updatedAt: now,
  };
  await saveFileBinding(note.id, binding);

  const indexItem = buildSheetIndexItem(note, fileName, now, target.storageScope);
  await upsertSheetIndexItem(indexItem);

  return {
    exported: true,
    fileName,
    binding,
    indexItem,
  };
}

export async function exportNotesJson(notes: Note[], isBackup: boolean = false): Promise<boolean> {
  const primaryNote = notes[0];
  const fileName = primaryNote
    ? isBackup
      ? buildBackupFileName(primaryNote)
      : buildSheetFileName(primaryNote)
    : isBackup
      ? `notes-backup-${formatDateSuffix(Date.now())}.json`
      : 'notes.json';
  const content = JSON.stringify(notes, null, 2);
  return shareTempTextFile(fileName, content, 'application/json');
}

export async function exportNoteTxt(note: Note): Promise<boolean> {
  const base = sanitizeFileBaseName(getNoteDisplayTitle(note), `note-${note.id}`);
  const content = serializeBlocksToPlainText(note.blocks, false);
  return shareTempTextFile(`${base}.txt`, content, 'text/plain');
}

export async function exportNoteMd(note: Note): Promise<boolean> {
  const base = sanitizeFileBaseName(getNoteDisplayTitle(note), `note-${note.id}`);
  const content = serializeBlocksToPlainText(note.blocks, true);
  return shareTempTextFile(`${base}.md`, content, 'text/markdown');
}

export async function importNotesJsonWithFile(): Promise<ImportedNotesPayload | null> {
  try {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets || res.assets.length === 0) {
      return null;
    }
    const asset = res.assets[0];
    const file = new File(asset.uri);
    const text = await file.text();
    const notes = parseNotesPayload(text);
    if (notes.length === 0) {
      return null;
    }
    const fileName =
      typeof asset.name === 'string' && asset.name.trim()
        ? asset.name.trim()
        : buildSheetFileName(notes[0]);
    return { notes, fileName, fileUri: asset.uri };
  } catch {
    return null;
  }
}

export async function importNotesJson(): Promise<Note[] | null> {
  const payload = await importNotesJsonWithFile();
  return payload ? payload.notes : null;
}

export async function registerImportedNotes(
  notes: Note[],
  pickedFileName?: string
): Promise<{
  bindings: Record<string, SheetFileBinding>;
  sheetIndex: SheetIndexItem[];
}> {
  const now = Date.now();
  const bindings = await loadFileBindings();
  let sheetIndex = await loadSheetIndexCache();

  for (let i = 0; i < notes.length; i += 1) {
    const note = notes[i];
    const fileName =
      i === 0 && pickedFileName && pickedFileName.trim()
        ? pickedFileName.trim()
        : buildSheetFileName(note);
    await saveSheetBlob(note);
    const binding: SheetFileBinding = {
      noteId: note.id,
      fileName,
      storageScope: 'cache',
      updatedAt: now,
    };
    bindings[note.id] = binding;
    const item = buildSheetIndexItem(note, fileName, now, 'cache');
    sheetIndex = [item, ...sheetIndex.filter((entry) => entry.noteId !== item.noteId)];
  }

  await AsyncStorage.setItem(FILE_BINDINGS_STORAGE_KEY, JSON.stringify(bindings));
  await saveSheetIndexCache(sheetIndex);
  return { bindings, sheetIndex };
}
