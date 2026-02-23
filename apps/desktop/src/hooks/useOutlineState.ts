import { useState, useCallback, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type {
  ID,
  OutlineDraft,
  OutlineViewState,
  ActiveContext,
  StoryLine,
  Slice,
  LineSliceRef,
  JunctionSegment,
  OutlineCard,
  CardLink,
  LineType,
  OutlineCardType,
  CardLinkType,
  SliceStatus,
} from '../types/outline';

function now(): string {
  return new Date().toISOString();
}

function createEmptyDraft(storyId: ID): OutlineDraft {
  const timestamp = now();
  return {
    id: uuidv4(),
    storyId,
    lines: {},
    slices: {},
    lineSliceRefs: {},
    junctionSegments: {},
    cards: {},
    cardLinks: {},
    orphanageSliceIds: [],
    floatingSliceIds: [],
    trashSliceIds: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function createInitialViewState(storyId: ID): OutlineViewState {
  return {
    storyId,
    activeContext: {
      activeLineId: null,
      focusType: null,
      focusTargetId: null,
    },
    canvasViewMode: 'overview',
    canvasZoom: 1,
    editZoneMode: 'normal',
    activeSegmentId: null,
    rightPanelOpen: false,
    editZoneOpen: false,
    editZoneHeight: 220,
  };
}

export interface UseOutlineStateResult {
  storyId: ID;
  draft: OutlineDraft;
  viewState: OutlineViewState;
  isLoading: boolean;
  
  setDraft: (draft: OutlineDraft) => void;
  updateDraft: (updates: Partial<OutlineDraft>) => void;
  setViewState: (state: OutlineViewState) => void;
  updateViewState: (updates: Partial<OutlineViewState>) => void;
  
  setActiveContext: (context: Partial<ActiveContext>) => void;
  setActiveLine: (lineId: ID | null) => void;
  setFocus: (focusType: ActiveContext['focusType'], focusTargetId: ID | null) => void;
  
  createMainLine: (name: string, color: string) => StoryLine;
  createBranchLine: (name: string, color: string, sourceLineId: ID, sourceSliceId: ID) => StoryLine;
  updateLine: (lineId: ID, updates: Partial<Pick<StoryLine, 'name' | 'color'>>) => void;
  deleteLine: (lineId: ID) => void;
  
  createSlice: (title: string, content?: string) => Slice;
  updateSlice: (sliceId: ID, updates: Partial<Pick<Slice, 'title' | 'content' | 'narrativeTime' | 'narrativeLocation' | 'narrativeCharacters'>>) => void;
  linkSliceToLine: (lineId: ID, sliceId: ID, position?: number) => void;
  unlinkSliceFromLine: (lineId: ID, sliceId: ID) => void;
  reorderSliceInLine: (lineId: ID, sliceId: ID, newPosition: number) => void;
  
  createJunctionSegment: (lineIds: ID[], sliceIds: ID[]) => JunctionSegment;
  updateJunctionSegment: (segmentId: ID, updates: Partial<Pick<JunctionSegment, 'participatingLineIds' | 'sliceOrder'>>) => void;
  deleteJunctionSegment: (segmentId: ID) => void;
  attachSliceToJunction: (lineId: ID, sliceId: ID, segmentId: ID) => void;
  detachSliceFromJunction: (lineId: ID, sliceId: ID) => void;
  breakJunctionSegment: (segmentId: ID) => void;
  
  createCard: (type: OutlineCardType, title: string) => OutlineCard;
  updateCard: (cardId: ID, updates: Partial<Pick<OutlineCard, 'title' | 'summary' | 'content'>>) => void;
  deleteCard: (cardId: ID) => void;
  
  linkCardToSlice: (sliceId: ID, cardId: ID, linkType: CardLinkType) => void;
  unlinkCardFromSlice: (sliceId: ID, cardId: ID, linkType: CardLinkType) => void;
  
  moveSliceToOrphanage: (sliceId: ID) => void;
  moveSliceToFloating: (sliceId: ID) => void;
  moveSliceToTrash: (sliceId: ID) => void;
  restoreSliceFromTrash: (sliceId: ID) => void;
  purgeSlice: (sliceId: ID) => void;
  
  getLineSliceCount: (lineId: ID) => number;
  getSliceLines: (sliceId: ID) => ID[];
  isSliceInJunction: (sliceId: ID) => boolean;
}

export interface UseOutlineStateOptions {
  storyId: ID;
  initialDraft?: OutlineDraft;
  onDraftChange?: (draft: OutlineDraft) => void;
  onLoadDraft?: (storyId: ID) => Promise<OutlineDraft | null>;
  onSaveDraft?: (draft: OutlineDraft) => Promise<void>;
}

export function useOutlineState(options: UseOutlineStateOptions): UseOutlineStateResult {
  const { storyId, initialDraft, onDraftChange, onLoadDraft } = options;

  const [draft, setDraftState] = useState<OutlineDraft>(() => 
    initialDraft ?? createEmptyDraft(storyId)
  );
  const [viewState, setViewStateInternal] = useState<OutlineViewState>(() => 
    createInitialViewState(storyId)
  );
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (onLoadDraft) {
      setIsLoading(true);
      onLoadDraft(storyId)
        .then((loadedDraft) => {
          if (loadedDraft) {
            setDraftState(loadedDraft);
          }
        })
        .finally(() => setIsLoading(false));
    }
  }, [storyId, onLoadDraft]);

  useEffect(() => {
    if (onDraftChange) {
      onDraftChange(draft);
    }
  }, [draft, onDraftChange]);

  const setDraft = useCallback((newDraft: OutlineDraft) => {
    setDraftState(newDraft);
  }, []);

  const updateDraft = useCallback((updates: Partial<OutlineDraft>) => {
    setDraftState((prev) => ({
      ...prev,
      ...updates,
      updatedAt: now(),
    }));
  }, []);

  const setViewState = useCallback((newState: OutlineViewState) => {
    setViewStateInternal(newState);
  }, []);

  const updateViewState = useCallback((updates: Partial<OutlineViewState>) => {
    setViewStateInternal((prev) => ({
      ...prev,
      ...updates,
    }));
  }, []);

  const setActiveContext = useCallback((context: Partial<ActiveContext>) => {
    setViewStateInternal((prev) => ({
      ...prev,
      activeContext: {
        ...prev.activeContext,
        ...context,
      },
    }));
  }, []);

  const setActiveLine = useCallback((lineId: ID | null) => {
    setActiveContext({
      activeLineId: lineId,
      focusType: lineId ? 'LINE' : null,
      focusTargetId: lineId,
    });
    updateViewState({ editZoneOpen: Boolean(lineId) });
  }, [setActiveContext, updateViewState]);

  const setFocus = useCallback((focusType: ActiveContext['focusType'], focusTargetId: ID | null) => {
    setActiveContext({ focusType, focusTargetId });
    updateViewState({ rightPanelOpen: Boolean(focusType) });
  }, [setActiveContext, updateViewState]);

  const createMainLine = useCallback((name: string, color: string): StoryLine => {
    const timestamp = now();
    const line: StoryLine = {
      id: uuidv4(),
      storyId,
      type: 'MAIN' as LineType,
      name,
      color,
      isOrphan: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    setDraftState((prev) => ({
      ...prev,
      lines: { ...prev.lines, [line.id]: line },
      updatedAt: timestamp,
    }));

    return line;
  }, [storyId]);

  const createBranchLine = useCallback((name: string, color: string, sourceLineId: ID, sourceSliceId: ID): StoryLine => {
    const timestamp = now();
    const line: StoryLine = {
      id: uuidv4(),
      storyId,
      type: 'BRANCH' as LineType,
      name,
      color,
      sourceLineId,
      sourceSliceId,
      isOrphan: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    setDraftState((prev) => ({
      ...prev,
      lines: { ...prev.lines, [line.id]: line },
      updatedAt: timestamp,
    }));

    return line;
  }, [storyId]);

  const updateLine = useCallback((lineId: ID, updates: Partial<Pick<StoryLine, 'name' | 'color'>>) => {
    const timestamp = now();
    setDraftState((prev) => {
      const line = prev.lines[lineId];
      if (!line) return prev;

      return {
        ...prev,
        lines: {
          ...prev.lines,
          [lineId]: { ...line, ...updates, updatedAt: timestamp },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const deleteLine = useCallback((lineId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const { [lineId]: deletedLine, ...remainingLines } = prev.lines;
      if (!deletedLine) return prev;

      const refsToRemove = Object.values(prev.lineSliceRefs)
        .filter((ref) => ref.lineId === lineId)
        .map((ref) => ref.id);

      const remainingRefs = { ...prev.lineSliceRefs };
      refsToRemove.forEach((id) => { delete remainingRefs[id]; });

      return {
        ...prev,
        lines: remainingLines,
        lineSliceRefs: remainingRefs,
        updatedAt: timestamp,
      };
    });

    setViewStateInternal((prev) => {
      if (prev.activeContext.activeLineId === lineId) {
        return {
          ...prev,
          activeContext: {
            activeLineId: null,
            focusType: null,
            focusTargetId: null,
          },
          editZoneOpen: false,
        };
      }
      return prev;
    });
  }, []);

  const createSlice = useCallback((title: string, content = ''): Slice => {
    const timestamp = now();
    const slice: Slice = {
      id: uuidv4(),
      storyId,
      title,
      content,
      status: 'FLOATING' as SliceStatus,
      referenceCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    setDraftState((prev) => ({
      ...prev,
      slices: { ...prev.slices, [slice.id]: slice },
      floatingSliceIds: [...prev.floatingSliceIds, slice.id],
      updatedAt: timestamp,
    }));

    return slice;
  }, [storyId]);

  const updateSlice = useCallback((sliceId: ID, updates: Partial<Pick<Slice, 'title' | 'content' | 'narrativeTime' | 'narrativeLocation' | 'narrativeCharacters'>>) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      return {
        ...prev,
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, ...updates, updatedAt: timestamp },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const linkSliceToLine = useCallback((lineId: ID, sliceId: ID, position?: number) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      const line = prev.lines[lineId];
      if (!slice || !line) return prev;

      const existingRefs = Object.values(prev.lineSliceRefs)
        .filter((ref) => ref.lineId === lineId)
        .sort((a, b) => a.position - b.position);

      const newPosition = position ?? (existingRefs.length > 0 ? existingRefs[existingRefs.length - 1].position + 1000 : 1000);

      const ref: LineSliceRef = {
        id: uuidv4(),
        lineId,
        sliceId,
        position: newPosition,
        createdAt: timestamp,
      };

      const newReferenceCount = slice.referenceCount + 1;
      const newStatus = newReferenceCount >= 2 ? 'JUNCTIONED' as SliceStatus : 'ATTACHED' as SliceStatus;
      const newFloatingIds = prev.floatingSliceIds.filter((id) => id !== sliceId);
      const newOrphanageIds = prev.orphanageSliceIds.filter((id) => id !== sliceId);

      return {
        ...prev,
        lineSliceRefs: { ...prev.lineSliceRefs, [ref.id]: ref },
        slices: {
          ...prev.slices,
          [sliceId]: {
            ...slice,
            referenceCount: newReferenceCount,
            status: newStatus,
            updatedAt: timestamp,
          },
        },
        floatingSliceIds: newFloatingIds,
        orphanageSliceIds: newOrphanageIds,
        updatedAt: timestamp,
      };
    });
  }, []);

  const unlinkSliceFromLine = useCallback((lineId: ID, sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      const refToRemove = Object.values(prev.lineSliceRefs).find(
        (ref) => ref.lineId === lineId && ref.sliceId === sliceId
      );
      if (!refToRemove) return prev;

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [refToRemove.id]: _removed, ...remainingRefs } = prev.lineSliceRefs;

      const newReferenceCount = slice.referenceCount - 1;
      const newStatus = newReferenceCount <= 0 ? 'FLOATING' as SliceStatus : 
        newReferenceCount >= 2 ? 'JUNCTIONED' as SliceStatus : 'ATTACHED' as SliceStatus;
      const newFloatingIds = newReferenceCount <= 0 ? [...prev.floatingSliceIds, sliceId] : prev.floatingSliceIds;

      return {
        ...prev,
        lineSliceRefs: remainingRefs,
        slices: {
          ...prev.slices,
          [sliceId]: {
            ...slice,
            referenceCount: Math.max(0, newReferenceCount),
            status: newStatus,
            updatedAt: timestamp,
          },
        },
        floatingSliceIds: newFloatingIds,
        updatedAt: timestamp,
      };
    });
  }, []);

  const reorderSliceInLine = useCallback((lineId: ID, sliceId: ID, newPosition: number) => {
    const timestamp = now();
    setDraftState((prev) => {
      const ref = Object.values(prev.lineSliceRefs).find(
        (r) => r.lineId === lineId && r.sliceId === sliceId
      );
      if (!ref) return prev;

      return {
        ...prev,
        lineSliceRefs: {
          ...prev.lineSliceRefs,
          [ref.id]: { ...ref, position: newPosition },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const createJunctionSegment = useCallback((lineIds: ID[], sliceIds: ID[]): JunctionSegment => {
    const timestamp = now();
    const segment: JunctionSegment = {
      id: uuidv4(),
      storyId,
      participatingLineIds: lineIds,
      sliceOrder: sliceIds,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    setDraftState((prev) => ({
      ...prev,
      junctionSegments: { ...prev.junctionSegments, [segment.id]: segment },
      updatedAt: timestamp,
    }));

    return segment;
  }, [storyId]);

  const updateJunctionSegment = useCallback((segmentId: ID, updates: Partial<Pick<JunctionSegment, 'participatingLineIds' | 'sliceOrder'>>) => {
    const timestamp = now();
    setDraftState((prev) => {
      const segment = prev.junctionSegments[segmentId];
      if (!segment) return prev;

      return {
        ...prev,
        junctionSegments: {
          ...prev.junctionSegments,
          [segmentId]: { ...segment, ...updates, updatedAt: timestamp },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const deleteJunctionSegment = useCallback((segmentId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const { [segmentId]: removed, ...remaining } = prev.junctionSegments;
      if (!removed) return prev;

      return {
        ...prev,
        junctionSegments: remaining,
        updatedAt: timestamp,
      };
    });
  }, []);

  const createCard = useCallback((type: OutlineCardType, title: string): OutlineCard => {
    const timestamp = now();
    const card: OutlineCard = {
      id: uuidv4(),
      storyId,
      type,
      title,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    setDraftState((prev) => ({
      ...prev,
      cards: { ...prev.cards, [card.id]: card },
      updatedAt: timestamp,
    }));

    return card;
  }, [storyId]);

  const updateCard = useCallback((cardId: ID, updates: Partial<Pick<OutlineCard, 'title' | 'summary' | 'content'>>) => {
    const timestamp = now();
    setDraftState((prev) => {
      const card = prev.cards[cardId];
      if (!card) return prev;

      return {
        ...prev,
        cards: {
          ...prev.cards,
          [cardId]: { ...card, ...updates, updatedAt: timestamp },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const deleteCard = useCallback((cardId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const { [cardId]: removed, ...remaining } = prev.cards;
      if (!removed) return prev;

      const linksToRemove = Object.values(prev.cardLinks)
        .filter((link) => link.cardId === cardId)
        .map((link) => link.id);

      const remainingLinks = { ...prev.cardLinks };
      linksToRemove.forEach((id) => { delete remainingLinks[id]; });

      return {
        ...prev,
        cards: remaining,
        cardLinks: remainingLinks,
        updatedAt: timestamp,
      };
    });
  }, []);

  const linkCardToSlice = useCallback((sliceId: ID, cardId: ID, linkType: CardLinkType) => {
    const timestamp = now();
    const link: CardLink = {
      id: uuidv4(),
      sliceId,
      cardId,
      linkType,
      createdAt: timestamp,
    };

    setDraftState((prev) => ({
      ...prev,
      cardLinks: { ...prev.cardLinks, [link.id]: link },
      updatedAt: timestamp,
    }));
  }, []);

  const unlinkCardFromSlice = useCallback((sliceId: ID, cardId: ID, linkType: CardLinkType) => {
    const timestamp = now();
    setDraftState((prev) => {
      const linkToRemove = Object.values(prev.cardLinks).find(
        (link) => link.sliceId === sliceId && link.cardId === cardId && link.linkType === linkType
      );
      if (!linkToRemove) return prev;

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [linkToRemove.id]: _removed, ...remaining } = prev.cardLinks;

      return {
        ...prev,
        cardLinks: remaining,
        updatedAt: timestamp,
      };
    });
  }, []);

  const moveSliceToOrphanage = useCallback((sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      return {
        ...prev,
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, status: 'ORPHANAGE' as SliceStatus, updatedAt: timestamp },
        },
        floatingSliceIds: prev.floatingSliceIds.filter((id) => id !== sliceId),
        orphanageSliceIds: [...prev.orphanageSliceIds, sliceId],
        updatedAt: timestamp,
      };
    });
  }, []);

  const moveSliceToFloating = useCallback((sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      return {
        ...prev,
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, status: 'FLOATING' as SliceStatus, updatedAt: timestamp },
        },
        floatingSliceIds: [...prev.floatingSliceIds, sliceId],
        orphanageSliceIds: prev.orphanageSliceIds.filter((id) => id !== sliceId),
        trashSliceIds: prev.trashSliceIds.filter((id) => id !== sliceId),
        updatedAt: timestamp,
      };
    });
  }, []);

  const moveSliceToTrash = useCallback((sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      return {
        ...prev,
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, status: 'TRASH' as SliceStatus, trashedAt: timestamp, updatedAt: timestamp },
        },
        floatingSliceIds: prev.floatingSliceIds.filter((id) => id !== sliceId),
        orphanageSliceIds: prev.orphanageSliceIds.filter((id) => id !== sliceId),
        trashSliceIds: [...prev.trashSliceIds, sliceId],
        updatedAt: timestamp,
      };
    });
  }, []);

  const restoreSliceFromTrash = useCallback((sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const slice = prev.slices[sliceId];
      if (!slice || slice.status !== 'TRASH') return prev;

      return {
        ...prev,
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, status: 'ORPHANAGE' as SliceStatus, trashedAt: undefined, updatedAt: timestamp },
        },
        trashSliceIds: prev.trashSliceIds.filter((id) => id !== sliceId),
        orphanageSliceIds: [...prev.orphanageSliceIds, sliceId],
        updatedAt: timestamp,
      };
    });
  }, []);

  const purgeSlice = useCallback((sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const { [sliceId]: removed, ...remainingSlices } = prev.slices;
      if (!removed) return prev;

      const refsToRemove = Object.values(prev.lineSliceRefs)
        .filter((ref) => ref.sliceId === sliceId)
        .map((ref) => ref.id);

      const remainingRefs = { ...prev.lineSliceRefs };
      refsToRemove.forEach((id) => { delete remainingRefs[id]; });

      const linksToRemove = Object.values(prev.cardLinks)
        .filter((link) => link.sliceId === sliceId)
        .map((link) => link.id);

      const remainingLinks = { ...prev.cardLinks };
      linksToRemove.forEach((id) => { delete remainingLinks[id]; });

      return {
        ...prev,
        slices: remainingSlices,
        lineSliceRefs: remainingRefs,
        cardLinks: remainingLinks,
        trashSliceIds: prev.trashSliceIds.filter((id) => id !== sliceId),
        updatedAt: timestamp,
      };
    });
  }, []);

  const getLineSliceCount = useCallback((lineId: ID): number => {
    return Object.values(draft.lineSliceRefs).filter((ref) => ref.lineId === lineId).length;
  }, [draft.lineSliceRefs]);

  const getSliceLines = useCallback((sliceId: ID): ID[] => {
    return Object.values(draft.lineSliceRefs)
      .filter((ref) => ref.sliceId === sliceId)
      .map((ref) => ref.lineId);
  }, [draft.lineSliceRefs]);

  const isSliceInJunction = useCallback((sliceId: ID): boolean => {
    return Object.values(draft.lineSliceRefs).some(
      (ref) => ref.sliceId === sliceId && ref.junctionSegmentId
    );
  }, [draft.lineSliceRefs]);

  const attachSliceToJunction = useCallback((lineId: ID, sliceId: ID, segmentId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const ref = Object.values(prev.lineSliceRefs).find(
        (r) => r.lineId === lineId && r.sliceId === sliceId
      );
      if (!ref) return prev;

      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      return {
        ...prev,
        lineSliceRefs: {
          ...prev.lineSliceRefs,
          [ref.id]: { ...ref, junctionSegmentId: segmentId, updatedAt: timestamp },
        },
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, status: 'JUNCTIONED' as SliceStatus, updatedAt: timestamp },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const detachSliceFromJunction = useCallback((lineId: ID, sliceId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const ref = Object.values(prev.lineSliceRefs).find(
        (r) => r.lineId === lineId && r.sliceId === sliceId
      );
      if (!ref || !ref.junctionSegmentId) return prev;

      const slice = prev.slices[sliceId];
      if (!slice) return prev;

      const otherJunctionRefs = Object.values(prev.lineSliceRefs).filter(
        (r) => r.sliceId === sliceId && r.junctionSegmentId && r.id !== ref.id
      );
      const newStatus = otherJunctionRefs.length > 0 
        ? 'JUNCTIONED' as SliceStatus 
        : (slice.referenceCount > 1 ? 'ATTACHED' as SliceStatus : 'ATTACHED' as SliceStatus);

      return {
        ...prev,
        lineSliceRefs: {
          ...prev.lineSliceRefs,
          [ref.id]: { ...ref, junctionSegmentId: undefined, updatedAt: timestamp },
        },
        slices: {
          ...prev.slices,
          [sliceId]: { ...slice, status: newStatus, updatedAt: timestamp },
        },
        updatedAt: timestamp,
      };
    });
  }, []);

  const breakJunctionSegment = useCallback((segmentId: ID) => {
    const timestamp = now();
    setDraftState((prev) => {
      const { [segmentId]: removed, ...remainingSegments } = prev.junctionSegments;
      if (!removed) return prev;

      const updatedRefs = { ...prev.lineSliceRefs };
      const updatedSlices = { ...prev.slices };

      Object.values(updatedRefs).forEach((ref) => {
        if (ref.junctionSegmentId === segmentId) {
          updatedRefs[ref.id] = { ...ref, junctionSegmentId: undefined, updatedAt: timestamp };
          
          const slice = updatedSlices[ref.sliceId];
          if (slice) {
            const otherJunctionRefs = Object.values(updatedRefs).filter(
              (r) => r.sliceId === ref.sliceId && r.junctionSegmentId && r.id !== ref.id
            );
            const newStatus = otherJunctionRefs.length > 0 
              ? 'JUNCTIONED' as SliceStatus 
              : 'ATTACHED' as SliceStatus;
            updatedSlices[ref.sliceId] = { ...slice, status: newStatus, updatedAt: timestamp };
          }
        }
      });

      return {
        ...prev,
        junctionSegments: remainingSegments,
        lineSliceRefs: updatedRefs,
        slices: updatedSlices,
        updatedAt: timestamp,
      };
    });
  }, []);

  return {
    storyId,
    draft,
    viewState,
    isLoading,
    setDraft,
    updateDraft,
    setViewState,
    updateViewState,
    setActiveContext,
    setActiveLine,
    setFocus,
    createMainLine,
    createBranchLine,
    updateLine,
    deleteLine,
    createSlice,
    updateSlice,
    linkSliceToLine,
    unlinkSliceFromLine,
    reorderSliceInLine,
    createJunctionSegment,
    updateJunctionSegment,
    deleteJunctionSegment,
    attachSliceToJunction,
    detachSliceFromJunction,
    breakJunctionSegment,
    createCard,
    updateCard,
    deleteCard,
    linkCardToSlice,
    unlinkCardFromSlice,
    moveSliceToOrphanage,
    moveSliceToFloating,
    moveSliceToTrash,
    restoreSliceFromTrash,
    purgeSlice,
    getLineSliceCount,
    getSliceLines,
    isSliceInJunction,
  };
}
