// src/views/shared.ts
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Block, Note, SheetIndexItem } from '../model';
import { SheetHeadingSummary } from '../storage';
import * as stylesModule from '../styles';

const h = React.createElement;

export type OpenMenuKind = 'file' | 'edit' | 'view' | null;
export type ViewMode = 'heads' | 'text6' | 'textAll';

export interface SearchHitView {
  blockId: string;
  blockIndex: number;
  preview: string;
}

export interface ConfirmModalState {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  inputLabel?: string;
  inputValue?: string;
  inputPlaceholder?: string;
  onChangeInput?: (value: string) => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  onCancel: () => void;
}

export interface DeleteModalState {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface PaletteModalState {
  visible: boolean;
  slotIndex: number;
  slots: string[];
  draftHex: string;
  onChangeDraftHex: (value: string) => void;
  onPickPreset: (hex: string) => void;
  onApply: () => void;
  onClose: () => void;
}

export interface TopBarProps {
  openMenu: OpenMenuKind;
  onToggleMenu: (menu: Exclude<OpenMenuKind, null>) => void;
  onCloseMenu: () => void;
  onNewSheet: () => void;
  onOpenSheets: () => void;
  onSaveSheet: () => void;
  onBackupNotes: () => void;
  onExportTxt: () => void;
  onExportMd: () => void;
  canUndo: boolean;
  onUndo: () => void;
  viewMode: ViewMode;
  onSetViewMode: (mode: ViewMode) => void;
  dirty: boolean;
  searchOpen: boolean;
  searchQuery: string;
  searchHitsCount: number;
  activeHitIndex: number;
  onChangeSearch: (q: string) => void;
  onStepSearchHit: (delta: -1 | 1) => void;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  onClearSearch: () => void;
}

export interface NoteStripProps {
  notes: Note[];
  selectedNoteId: string;
  selectedBlockId?: string | null;
  dirty: boolean;
  onSelectNote: (noteId: string) => void;
  onNewSheet: () => void;
  onRequestDeleteNote: (noteId: string) => void;
}

export interface NotebookTitleProps {
  title: string;
  fileName: string;
  dirty: boolean;
  onChangeTitle: (next: string) => void;
}

export interface BlockRowProps {
  block: Block;
  index: number;
  isSelected: boolean;
  viewMode: ViewMode;
  isSearchMatch: boolean;
  onSelect: (blockId: string) => void;
  onChangeText: (blockId: string, text: string) => void;
  onOpenStyleMenu: (blockId: string) => void;
  onInsertAbove: (blockId: string, kind: 'heading' | 'text' | 'divider') => void;
  onInsertBelow: (blockId: string, kind: 'heading' | 'text' | 'divider') => void;
  onRequestDeleteBlock: (blockId: string) => void;
}

export interface StyleMenuProps {
  visible: boolean;
  block: Block | null;
  menuPinned: boolean;
  colorSlots: string[];
  onTogglePin: () => void;
  onClose: () => void;
  onChangeType: (nextType: 'heading' | 'text' | 'divider') => void;
  onApplyColorSlot: (slotIndex: number, hex: string) => void;
  onEditColorSlot: (slotIndex: number) => void;
  onChangeFont: (font: string) => void;
  onToggleBold: () => void;
}

export interface BottomBarProps {
  hasSelection: boolean;
  moveStep: number;
  onChangeMoveStep: (next: number) => void;
  onJumpUp: () => void;
  onJumpDown: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddHeading: () => void;
  onAddText: () => void;
  onAddDivider: () => void;
}

export interface SheetsOverviewProps {
  visible: boolean;
  items: SheetIndexItem[];
  expandedNoteIds: Record<string, boolean>;
  onToggleExpand: (noteId: string) => void;
  onOpenItem: (item: SheetIndexItem, targetBlockId?: string) => void;
  onImportJson: () => void;
  onClose: () => void;
}

export function getStyleRecord(source: unknown): Record<string, unknown> {
  const mod = stylesModule as unknown as {
    styles?: Record<string, Record<string, unknown>>;
    default?: Record<string, Record<string, unknown>>;
  };
  const table = mod.styles ?? mod.default ?? {};
  return table[source as string] || {};
}


export function getBlockRecord(block: Block): Record<string, unknown> {
  return block as unknown as Record<string, unknown>;
}

export function extractHeadings(item: SheetIndexItem): SheetHeadingSummary[] {
  const raw = (item as unknown as { headings?: unknown }).headings;
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (entry): entry is SheetHeadingSummary =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof (entry as SheetHeadingSummary).blockId === 'string' &&
      typeof (entry as SheetHeadingSummary).text === 'string'
  );
}
export function renderMenuButton(
  label: string,
  onPress: () => void,
  disabled: boolean = false,
  active: boolean = false
): React.ReactElement {
  return h(
    Pressable,
    {
      key: label,
      disabled,
      onPress,
      style: [
        getStyleRecord('menuItem'),
        active ? getStyleRecord('menuItemActive') : null,
        disabled ? { opacity: 0.45 } : null,
        {
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 4,
          backgroundColor: active ? '#2b3445' : '#181c24',
          borderWidth: 1,
          borderColor: '#2d3442',
          marginBottom: 4,
        },
      ],
    },
    h(
      Text,
      {
        style: [
          getStyleRecord('menuItemText'),
          { color: active ? '#ffffff' : '#e5e7eb', fontSize: 13 },
        ],
      },
      label
    )
  );
}

