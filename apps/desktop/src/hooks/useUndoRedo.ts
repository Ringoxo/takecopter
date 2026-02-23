import { useState, useCallback } from 'react';
import type {
  ID,
  ISODateString,
  OutlineDraft,
  HistoryEntry,
  UndoRedoStack,
  OutlineSnapshot,
} from '../types/outline';

const MAX_UNDO_STACK_SIZE = 50;

function now(): ISODateString {
  return new Date().toISOString();
}

function serializeDraft(draft: OutlineDraft): string {
  return JSON.stringify(draft);
}

function deserializeDraft(json: string): OutlineDraft {
  return JSON.parse(json) as OutlineDraft;
}

export interface UseUndoRedoOptions {
  maxStackSize?: number;
}

export interface UseUndoRedoResult {
  canUndo: boolean;
  canRedo: boolean;
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
  pushToUndo: (draft: OutlineDraft, description: string) => void;
  undo: (currentDraft: OutlineDraft) => OutlineDraft | null;
  redo: () => OutlineDraft | null;
  clearStacks: () => void;
}

export function useUndoRedo(options: UseUndoRedoOptions = {}): UseUndoRedoResult {
  const { maxStackSize = MAX_UNDO_STACK_SIZE } = options;
  const [stack, setStack] = useState<UndoRedoStack>({ undoStack: [], redoStack: [] });

  const pushToUndo = useCallback((draft: OutlineDraft, description: string) => {
    const entry: HistoryEntry = {
      description,
      beforeStateJson: serializeDraft(draft),
      createdAt: now(),
    };

    setStack((prev) => {
      const newUndoStack = [...prev.undoStack, entry];
      if (newUndoStack.length > maxStackSize) {
        newUndoStack.shift();
      }
      return {
        undoStack: newUndoStack,
        redoStack: [],
      };
    });
  }, [maxStackSize]);

  const undo = useCallback((currentDraft: OutlineDraft): OutlineDraft | null => {
    let result: OutlineDraft | null = null;

    setStack((prev) => {
      if (prev.undoStack.length === 0) {
        return prev;
      }

      const newUndoStack = [...prev.undoStack];
      const entry = newUndoStack.pop()!;

      const redoEntry: HistoryEntry = {
        description: entry.description,
        beforeStateJson: serializeDraft(currentDraft),
        createdAt: now(),
      };

      result = deserializeDraft(entry.beforeStateJson);

      return {
        undoStack: newUndoStack,
        redoStack: [...prev.redoStack, redoEntry],
      };
    });

    return result;
  }, []);

  const redo = useCallback((): OutlineDraft | null => {
    let result: OutlineDraft | null = null;

    setStack((prev) => {
      if (prev.redoStack.length === 0) {
        return prev;
      }

      const newRedoStack = [...prev.redoStack];
      const entry = newRedoStack.pop()!;

      const undoEntry: HistoryEntry = {
        description: entry.description,
        beforeStateJson: entry.beforeStateJson,
        createdAt: now(),
      };

      result = deserializeDraft(entry.beforeStateJson);

      return {
        undoStack: [...prev.undoStack, undoEntry],
        redoStack: newRedoStack,
      };
    });

    return result;
  }, []);

  const clearStacks = useCallback(() => {
    setStack({ undoStack: [], redoStack: [] });
  }, []);

  return {
    canUndo: stack.undoStack.length > 0,
    canRedo: stack.redoStack.length > 0,
    undoStack: stack.undoStack,
    redoStack: stack.redoStack,
    pushToUndo,
    undo,
    redo,
    clearStacks,
  };
}

export interface SnapshotManager {
  snapshots: OutlineSnapshot[];
  isLoading: boolean;
  loadSnapshots: () => Promise<void>;
  saveSnapshot: (name: string, draft: OutlineDraft, source?: 'USER' | 'AUTO_BACKUP') => Promise<OutlineSnapshot>;
  restoreSnapshot: (snapshotId: ID) => Promise<OutlineDraft | null>;
  deleteSnapshot: (snapshotId: ID) => Promise<void>;
}

export interface UseSnapshotOptions {
  storyId: ID | null;
  onSaveSnapshot: (storyId: ID, name: string, source: 'USER' | 'AUTO_BACKUP', draftJson: string) => Promise<OutlineSnapshot>;
  onLoadSnapshots: (storyId: ID) => Promise<OutlineSnapshot[]>;
  onLoadSnapshot: (snapshotId: ID) => Promise<OutlineSnapshot | null>;
  onDeleteSnapshot: (snapshotId: ID) => Promise<void>;
}

export function useSnapshotManager(options: UseSnapshotOptions): SnapshotManager {
  const {
    storyId,
    onSaveSnapshot,
    onLoadSnapshots,
    onLoadSnapshot,
    onDeleteSnapshot,
  } = options;

  const [snapshots, setSnapshots] = useState<OutlineSnapshot[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadSnapshots = useCallback(async () => {
    if (!storyId) {
      setSnapshots([]);
      return;
    }

    setIsLoading(true);
    try {
      const result = await onLoadSnapshots(storyId);
      setSnapshots(result);
    } catch (error) {
      console.error('Failed to load snapshots:', error);
      setSnapshots([]);
    } finally {
      setIsLoading(false);
    }
  }, [storyId, onLoadSnapshots]);

  const saveSnapshot = useCallback(async (
    name: string,
    draft: OutlineDraft,
    source: 'USER' | 'AUTO_BACKUP' = 'USER'
  ): Promise<OutlineSnapshot> => {
    if (!storyId) {
      throw new Error('No story ID');
    }

    const draftJson = serializeDraft(draft);
    const snapshot = await onSaveSnapshot(storyId, name, source, draftJson);

    setSnapshots((prev) => [snapshot, ...prev]);
    return snapshot;
  }, [storyId, onSaveSnapshot]);

  const restoreSnapshot = useCallback(async (snapshotId: ID): Promise<OutlineDraft | null> => {
    const snapshot = await onLoadSnapshot(snapshotId);
    if (!snapshot) {
      return null;
    }

    return deserializeDraft(snapshot.draftContentJson);
  }, [onLoadSnapshot]);

  const deleteSnapshot = useCallback(async (snapshotId: ID) => {
    await onDeleteSnapshot(snapshotId);
    setSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
  }, [onDeleteSnapshot]);

  return {
    snapshots,
    isLoading,
    loadSnapshots,
    saveSnapshot,
    restoreSnapshot,
    deleteSnapshot,
  };
}

export interface HistoryManager extends UseUndoRedoResult {
  snapshotManager: SnapshotManager;
  executeWithHistory: <T>(
    operation: () => T,
    currentDraft: OutlineDraft,
    description: string
  ) => T;
}

export interface UseHistoryManagerOptions extends UseUndoRedoOptions {
  snapshotOptions: UseSnapshotOptions;
}

export function useHistoryManager(options: UseHistoryManagerOptions): HistoryManager {
  const undoRedo = useUndoRedo(options);
  const snapshotManager = useSnapshotManager(options.snapshotOptions);

  const executeWithHistory = useCallback(<T,>(
    operation: () => T,
    currentDraft: OutlineDraft,
    description: string
  ): T => {
    undoRedo.pushToUndo(currentDraft, description);
    return operation();
  }, [undoRedo]);

  return {
    ...undoRedo,
    snapshotManager,
    executeWithHistory,
  };
}
