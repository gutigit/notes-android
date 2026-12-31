// src/views/sheetsOverview.ts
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

export function renderSheetsOverview(props: SheetsOverviewProps): React.ReactElement | null {
  if (!props.visible) {
    return null;
  }
  return h(
    Modal,
    { visible: true, transparent: true, animationType: 'fade', onRequestClose: props.onClose },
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
            maxWidth: 680,
            maxHeight: '85%',
            backgroundColor: '#11151d',
            borderRadius: 8,
            borderWidth: 1,
            borderColor: '#2d3748',
            overflow: 'hidden',
          },
        },
        h(
          View,
          {
            style: {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderBottomColor: '#252b36',
            },
          },
          h(Text, { style: { color: '#f8fafc', fontSize: 16, fontWeight: '700' } }, 'Sheets'),
          h(
            View,
            { style: { flexDirection: 'row', alignItems: 'center', gap: 8 } },
            h(
              Pressable,
              {
                onPress: props.onImportJson,
                style: {
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 4,
                  backgroundColor: '#1f2937',
                  borderWidth: 1,
                  borderColor: '#374151',
                },
              },
              h(Text, { style: { color: '#93c5fd', fontSize: 12 } }, 'Import JSON')
            ),
            h(
              Pressable,
              {
                onPress: props.onClose,
                style: {
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 4,
                  backgroundColor: '#1f2937',
                },
              },
              h(Text, { style: { color: '#f8fafc', fontSize: 13 } }, 'X')
            )
          )
        ),
        h(
          ScrollView,
          { style: { padding: 10 } },
          props.items.length === 0
            ? h(
                Text,
                { style: { color: '#94a3b8', fontSize: 13, padding: 12 } },
                'No saved sheets in cache yet.'
              )
            : null,
          ...props.items.map((item) => {
            const rec = item as unknown as Record<string, unknown>;
            const expanded = Boolean(props.expandedNoteIds[item.noteId]);
            const headings = extractHeadings(item);
            const title =
              typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : item.noteId;
            const rawFileName =
              typeof rec.fileName === 'string' && rec.fileName.trim()
                ? rec.fileName.trim()
                : typeof rec.sheetFileName === 'string' && rec.sheetFileName.trim()
                  ? rec.sheetFileName.trim()
                  : typeof rec.name === 'string' && rec.name.trim()
                    ? rec.name.trim()
                    : `${title}.json`;
            const fileBase = rawFileName.replace(/\.json$/i, '').trim().toLowerCase();
            const showSubtitle = title.toLowerCase() !== fileBase && title !== item.noteId;
            const titleColor =
              typeof rec.titleColor === 'string' && rec.titleColor ? rec.titleColor : '#f1f5f9';
            const titleFont =
              typeof rec.titleFont === 'string' && rec.titleFont ? rec.titleFont : undefined;
            const scope =
              typeof rec.storageScope === 'string' && rec.storageScope ? rec.storageScope : 'cache';

            return h(
              View,
              {
                key: item.noteId,
                style: {
                  marginBottom: 6,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: '#252f3f',
                  backgroundColor: '#161c26',
                },
              },
              h(
                View,
                {
                  style: {
                    minHeight: 48,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 10,
                    gap: 8,
                  },
                },
                h(
                  Pressable,
                  {
                    onPress: () => props.onToggleExpand(item.noteId),
                    style: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
                  },
                  h(Text, { style: { color: '#94a3b8', fontSize: 14 } }, expanded ? '▾' : '▸')
                ),
                h(
                  Pressable,
                  {
                    onPress: () => props.onOpenItem(item),
                    style: { flex: 1, paddingVertical: 8 },
                  },
                  h(
                    Text,
                    {
                      numberOfLines: 1,
                      style: {
                        color: titleColor,
                        fontFamily: titleFont,
                        fontSize: 14,
                        fontWeight: '600',
                      },
                    },
                    rawFileName
                  ),
                  showSubtitle
                    ? h(
                        Text,
                        {
                          numberOfLines: 1,
                          style: {
                            color: '#94a3b8',
                            fontSize: 11,
                            marginTop: 2,
                          },
                        },
                        title
                      )
                    : null
                ),
                h(
                  Text,
                  {
                    style: {
                      color: '#93c5fd',
                      fontSize: 11,
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                      borderRadius: 4,
                      backgroundColor: '#0f172a',
                    },
                  },
                  scope
                )
              ),
              expanded && headings.length > 0
                ? h(
                    View,
                    { style: { paddingLeft: 42, paddingRight: 10, paddingBottom: 8, gap: 4 } },
                    ...headings.map((hd) =>
                      h(
                        Pressable,
                        {
                          key: hd.blockId,
                          onPress: () => props.onOpenItem(item, hd.blockId),
                          style: { paddingVertical: 4 },
                        },
                        h(
                          Text,
                          {
                            numberOfLines: 1,
                            style: {
                              color: hd.color || '#cbd5e1',
                              fontFamily: hd.font,
                              fontSize: 12,
                            },
                          },
                          hd.text
                        )
                      )
                    )
                  )
                : null
            );
          })
        )
      )
    )
  );
}
