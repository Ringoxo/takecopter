import type {
  LineSliceRef,
  OutlineAtomicOperation,
  OutlineCompositeTransaction,
  OutlineDraft,
  OutlineSnapshot,
  OutlineWorkspace,
  Slice,
  StoryLine,
} from '../types';

const MAIN_LINE_COLORS = ['#5b7cf6', '#e05c7f', '#44c9a4', '#f5a623'];

function nowIso(): string {
  return new Date().toISOString();
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}`;
}

function cloneWorkspace(workspace: OutlineWorkspace): OutlineWorkspace {
  if (typeof structuredClone === 'function') {
    return structuredClone(workspace);
  }
  return JSON.parse(JSON.stringify(workspace)) as OutlineWorkspace;
}

function cloneDraft(draft: OutlineDraft): OutlineDraft {
  if (typeof structuredClone === 'function') {
    return structuredClone(draft);
  }
  return JSON.parse(JSON.stringify(draft)) as OutlineDraft;
}

function removeFromList(ids: string[], targetId: string): string[] {
  return ids.filter((id) => id !== targetId);
}

function pushUnique(ids: string[], nextId: string): string[] {
  if (ids.includes(nextId)) {
    return ids;
  }
  return [...ids, nextId];
}

function getLineRefs(workspace: OutlineWorkspace, lineId: string): LineSliceRef[] {
  return Object.values(workspace.draft.lineSliceRefs).filter((ref) => ref.lineId === lineId);
}

function getMaxPosition(workspace: OutlineWorkspace, lineId: string): number {
  const refs = getLineRefs(workspace, lineId);
  if (refs.length === 0) {
    return 0;
  }
  return Math.max(...refs.map((item) => item.position));
}

function createSliceClone(workspace: OutlineWorkspace, sourceSliceId: string): string {
  const source = workspace.draft.slices[sourceSliceId];
  if (!source) {
    throw new Error('源切片不存在');
  }

  const sliceId = createId('slice');
  const now = nowIso();
  workspace.draft.slices[sliceId] = {
    ...source,
    id: sliceId,
    status: 'FLOATING',
    referenceCount: 0,
    trashedAt: undefined,
    createdAt: now,
    updatedAt: now,
  };
  workspace.draft.floatingSliceIds = pushUnique(workspace.draft.floatingSliceIds, sliceId);
  return sliceId;
}

function createRef(
  workspace: OutlineWorkspace,
  lineId: string,
  sliceId: string,
  position?: number,
  junctionSegmentId?: string
): string {
  const line = workspace.draft.lines[lineId];
  const slice = workspace.draft.slices[sliceId];
  if (!line) {
    throw new Error('故事线不存在');
  }
  if (!slice) {
    throw new Error('切片不存在');
  }

  const refId = createId('ref');
  const now = nowIso();
  const nextPosition = position ?? (getMaxPosition(workspace, lineId) + 1);
  workspace.draft.lineSliceRefs[refId] = {
    id: refId,
    lineId,
    sliceId,
    position: nextPosition,
    junctionSegmentId,
    createdAt: now,
  };

  slice.referenceCount += 1;
  slice.status = slice.referenceCount >= 2 ? 'JUNCTIONED' : 'ATTACHED';
  slice.updatedAt = now;
  workspace.draft.floatingSliceIds = removeFromList(workspace.draft.floatingSliceIds, sliceId);
  workspace.draft.orphanageSliceIds = removeFromList(workspace.draft.orphanageSliceIds, sliceId);
  workspace.draft.trashSliceIds = removeFromList(workspace.draft.trashSliceIds, sliceId);
  workspace.draft.updatedAt = now;

  return refId;
}

function removeRefById(workspace: OutlineWorkspace, refId: string): void {
  const ref = workspace.draft.lineSliceRefs[refId];
  if (!ref) {
    throw new Error('切片关联不存在');
  }
  const slice = workspace.draft.slices[ref.sliceId];
  if (!slice) {
    throw new Error('切片不存在');
  }

  delete workspace.draft.lineSliceRefs[refId];
  slice.referenceCount = Math.max(0, slice.referenceCount - 1);
  if (slice.referenceCount === 0) {
    slice.status = 'FLOATING';
    workspace.draft.floatingSliceIds = pushUnique(workspace.draft.floatingSliceIds, slice.id);
  } else {
    slice.status = slice.referenceCount >= 2 ? 'JUNCTIONED' : 'ATTACHED';
  }
  slice.updatedAt = nowIso();
  workspace.draft.updatedAt = nowIso();
}

function findRefIdsByLineAndSlice(workspace: OutlineWorkspace, lineId: string, sliceId: string): string[] {
  return Object.values(workspace.draft.lineSliceRefs)
    .filter((item) => item.lineId === lineId && item.sliceId === sliceId)
    .map((item) => item.id);
}

function applyCreateMainLine(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'CreateMainLine' }>) {
  const lineId = op.lineId ?? createId('line');
  const now = nowIso();
  const lineCount = Object.keys(workspace.draft.lines).length;
  const nextLine: StoryLine = {
    id: lineId,
    type: 'MAIN',
    name: op.name,
    color: op.color || MAIN_LINE_COLORS[lineCount % MAIN_LINE_COLORS.length],
    isOrphan: false,
    createdAt: now,
    updatedAt: now,
  };

  workspace.draft.lines[lineId] = nextLine;
  workspace.draft.updatedAt = now;

  if (!workspace.activeContext.activeLineId) {
    workspace.activeContext.activeLineId = lineId;
    workspace.activeContext.focusType = 'LINE';
    workspace.activeContext.focusTargetId = lineId;
  }
}

function applyCreateBranchLine(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'CreateBranchLine' }>) {
  const sourceLine = workspace.draft.lines[op.sourceLineId];
  if (!sourceLine) {
    throw new Error('派生源故事线不存在');
  }

  const sourceSlice = workspace.draft.slices[op.sourceSliceId];
  if (!sourceSlice) {
    throw new Error('派生源切片不存在');
  }

  const sourceLinked = Object.values(workspace.draft.lineSliceRefs).some(
    (item) => item.lineId === op.sourceLineId && item.sliceId === op.sourceSliceId
  );
  if (!sourceLinked) {
    throw new Error('派生源切片不在源故事线上');
  }

  const lineId = op.lineId ?? createId('line');
  const now = nowIso();
  workspace.draft.lines[lineId] = {
    id: lineId,
    type: 'BRANCH',
    name: op.name,
    color: op.color || '#44c9a4',
    sourceLineId: op.sourceLineId,
    sourceSliceId: op.sourceSliceId,
    isOrphan: false,
    createdAt: now,
    updatedAt: now,
  };
  workspace.draft.updatedAt = now;
}

function applySetActiveLine(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'SetActiveLine' }>) {
  if (!workspace.draft.lines[op.lineId]) {
    throw new Error('激活线不存在');
  }

  workspace.activeContext.activeLineId = op.lineId;
  workspace.activeContext.focusType = 'LINE';
  workspace.activeContext.focusTargetId = op.lineId;
}

function applyCreateSlice(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'CreateSlice' }>) {
  const sliceId = op.sliceId ?? createId('slice');
  const now = nowIso();
  const nextSlice: Slice = {
    id: sliceId,
    title: op.title,
    content: op.content,
    status: 'FLOATING',
    referenceCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  workspace.draft.slices[sliceId] = nextSlice;
  if (!workspace.draft.floatingSliceIds.includes(sliceId)) {
    workspace.draft.floatingSliceIds.push(sliceId);
  }
  workspace.draft.updatedAt = now;
}

function applyLinkSliceToLine(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'LinkSliceToLine' }>) {
  createRef(workspace, op.lineId, op.sliceId, op.position, op.junctionSegmentId);
}

function applyCreateJunctionSegment(
  workspace: OutlineWorkspace,
  op: Extract<OutlineAtomicOperation, { type: 'CreateJunctionSegment' }>
) {
  const uniqueLineIds = Array.from(new Set(op.lineIds));
  const uniqueSliceIds = Array.from(new Set(op.sliceIds));
  if (uniqueLineIds.length < 2) {
    throw new Error('交汇至少需要2条故事线');
  }
  if (uniqueSliceIds.length < 1) {
    throw new Error('交汇段不能为空');
  }

  const segmentId = op.segmentId ?? createId('segment');
  uniqueLineIds.forEach((lineId) => {
    if (!workspace.draft.lines[lineId]) {
      throw new Error('交汇目标故事线不存在');
    }
  });

  uniqueSliceIds.forEach((sliceId) => {
    if (!workspace.draft.slices[sliceId]) {
      throw new Error('交汇切片不存在');
    }

    uniqueLineIds.forEach((lineId) => {
      const refIds = findRefIdsByLineAndSlice(workspace, lineId, sliceId);
      if (refIds.length === 0) {
        throw new Error('交汇切片必须先关联到每条参与线');
      }
      refIds.forEach((refId) => {
        const ref = workspace.draft.lineSliceRefs[refId];
        if (ref.junctionSegmentId && ref.junctionSegmentId !== segmentId) {
          throw new Error('切片已属于其他交汇段');
        }
      });
    });
  });

  const now = nowIso();
  workspace.draft.junctionSegments[segmentId] = {
    id: segmentId,
    participatingLineIds: uniqueLineIds,
    sliceOrder: op.initialOrder && op.initialOrder.length > 0 ? op.initialOrder : uniqueSliceIds,
    createdAt: now,
    updatedAt: now,
  };

  uniqueLineIds.forEach((lineId) => {
    uniqueSliceIds.forEach((sliceId) => {
      const refId = findRefIdsByLineAndSlice(workspace, lineId, sliceId)[0];
      if (refId) {
        workspace.draft.lineSliceRefs[refId].junctionSegmentId = segmentId;
      }
    });
  });

  uniqueSliceIds.forEach((sliceId) => {
    const slice = workspace.draft.slices[sliceId];
    slice.status = 'JUNCTIONED';
    slice.updatedAt = now;
  });
  workspace.draft.updatedAt = now;
}

function applyJoinLineToSegment(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'JoinLineToSegment' }>) {
  const segment = workspace.draft.junctionSegments[op.segmentId];
  if (!segment) {
    throw new Error('交汇段不存在');
  }
  if (!workspace.draft.lines[op.lineId]) {
    throw new Error('目标故事线不存在');
  }
  if (segment.participatingLineIds.includes(op.lineId)) {
    throw new Error('目标故事线已在交汇段中');
  }

  segment.sliceOrder.forEach((sliceId) => {
    const existingRefs = findRefIdsByLineAndSlice(workspace, op.lineId, sliceId);
    if (existingRefs.length > 0) {
      existingRefs.forEach((refId) => {
        workspace.draft.lineSliceRefs[refId].junctionSegmentId = segment.id;
      });
      return;
    }
    createRef(workspace, op.lineId, sliceId, undefined, segment.id);
  });

  segment.participatingLineIds = [...segment.participatingLineIds, op.lineId];
  segment.updatedAt = nowIso();
  workspace.draft.updatedAt = nowIso();
}

function applyBreakJunction(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'BreakJunction' }>) {
  const segment = workspace.draft.junctionSegments[op.segmentId];
  if (!segment) {
    throw new Error('交汇段不存在');
  }

  const participants = [...segment.participatingLineIds];
  const sliceOrder = [...segment.sliceOrder];

  participants.forEach((lineId) => {
    sliceOrder.forEach((sliceId) => {
      const sourceRefId = findRefIdsByLineAndSlice(workspace, lineId, sliceId)[0];
      if (!sourceRefId) {
        return;
      }
      const sourcePosition = workspace.draft.lineSliceRefs[sourceRefId].position;
      const clonedSliceId = createSliceClone(workspace, sliceId);
      createRef(workspace, lineId, clonedSliceId, sourcePosition, undefined);
      removeRefById(workspace, sourceRefId);
    });
  });

  delete workspace.draft.junctionSegments[segment.id];
  workspace.draft.updatedAt = nowIso();
}

function applyDetachLineFromJunction(
  workspace: OutlineWorkspace,
  op: Extract<OutlineAtomicOperation, { type: 'DetachLineFromJunction' }>
) {
  const segment = workspace.draft.junctionSegments[op.segmentId];
  if (!segment) {
    throw new Error('交汇段不存在');
  }
  if (!segment.participatingLineIds.includes(op.lineId)) {
    throw new Error('当前故事线不在交汇段中');
  }

  if (segment.participatingLineIds.length === 2) {
    applyBreakJunction(workspace, { type: 'BreakJunction', segmentId: op.segmentId });
    return;
  }

  segment.sliceOrder.forEach((sliceId) => {
    const sourceRefId = findRefIdsByLineAndSlice(workspace, op.lineId, sliceId)[0];
    if (!sourceRefId) {
      return;
    }
    const sourcePosition = workspace.draft.lineSliceRefs[sourceRefId].position;
    const clonedSliceId = createSliceClone(workspace, sliceId);
    createRef(workspace, op.lineId, clonedSliceId, sourcePosition, undefined);
    removeRefById(workspace, sourceRefId);
  });

  segment.participatingLineIds = segment.participatingLineIds.filter((lineId) => lineId !== op.lineId);
  if (segment.participatingLineIds.length <= 1) {
    delete workspace.draft.junctionSegments[segment.id];
  } else {
    segment.updatedAt = nowIso();
  }
  workspace.draft.updatedAt = nowIso();
}

function applyDeleteStoryLine(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'DeleteStoryLine' }>) {
  const targetLine = workspace.draft.lines[op.lineId];
  if (!targetLine) {
    throw new Error('故事线不存在');
  }

  const lineRefIds = Object.values(workspace.draft.lineSliceRefs)
    .filter((ref) => ref.lineId === op.lineId)
    .map((ref) => ref.id);

  lineRefIds.forEach((refId) => {
    const ref = workspace.draft.lineSliceRefs[refId];
    if (!ref) {
      return;
    }

    if (ref.junctionSegmentId) {
      const segment = workspace.draft.junctionSegments[ref.junctionSegmentId];
      if (segment) {
        segment.participatingLineIds = segment.participatingLineIds.filter((lineId) => lineId !== op.lineId);
        if (segment.participatingLineIds.length <= 1) {
          const downgradedLineId = segment.participatingLineIds[0];
          if (downgradedLineId) {
            Object.values(workspace.draft.lineSliceRefs)
              .filter((item) => item.lineId === downgradedLineId && item.junctionSegmentId === segment.id)
              .forEach((item) => {
                item.junctionSegmentId = undefined;
                const slice = workspace.draft.slices[item.sliceId];
                if (slice && slice.referenceCount <= 1) {
                  slice.status = 'ATTACHED';
                }
              });
          }
          delete workspace.draft.junctionSegments[segment.id];
        } else {
          segment.updatedAt = nowIso();
        }
      }
    }

    removeRefById(workspace, refId);
  });

  Object.values(workspace.draft.lines)
    .filter((line) => line.sourceLineId === op.lineId)
    .forEach((line) => {
      line.isOrphan = true;
      line.originalSourceLineName = targetLine.name;
      line.sourceLineId = undefined;
      line.sourceSliceId = undefined;
      line.updatedAt = nowIso();
    });

  delete workspace.draft.lines[op.lineId];

  if (workspace.activeContext.activeLineId === op.lineId) {
    const remainingLineIds = Object.keys(workspace.draft.lines);
    workspace.activeContext.activeLineId = remainingLineIds.length > 0 ? remainingLineIds[0] : null;
    workspace.activeContext.focusType = 'LINE';
    workspace.activeContext.focusTargetId = workspace.activeContext.activeLineId;
  }

  workspace.draft.updatedAt = nowIso();
}

function applyRemoveOrDeleteSlice(
  workspace: OutlineWorkspace,
  op: Extract<OutlineAtomicOperation, { type: 'RemoveSlice' | 'DeleteSlice' }>
) {
  const line = workspace.draft.lines[op.lineId];
  const slice = workspace.draft.slices[op.sliceId];
  if (!line) {
    throw new Error('故事线不存在');
  }
  if (!slice) {
    throw new Error('切片不存在');
  }

  const ref = Object.values(workspace.draft.lineSliceRefs).find(
    (item) => item.lineId === op.lineId && item.sliceId === op.sliceId
  );
  if (!ref) {
    throw new Error('切片不在当前故事线上');
  }

  if (!ref.junctionSegmentId) {
    removeRefById(workspace, ref.id);
    if (op.type === 'DeleteSlice') {
      applyMoveSliceToTrash(workspace, { type: 'MoveSliceToTrash', sliceId: op.sliceId });
    }
    return;
  }

  const segment = workspace.draft.junctionSegments[ref.junctionSegmentId];
  if (!segment) {
    throw new Error('交汇段不存在');
  }

  const participants = [...segment.participatingLineIds];
  const isLastSlice = segment.sliceOrder.length === 1;

  participants.forEach((lineId) => {
    const targetRef = Object.values(workspace.draft.lineSliceRefs).find(
      (item) => item.lineId === lineId && item.sliceId === op.sliceId && item.junctionSegmentId === segment.id
    );
    if (targetRef) {
      removeRefById(workspace, targetRef.id);
    }
  });

  segment.sliceOrder = segment.sliceOrder.filter((sliceId) => sliceId !== op.sliceId);
  if (isLastSlice || segment.sliceOrder.length === 0) {
    delete workspace.draft.junctionSegments[segment.id];
  } else {
    segment.updatedAt = nowIso();
  }

  if (op.type === 'DeleteSlice') {
    applyMoveSliceToTrash(workspace, { type: 'MoveSliceToTrash', sliceId: op.sliceId });
  }
}

function applyRemoveSlice(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'RemoveSlice' }>) {
  applyRemoveOrDeleteSlice(workspace, op);
}

function applyDeleteSlice(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'DeleteSlice' }>) {
  applyRemoveOrDeleteSlice(workspace, op);
}

function applyUnlinkSliceFromLine(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'UnlinkSliceFromLine' }>) {
  const line = workspace.draft.lines[op.lineId];
  const slice = workspace.draft.slices[op.sliceId];
  if (!line) {
    throw new Error('故事线不存在');
  }
  if (!slice) {
    throw new Error('切片不存在');
  }

  const ref = Object.values(workspace.draft.lineSliceRefs).find(
    (item) => item.lineId === op.lineId && item.sliceId === op.sliceId
  );
  if (!ref) {
    throw new Error('切片不在当前故事线上');
  }

  removeRefById(workspace, ref.id);
}

function applyMoveSliceToOrphanage(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'MoveSliceToOrphanage' }>) {
  const slice = workspace.draft.slices[op.sliceId];
  if (!slice) {
    throw new Error('切片不存在');
  }
  if (slice.referenceCount > 0) {
    throw new Error('在线切片无法放入保留区');
  }
  if (slice.status === 'TRASH' || slice.status === 'PURGED') {
    throw new Error('回收站切片无法直接放入保留区');
  }

  slice.status = 'ORPHANAGE';
  slice.updatedAt = nowIso();
  workspace.draft.floatingSliceIds = removeFromList(workspace.draft.floatingSliceIds, op.sliceId);
  workspace.draft.orphanageSliceIds = pushUnique(workspace.draft.orphanageSliceIds, op.sliceId);
  workspace.draft.updatedAt = nowIso();
}

function applyMoveSliceToTrash(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'MoveSliceToTrash' }>) {
  const slice = workspace.draft.slices[op.sliceId];
  if (!slice) {
    throw new Error('切片不存在');
  }
  if (slice.referenceCount > 0) {
    throw new Error('在线切片无法直接放入回收站');
  }
  if (slice.status === 'PURGED') {
    throw new Error('切片已被彻底删除');
  }

  slice.status = 'TRASH';
  slice.trashedAt = nowIso();
  slice.updatedAt = nowIso();
  workspace.draft.floatingSliceIds = removeFromList(workspace.draft.floatingSliceIds, op.sliceId);
  workspace.draft.orphanageSliceIds = removeFromList(workspace.draft.orphanageSliceIds, op.sliceId);
  workspace.draft.trashSliceIds = pushUnique(workspace.draft.trashSliceIds, op.sliceId);
  workspace.draft.updatedAt = nowIso();
}

function applyRestoreSliceToOrphanage(
  workspace: OutlineWorkspace,
  op: Extract<OutlineAtomicOperation, { type: 'RestoreSliceToOrphanage' }>
) {
  const slice = workspace.draft.slices[op.sliceId];
  if (!slice) {
    throw new Error('切片不存在');
  }
  if (slice.status !== 'TRASH') {
    throw new Error('只有回收站切片可以恢复');
  }

  slice.status = 'ORPHANAGE';
  slice.trashedAt = undefined;
  slice.updatedAt = nowIso();
  workspace.draft.trashSliceIds = removeFromList(workspace.draft.trashSliceIds, op.sliceId);
  workspace.draft.orphanageSliceIds = pushUnique(workspace.draft.orphanageSliceIds, op.sliceId);
  workspace.draft.updatedAt = nowIso();
}

function applyPurgeSlice(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'PurgeSlice' }>) {
  const slice = workspace.draft.slices[op.sliceId];
  if (!slice) {
    throw new Error('切片不存在');
  }
  if (slice.status !== 'TRASH') {
    throw new Error('只有回收站切片可以彻底删除');
  }

  slice.status = 'PURGED';
  slice.updatedAt = nowIso();
  workspace.draft.trashSliceIds = removeFromList(workspace.draft.trashSliceIds, op.sliceId);
  workspace.draft.floatingSliceIds = removeFromList(workspace.draft.floatingSliceIds, op.sliceId);
  workspace.draft.orphanageSliceIds = removeFromList(workspace.draft.orphanageSliceIds, op.sliceId);
  workspace.draft.updatedAt = nowIso();
}

function applyUpdateSliceContent(workspace: OutlineWorkspace, op: Extract<OutlineAtomicOperation, { type: 'UpdateSliceContent' }>) {
  const slice = workspace.draft.slices[op.sliceId];
  if (!slice) {
    throw new Error('切片不存在');
  }

  workspace.draft.slices[op.sliceId] = {
    ...slice,
    ...op.patch,
    updatedAt: nowIso(),
  };
  workspace.draft.updatedAt = nowIso();
}

export function applyOutlineTransaction(
  current: OutlineWorkspace,
  transaction: OutlineCompositeTransaction
): OutlineWorkspace {
  if (current.handledIdempotencyKeys.includes(transaction.idempotencyKey)) {
    return current;
  }

  const next = cloneWorkspace(current);

  transaction.ops.forEach((op) => {
    switch (op.type) {
      case 'CreateMainLine':
        applyCreateMainLine(next, op);
        break;
      case 'SetActiveLine':
        applySetActiveLine(next, op);
        break;
      case 'CreateBranchLine':
        applyCreateBranchLine(next, op);
        break;
      case 'CreateSlice':
        applyCreateSlice(next, op);
        break;
      case 'LinkSliceToLine':
        applyLinkSliceToLine(next, op);
        break;
      case 'CreateJunctionSegment':
        applyCreateJunctionSegment(next, op);
        break;
      case 'JoinLineToSegment':
        applyJoinLineToSegment(next, op);
        break;
      case 'DetachLineFromJunction':
        applyDetachLineFromJunction(next, op);
        break;
      case 'BreakJunction':
        applyBreakJunction(next, op);
        break;
      case 'DeleteStoryLine':
        applyDeleteStoryLine(next, op);
        break;
      case 'RemoveSlice':
        applyRemoveSlice(next, op);
        break;
      case 'DeleteSlice':
        applyDeleteSlice(next, op);
        break;
      case 'UnlinkSliceFromLine':
        applyUnlinkSliceFromLine(next, op);
        break;
      case 'MoveSliceToOrphanage':
        applyMoveSliceToOrphanage(next, op);
        break;
      case 'MoveSliceToTrash':
        applyMoveSliceToTrash(next, op);
        break;
      case 'RestoreSliceToOrphanage':
        applyRestoreSliceToOrphanage(next, op);
        break;
      case 'PurgeSlice':
        applyPurgeSlice(next, op);
        break;
      case 'UpdateSliceContent':
        applyUpdateSliceContent(next, op);
        break;
      default:
        throw new Error('不支持的原子操作');
    }
  });

  next.handledIdempotencyKeys = [...next.handledIdempotencyKeys, transaction.idempotencyKey].slice(-500);
  return next;
}

export function applyOutlineTransactionWithHistory(
  current: OutlineWorkspace,
  transaction: OutlineCompositeTransaction
): OutlineWorkspace {
  const next = applyOutlineTransaction(current, transaction);
  if (next === current) {
    return current;
  }

  return {
    ...next,
    undoStack: [...current.undoStack, cloneDraft(current.draft)].slice(-100),
    redoStack: [],
  };
}

export function undoOutlineTransaction(current: OutlineWorkspace): OutlineWorkspace {
  if (current.undoStack.length === 0) {
    return current;
  }

  const previous = current.undoStack[current.undoStack.length - 1];
  return {
    ...current,
    draft: cloneDraft(previous),
    undoStack: current.undoStack.slice(0, -1),
    redoStack: [...current.redoStack, cloneDraft(current.draft)].slice(-100),
    handledIdempotencyKeys: [],
  };
}

export function redoOutlineTransaction(current: OutlineWorkspace): OutlineWorkspace {
  if (current.redoStack.length === 0) {
    return current;
  }

  const nextDraft = current.redoStack[current.redoStack.length - 1];
  return {
    ...current,
    draft: cloneDraft(nextDraft),
    redoStack: current.redoStack.slice(0, -1),
    undoStack: [...current.undoStack, cloneDraft(current.draft)].slice(-100),
    handledIdempotencyKeys: [],
  };
}

export function saveOutlineSnapshot(current: OutlineWorkspace, name: string): OutlineWorkspace {
  const snapshotName = name.trim();
  if (!snapshotName) {
    throw new Error('快照名称不能为空');
  }

  const now = nowIso();
  const snapshot: OutlineSnapshot = {
    id: createId('snapshot'),
    name: snapshotName,
    source: 'USER',
    draftContent: cloneDraft(current.draft),
    createdAt: now,
  };

  return {
    ...current,
    snapshots: [snapshot, ...current.snapshots].slice(0, 50),
  };
}

export function restoreOutlineSnapshot(current: OutlineWorkspace, snapshotId: string): OutlineWorkspace {
  const snapshot = current.snapshots.find((item) => item.id === snapshotId);
  if (!snapshot) {
    throw new Error('快照不存在');
  }

  const now = nowIso();
  const backup: OutlineSnapshot = {
    id: createId('snapshot'),
    name: `自动备份 ${new Date(now).toLocaleString()}`,
    source: 'AUTO_BACKUP',
    draftContent: cloneDraft(current.draft),
    createdAt: now,
  };

  const retained = current.snapshots.filter((item) => item.id !== snapshotId);
  return {
    ...current,
    draft: cloneDraft(snapshot.draftContent),
    snapshots: [backup, snapshot, ...retained].slice(0, 50),
    undoStack: [],
    redoStack: [],
    handledIdempotencyKeys: [],
  };
}
