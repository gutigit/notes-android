// src/views/bars.ts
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

export function renderTopBar(props: TopBarProps): React.ReactElement {
  const runAndClose = (fn: () => void) => () => {
    props.onCloseMenu();
    fn();
  };

  return h(
    View,
    {
      style: [
        getStyleRecord('topBar'),
        {
          backgroundColor: '#11141a',
          borderBottomWidth: 1,
          borderBottomColor: '#252b36',
          paddingHorizontal: 10,
          paddingVertical: 8,
          zIndex: 50,
        },
      ],
    },
    h(
      View,
      {
        style: {
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        },
      },
      h(
        Pressable,
        {
          onPress: () => props.onToggleMenu('file'),
          style: {
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 4,
            backgroundColor: props.openMenu === 'file' ? '#2b3445' : '#1a1f29',
            borderWidth: 1,
            borderColor: '#2d3442',
          },
        },
        h(Text, { style: { color: '#f3f4f6', fontSize: 13 } }, 'File')
      ),
      h(
        Pressable,
        {
          onPress: () => props.onToggleMenu('edit'),
          style: {
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 4,
            backgroundColor: props.openMenu === 'edit' ? '#2b3445' : '#1a1f29',
            borderWidth: 1,
            borderColor: '#2d3442',
          },
        },
        h(Text, { style: { color: '#f3f4f6', fontSize: 13 } }, 'Edit')
      ),
      h(
        Pressable,
        {
          onPress: () => props.onToggleMenu('view'),
          style: {
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 4,
            backgroundColor: props.openMenu === 'view' ? '#2b3445' : '#1a1f29',
            borderWidth: 1,
            borderColor: '#2d3442',
          },
        },
        h(Text, { style: { color: '#f3f4f6', fontSize: 13 } }, 'View')
      ),
      h(
        Text,
        {
          style: {
            color: props.dirty ? '#f59e0b' : '#6ee7b7',
            fontSize: 12,
            marginLeft: 4,
          },
        },
        props.dirty ? 'Unsaved' : 'Saved'
      ),
    ),
    props.openMenu === 'file'
      ? h(
          View,
          {
            style: {
              marginTop: 8,
              width: 210,
              padding: 6,
              backgroundColor: '#131720',
              borderWidth: 1,
              borderColor: '#2d3442',
              borderRadius: 6,
            },
          },
          renderMenuButton('New Sheet', runAndClose(props.onNewSheet)),
          renderMenuButton('Open', runAndClose(props.onOpenSheets)),
          renderMenuButton('Save', runAndClose(props.onSaveSheet)),
          renderMenuButton('Export to TXT', runAndClose(props.onExportTxt)),
          renderMenuButton('Export to MD', runAndClose(props.onExportMd)),
          renderMenuButton('BackUp', runAndClose(props.onBackupNotes))
        )
      : null,
    props.openMenu === 'edit'
      ? h(
          View,
          {
            style: {
              marginTop: 8,
              width: 180,
              padding: 6,
              backgroundColor: '#131720',
              borderWidth: 1,
              borderColor: '#2d3442',
              borderRadius: 6,
            },
          },
          renderMenuButton('Undo', runAndClose(props.onUndo), !props.canUndo),
          renderMenuButton('Search', runAndClose(props.onOpenSearch))
        )
      : null,
    props.searchOpen
      ? h(
          View,
          {
            style: {
              flexDirection: 'row',
              alignItems: 'center',
              marginTop: 6,
              gap: 6,
            },
          },
          h(TextInput, {
            value: props.searchQuery,
            onChangeText: props.onChangeSearch,
            autoFocus: true,
            placeholder: 'Search...',
            placeholderTextColor: '#6b7280',
            style: {
              flex: 1,
              backgroundColor: '#0b0e14',
              color: '#f3f4f6',
              borderWidth: 1,
              borderColor: '#2d3442',
              borderRadius: 4,
              paddingHorizontal: 8,
              paddingVertical: 4,
              fontSize: 12,
            },
          }),
          props.searchQuery.length > 0
            ? h(
                Text,
                { style: { color: '#9ca3af', fontSize: 12 } },
                props.searchHitsCount > 0
                  ? `${props.activeHitIndex + 1}/${props.searchHitsCount}`
                  : '0/0'
              )
            : null,
          h(
            Pressable,
            {
              disabled: props.searchHitsCount === 0,
              onPress: () => props.onStepSearchHit(-1),
              style: {
                paddingHorizontal: 6,
                paddingVertical: 4,
                backgroundColor: '#1a1f29',
                borderRadius: 4,
                opacity: props.searchHitsCount === 0 ? 0.4 : 1,
              },
            },
            h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, '▲')
          ),
          h(
            Pressable,
            {
              disabled: props.searchHitsCount === 0,
              onPress: () => props.onStepSearchHit(1),
              style: {
                paddingHorizontal: 6,
                paddingVertical: 4,
                backgroundColor: '#1a1f29',
                borderRadius: 4,
                opacity: props.searchHitsCount === 0 ? 0.4 : 1,
              },
            },
            h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, '▼')
          ),
          h(
            Pressable,
            {
              onPress: props.onCloseSearch,
              style: {
                paddingHorizontal: 6,
                paddingVertical: 4,
                backgroundColor: '#1a1f29',
                borderRadius: 4,
              },
            },
            h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, '×')
          )
        )
      : null,
    props.openMenu === 'view'
      ? h(
          View,
          {
            style: {
              marginTop: 8,
              width: 190,
              padding: 6,
              backgroundColor: '#131720',
              borderWidth: 1,
              borderColor: '#2d3442',
              borderRadius: 6,
            },
          },
          renderMenuButton(
            'Heads',
            runAndClose(() => props.onSetViewMode('heads')),
            false,
            props.viewMode === 'heads'
          ),
          renderMenuButton(
            'Text 6 row',
            runAndClose(() => props.onSetViewMode('text6')),
            false,
            props.viewMode === 'text6'
          ),
          renderMenuButton(
            'Text All',
            runAndClose(() => props.onSetViewMode('textAll')),
            false,
            props.viewMode === 'textAll'
          )
        )
      : null
  );
}
export function renderNoteStrip(props: NoteStripProps): React.ReactElement {
  return h(
    ScrollView,
    {
      horizontal: true,
      showsHorizontalScrollIndicator: false,
      style: [
        getStyleRecord('noteStrip'),
        {
          backgroundColor: '#0e1117',
          borderBottomWidth: 1,
          borderBottomColor: '#252b36',
          paddingHorizontal: 8,
          paddingVertical: 6,
          flexGrow: 0,
        },
      ],
      contentContainerStyle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      },
    },
    ...props.notes.map((note, idx) => {
      const active = note.id === props.selectedNoteId;
      const sheetName =
        typeof note.title === 'string' && note.title.trim().length > 0
          ? note.title.trim()
          : `Sheet ${idx + 1}`;
      const parts: string[] = [sheetName];
      if (active) {
        const activeIdx = props.selectedBlockId
          ? note.blocks.findIndex((b) => b.id === props.selectedBlockId)
          : note.blocks.length > 0
            ? 0
            : -1;
        let headingAbove = '';
        for (let i = activeIdx; i >= 0; i -= 1) {
          const blk = note.blocks[i];
          if (blk && blk.type === 'heading' && 'text' in blk && typeof blk.text === 'string' && blk.text.trim().length > 0) {
            headingAbove = blk.text.trim();
            break;
          }
        }
        const activeBlock = activeIdx >= 0 ? note.blocks[activeIdx] : undefined;
        if (headingAbove) {
          parts.push(headingAbove);
        }
        if (activeBlock) {
          if (activeBlock.type === 'heading') {
            if (!headingAbove) {
              parts.push('head');
            }
          } else if (activeBlock.type === 'divider') {
            parts.push('Delimiter');
          } else {
            parts.push('Text');
          }
        }
      }
      const rawTitle = parts.join(' -> ');
      const label = active && props.dirty ? `${rawTitle} *` : rawTitle;
      return h(
        View,
        {
          key: note.id,
          style: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: active ? '#253044' : '#161b24',
            borderWidth: 1,
            borderColor: active ? '#4f6b95' : '#28303e',
            borderRadius: 4,
            paddingLeft: 10,
            paddingRight: 4,
            paddingVertical: 4,
            gap: 6,
          },
        },
        h(
          Pressable,
          { onPress: () => props.onSelectNote(note.id) },
          h(
            Text,
            {
              numberOfLines: 1,
              style: { color: active ? '#ffffff' : '#cbd5e1', fontSize: 12 },
            },
            label
          )
        ),
        props.notes.length > 1
          ? h(
              Pressable,
              {
                onPress: () => props.onRequestDeleteNote(note.id),
                style: { paddingHorizontal: 4, paddingVertical: 2 },
              },
              h(Text, { style: { color: '#94a3b8', fontSize: 12 } }, '×')
            )
          : null
      );
    }),
    h(
      Pressable,
      {
        key: '__add_sheet__',
        onPress: props.onNewSheet,
        style: {
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 4,
          backgroundColor: '#1a2230',
          borderWidth: 1,
          borderColor: '#2d3748',
        },
      },
      h(Text, { style: { color: '#93c5fd', fontSize: 12 } }, '+')
    )
  );
}

export function renderNotebookTitle(props: NotebookTitleProps): React.ReactElement {
  return h(
    View,
    {
      style: [
        getStyleRecord('notebookTitleWrap'),
        {
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: 6,
          borderBottomWidth: 1,
          borderBottomColor: '#1f2633',
          backgroundColor: '#0c0f15',
        },
      ],
    },
    h(TextInput, {
      value: props.title,
      onChangeText: props.onChangeTitle,
      placeholder: 'Sheet title...',
      placeholderTextColor: '#64748b',
      style: {
        color: '#f8fafc',
        fontSize: 18,
        fontWeight: '700',
        paddingVertical: 4,
      },
    }),
    h(
      Text,
      { style: { color: '#64748b', fontSize: 11, marginTop: 2 } },
      `${props.fileName}${props.dirty ? ' • unsaved' : ''}`
    )
  );
}


export function renderBottomBar(props: BottomBarProps): React.ReactElement {
  const stepOptions = Array.of(1, 2, 5, 10);
  const nextStep = () => {
    const idx = stepOptions.indexOf(props.moveStep);
    const next = stepOptions[(idx + 1) % stepOptions.length];
    props.onChangeMoveStep(next);
  };

  const btnStyle = (disabled: boolean) => ({
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 4,
    backgroundColor: '#1a1f29',
    borderWidth: 1,
    borderColor: '#2d3442',
    opacity: disabled ? 0.45 : 1,
  });

  return h(
    View,
    {
      style: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 8,
        backgroundColor: '#11141a',
        borderTopWidth: 1,
        borderTopColor: '#252b36',
      },
    },
    h(
      Pressable,
      { onPress: nextStep, style: btnStyle(false) },
      h(Text, { style: { color: '#fbbf24', fontSize: 12 } }, `Step ${props.moveStep}`)
    ),
    h(
      Pressable,
      { disabled: !props.hasSelection, onPress: props.onJumpUp, style: btnStyle(!props.hasSelection) },
      h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, 'JumpUp')
    ),
    h(
      Pressable,
      { disabled: !props.hasSelection, onPress: props.onJumpDown, style: btnStyle(!props.hasSelection) },
      h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, 'JumpDown')
    ),
    h(
      Pressable,
      { disabled: !props.hasSelection, onPress: props.onMoveUp, style: btnStyle(!props.hasSelection) },
      h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, 'Up')
    ),
    h(
      Pressable,
      { disabled: !props.hasSelection, onPress: props.onMoveDown, style: btnStyle(!props.hasSelection) },
      h(Text, { style: { color: '#e5e7eb', fontSize: 12 } }, 'Down')
    ),
    h(
      View,
      { style: { flexDirection: 'row', gap: 6, marginLeft: 'auto' } },
      h(
        Pressable,
        { onPress: props.onAddHeading, style: btnStyle(false) },
        h(Text, { style: { color: '#fde68a', fontSize: 12 } }, '+Head')
      ),
      h(
        Pressable,
        { onPress: props.onAddText, style: btnStyle(false) },
        h(Text, { style: { color: '#a7f3d0', fontSize: 12 } }, '+Text')
      ),
      h(
        Pressable,
        { onPress: props.onAddDivider, style: btnStyle(false) },
        h(Text, { style: { color: '#cbd5e1', fontSize: 12 } }, '+Div')
      )
    )
  );
}
