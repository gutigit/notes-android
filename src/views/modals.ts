// src/views/modals.ts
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

export function renderPaletteModal(props: PaletteModalState): React.ReactElement | null {
  if (!props.visible) {
    return null;
  }
  const presets = ['#e5e7eb', '#f87171', '#fbbf24', '#34d399', '#60a5fa', '#c084fc'];
  return h(
    Modal,
    { visible: true, transparent: true, animationType: 'fade', onRequestClose: props.onClose },
    h(
      View,
      {
        style: {
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.7)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
        },
      },
      h(
        View,
        {
          style: {
            width: 300,
            backgroundColor: '#131720',
            borderRadius: 8,
            borderWidth: 1,
            borderColor: '#334155',
            padding: 14,
            gap: 10,
          },
        },
        h(
          Text,
          { style: { color: '#f8fafc', fontSize: 14, fontWeight: '600' } },
          `Color slot #${props.slotIndex + 1}`
        ),
        h(TextInput, {
          value: props.draftHex,
          onChangeText: props.onChangeDraftHex,
          placeholder: '#60a5fa',
          placeholderTextColor: '#64748b',
          style: {
            backgroundColor: '#0b0e14',
            color: '#f8fafc',
            borderWidth: 1,
            borderColor: '#334155',
            borderRadius: 4,
            paddingHorizontal: 8,
            paddingVertical: 6,
            fontSize: 13,
          },
        }),
        h(
          View,
          { style: { flexDirection: 'row', gap: 8 } },
          ...presets.map((hex) =>
            h(Pressable, {
              key: hex,
              onPress: () => props.onPickPreset(hex),
              style: { width: 24, height: 24, borderRadius: 12, backgroundColor: hex },
            })
          )
        ),
        h(
          View,
          { style: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 } },
          h(
            Pressable,
            { onPress: props.onClose, style: { padding: 6 } },
            h(Text, { style: { color: '#94a3b8', fontSize: 13 } }, 'Cancel')
          ),
          h(
            Pressable,
            { onPress: props.onApply, style: { padding: 6 } },
            h(Text, { style: { color: '#93c5fd', fontSize: 13 } }, 'Apply')
          )
        )
      )
    )
  );
}

function renderSimpleDialog(
  state: ConfirmModalState | DeleteModalState,
  danger: boolean
): React.ReactElement | null {
  if (!state.visible) {
    return null;
  }
  return h(
    Modal,
    { visible: true, transparent: true, animationType: 'fade', onRequestClose: state.onCancel },
    h(
      View,
      {
        style: {
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.7)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
        },
      },
      h(
        View,
        {
          style: {
            width: 340,
            backgroundColor: '#131720',
            borderRadius: 8,
            borderWidth: 1,
            borderColor: '#334155',
            padding: 16,
            gap: 12,
          },
        },
        h(Text, { style: { color: '#f8fafc', fontSize: 15, fontWeight: '700' } }, state.title),
        h(Text, { style: { color: '#cbd5e1', fontSize: 13 } }, state.message),
        'onChangeInput' in state && state.onChangeInput
          ? h(
              View,
              { style: { gap: 4 } },
              state.inputLabel
                ? h(Text, { style: { color: '#94a3b8', fontSize: 12 } }, state.inputLabel)
                : null,
              h(TextInput, {
                value: state.inputValue ?? '',
                onChangeText: state.onChangeInput,
                placeholder: state.inputPlaceholder ?? '',
                placeholderTextColor: '#64748b',
                style: {
                  backgroundColor: '#0b0e14',
                  color: '#f8fafc',
                  borderWidth: 1,
                  borderColor: '#334155',
                  borderRadius: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  fontSize: 13,
                },
              })
            )
          : null,
        (state as ConfirmModalState).onSecondary && (state as ConfirmModalState).secondaryLabel
          ? h(
              Pressable,
              {
                onPress: (state as ConfirmModalState).onSecondary,
                style: {
                  alignSelf: 'flex-start',
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 4,
                  borderWidth: 1,
                  borderColor: '#334155',
                },
              },
              h(Text, { style: { color: '#93c5fd', fontSize: 12 } }, (state as ConfirmModalState).secondaryLabel)
            )
          : null,
        h(
          View,
          { style: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 } },
          h(
            Pressable,
            { onPress: () => {}, style: { paddingHorizontal: 10, paddingVertical: 6 } },
            h(Text, { style: { color: '#93c5fd', fontSize: 13 } }, 'Change Folder')
          ),
          h(
            Pressable,
            { onPress: state.onCancel, style: { paddingHorizontal: 10, paddingVertical: 6 } },
            h(Text, { style: { color: '#94a3b8', fontSize: 13 } }, state.cancelLabel)
          ),
          h(
            Pressable,
            {
              onPress: state.onConfirm,
              style: {
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 4,
                backgroundColor: danger ? '#7f1d1d' : '#1d4ed8',
              },
            },
            h(Text, { style: { color: '#ffffff', fontSize: 13 } }, state.confirmLabel)
          )
        )
      )
    )
  );
}

export function renderConfirmModal(state: ConfirmModalState): React.ReactElement | null {
  return renderSimpleDialog(state, false);
}

export function renderDeleteModal(state: DeleteModalState): React.ReactElement | null {
  return renderSimpleDialog(state, true);
}

