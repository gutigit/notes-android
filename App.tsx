// App.tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StatusBar, View, Alert } from 'react-native';
import { Block, Note, SheetIndexItem } from './src/model';
import {
  NewBlockKind,
  createBlock,
  createEmptyNote,
  findJumpTargetIndex,
  insertBlockRelative,
  moveBlockByStep,
  patchBlockStyle,
  removeBlockSafely,
  updateBlockText,
} from './src/noteOps';
import {
  performBackupNotes,
  performExportMd,
  performExportTxt,
  performImportJsonWithMeta,
  performOpenFromIndex,
  performSaveSheet,
} from './src/sheetActions';
import {
  SheetFileBinding,
  FolderPurpose,
  buildSheetFileName,
  DEFAULT_FOLDER_SUBPATHS,
  FolderFavorite,
  SubdirEntry,
  assignFolderForPurpose,
  createSubdirectoryIn,
  listSubdirectories,
  loadFolderFavorites,
  loadFolderPrefs,
  loadFolderRoot,
  pickAndSaveFolderRoot,
  toggleFolderFavorite,
  loadFileBindings,
  loadNotes,
  loadSheetIndexCache,
  saveNotes,
  buildSheetIndexItem,
  saveSheetIndexCache,
} from './src/storage';
import {
  ConfirmModalState,
  FolderPickerModalState,
  DeleteModalState,
  OpenMenuKind,
  SearchHitView,
  ViewMode,
  renderBottomBar,
  renderConfirmModal,
  renderFolderPickerModal,
  renderDeleteModal,
  renderNoteStrip,
  renderNotebookTitle,
  renderPaletteModal,
  renderSheetsOverview,
  renderStyleMenu,
  renderTopBar,
  renderBlockRow,
} from './src/views';

const h = React.createElement;

const PALETTE_STORAGE_KEY = 'notes_editor_palette_v1';
const UI_STATE_STORAGE_KEY = 'notes_editor_ui_v1';
const AUTOSAVE_DEBOUNCE_MS = 1500;
const MAX_UNDO_STACK = 40;

const DEFAULT_COLOR_SLOTS = Array.of(
  '#e5e7eb',
  '#f87171',
  '#fbbf24',
  '#34d399',
  '#60a5fa',
  '#c084fc'
);

interface PersistedUiState {
  selId?: string;
  viewMode?: ViewMode;
  scrollY?: number;
}

function isViewMode(value: unknown): value is ViewMode {
  return value === 'heads' || value === 'text6' || value === 'textAll';
}

function findSearchHits(note: Note | undefined, query: string): SearchHitView[] {
  const needle = query.trim().toLowerCase();
  if (!note || !needle) {
    return [];
  }
  const hits: SearchHitView[] = [];
  note.blocks.forEach((block, blockIndex) => {
    if (block.type === 'divider') {
      return;
    }
    const text = 'text' in block && typeof block.text === 'string' ? block.text : '';
    if (text.toLowerCase().includes(needle)) {
      hits.push({
        blockId: block.id,
        blockIndex,
        preview: text.slice(0, 60),
      });
    }
  });
  return hits;
}

function getNoteHeadingText(note: Note | undefined): string {
  if (!note) {
    return '';
  }
  const heading = note.blocks.find((block) => block.type === 'heading');
  if (heading && 'text' in heading && typeof heading.text === 'string') {
    return heading.text;
  }
  return '';
}

function cloneNotes(list: Note[]): Note[] {
  return JSON.parse(JSON.stringify(list)) as Note[];
}
export default function App(): React.ReactElement {
  const [notes, setNotes] = useState<Note[]>(() => [createEmptyNote('')]);
  const [selectedNoteId, setSelectedNoteId] = useState<string>('');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [dirty, setDirty] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<OpenMenuKind>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('textAll');
  const [moveStep, setMoveStep] = useState<number>(1);
  const [undoStack, setUndoStack] = useState<Note[][]>([]);

  const [styleMenuVisible, setStyleMenuVisible] = useState<boolean>(false);
  const [menuPinned, setMenuPinned] = useState<boolean>(false);
  const [colorSlots, setColorSlots] = useState<string[]>(DEFAULT_COLOR_SLOTS);
  const [paletteVisible, setPaletteVisible] = useState<boolean>(false);
  const [paletteSlotIndex, setPaletteSlotIndex] = useState<number>(0);
  const [paletteDraftHex, setPaletteDraftHex] = useState<string>('#e5e7eb');

  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeHitIndex, setActiveHitIndex] = useState<number>(0);

  const [bindings, setBindings] = useState<Record<string, SheetFileBinding>>({});
  const [sheetIndex, setSheetIndex] = useState<SheetIndexItem[]>([]);
  const [overviewVisible, setOverviewVisible] = useState<boolean>(false);
  const [expandedNoteIds, setExpandedNoteIds] = useState<Record<string, boolean>>({});

  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
    visible: false,
    title: '',
    message: '',
    confirmLabel: 'OK',
    cancelLabel: 'Cancel',
    onConfirm: () => {},
    onCancel: () => {},
  });

  const [deleteModal, setDeleteModal] = useState<DeleteModalState>({
    visible: false,
    title: '',
    message: '',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    onConfirm: () => {},
    onCancel: () => {},
  });

  const hydratedRef = useRef<boolean>(false);
  const notesRef = useRef<Note[]>(notes);
  notesRef.current = notes;
  const selectedNoteIdRef = useRef<string>(selectedNoteId);
  selectedNoteIdRef.current = selectedNoteId;
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const scrollYRef = useRef<number>(0);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const blockOffsetsRef = useRef<Record<string, number>>({});
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueuePersist = useCallback((task: () => Promise<void>) => {
    saveQueueRef.current = saveQueueRef.current.then(task).catch(() => {});
  }, []);

  const persistUiStateNow = useCallback(() => {
    const payload: PersistedUiState = {
      selId: selectedNoteIdRef.current,
      viewMode: viewModeRef.current,
      scrollY: scrollYRef.current,
    };
    enqueuePersist(async () => {
      await AsyncStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(payload));
    });
  }, [enqueuePersist]);

  const flushNotesNow = useCallback(
    (snapshot: Note[]) => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      enqueuePersist(async () => {
        await saveNotes(snapshot);
      });
    },
    [enqueuePersist]
  );

  const scheduleNotesAutosave = useCallback(
    (snapshot: Note[]) => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = setTimeout(() => {
        autosaveTimerRef.current = null;
        enqueuePersist(async () => {
          await saveNotes(snapshot);
        });
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [enqueuePersist]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedNotes, loadedBindings, loadedIndex, rawPalette, rawUi] = await Promise.all([
        loadNotes(),
        loadFileBindings(),
        loadSheetIndexCache(),
        AsyncStorage.getItem(PALETTE_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(UI_STATE_STORAGE_KEY).catch(() => null),
      ]);
      if (!active) {
        return;
      }

      const initialNotes = loadedNotes.length > 0 ? loadedNotes : [createEmptyNote('')];
      let nextSelId = initialNotes[0].id;

      if (rawUi) {
        try {
          const parsedUi = JSON.parse(rawUi) as PersistedUiState;
          if (parsedUi.selId && initialNotes.some((n) => n.id === parsedUi.selId)) {
            nextSelId = parsedUi.selId;
          }
          if (isViewMode(parsedUi.viewMode)) {
            setViewMode(parsedUi.viewMode);
          }
          if (typeof parsedUi.scrollY === 'number' && parsedUi.scrollY > 0) {
            scrollYRef.current = parsedUi.scrollY;
          }
        } catch {
          // ignore malformed UI cache
        }
      }

      if (rawPalette) {
        try {
          const parsedPalette: unknown = JSON.parse(rawPalette);
          if (Array.isArray(parsedPalette) && parsedPalette.length > 0) {
            setColorSlots(parsedPalette.filter((c): c is string => typeof c === 'string'));
          }
        } catch {
          // ignore malformed palette cache
        }
      }

      setNotes(initialNotes);
      setSelectedNoteId(nextSelId);
      const currentNote = initialNotes.find((n) => n.id === nextSelId) ?? initialNotes[0];
      setSelectedBlockId(currentNote.blocks[0]?.id ?? null);
      setBindings(loadedBindings);
      setSheetIndex(loadedIndex);
      hydratedRef.current = true;
    })();

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function' || typeof window.addEventListener !== 'function') {
      return;
    }
    const handleUnload = () => {
      flushNotesNow(notesRef.current);
      persistUiStateNow();
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
    };
  }, [flushNotesNow, persistUiStateNow]);

  const currentNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? notes[0],
    [notes, selectedNoteId]
  );

  const selectedBlock = useMemo<Block | null>(
    () => currentNote?.blocks.find((b) => b.id === selectedBlockId) ?? null,
    [currentNote, selectedBlockId]
  );

  const searchHits = useMemo(
    () => findSearchHits(currentNote, searchQuery),
    [currentNote, searchQuery]
  );

  const searchHitIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    searchHits.forEach((hit) => {
      map[hit.blockId] = true;
    });
    return map;
  }, [searchHits]);

  const scrollToBlock = useCallback((blockId: string) => {
    setSelectedBlockId(blockId);
    setTimeout(() => {
      const y = blockOffsetsRef.current[blockId];
      if (typeof y === 'number' && scrollViewRef.current) {
        scrollViewRef.current.scrollTo({ y: Math.max(0, y - 16), animated: true });
      }
    }, 40);
  }, []);

  const commitNotesChange = useCallback(
    (updater: (prev: Note[]) => Note[], options?: { immediate?: boolean; pushUndo?: boolean }) => {
      setNotes((prev) => {
        if (options?.pushUndo !== false) {
          const snapshot = cloneNotes(prev);
          setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_STACK - 1)), snapshot]);
        }
        const next = updater(prev);
        if (options?.immediate) {
          flushNotesNow(next);
        } else {
          scheduleNotesAutosave(next);
        }
        return next;
      });
      setDirty(true);
    },
    [flushNotesNow, scheduleNotesAutosave]
  );

  const updateCurrentNoteBlocks = useCallback(
    (updater: (blocks: Block[]) => Block[], immediate: boolean = false) => {
      if (!currentNote) {
        return;
      }
      const targetNoteId = currentNote.id;
      commitNotesChange(
        (prev) =>
          prev.map((note) =>
            note.id === targetNoteId ? { ...note, blocks: updater(note.blocks) } : note
          ),
        { immediate }
      );
    },
    [commitNotesChange, currentNote]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) {
        return stack;
      }
      const previous = stack[stack.length - 1];
      setNotes(previous);
      flushNotesNow(previous);
      setDirty(true);
      return stack.slice(0, -1);
    });
  }, [flushNotesNow]);

  const handleNewSheet = useCallback(() => {
    const fresh = createEmptyNote('');
    commitNotesChange((prev) => [...prev, fresh], { immediate: true });
    setSelectedNoteId(fresh.id);
    setSelectedBlockId(fresh.blocks[0]?.id ?? null);
    persistUiStateNow();
  }, [commitNotesChange, persistUiStateNow]);

  const [folderPicker, setFolderPicker] = useState<FolderPickerModalState>({
    visible: false,
    title: "",
    fileLabel: "",
    hasRoot: false,
    breadcrumb: "",
    canGoUp: false,
    isCurrentFavorite: false,
    favorites: [],
    subdirs: [],
    newFolderName: "",
    errorText: "",
    onChangeNewFolderName: () => {},
    onCreateFolder: () => {},
    onGoUp: () => {},
    onOpenSubdir: () => {},
    onSelectFavorite: () => {},
    onToggleFavorite: () => {},
    onPickRoot: () => {},
    onConfirmCurrent: () => {},
    onCancel: () => {},
  });

  const runWithFolderChoice = useCallback(
    async (
      purpose: FolderPurpose,
      title: string,
      fileLabel: string,
      run: (forcePick: boolean, customSubpath?: string) => Promise<void>
    ) => {
      const [root, prefs, initialFavs] = await Promise.all([
        loadFolderRoot(),
        loadFolderPrefs(),
        loadFolderFavorites(),
      ]);
      const saved = prefs[purpose];
      let activeRoot = root;
      let favs: FolderFavorite[] = initialFavs;
      let stack: SubdirEntry[] = activeRoot ? [{ name: activeRoot.name, uri: activeRoot.uri }] : [];
      if (activeRoot && saved?.uri && saved.uri !== activeRoot.uri) {
        stack = [...stack, { name: saved.name, uri: saved.uri }];
      }
      let draftName = "";
      let err = "";
      const closeModal = () => setFolderPicker((prev) => ({ ...prev, visible: false }));
      const getSubpath = () => stack.slice(1).map((item) => item.name).join("/");
      const syncModal = () => {
        const current = stack[stack.length - 1];
        let subdirs: SubdirEntry[] = [];
        if (current) {
          try {
            subdirs = listSubdirectories(current.uri);
          } catch {
            subdirs = [];
          }
        }
        setFolderPicker({
          visible: true,
          title,
          fileLabel,
          hasRoot: Boolean(activeRoot && current),
          breadcrumb: stack.map((s) => s.name).join(" / "),
          canGoUp: stack.length > 1,
          isCurrentFavorite: Boolean(current && favs.some((f) => f.uri === current.uri)),
          favorites: favs,
          subdirs,
          newFolderName: draftName,
          errorText: err,
          onChangeNewFolderName: (value) => {
            draftName = value;
            err = "";
            syncModal();
          },
          onCreateFolder: () => {
            if (!current) return;
            try {
              const created = createSubdirectoryIn(current.uri, draftName);
              if (!created) {
                err = "Введите имя папки";
              } else {
                draftName = "";
                err = "";
                stack = [...stack, created];
              }
            } catch {
              err = "Не удалось создать папку";
            }
            syncModal();
          },
          onGoUp: () => {
            if (stack.length > 1) {
              stack = stack.slice(0, -1);
              err = "";
              syncModal();
            }
          },
          onOpenSubdir: (entry) => {
            stack = [...stack, entry];
            err = "";
            syncModal();
          },
          onSelectFavorite: (fav) => {
            if (activeRoot && fav.uri === activeRoot.uri) {
              stack = [{ name: activeRoot.name, uri: activeRoot.uri }];
            } else {
              stack = activeRoot
                ? [{ name: activeRoot.name, uri: activeRoot.uri }, { name: fav.name, uri: fav.uri }]
                : [{ name: fav.name, uri: fav.uri }];
            }
            err = "";
            syncModal();
          },
          onToggleFavorite: () => {
            if (!current) return;
            void toggleFolderFavorite({
              name: current.name,
              uri: current.uri,
              subpath: getSubpath() || DEFAULT_FOLDER_SUBPATHS[purpose],
            }).then((nextFavs) => {
              favs = nextFavs;
              syncModal();
            });
          },
          onPickRoot: () => {
            void pickAndSaveFolderRoot().then((picked) => {
              if (picked.status !== 'ok') return;
              activeRoot = picked.root;
              stack = [{ name: picked.root.name, uri: picked.root.uri }];
              err = "";
              syncModal();
            });
          },
          onConfirmCurrent: () => {
            if (!current) return;
            const sub = getSubpath();
            closeModal();
            void assignFolderForPurpose(purpose, current.uri, current.name, sub).then(() => run(false));
          },
          onCancel: closeModal,
        });
      };
      syncModal();
    },
    []
  );

  const runFileCommandFlow = useCallback(
    async (
      purpose: FolderPurpose,
      actionLabel: string,
      targetLabel: string,
      pathHeader: string,
      defaultSubfolder: string,
      fileLabel: string,
      execute: (forcePick: boolean) => Promise<void>
    ) => {
      const modalTitle = `${actionLabel}: ${targetLabel}`;
      const closeConfirm = () => setConfirmModal((prev) => ({ ...prev, visible: false, onSecondary: undefined }));
      const showStep3 = async () => {
        const prefs = await loadFolderPrefs();
        const savedPref = prefs[purpose];
        const folderDisplay = savedPref?.name || defaultSubfolder;
        const pathLine = savedPref?.subpath
          ? `${savedPref.subpath.split('/').join(' -> ')} ->`
          : purpose === 'backup' ? `Documents -> ${folderDisplay} ->` : `Documents -> NotesEditor -> ${folderDisplay} ->`;
        setConfirmModal({
          visible: true,
          title: modalTitle,
          message: [pathHeader, pathLine, fileLabel].join(String.fromCharCode(10)),
          secondaryLabel: "Change Folder",
          onSecondary: () => {
            Alert.alert('DBG onSecondary', `purpose=${purpose} action=${actionLabel}`);
            closeConfirm();
            void execute(true);
          },
          confirmLabel: "Confirm",
          cancelLabel: "Cancel",
          onCancel: closeConfirm,
          onConfirm: () => {
            closeConfirm();
            void execute(false);
          },
        });
      };
      const showStep2 = () => {
        setConfirmModal({
          visible: true,
          title: modalTitle,
          message: ["Main app folder for all your files:", "Documents -> NotesEditor"].join(String.fromCharCode(10)),
          secondaryLabel: undefined,
          onSecondary: undefined,
          confirmLabel: "Next",
          cancelLabel: "Cancel",
          onCancel: closeConfirm,
          onConfirm: () => {
            closeConfirm();
            void showStep3();
          },
        });
      };
      const showStep1 = (extraNote?: string) => {
        const msgLines = [
          "Recommended app save folder:",
          "Documents -> NotesEditor",
          "Important: Select the Documents folder in the file manager!",
        ];
        if (extraNote) {
          msgLines.push(extraNote);
        }
        setConfirmModal({
          visible: true,
          title: modalTitle,
          message: msgLines.join(String.fromCharCode(10)),
          secondaryLabel: undefined,
          onSecondary: undefined,
          confirmLabel: "Confirm",
          cancelLabel: "Cancel",
          onCancel: closeConfirm,
          onConfirm: () => {
            closeConfirm();
            void pickAndSaveFolderRoot().then((res) => {
              if (res.status === 'ok') {
                showStep2();
              } else if (res.status === 'wrong_folder') {
                showStep1(`Selected: ${res.pickedName}. Please select Documents.`);
              } else if (res.status === 'error') {
                showStep1("Could not access Documents. Please try again.");
              }
            });
          },
        });
      };
      const existingRoot = await loadFolderRoot();
      if (!existingRoot) {
        showStep1();
        return;
      }
      await showStep3();
    },
    []
  );

  const handleSaveSheet = useCallback(async () => {
    if (!currentNote) {
      return;
    }
    const fileName = buildSheetFileName(currentNote);
    const sheetLabel = fileName.replace(/\.json$/i, "");
    await runFileCommandFlow("save", "Save", sheetLabel, "Save sheet path:", "Sheets", fileName, async (forcePick) => {
      flushNotesNow(notesRef.current);
      const outcome = await performSaveSheet(currentNote, forcePick);
      if (!outcome.saved) {
        return;
      }
      if (outcome.binding) {
        setBindings((prev) => ({ ...prev, [currentNote.id]: outcome.binding as SheetFileBinding }));
      }
      if (outcome.indexItem) {
        const nextItem = outcome.indexItem;
        setSheetIndex((prev) => [nextItem, ...prev.filter((entry) => entry.noteId !== nextItem.noteId)]);
      }
      setDirty(false);
    });
  }, [currentNote, flushNotesNow, runFileCommandFlow]);

  const handleOpenOverview = useCallback(async () => {
    const cached = await loadSheetIndexCache();
    setSheetIndex(cached);
    setOverviewVisible(true);
  }, []);

  const applyOpenedNote = useCallback(
    (opened: Note, targetBlockId?: string) => {
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === opened.id);
        const next = exists ? prev.map((n) => (n.id === opened.id ? opened : n)) : [...prev, opened];
        flushNotesNow(next);
        return next;
      });
      setSelectedNoteId(opened.id);
      if (targetBlockId) {
        setViewMode((prev) => (prev === 'heads' ? 'text6' : prev));
      }
      setDirty(false);
      setOverviewVisible(false);
      persistUiStateNow();
      const focusId = targetBlockId ?? opened.blocks[0]?.id;
      if (focusId) {
        scrollToBlock(focusId);
      }
    },
    [flushNotesNow, persistUiStateNow, scrollToBlock]
  );

  const handleOpenIndexItem = useCallback(
    (item: SheetIndexItem, targetBlockId?: string) => {
      const proceed = async () => {
        const opened = await performOpenFromIndex(item);
        if (opened) {
          applyOpenedNote(opened, targetBlockId);
        }
      };

      if (!dirty) {
        void proceed();
        return;
      }

      setConfirmModal({
        visible: true,
        title: 'Unsaved changes',
        message: 'Open another sheet and replace unsaved changes?',
        confirmLabel: 'Open',
        cancelLabel: 'Cancel',
        onCancel: () => setConfirmModal((prev) => ({ ...prev, visible: false })),
        onConfirm: () => {
          setConfirmModal((prev) => ({ ...prev, visible: false }));
          void proceed();
        },
      });
    },
    [applyOpenedNote, dirty]
  );

  const handleImportJson = useCallback(async () => {
    const outcome = await performImportJsonWithMeta();
    if (!outcome || outcome.notes.length === 0) {
      return;
    }
    setBindings(outcome.bindings);
    setSheetIndex(outcome.sheetIndex);
    applyOpenedNote(outcome.notes[0]);
    setOverviewVisible(true);
  }, [applyOpenedNote]);

  const handleChangeTitle = useCallback(
    (nextTitle: string) => {
      if (!currentNote) {
        return;
      }
      const updated = notesRef.current.map((n) =>
        n.id === currentNote.id ? { ...n, title: nextTitle } : n
      );
      notesRef.current = updated;
      setNotes(updated);
      setDirty(true);
      scheduleNotesAutosave(updated);
    },
    [currentNote, scheduleNotesAutosave]
  );

  const handleRequestDeleteNote = useCallback(
    (noteId: string) => {
      if (notesRef.current.length <= 1) {
        return;
      }
      setDeleteModal({
        visible: true,
        title: 'Delete sheet',
        message: 'Remove this sheet from the current workspace?',
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        onCancel: () => setDeleteModal((prev) => ({ ...prev, visible: false })),
        onConfirm: () => {
          setDeleteModal((prev) => ({ ...prev, visible: false }));
          commitNotesChange(
            (prev) => {
              const filtered = prev.filter((n) => n.id !== noteId);
              const next = filtered.length > 0 ? filtered : [createEmptyNote('')];
              if (selectedNoteIdRef.current === noteId) {
                setSelectedNoteId(next[0].id);
                setSelectedBlockId(next[0].blocks[0]?.id ?? null);
              }
              return next;
            },
            { immediate: true }
          );
          persistUiStateNow();
        },
      });
    },
    [commitNotesChange, persistUiStateNow]
  );

  const handleRequestDeleteBlock = useCallback(
    (blockId: string) => {
      setDeleteModal({
        visible: true,
        title: 'Delete block',
        message: 'Delete the selected block from this sheet?',
        confirmLabel: 'Delete',
        cancelLabel: 'Cancel',
        onCancel: () => setDeleteModal((prev) => ({ ...prev, visible: false })),
        onConfirm: () => {
          setDeleteModal((prev) => ({ ...prev, visible: false }));
          updateCurrentNoteBlocks((blocks) => {
            const next = removeBlockSafely(blocks, blockId);
            if (selectedBlockId === blockId) {
              setSelectedBlockId(next[0]?.id ?? null);
            }
            return next;
          }, true);
        },
      });
    },
    [selectedBlockId, updateCurrentNoteBlocks]
  );

  const handleInsertRelative = useCallback(
    (anchorId: string | null, position: 'above' | 'below', kind: NewBlockKind) => {
      const created = createBlock(kind, '');
      updateCurrentNoteBlocks(
        (blocks) => insertBlockRelative(blocks, anchorId, position, created),
        true
      );
      setSelectedBlockId(created.id);
    },
    [updateCurrentNoteBlocks]
  );

  const handleMoveSelected = useCallback(
    (direction: 'up' | 'down') => {
      if (!selectedBlockId) {
        return;
      }
      updateCurrentNoteBlocks(
        (blocks) => moveBlockByStep(blocks, selectedBlockId, direction, moveStep),
        true
      );
    },
    [moveStep, selectedBlockId, updateCurrentNoteBlocks]
  );

  const handleJumpSelected = useCallback(
    (direction: 'up' | 'down') => {
      if (!currentNote || currentNote.blocks.length === 0) {
        return;
      }
      const curIdx = selectedBlockId
        ? currentNote.blocks.findIndex((b) => b.id === selectedBlockId)
        : 0;
      const targetIdx = findJumpTargetIndex(currentNote.blocks, curIdx < 0 ? 0 : curIdx, direction);
      const target = currentNote.blocks[targetIdx];
      if (target) {
        scrollToBlock(target.id);
      }
    },
    [currentNote, scrollToBlock, selectedBlockId]
  );

  const handleChangeBlockType = useCallback(
    (nextType: 'heading' | 'text' | 'divider') => {
      if (!selectedBlockId) {
        return;
      }
      updateCurrentNoteBlocks(
        (blocks) =>
          blocks.map((block) => {
            if (block.id !== selectedBlockId) {
              return block;
            }
            if (nextType === 'divider') {
              return { id: block.id, type: 'divider' } as Block;
            }
            const prevText =
              block.type !== 'divider' && 'text' in block && typeof block.text === 'string'
                ? block.text
                : '';
            return { ...(block as unknown as Record<string, unknown>), type: nextType, text: prevText } as unknown as Block;
          }),
        true
      );
    },
    [selectedBlockId, updateCurrentNoteBlocks]
  );

  const handleApplyPaletteSlot = useCallback(() => {
    const trimmed = paletteDraftHex.trim();
    if (!/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
      setPaletteVisible(false);
      return;
    }
    const nextSlots = colorSlots.map((c, i) => (i === paletteSlotIndex ? trimmed : c));
    setColorSlots(nextSlots);
    enqueuePersist(async () => {
      await AsyncStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(nextSlots));
    });
    if (selectedBlockId) {
      updateCurrentNoteBlocks(
        (blocks) => patchBlockStyle(blocks, selectedBlockId, { color: trimmed }),
        true
      );
    }
    setPaletteVisible(false);
  }, [colorSlots, enqueuePersist, paletteDraftHex, paletteSlotIndex, selectedBlockId, updateCurrentNoteBlocks]);

  const activeFileName = currentNote
    ? bindings[currentNote.id]?.fileName || buildSheetFileName(currentNote)
    : 'sheet.json';


  return h(
    View,
    { style: { paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0, paddingBottom: Platform.OS === 'android' ? 42 : 0, flex: 1, backgroundColor: '#0b0e14' } },
    h(StatusBar, { barStyle: 'light-content' }),
    renderTopBar({
      openMenu,
      onToggleMenu: (menu) => setOpenMenu((prev) => (prev === menu ? null : menu)),
      onCloseMenu: () => setOpenMenu(null),
      onNewSheet: handleNewSheet,
      onOpenSheets: () => void handleOpenOverview(),
      onSaveSheet: () => void handleSaveSheet(),
      onBackupNotes: () => { const list = currentNote ? [currentNote, ...notesRef.current.filter((n) => n.id !== currentNote.id)] : notesRef.current; void runFileCommandFlow("backup", "BackUp", "All sheets", "Backup folder path:", "NotesEditorBackUp", "Sheets-YYYY-MM-DD", async (forcePick) => { await performBackupNotes(list, forcePick); }); },
      onExportTxt: () => {
        if (currentNote) {
          const txtName = buildSheetFileName(currentNote).replace(/\.json$/i, ".txt"); void runFileCommandFlow("txt", "Export to TXT", txtName.replace(/\.txt$/i, ""), "Export TXT path:", "MyTXT", txtName, async (forcePick) => { await performExportTxt(currentNote, forcePick); });
        }
      },
      onExportMd: () => {
        if (currentNote) {
          const mdName = buildSheetFileName(currentNote).replace(/\.json$/i, ".md"); void runFileCommandFlow("md", "Export to MD", mdName.replace(/\.md$/i, ""), "Export MD path:", "MyMD", mdName, async (forcePick) => { await performExportMd(currentNote, forcePick); });
        }
      },
      canUndo: undoStack.length > 0,
      onUndo: handleUndo,
      viewMode,
      onSetViewMode: (mode) => {
        setViewMode(mode);
        viewModeRef.current = mode;
        persistUiStateNow();
      },
      dirty,
      searchOpen,
      searchQuery,
      searchHitsCount: searchHits.length,
      activeHitIndex: searchHits.length > 0 ? activeHitIndex % searchHits.length : 0,
      onChangeSearch: (q) => {
        setSearchQuery(q);
        setActiveHitIndex(0);
      },
      onStepSearchHit: (delta) => {
        if (searchHits.length === 0) {
          return;
        }
        const nextIdx = (activeHitIndex + delta + searchHits.length) % searchHits.length;
        setActiveHitIndex(nextIdx);
        scrollToBlock(searchHits[nextIdx].blockId);
      },
      onOpenSearch: () => {
        setSearchOpen(true);
      },
      onCloseSearch: () => {
        setSearchQuery('');
        setActiveHitIndex(0);
        setSearchOpen(false);
      },
      onClearSearch: () => {
        setSearchQuery('');
        setActiveHitIndex(0);
      },
    }),
    renderNoteStrip({
      notes,
      selectedNoteId: currentNote?.id ?? '',
      selectedBlockId,
      dirty,
      onSelectNote: (noteId) => {
        setSelectedNoteId(noteId);
        const target = notes.find((n) => n.id === noteId);
        setSelectedBlockId(target?.blocks[0]?.id ?? null);
        if (!menuPinned) {
          setStyleMenuVisible(false);
        }
        persistUiStateNow();
      },
      onNewSheet: handleNewSheet,
      onRequestDeleteNote: handleRequestDeleteNote,
    }),
    renderNotebookTitle({
      title: typeof currentNote?.title === 'string' ? currentNote.title : '',
      fileName: activeFileName,
      dirty,
      onChangeTitle: handleChangeTitle,
    }),
    h(
      ScrollView,
      {
        ref: scrollViewRef,
        style: { flex: 1 },
        keyboardShouldPersistTaps: 'handled',
        contentContainerStyle: { paddingBottom: 280 },
        scrollEventThrottle: 120,
        onScroll: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
          scrollYRef.current = event.nativeEvent.contentOffset.y;
        },
      },
      ...(currentNote?.blocks ?? []).map((block, index) =>
        h(
          View,
          {
            key: block.id,
            onLayout: (ev: { nativeEvent: { layout: { y: number } } }) => {
              blockOffsetsRef.current[block.id] = ev.nativeEvent.layout.y;
            },
          },
          renderBlockRow({
            block,
            index,
            isSelected: block.id === selectedBlockId,
            viewMode,
            isSearchMatch: Boolean(searchHitIds[block.id]),
            onSelect: (blockId) => {
              setSelectedBlockId(blockId);
              if (!menuPinned) {
                setStyleMenuVisible(false);
              }
            },
            onChangeText: (blockId, text) => {
              updateCurrentNoteBlocks((blocks) => updateBlockText(blocks, blockId, text));
            },
            onOpenStyleMenu: (blockId) => {
              setSelectedBlockId(blockId);
              setStyleMenuVisible(true);
            },
            onInsertAbove: (blockId, kind) => handleInsertRelative(blockId, 'above', kind),
            onInsertBelow: (blockId, kind) => handleInsertRelative(blockId, 'below', kind),
            onRequestDeleteBlock: handleRequestDeleteBlock,
          }),
          block.id === selectedBlockId && styleMenuVisible
            ? (    renderStyleMenu({
      visible: true,
      block,
      menuPinned,
      colorSlots,
      onTogglePin: () => setMenuPinned((prev) => !prev),
      onClose: () => {
        setMenuPinned(false);
        setStyleMenuVisible(false);
      },
      onChangeType: handleChangeBlockType,
      onApplyColorSlot: (_slotIdx, hex) => {
        if (selectedBlockId) {
          updateCurrentNoteBlocks(
            (blocks) => patchBlockStyle(blocks, selectedBlockId, { color: hex }),
            true
          );
        }
      },
      onEditColorSlot: (slotIdx) => {
        setPaletteSlotIndex(slotIdx);
        setPaletteDraftHex(colorSlots[slotIdx] || '#e5e7eb');
        setPaletteVisible(true);
      },
      onChangeFont: (font) => {
        if (selectedBlockId) {
          updateCurrentNoteBlocks(
            (blocks) =>
              patchBlockStyle(blocks, selectedBlockId, {
                font: font === 'System' ? undefined : font,
              }),
            true
          );
        }
      },
      onToggleBold: () => {
        if (!selectedBlock || !selectedBlockId) {
          return;
        }
        const curBold = Boolean((selectedBlock as unknown as Record<string, unknown>).bold);
        updateCurrentNoteBlocks(
          (blocks) => patchBlockStyle(blocks, selectedBlockId, { bold: !curBold }),
          true
        );
      },
    }))
            : null
        )
      )
    ),
    renderBottomBar({
      hasSelection: Boolean(selectedBlockId),
      moveStep,
      onChangeMoveStep: setMoveStep,
      onJumpUp: () => handleJumpSelected('up'),
      onJumpDown: () => handleJumpSelected('down'),
      onMoveUp: () => handleMoveSelected('up'),
      onMoveDown: () => handleMoveSelected('down'),
      onAddHeading: () => handleInsertRelative(selectedBlockId, 'below', 'heading'),
      onAddText: () => handleInsertRelative(selectedBlockId, 'below', 'text'),
      onAddDivider: () => handleInsertRelative(selectedBlockId, 'below', 'divider'),
    }),
    renderSheetsOverview({
      visible: overviewVisible,
      items: sheetIndex,
      expandedNoteIds,
      onToggleExpand: (noteId) => {
        const nextOpen = !expandedNoteIds[noteId];
        setExpandedNoteIds((prev) => ({ ...prev, [noteId]: nextOpen }));
        if (!nextOpen) return;
        const target = sheetIndex.find((it) => it.noteId === noteId);
        const existingHeadings = (target as unknown as { headings?: unknown } | undefined)?.headings;
        if (!target || (Array.isArray(existingHeadings) && existingHeadings.length > 0)) return;
        void (async () => {
          const loaded = (await performOpenFromIndex(target)) ?? notes.find((n) => n.id === noteId) ?? null;
          if (!loaded) return;
          const rec = target as unknown as Record<string, unknown>;
          const fileName =
            typeof rec.fileName === 'string' && rec.fileName.trim()
              ? rec.fileName.trim()
              : buildSheetFileName(loaded);
          const updatedAt = typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now();
          const rebuilt = {
            ...buildSheetIndexItem(loaded, fileName, updatedAt),
            ...(rec.storageScope === 'saf' || rec.storageScope === 'local'
              ? { storageScope: rec.storageScope }
              : {}),
          } as SheetIndexItem;
          setSheetIndex((prev) => {
            const updated = prev.map((it) => (it.noteId === noteId ? rebuilt : it));
            void saveSheetIndexCache(updated);
            return updated;
          });
        })();
      },
      onOpenItem: handleOpenIndexItem,
      onImportJson: () => void handleImportJson(),
      onClose: () => setOverviewVisible(false),
    }),
    renderPaletteModal({
      visible: paletteVisible,
      slotIndex: paletteSlotIndex,
      slots: colorSlots,
      draftHex: paletteDraftHex,
      onChangeDraftHex: setPaletteDraftHex,
      onPickPreset: setPaletteDraftHex,
      onApply: handleApplyPaletteSlot,
      onClose: () => setPaletteVisible(false),
    }),
    renderConfirmModal(confirmModal),
    renderFolderPickerModal(folderPicker),
    renderDeleteModal(deleteModal)
  );
}
