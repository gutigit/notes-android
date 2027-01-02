import { Alert } from 'react-native';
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

const FOLDER_PREFS_KEY = 'notes_editor_folder_prefs_v1';
const FOLDER_PREFS_FILE_NAME = 'folder-prefs.json';
export type FolderPurpose = 'save' | 'backup' | 'txt' | 'md';

export const DEFAULT_FOLDER_SUBPATHS: Record<FolderPurpose, string> = {
  save: 'NotesEditor/Sheets',
  backup: 'NotesEditorBackUp',
  txt: 'NotesEditor/MyTXT',
  md: 'NotesEditor/MyMD',
};

export type PickDocumentsRootResult =
  | { status: 'ok'; root: FolderRootEntry }
  | { status: 'cancelled' }
  | { status: 'wrong_folder'; pickedName: string }
  | { status: 'error' };

export interface FolderPrefEntry {
  uri: string;
  name: string;
  subpath?: string;
}

export type FolderPrefsMap = Partial<Record<FolderPurpose, FolderPrefEntry>>;

export interface ExportFileOutcome {
  exported: boolean;
  fileName: string;
  folderName?: string;
  storageScope?: StorageScope;
}

export interface BackupFolderOutcome {
  exported: boolean;
  backupFolderName: string;
  destinationName?: string;
  count: number;
}

export function normalizeFolderSubpath(raw: string | undefined): string {
  if (!raw) {
    return '';
  }
  return raw
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '.' && part !== '..')
    .map((part) => sanitizeFileBaseName(part, ''))
    .filter((part) => part.length > 0)
    .join('/');
}

function extractRelativeFolderPath(rawUri: string | undefined, fallback: string): string {
  if (!rawUri || !rawUri.trim()) {
    return normalizeFolderSubpath(fallback);
  }
  let decoded = rawUri.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep raw text if not URL-encoded
  }
  const afterColon = decoded.includes(':') ? decoded.slice(decoded.lastIndexOf(':') + 1) : decoded;
  if (afterColon.includes('://')) {
    return normalizeFolderSubpath(fallback);
  }
  return normalizeFolderSubpath(afterColon) || normalizeFolderSubpath(fallback);
}

function extractCleanFolderName(rawName: string | undefined, fallback: string): string {
  if (!rawName || !rawName.trim()) {
    return fallback;
  }
  let decoded = rawName.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep raw text if not URL-encoded
  }
  const afterColon = decoded.includes(':') ? decoded.slice(decoded.lastIndexOf(':') + 1) : decoded;
  const tail = afterColon.includes('/') ? afterColon.slice(afterColon.lastIndexOf('/') + 1) : afterColon;
  return sanitizeFileBaseName(tail, fallback);
}

function normalizeFolderPrefs(raw: unknown): FolderPrefsMap {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const rec = raw as Record<string, unknown>;
  const out: FolderPrefsMap = {};
  for (const key of ['save', 'backup', 'txt', 'md'] as FolderPurpose[]) {
    const val = rec[key];
    if (typeof val === 'string' && val.trim()) {
      out[key] = { uri: val.trim(), name: extractCleanFolderName(val.trim(), key) };
    } else if (val && typeof val === 'object') {
      const entry = val as { uri?: unknown; name?: unknown; subpath?: unknown };
      if (typeof entry.uri === 'string' && entry.uri.trim()) {
        const uri = entry.uri.trim();
        const subpath = typeof entry.subpath === 'string' ? normalizeFolderSubpath(entry.subpath) : '';
        const name =
          typeof entry.name === 'string' && entry.name.trim()
            ? entry.name.trim()
            : extractCleanFolderName(subpath || uri, key);
        out[key] = subpath ? { uri, name, subpath } : { uri, name };
      }
    }
  }
  return out;
}

export async function loadFolderPrefs(): Promise<FolderPrefsMap> {
  try {
    const prefsFile = new File(Paths.document, FOLDER_PREFS_FILE_NAME);
    const text = await prefsFile.text();
    if (text && text.trim()) {
      return normalizeFolderPrefs(JSON.parse(text));
    }
  } catch {
    // Fallback to AsyncStorage copy below
  }
  const raw = await AsyncStorage.getItem(FOLDER_PREFS_KEY);
  if (!raw) {
    return {};
  }
  try {
    return normalizeFolderPrefs(JSON.parse(raw));
  } catch {
    return {};
  }
}

export async function saveFolderPref(
  purpose: FolderPurpose,
  uri: string,
  rawName?: string,
  rawSubpath?: string
): Promise<FolderPrefEntry> {
  const obj = await readRawFolderPrefsObject();
  const subpath = normalizeFolderSubpath(rawSubpath);
  const cleanName = extractCleanFolderName(rawName || subpath || uri, purpose);
  const entry: FolderPrefEntry = subpath ? { uri, name: cleanName, subpath } : { uri, name: cleanName };
  obj[purpose] = entry;
  await writeRawFolderPrefsObject(obj);
  if (purpose === 'save') {
    await AsyncStorage.setItem(SAF_FOLDER_STORAGE_KEY, JSON.stringify({ uri }));
  }
  return entry;
}

function findOrCreateSubdir(parent: Directory, segment: string): Directory {
  try {
    const existing = parent.list().find((entry) => entry instanceof Directory && entry.name === segment);
    if (existing instanceof Directory) {
      return existing;
    }
  } catch {
    // Try createDirectory below
  }
  return parent.createDirectory(segment);
}

function ensureNestedDirectory(root: Directory, subpath: string): { dir: Directory; appliedSubpath: string } {
  const normalized = normalizeFolderSubpath(subpath);
  if (!normalized) {
    return { dir: root, appliedSubpath: '' };
  }
  const segments = normalized.split('/');
  let current = root;
  const applied: string[] = [];
  for (const seg of segments) {
    const rootClean = extractCleanFolderName(current.name || current.uri, '');
    if (applied.length === 0 && rootClean.toLowerCase() === seg.toLowerCase()) {
      applied.push(seg);
      continue;
    }
    current = findOrCreateSubdir(current, seg);
    applied.push(seg);
  }
  return { dir: current, appliedSubpath: applied.join('/') };
}

function isPathInsideNotesEditor(uri: string, name: string, subpath: string): boolean {
  const combined = [uri, name, subpath].join('/');
  let decoded = combined;
  try {
    decoded = decodeURIComponent(combined);
  } catch {}
  const parts = decoded.split(/[\\/:]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  return parts.includes('noteseditor');
}

export async function pickDirectoryForPurpose(
  purpose: FolderPurpose,
  forcePick: boolean = false,
  customSubpath?: string
): Promise<Directory | null> {
  const prefs = await loadFolderPrefs();
  const saved = prefs[purpose];
  const savedUri = saved?.uri ?? null;

  if (!forcePick && savedUri) {
    try {
      const existingDir = new Directory(savedUri);
      existingDir.list();
      return existingDir;
    } catch {
      // Saved folder was removed or permission expired; open picker below
    }
  }

  const effectiveSubpath =
    customSubpath !== undefined
      ? normalizeFolderSubpath(customSubpath)
      : forcePick
        ? ''
        : saved?.subpath ?? DEFAULT_FOLDER_SUBPATHS[purpose];

  Alert.alert('DBG pickDir start', `purpose=${purpose}\nforce=${String(forcePick)}\nsavedUri=${savedUri ?? 'none'}`);
  try {
    const picked = await Directory.pickDirectoryAsync(savedUri ?? undefined);
    if (!picked || !picked.uri) {
      Alert.alert('DBG pickDir', 'picked is null/empty (cancelled)');
      return null;
    }
    const resolved = effectiveSubpath
      ? ensureNestedDirectory(picked, effectiveSubpath)
      : { dir: picked, appliedSubpath: '' };
    const storedSubpath =
      resolved.appliedSubpath || extractRelativeFolderPath(resolved.dir.uri, resolved.dir.name || purpose);
    Alert.alert('DBG pickDir picked', `uri=${resolved.dir.uri}\nname=${resolved.dir.name || ''}\nsubpath=${storedSubpath}`);
    if (purpose === 'backup' && isPathInsideNotesEditor(resolved.dir.uri, resolved.dir.name || '', storedSubpath)) {
      Alert.alert('BackUp folder blocked', 'Choose a folder outside NotesEditor (e.g. Documents -> NotesEditorBackUp).');
      return null;
    }
    const leafName = storedSubpath.split('/').pop() || resolved.dir.name || purpose;
    await saveFolderPref(purpose, resolved.dir.uri, leafName, storedSubpath);
    return resolved.dir;
  } catch (err) {
    Alert.alert('DBG pickDir error', String(err));
    return null;
  }
}

async function writeFileInDirectory(
  dir: Directory,
  fileName: string,
  mimeType: string,
  content: string
): Promise<File> {
  const lowerTarget = fileName.toLowerCase();
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const lowerBase = baseName.toLowerCase();
  try {
    const existing = dir.list().find((entry) => {
      if (entry instanceof Directory) return false;
      const n = (entry.name || '').toLowerCase();
      return n === lowerTarget || n === lowerBase;
    });
    if (existing && !(existing instanceof Directory)) {
      await existing.write(content);
      return existing;
    }
  } catch {
    // Fallback to createFile below
  }
  const created = dir.createFile(baseName || fileName, mimeType);
  await created.write(content);
  return created;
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

export async function saveSheetFile(
  note: Note,
  forcePick: boolean = false,
  customSubpath?: string
): Promise<SaveSheetResult> {
  const fileName = buildSheetFileName(note);
  const targetDir = await pickDirectoryForPurpose('save', forcePick, customSubpath);
  if (!targetDir) {
    return { exported: false, fileName };
  }

  const content = JSON.stringify([note], null, 2);
  let savedFile: File;
  try {
    savedFile = await writeFileInDirectory(targetDir, fileName, 'application/json', content);
  } catch {
    return { exported: false, fileName };
  }

  const now = Date.now();
  await saveSheetBlob(note);

  const binding: SheetFileBinding = {
    noteId: note.id,
    fileName,
    fileUri: savedFile.uri,
    storageScope: 'saf',
    updatedAt: now,
  };
  await saveFileBinding(note.id, binding);

  const indexItem = buildSheetIndexItem(note, fileName, now, 'saf');
  await upsertSheetIndexItem(indexItem);

  return {
    exported: true,
    fileName,
    binding,
    indexItem,
  };
}

export async function backupFolderToSaf(
  notes: Note[],
  forcePick: boolean = false,
  customSubpath?: string
): Promise<BackupFolderOutcome> {
  const dateTag = formatDateSuffix(Date.now());
  const prefs = await loadFolderPrefs();
  const sourceUri = prefs.save?.uri ?? null;
  let sourceName = prefs.save?.name ? sanitizeFileBaseName(prefs.save.name, 'Sheets') : 'Sheets';
  if (!prefs.save?.name && sourceUri) {
    try {
      const srcDir = new Directory(sourceUri);
      sourceName = extractCleanFolderName(srcDir.name || srcDir.uri, 'Sheets');
    } catch {
      sourceName = extractCleanFolderName(sourceUri, 'Sheets');
    }
  }

  const backupFolderName = `${sourceName}-${dateTag}`;
  const destRoot = await pickDirectoryForPurpose('backup', forcePick, customSubpath);
  if (!destRoot) {
    return { exported: false, backupFolderName, count: 0 };
  }

  try {
    const targetSubdir = findOrCreateSubdir(destRoot, backupFolderName);
    const writtenNames = new Set<string>();

    if (sourceUri) {
      try {
        const srcDir = new Directory(sourceUri);
        for (const entry of srcDir.list()) {
          if (entry instanceof Directory || !/\.json$/i.test(entry.name)) {
            continue;
          }
          const rawText = await entry.text();
          const parsed = parseNotesPayload(rawText);
          if (parsed.length === 0) {
            continue;
          }
          await writeFileInDirectory(
            targetSubdir,
            entry.name,
            'application/json',
            JSON.stringify(parsed, null, 2)
          );
          writtenNames.add(entry.name);
        }
      } catch {
        // Fallback to open notes below
      }
    }

    if (writtenNames.size === 0) {
      for (const note of notes) {
        const fileName = buildSheetFileName(note);
        if (writtenNames.has(fileName)) {
          continue;
        }
        await writeFileInDirectory(
          targetSubdir,
          fileName,
          'application/json',
          JSON.stringify([note], null, 2)
        );
        writtenNames.add(fileName);
      }
    }

    return {
      exported: true,
      backupFolderName,
      destinationName: extractCleanFolderName(destRoot.name || destRoot.uri, 'Backups'),
      count: writtenNames.size,
    };
  } catch {
    return { exported: false, backupFolderName, count: 0 };
  }
}

export async function exportNotesJson(
  notes: Note[],
  isBackup: boolean = false,
  forcePick: boolean = false,
  customSubpath?: string
): Promise<boolean> {
  if (isBackup) {
    const res = await backupFolderToSaf(notes, forcePick, customSubpath);
    return res.exported;
  }
  const primaryNote = notes[0];
  if (!primaryNote) {
    return false;
  }
  const res = await saveSheetFile(primaryNote, forcePick, customSubpath);
  return res.exported;
}

export async function exportNoteTxt(
  note: Note,
  forcePick: boolean = false,
  customSubpath?: string
): Promise<boolean> {
  const base = sanitizeFileBaseName(getNoteDisplayTitle(note), `note-${note.id}`);
  const fileName = `${base}.txt`;
  const content = serializeBlocksToPlainText(note.blocks, false);
  const dir = await pickDirectoryForPurpose('txt', forcePick, customSubpath);
  if (!dir) {
    return false;
  }
  try {
    await writeFileInDirectory(dir, fileName, 'text/plain', content);
    return true;
  } catch {
    return false;
  }
}

export async function exportNoteMd(
  note: Note,
  forcePick: boolean = false,
  customSubpath?: string
): Promise<boolean> {
  const base = sanitizeFileBaseName(getNoteDisplayTitle(note), `note-${note.id}`);
  const fileName = `${base}.md`;
  const content = serializeBlocksToPlainText(note.blocks, true);
  const dir = await pickDirectoryForPurpose('md', forcePick, customSubpath);
  if (!dir) {
    return false;
  }
  try {
    await writeFileInDirectory(dir, fileName, 'text/markdown', content);
    return true;
  } catch {
    return false;
  }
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

export interface FolderRootEntry {
  uri: string;
  name: string;
}

export interface FolderFavorite {
  id: string;
  name: string;
  uri: string;
  subpath: string;
}

export interface SubdirEntry {
  name: string;
  uri: string;
}

async function readRawFolderPrefsObject(): Promise<Record<string, unknown>> {
  try {
    const prefsFile = new File(Paths.document, FOLDER_PREFS_FILE_NAME);
    const text = await prefsFile.text();
    if (text && text.trim()) {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, unknown>;
      }
    }
  } catch {
    // Fallback to AsyncStorage below
  }
  const raw = await AsyncStorage.getItem(FOLDER_PREFS_KEY);
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function writeRawFolderPrefsObject(obj: Record<string, unknown>): Promise<void> {
  const serialized = JSON.stringify(obj, null, 2);
  try {
    const prefsFile = new File(Paths.document, FOLDER_PREFS_FILE_NAME);
    await prefsFile.write(serialized);
  } catch {
    // Keep AsyncStorage copy
  }
  await AsyncStorage.setItem(FOLDER_PREFS_KEY, serialized);
}

export async function loadFolderRoot(): Promise<FolderRootEntry | null> {
  const obj = await readRawFolderPrefsObject();
  const rawRoot = obj.root;
  if (!rawRoot || typeof rawRoot !== 'object') {
    return null;
  }
  const rec = rawRoot as { uri?: unknown; name?: unknown };
  if (typeof rec.uri !== 'string' || !rec.uri.trim()) {
    return null;
  }
  const uri = rec.uri.trim();
  const name =
    typeof rec.name === 'string' && rec.name.trim()
      ? rec.name.trim()
      : extractCleanFolderName(uri, 'Root');
  return { uri, name };
}

export async function pickAndSaveFolderRoot(): Promise<PickDocumentsRootResult> {
  try {
    const picked = await Directory.pickDirectoryAsync();
    if (!picked || !picked.uri) {
      return { status: 'cancelled' };
    }
    const cleanName = extractCleanFolderName(picked.name || picked.uri, '');
    if (cleanName.toLowerCase() !== 'documents') {
      return { status: 'wrong_folder', pickedName: cleanName || 'Unknown' };
    }
    const rootEntry: FolderRootEntry = { uri: picked.uri, name: 'Documents' };
    const obj = await readRawFolderPrefsObject();
    obj.root = rootEntry;
    await writeRawFolderPrefsObject(obj);
    for (const key of ['save', 'backup', 'txt', 'md'] as FolderPurpose[]) {
      const subpath = DEFAULT_FOLDER_SUBPATHS[key];
      const resolved = ensureNestedDirectory(picked, subpath);
      const leafName = subpath.split('/').pop() || resolved.dir.name;
      await saveFolderPref(key, resolved.dir.uri, leafName, resolved.appliedSubpath);
    }
    return { status: 'ok', root: rootEntry };
  } catch {
    return { status: 'error' };
  }
}

export function listSubdirectories(dirUri: string): SubdirEntry[] {
  const dir = new Directory(dirUri);
  const out: SubdirEntry[] = [];
  for (const entry of dir.list()) {
    if (entry instanceof Directory) {
      out.push({
        name: entry.name || extractCleanFolderName(entry.uri, 'Folder'),
        uri: entry.uri,
      });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

export function createSubdirectoryIn(parentUri: string, rawName: string): SubdirEntry | null {
  const clean = sanitizeFileBaseName(rawName, '');
  if (!clean) {
    return null;
  }
  const parent = new Directory(parentUri);
  const created = findOrCreateSubdir(parent, clean);
  return {
    name: created.name || clean,
    uri: created.uri,
  };
}

export async function loadFolderFavorites(): Promise<FolderFavorite[]> {
  const obj = await readRawFolderPrefsObject();
  const rawFavs = obj.favorites;
  if (!Array.isArray(rawFavs)) {
    return [];
  }
  const out: FolderFavorite[] = [];
  for (const item of rawFavs) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rec = item as { id?: unknown; name?: unknown; uri?: unknown; subpath?: unknown };
    if (typeof rec.uri === 'string' && rec.uri.trim()) {
      const uri = rec.uri.trim();
      const subpath = typeof rec.subpath === 'string' ? normalizeFolderSubpath(rec.subpath) : '';
      const name =
        typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim()
          : extractCleanFolderName(subpath || uri, 'Folder');
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : uri;
      out.push({ id, name, uri, subpath });
    }
  }
  return out;
}

export async function toggleFolderFavorite(fav: Omit<FolderFavorite, 'id'>): Promise<FolderFavorite[]> {
  const current = await loadFolderFavorites();
  const exists = current.some((item) => item.uri === fav.uri);
  const next = exists
    ? current.filter((item) => item.uri !== fav.uri)
    : [
        {
          id: fav.uri,
          name: extractCleanFolderName(fav.name || fav.subpath || fav.uri, 'Folder'),
          uri: fav.uri,
          subpath: normalizeFolderSubpath(fav.subpath),
        },
        ...current,
      ];
  const obj = await readRawFolderPrefsObject();
  obj.favorites = next;
  await writeRawFolderPrefsObject(obj);
  return next;
}

export async function assignFolderForPurpose(
  purpose: FolderPurpose,
  uri: string,
  name: string,
  subpath: string
): Promise<FolderPrefEntry> {
  return saveFolderPref(purpose, uri, name, subpath);
}
