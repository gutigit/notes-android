// src/sheetActions.ts
import { Note, SheetIndexItem } from './model';
import {
  SheetFileBinding,
  exportNoteMd,
  exportNoteTxt,
  exportNotesJson,
  importNotesJson,
  importNotesJsonWithFile,
  readSheetFromIndexItem,
  registerImportedNotes,
  saveSheetFile,
} from './storage';

export interface SheetSaveOutcome {
  saved: boolean;
  fileName: string;
  binding?: SheetFileBinding;
  indexItem?: SheetIndexItem;
}

export interface SheetImportOutcome {
  fileName: string;
  notes: Note[];
  bindings: Record<string, SheetFileBinding>;
  sheetIndex: SheetIndexItem[];
}

export async function performSaveSheet(note: Note, forcePick: boolean = false, customSubpath?: string): Promise<SheetSaveOutcome> {
  const result = await saveSheetFile(note, forcePick, customSubpath);
  if (!result.exported) {
    return {
      saved: false,
      fileName: result.fileName,
    };
  }
  return {
    saved: true,
    fileName: result.fileName,
    binding: result.binding,
    indexItem: result.indexItem,
  };
}

export async function performBackupNotes(notes: Note[], forcePick: boolean = false, customSubpath?: string): Promise<boolean> {
  if (notes.length === 0) {
    return false;
  }
  return exportNotesJson(notes, true, forcePick, customSubpath);
}

export async function performExportTxt(note: Note, forcePick: boolean = false, customSubpath?: string): Promise<boolean> {
  return exportNoteTxt(note, forcePick, customSubpath);
}

export async function performExportMd(note: Note, forcePick: boolean = false, customSubpath?: string): Promise<boolean> {
  return exportNoteMd(note, forcePick, customSubpath);
}

export async function performOpenFromIndex(item: SheetIndexItem): Promise<Note | null> {
  return readSheetFromIndexItem(item);
}

export async function performImportJson(): Promise<Note[] | null> {
  const imported = await importNotesJson();
  if (!imported || imported.length === 0) {
    return null;
  }
  return imported;
}

export async function performImportJsonWithMeta(): Promise<SheetImportOutcome | null> {
  const payload = await importNotesJsonWithFile();
  if (!payload || payload.notes.length === 0) {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert('STEP 2 FAIL: payload empty');
    }
    return null;
  }
  const registered = await registerImportedNotes(payload.notes, payload.fileName);
  const firstIdx = registered.sheetIndex[0] as unknown as Record<string, unknown> | undefined;
  const savedName = firstIdx && typeof firstIdx.fileName === 'string' ? firstIdx.fileName : 'MISSING';
//  if (typeof window !== 'undefined' && typeof window.alert === 'function') {
//    window.alert(`STEP 2 OK: file=${payload.fileName}, index0=${savedName}, count=${registered.sheetIndex.length}`);
//  }
  return {
    fileName: payload.fileName,
    notes: payload.notes,
    bindings: registered.bindings,
    sheetIndex: registered.sheetIndex,
  };
}
