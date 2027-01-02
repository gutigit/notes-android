// src/views/editor.ts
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
import {
  OpenMenuKind,
  ViewMode,
  SearchHitView,
  ConfirmModalState,
  DeleteModalState,
  PaletteModalState,
  TopBarProps,
  NoteStripProps,
  NotebookTitleProps,
  BlockRowProps,
  StyleMenuProps,
  BottomBarProps,
  SheetsOverviewProps,
  getStyleRecord,
  getBlockRecord,
  extractHeadings,
  renderMenuButton,
} from './shared';

export function renderBlockRow(props: BlockRowProps): React.ReactElement {
  const { block, isSelected, viewMode } = props;
  if (viewMode === 'heads' && block.type !== 'heading') {
    return h(View, { key: block.id, style: { display: 'none' } });
  }
  const rec = getBlockRecord(block);
  const color = typeof rec.color === 'string' && rec.color ? rec.color : '#e5e7eb';
  const fontFamily = typeof rec.font === 'string' && rec.font ? rec.font : undefined;
  const isBold = Boolean(rec.bold) || block.type === 'heading';
  const textValue = block.type !== 'divider' && 'text' in block && typeof block.text === 'string' ? block.text : '';

  return h(
    View,
    {
      key: block.id,
      style: {
        marginHorizontal: 12,
        marginVertical: 4,
        padding: 8,
        borderRadius: 6,
        backgroundColor: props.isSearchMatch ? '#2a2614' : isSelected ? '#171e2b' : '#10141c',
        borderWidth: 1,
        borderColor: isSelected ? '#4f6b95' : '#1f2633',
      },
    },
    h(
      View,
      {
        style: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 4,
        },
      },
      h(
        Pressable,
        { onPress: () => props.onSelect(block.id) },
        h(
          Text,
          { style: { color: '#94a3b8', fontSize: 11 } },
          `#${props.index + 1} ${block.type}`
        )
      )
    ),
    block.type === 'divider'
      ? h(
          Pressable,
          {
            onPress: () => props.onSelect(block.id),
            style: { paddingVertical: 8 },
          },
          h(View, { style: { height: 2, backgroundColor: '#475569', width: '100%' } })
        )
      : h(TextInput, {
          value: textValue,
          multiline: true,
          numberOfLines: viewMode === 'text6' ? 6 : undefined,
          onFocus: () => props.onSelect(block.id),
          onChangeText: (next: string) => props.onChangeText(block.id, next),
          placeholder: block.type === 'heading' ? 'Heading...' : 'Write text...',
          placeholderTextColor: '#475569',
          style: {
            color,
            fontFamily,
            fontSize: block.type === 'heading' ? 16 : 14,
            fontWeight: isBold ? '700' : '400',
            minHeight: block.type === 'heading' ? 28 : 42,
            maxHeight: viewMode === 'text6' ? 132 : undefined,
            textAlignVertical: 'top',
          },
        }),
    isSelected
      ? h(
          View,
          { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 } },
          h(
            Pressable,
            { onPress: () => props.onOpenStyleMenu(block.id), style: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#1e293b' } },
            h(Text, { style: { color: '#93c5fd', fontSize: 14, fontWeight: '600' } }, 'Style')
          ),
          h(
            Pressable,
            { onPress: () => props.onInsertBelow(block.id, 'text'), style: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#1e293b' } },
            h(Text, { style: { color: '#a7f3d0', fontSize: 14, fontWeight: '600' } }, '+Text')
          ),
          h(
            Pressable,
            { onPress: () => props.onInsertAbove(block.id, 'heading'), style: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#1e293b' } },
            h(Text, { style: { color: '#fde68a', fontSize: 14, fontWeight: '600' } }, '+Head')
          ),
          h(
            Pressable,
            { onPress: () => props.onRequestDeleteBlock(block.id), style: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, backgroundColor: '#1e293b' } },
            h(Text, { style: { color: '#fca5a5', fontSize: 14, fontWeight: '600' } }, 'Del')
          )
        )
      : null
  );
}

export function renderStyleMenu(props: StyleMenuProps): React.ReactElement | null {
  if (!props.visible || !props.block) {
    return null;
  }
  const activeType = props.block.type;
  return h(
    View,
    {
      style: {
        marginHorizontal: 12,
        marginVertical: 4,
        padding: 10,
        borderRadius: 6,
        backgroundColor: '#141923',
        borderWidth: 1,
        borderColor: '#334155',
        gap: 8,
      },
    },
    h(
      View,
      { style: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } },
      h(Text, { style: { color: '#e2e8f0', fontSize: 12, fontWeight: '600' } }, 'Block Style'),
      h(
        View,
        { style: { flexDirection: 'row', gap: 8 } },
        h(
          Pressable,
          { onPress: props.onTogglePin },
          h(
            Text,
            { style: { color: props.menuPinned ? '#fbbf24' : '#94a3b8', fontSize: 12 } },
            props.menuPinned ? 'Pinned' : 'Pin'
          )
        ),
        h(
          Pressable,
          { onPress: props.onClose },
          h(Text, { style: { color: '#94a3b8', fontSize: 12 } }, 'Close')
        )
      )
    ),
    h(
      View,
      { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } },
      ...(['heading', 'text', 'divider'] as const).map((kind) =>
        h(
          Pressable,
          {
            key: kind,
            onPress: () => props.onChangeType(kind),
            style: {
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 4,
              backgroundColor: activeType === kind ? '#334155' : '#0f172a',
              borderWidth: 1,
              borderColor: '#475569',
            },
          },
          h(Text, { style: { color: '#f8fafc', fontSize: 12 } }, kind)
        )
      ),
      h(
        Pressable,
        {
          onPress: props.onToggleBold,
          style: {
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 4,
            backgroundColor: '#0f172a',
            borderWidth: 1,
            borderColor: '#475569',
          },
        },
        h(Text, { style: { color: '#f8fafc', fontSize: 12 } }, 'Bold')
      ),
      ...['System', 'monospace', 'serif'].map((font) =>
        h(
          Pressable,
          {
            key: font,
            onPress: () => props.onChangeFont(font),
            style: {
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 4,
              backgroundColor: '#0f172a',
              borderWidth: 1,
              borderColor: '#475569',
            },
          },
          h(Text, { style: { color: '#cbd5e1', fontSize: 12 } }, font)
        )
      )
    ),
    h(
      View,
      { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } },
      ...props.colorSlots.map((hex, slotIdx) =>
        h(
          Pressable,
          {
            key: `${slotIdx}-${hex}`,
            onPress: () => props.onApplyColorSlot(slotIdx, hex),
            onLongPress: () => props.onEditColorSlot(slotIdx),
            style: {
              width: 24,
               height: 24,
              borderRadius: 12,
              backgroundColor: hex,
              borderWidth: 1,
              borderColor: '#cbd5e1',
            },
          }
        )
      )
    )
  );
}

