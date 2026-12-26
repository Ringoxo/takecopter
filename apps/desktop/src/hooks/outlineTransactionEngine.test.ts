import { describe, expect, it } from 'vitest';
import { createEmptyOutlineWorkspace } from '../data/outlineDefaults';
import {
  applyOutlineTransaction,
  applyOutlineTransactionWithHistory,
  redoOutlineTransaction,
  restoreOutlineSnapshot,
  saveOutlineSnapshot,
  undoOutlineTransaction,
} from './outlineTransactionEngine';
import type { OutlineAtomicOperation, OutlineCompositeTransaction, OutlineWorkspace } from '../types';

let txSeq = 0;

function run(workspace: OutlineWorkspace, ops: OutlineAtomicOperation[]): OutlineWorkspace {
  txSeq += 1;
  return applyOutlineTransaction(workspace, {
    idempotencyKey: `tx-${txSeq}`,
    description: `test-${txSeq}`,
    ops,
  });
}

function runWithHistory(workspace: OutlineWorkspace, ops: OutlineAtomicOperation[]): OutlineWorkspace {
  txSeq += 1;
  return applyOutlineTransactionWithHistory(workspace, {
    idempotencyKey: `tx-h-${txSeq}`,
    description: `test-h-${txSeq}`,
    ops,
  });
}

function runTx(workspace: OutlineWorkspace, tx: OutlineCompositeTransaction): OutlineWorkspace {
  return applyOutlineTransaction(workspace, tx);
}

describe('outlineTransactionEngine acceptance scenarios', () => {
  it('detach on 2-line junction auto-upgrades to break', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-a', name: 'A', color: '#111111' }]);
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-b', name: 'B', color: '#222222' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-shared', title: 'S', content: 'shared' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-a', sliceId: 'slice-shared' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-b', sliceId: 'slice-shared' }]);
    ws = run(ws, [{
      type: 'CreateJunctionSegment',
      segmentId: 'seg-1',
      lineIds: ['line-a', 'line-b'],
      sliceIds: ['slice-shared'],
    }]);

    ws = run(ws, [{ type: 'DetachLineFromJunction', segmentId: 'seg-1', lineId: 'line-a' }]);

    expect(Object.keys(ws.draft.junctionSegments)).toHaveLength(0);
    const aRefs = Object.values(ws.draft.lineSliceRefs).filter((ref) => ref.lineId === 'line-a');
    const bRefs = Object.values(ws.draft.lineSliceRefs).filter((ref) => ref.lineId === 'line-b');
    expect(aRefs).toHaveLength(1);
    expect(bRefs).toHaveLength(1);
    expect(aRefs[0].sliceId).not.toBe(bRefs[0].sliceId);
  });

  it('delete line removes refs, floats unreferenced slices, and marks child branch orphan', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-parent', name: 'Parent', color: '#123123' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-root', title: 'Root', content: 'root' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-parent', sliceId: 'slice-root' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-unique', title: 'Unique', content: 'u' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-parent', sliceId: 'slice-unique' }]);
    ws = run(ws, [{
      type: 'CreateBranchLine',
      lineId: 'line-child',
      name: 'Child',
      color: '#333333',
      sourceLineId: 'line-parent',
      sourceSliceId: 'slice-root',
    }]);

    ws = run(ws, [{ type: 'DeleteStoryLine', lineId: 'line-parent' }]);

    expect(ws.draft.lines['line-parent']).toBeUndefined();
    expect(ws.draft.slices['slice-unique'].status).toBe('FLOATING');
    expect(ws.draft.slices['slice-unique'].referenceCount).toBe(0);
    expect(ws.draft.floatingSliceIds).toContain('slice-unique');
    expect(ws.draft.lines['line-child'].isOrphan).toBe(true);
    expect(ws.draft.lines['line-child'].originalSourceLineName).toBe('Parent');
    expect(ws.draft.lines['line-child'].sourceLineId).toBeUndefined();
  });

  it('supports transaction-level undo and redo', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = runWithHistory(ws, [{ type: 'CreateMainLine', lineId: 'line-undo', name: 'Undo', color: '#555555' }]);
    expect(Object.keys(ws.draft.lines)).toHaveLength(1);
    expect(ws.undoStack).toHaveLength(1);

    ws = undoOutlineTransaction(ws);
    expect(Object.keys(ws.draft.lines)).toHaveLength(0);
    expect(ws.redoStack).toHaveLength(1);

    ws = redoOutlineTransaction(ws);
    expect(Object.keys(ws.draft.lines)).toHaveLength(1);
    expect(ws.draft.lines['line-undo']).toBeDefined();
  });

  it('snapshot restore creates auto-backup and clears session history', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = runWithHistory(ws, [{ type: 'CreateMainLine', lineId: 'line-v1', name: 'V1', color: '#666666' }]);
    ws = saveOutlineSnapshot(ws, 'v1');
    const snapshotId = ws.snapshots[0].id;

    ws = runWithHistory(ws, [{ type: 'CreateMainLine', lineId: 'line-v2', name: 'V2', color: '#777777' }]);
    expect(Object.keys(ws.draft.lines)).toHaveLength(2);
    expect(ws.undoStack.length).toBeGreaterThan(0);

    ws = restoreOutlineSnapshot(ws, snapshotId);

    expect(Object.keys(ws.draft.lines)).toEqual(['line-v1']);
    expect(ws.undoStack).toHaveLength(0);
    expect(ws.redoStack).toHaveLength(0);
    expect(ws.snapshots[0].source).toBe('AUTO_BACKUP');
  });

  it('delete last slice in junction dissolves junction and moves slice to trash', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-x', name: 'X', color: '#101010' }]);
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-y', name: 'Y', color: '#202020' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-j1', title: 'J1', content: 'junction-last' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-x', sliceId: 'slice-j1' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-y', sliceId: 'slice-j1' }]);
    ws = run(ws, [{
      type: 'CreateJunctionSegment',
      segmentId: 'seg-last',
      lineIds: ['line-x', 'line-y'],
      sliceIds: ['slice-j1'],
    }]);

    ws = run(ws, [{ type: 'DeleteSlice', lineId: 'line-x', sliceId: 'slice-j1' }]);

    expect(ws.draft.junctionSegments['seg-last']).toBeUndefined();
    expect(Object.values(ws.draft.lineSliceRefs).filter((ref) => ref.sliceId === 'slice-j1')).toHaveLength(0);
    expect(ws.draft.slices['slice-j1'].status).toBe('TRASH');
    expect(ws.draft.trashSliceIds).toContain('slice-j1');
  });

  it('remove junction slice keeps junction with remaining slices', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-m', name: 'M', color: '#303030' }]);
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-n', name: 'N', color: '#404040' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-j1', title: 'J1', content: 'a' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-j2', title: 'J2', content: 'b' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-m', sliceId: 'slice-j1' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-m', sliceId: 'slice-j2' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-n', sliceId: 'slice-j1' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-n', sliceId: 'slice-j2' }]);
    ws = run(ws, [{
      type: 'CreateJunctionSegment',
      segmentId: 'seg-two',
      lineIds: ['line-m', 'line-n'],
      sliceIds: ['slice-j1', 'slice-j2'],
    }]);

    ws = run(ws, [{ type: 'RemoveSlice', lineId: 'line-m', sliceId: 'slice-j1' }]);

    expect(ws.draft.junctionSegments['seg-two']).toBeDefined();
    expect(ws.draft.junctionSegments['seg-two'].sliceOrder).toEqual(['slice-j2']);
    expect(Object.values(ws.draft.lineSliceRefs).filter((ref) => ref.sliceId === 'slice-j1')).toHaveLength(0);
    expect(ws.draft.slices['slice-j1'].status).toBe('FLOATING');
    expect(ws.draft.floatingSliceIds).toContain('slice-j1');
  });

  it('delete line keeps remaining multi-line junction relationship intact', () => {
    let ws = createEmptyOutlineWorkspace();

    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-a', name: 'A', color: '#111111' }]);
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-b', name: 'B', color: '#222222' }]);
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-c', name: 'C', color: '#333333' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-shared', title: 'Shared', content: 'shared' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-a', sliceId: 'slice-shared' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-b', sliceId: 'slice-shared' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-c', sliceId: 'slice-shared' }]);
    ws = run(ws, [{
      type: 'CreateJunctionSegment',
      segmentId: 'seg-abc',
      lineIds: ['line-a', 'line-b', 'line-c'],
      sliceIds: ['slice-shared'],
    }]);

    ws = run(ws, [{ type: 'DeleteStoryLine', lineId: 'line-a' }]);

    expect(ws.draft.lines['line-a']).toBeUndefined();
    expect(ws.draft.junctionSegments['seg-abc']).toBeDefined();
    expect(ws.draft.junctionSegments['seg-abc'].participatingLineIds.sort()).toEqual(['line-b', 'line-c']);
    const refs = Object.values(ws.draft.lineSliceRefs).filter((ref) => ref.sliceId === 'slice-shared');
    expect(refs.map((ref) => ref.lineId).sort()).toEqual(['line-b', 'line-c']);
    expect(ws.draft.slices['slice-shared'].referenceCount).toBe(2);
  });

  it('deduplicates repeated transaction by idempotency key', () => {
    let ws = createEmptyOutlineWorkspace();
    const tx: OutlineCompositeTransaction = {
      idempotencyKey: 'idempotent-create-line',
      description: 'idempotent create line',
      ops: [{ type: 'CreateMainLine', lineId: 'line-idm', name: 'Idm', color: '#555555' }],
    };

    ws = runTx(ws, tx);
    ws = runTx(ws, tx);

    expect(Object.keys(ws.draft.lines)).toEqual(['line-idm']);
    expect(ws.handledIdempotencyKeys).toContain('idempotent-create-line');
  });
});
