import type { OutlineWorkspace } from '../types';

function nowIso(): string {
  return new Date().toISOString();
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}`;
}

export function createEmptyOutlineWorkspace(): OutlineWorkspace {
  const now = nowIso();
  return {
    draft: {
      id: createId('draft'),
      lines: {},
      slices: {},
      lineSliceRefs: {},
      junctionSegments: {},
      cards: {},
      cardLinks: {},
      orphanageSliceIds: [],
      floatingSliceIds: [],
      trashSliceIds: [],
      createdAt: now,
      updatedAt: now,
    },
    activeContext: {
      activeLineId: null,
      focusType: 'LINE',
      focusTargetId: null,
    },
    snapshots: [],
    handledIdempotencyKeys: [],
    undoStack: [],
    redoStack: [],
  };
}

export function normalizeOutlineWorkspace(input: unknown): OutlineWorkspace {
  if (!input || typeof input !== 'object') {
    return createEmptyOutlineWorkspace();
  }

  const base = createEmptyOutlineWorkspace();
  const source = input as Partial<OutlineWorkspace>;

  const draft = source.draft && typeof source.draft === 'object' ? source.draft : base.draft;
  const activeContext = source.activeContext && typeof source.activeContext === 'object'
    ? source.activeContext
    : base.activeContext;

  return {
    draft: {
      ...base.draft,
      ...draft,
      lines: draft.lines && typeof draft.lines === 'object' ? draft.lines : {},
      slices: draft.slices && typeof draft.slices === 'object' ? draft.slices : {},
      lineSliceRefs: draft.lineSliceRefs && typeof draft.lineSliceRefs === 'object' ? draft.lineSliceRefs : {},
      junctionSegments: draft.junctionSegments && typeof draft.junctionSegments === 'object' ? draft.junctionSegments : {},
      cards: draft.cards && typeof draft.cards === 'object' ? draft.cards : {},
      cardLinks: draft.cardLinks && typeof draft.cardLinks === 'object' ? draft.cardLinks : {},
      orphanageSliceIds: Array.isArray(draft.orphanageSliceIds) ? draft.orphanageSliceIds : [],
      floatingSliceIds: Array.isArray(draft.floatingSliceIds) ? draft.floatingSliceIds : [],
      trashSliceIds: Array.isArray(draft.trashSliceIds) ? draft.trashSliceIds : [],
    },
    activeContext: {
      ...base.activeContext,
      ...activeContext,
      focusType: activeContext.focusType === 'SEGMENT' ? 'SEGMENT' : 'LINE',
    },
    snapshots: Array.isArray(source.snapshots) ? source.snapshots : [],
    handledIdempotencyKeys: Array.isArray(source.handledIdempotencyKeys) ? source.handledIdempotencyKeys : [],
    undoStack: Array.isArray(source.undoStack) ? source.undoStack : [],
    redoStack: Array.isArray(source.redoStack) ? source.redoStack : [],
  };
}
