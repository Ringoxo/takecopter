import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createEmptyOutlineWorkspace } from '../data/outlineDefaults';
import { applyOutlineTransaction } from '../hooks/outlineTransactionEngine';
import type { OutlineAtomicOperation, OutlineWorkspace } from '../types';
import { OutlineView } from './OutlineView';

let seq = 0;

afterEach(() => {
  cleanup();
});

function run(workspace: OutlineWorkspace, ops: OutlineAtomicOperation[]): OutlineWorkspace {
  seq += 1;
  return applyOutlineTransaction(workspace, {
    idempotencyKey: `ui-${seq}`,
    description: `ui-${seq}`,
    ops,
  });
}

describe('OutlineView confirmation dialogs', () => {
  it('shows delete-line impact preview dialog and dispatches confirmed action', async () => {
    let ws = createEmptyOutlineWorkspace();
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-a', name: '主线A', color: '#111' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-a', title: '切片A', content: 'A' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-a', sliceId: 'slice-a' }]);

    const onOutlineChange = vi.fn();
    render(<OutlineView outline={ws} settingCards={[]} onOutlineChange={onOutlineChange} onBack={() => {}} />);

    await userEvent.click(screen.getByRole('button', { name: '删除激活线' }));

    expect(screen.queryByText('确认删除故事线：主线A')).not.toBeNull();
    expect(screen.queryByText('线内切片关联：1')).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: '确认删除故事线' }));

    expect(onOutlineChange).toHaveBeenCalledTimes(1);
    const next = onOutlineChange.mock.calls[0][0] as OutlineWorkspace;
    expect(next.draft.lines['line-a']).toBeUndefined();
  });

  it('shows last-junction delete confirmation dialog', async () => {
    let ws = createEmptyOutlineWorkspace();
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-a', name: 'A', color: '#111' }]);
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-b', name: 'B', color: '#222' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-j', title: '交汇切片', content: 'J' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-a', sliceId: 'slice-j' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-b', sliceId: 'slice-j' }]);
    ws = run(ws, [{
      type: 'CreateJunctionSegment',
      segmentId: 'seg-ui',
      lineIds: ['line-a', 'line-b'],
      sliceIds: ['slice-j'],
    }]);

    const onOutlineChange = vi.fn();
    render(<OutlineView outline={ws} settingCards={[]} onOutlineChange={onOutlineChange} onBack={() => {}} />);

    await userEvent.click(screen.getByRole('button', { name: /交汇切片/ }));
    await userEvent.click(screen.getByRole('button', { name: '结构操作' }));
    await userEvent.click(screen.getByRole('button', { name: '删除切片（入回收站）' }));

    expect(screen.queryByText('确认删除最后交汇切片')).not.toBeNull();
    expect(screen.queryByText('当前为交汇段最后一个切片。继续删除将自动解散该交汇段、移除线关联，并删除该切片（进入回收站）。是否继续？')).not.toBeNull();
  });

  it('shows purge confirmation dialog and purges slice after confirmation', async () => {
    let ws = createEmptyOutlineWorkspace();
    ws = run(ws, [{ type: 'CreateMainLine', lineId: 'line-a', name: 'A', color: '#111' }]);
    ws = run(ws, [{ type: 'CreateSlice', sliceId: 'slice-trash', title: '待彻底删除', content: 'T' }]);
    ws = run(ws, [{ type: 'LinkSliceToLine', lineId: 'line-a', sliceId: 'slice-trash' }]);
    ws = run(ws, [{ type: 'DeleteSlice', lineId: 'line-a', sliceId: 'slice-trash' }]);

    const onOutlineChange = vi.fn();
    render(<OutlineView outline={ws} settingCards={[]} onOutlineChange={onOutlineChange} onBack={() => {}} />);

    await userEvent.click(screen.getByRole('button', { name: '待彻底删除' }));
    await userEvent.click(screen.getByRole('button', { name: '结构操作' }));
    await userEvent.click(screen.getAllByRole('button', { name: '彻底删除' })[0]);

    expect(screen.queryByText('确认彻底删除切片')).not.toBeNull();
    expect(screen.queryByText('彻底删除后不可恢复，确认继续吗？')).not.toBeNull();
    expect(onOutlineChange).toHaveBeenCalledTimes(0);

    await userEvent.click(screen.getAllByRole('button', { name: '彻底删除' })[1]);

    expect(onOutlineChange).toHaveBeenCalledTimes(1);
    const next = onOutlineChange.mock.calls[0][0] as OutlineWorkspace;
    expect(next.draft.slices['slice-trash']?.status).toBe('PURGED');
    expect(next.draft.trashSliceIds.includes('slice-trash')).toBe(false);
  });
});
