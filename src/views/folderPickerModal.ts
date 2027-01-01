// src/views/folderPickerModal.ts
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FolderFavorite, SubdirEntry } from '../storage';

const h = React.createElement;

export interface FolderPickerModalState {
  visible: boolean;
  title: string;
  fileLabel: string;
  hasRoot: boolean;
  breadcrumb: string;
  canGoUp: boolean;
  isCurrentFavorite: boolean;
  favorites: FolderFavorite[];
  subdirs: SubdirEntry[];
  newFolderName: string;
  errorText: string;
  onChangeNewFolderName: (value: string) => void;
  onCreateFolder: () => void;
  onGoUp: () => void;
  onOpenSubdir: (entry: SubdirEntry) => void;
  onSelectFavorite: (fav: FolderFavorite) => void;
  onToggleFavorite: () => void;
  onPickRoot: () => void;
  onConfirmCurrent: () => void;
  onCancel: () => void;
}

export function renderFolderPickerModal(state: FolderPickerModalState): React.ReactElement | null {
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
          backgroundColor: 'rgba(0,0,0,0.72)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
        },
      },
      h(
        View,
        {
          style: {
            width: '100%',
            maxWidth: 380,
            maxHeight: '85%',
            backgroundColor: '#131720',
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#334155',
            padding: 14,
            gap: 10,
          },
        },
        h(
          View,
          { style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' } },
          h(Text, { style: { color: '#f8fafc', fontSize: 16, fontWeight: '700' } }, state.title),
          h(
            Pressable,
            {
              onPress: state.onPickRoot,
              style: {
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: '#334155',
              },
            },
            h(Text, { style: { color: '#93c5fd', fontSize: 12 } }, state.hasRoot ? 'Сменить корень' : 'Выбрать корень')
          )
        ),
        h(Text, { style: { color: '#cbd5e1', fontSize: 12 } }, state.fileLabel),
        !state.hasRoot
          ? h(
              Text,
              { style: { color: '#94a3b8', fontSize: 13, lineHeight: 19 } },
              'Один раз выберите общую папку (например, Documents). Дальше выбор, создание подпапок и «Избранное» работают прямо здесь.'
            )
          : h(
              View,
              { style: { gap: 8 } },
              h(
                View,
                {
                  style: {
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    backgroundColor: '#0b0e14',
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: '#1e293b',
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    gap: 8,
                  },
                },
                h(
                  Text,
                  { style: { color: '#e2e8f0', fontSize: 13, flex: 1 }, numberOfLines: 2 },
                  state.breadcrumb
                ),
                h(
                  Pressable,
                  {
                    onPress: state.onToggleFavorite,
                    style: {
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 6,
                      backgroundColor: state.isCurrentFavorite ? '#78350f' : '#1e293b',
                    },
                  },
                  h(
                    Text,
                    { style: { color: state.isCurrentFavorite ? '#fde68a' : '#cbd5e1', fontSize: 12 } },
                    state.isCurrentFavorite ? '★ В избр.' : '☆ В избр.'
                  )
                )
              ),
              state.favorites.length > 0
                ? h(
                    View,
                    { style: { gap: 4 } },
                    h(Text, { style: { color: '#94a3b8', fontSize: 11 } }, 'Избранное'),
                    h(
                      ScrollView,
                      { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: { gap: 6 } },
                      ...state.favorites.map((fav) =>
                        h(
                          Pressable,
                          {
                            key: fav.id,
                            onPress: () => state.onSelectFavorite(fav),
                            style: {
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 6,
                              backgroundColor: '#1e293b',
                              borderWidth: 1,
                              borderColor: '#334155',
                            },
                          },
                          h(Text, { style: { color: '#fde68a', fontSize: 12 } }, `★ ${fav.name}`)
                        )
                      )
                    )
                  )
                : null,
              h(
                ScrollView,
                {
                  style: {
                    maxHeight: 200,
                    backgroundColor: '#0b0e14',
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: '#1e293b',
                  },
                  contentContainerStyle: { padding: 6, gap: 4 },
                  keyboardShouldPersistTaps: 'handled',
                },
                state.canGoUp
                  ? h(
                      Pressable,
                      {
                        onPress: state.onGoUp,
                        style: {
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          borderRadius: 6,
                          backgroundColor: '#172030',
                        },
                      },
                      h(Text, { style: { color: '#93c5fd', fontSize: 13 } }, '.. (Вверх)')
                    )
                  : null,
                ...state.subdirs.map((entry) =>
                  h(
                    Pressable,
                    {
                      key: entry.uri,
                      onPress: () => state.onOpenSubdir(entry),
                      style: {
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: 6,
                        backgroundColor: '#111827',
                      },
                    },
                    h(Text, { style: { color: '#f1f5f9', fontSize: 13 } }, `📁 ${entry.name}`)
                  )
                ),
                state.subdirs.length === 0
                  ? h(Text, { style: { color: '#64748b', fontSize: 12, padding: 8 } }, 'Подпапок нет')
                  : null
              ),
              h(
                View,
                { style: { flexDirection: 'row', gap: 6, alignItems: 'center' } },
                h(TextInput, {
                  value: state.newFolderName,
                  onChangeText: state.onChangeNewFolderName,
                  placeholder: 'Новая подпапка',
                  placeholderTextColor: '#64748b',
                  style: {
                    flex: 1,
                    backgroundColor: '#0b0e14',
                    color: '#f8fafc',
                    borderWidth: 1,
                    borderColor: '#334155',
                    borderRadius: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    fontSize: 13,
                  },
                }),
                h(
                  Pressable,
                  {
                    onPress: state.onCreateFolder,
                    style: {
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 6,
                      backgroundColor: '#1e293b',
                      borderWidth: 1,
                      borderColor: '#334155',
                    },
                  },
                  h(Text, { style: { color: '#e2e8f0', fontSize: 12 } }, '+ Папка')
                )
              )
            ),
        state.errorText ? h(Text, { style: { color: '#f87171', fontSize: 12 } }, state.errorText) : null,
        h(
          View,
          { style: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 2 } },
          h(
            Pressable,
            { onPress: state.onCancel, style: { paddingHorizontal: 12, paddingVertical: 8 } },
            h(Text, { style: { color: '#94a3b8', fontSize: 13 } }, 'Отмена')
          ),
          h(
            Pressable,
            {
              onPress: state.hasRoot ? state.onConfirmCurrent : state.onPickRoot,
              style: {
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 6,
                backgroundColor: '#1d4ed8',
              },
            },
            h(
              Text,
              { style: { color: '#ffffff', fontSize: 13, fontWeight: '600' } },
              state.hasRoot ? 'Сохранить сюда' : 'Выбрать корень'
            )
          )
        )
      )
    )
  );
}
