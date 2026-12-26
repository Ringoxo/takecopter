import { useMemo, useState } from 'react';
import {
  applyOutlineTransactionWithHistory,
  redoOutlineTransaction,
  restoreOutlineSnapshot,
  saveOutlineSnapshot,
  undoOutlineTransaction,
} from '../hooks/outlineTransactionEngine';
import { ConfirmDialog } from './ConfirmDialog';
import type {
  LineSliceRef,
  OutlineAtomicOperation,
  OutlineCompositeTransaction,
  OutlineWorkspace,
  SettingCard,
  Slice,
  StoryLine,
} from '../types';
import styles from './OutlineView.module.css';

interface OutlineViewProps {
  outline: OutlineWorkspace;
  settingCards: SettingCard[];
  onOutlineChange: (next: OutlineWorkspace) => void;
  onBack: () => void;
}

function makeTransaction(ops: OutlineAtomicOperation[], description: string): OutlineCompositeTransaction {
  const idempotencyKey = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}`;
  return {
    idempotencyKey,
    description,
    ops,
  };
}

function makeSliceId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? `slice-${crypto.randomUUID()}`
    : `slice-${Date.now()}`;
}

type RightTab = 'info' | 'structure' | 'cards';

type ConfirmDialogState = {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  danger?: boolean;
  action:
    | { type: 'restore-snapshot'; snapshotId: string }
    | { type: 'delete-line'; lineId: string }
    | { type: 'remove-last-junction-slice'; lineId: string; sliceId: string }
    | { type: 'delete-last-junction-slice'; lineId: string; sliceId: string }
    | { type: 'purge-slice'; sliceId: string };
};

export function OutlineView({ outline, settingCards, onOutlineChange, onBack }: OutlineViewProps) {
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>('info');
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const lines = useMemo<StoryLine[]>(() => Object.values(outline.draft.lines), [outline.draft.lines]);
  const refs = useMemo<LineSliceRef[]>(() => Object.values(outline.draft.lineSliceRefs), [outline.draft.lineSliceRefs]);
  const slices = outline.draft.slices;
  const floatingSlices = outline.draft.floatingSliceIds.map((id) => slices[id]).filter(Boolean);
  const orphanageSlices = outline.draft.orphanageSliceIds.map((id) => slices[id]).filter(Boolean);
  const trashSlices = outline.draft.trashSliceIds.map((id) => slices[id]).filter(Boolean);

  const activeLineId = outline.activeContext.activeLineId;
  const activeLine = activeLineId ? outline.draft.lines[activeLineId] : null;
  const activeLineRefs = refs
    .filter((ref) => ref.lineId === activeLineId)
    .sort((a, b) => a.position - b.position);

  const activeLineRefCount = activeLineRefs.length;
  const activeLineOrphanBranchCount = activeLineId
    ? lines.filter((line) => line.sourceLineId === activeLineId).length
    : 0;
  const activeLineToFloatingCount = activeLineRefs.filter((ref) => {
    const slice = slices[ref.sliceId];
    return slice && slice.referenceCount === 1;
  }).length;

  const selectedSliceRefs = useMemo(
    () => (selectedSliceId ? refs.filter((ref) => ref.sliceId === selectedSliceId) : []),
    [refs, selectedSliceId]
  );
  const selectedSliceOnActiveLine = selectedSliceRefs.some((item) => item.lineId === activeLineId);
  const selectedSlice = selectedSliceId ? outline.draft.slices[selectedSliceId] : null;
  const junctionSegments = Object.values(outline.draft.junctionSegments);

  const activeSegmentId = useMemo(() => {
    if (selectedSegmentId && outline.draft.junctionSegments[selectedSegmentId]) {
      return selectedSegmentId;
    }
    if (!selectedSliceId) {
      return null;
    }
    const found = selectedSliceRefs.find((item) => Boolean(item.junctionSegmentId));
    return found?.junctionSegmentId ?? null;
  }, [outline.draft.junctionSegments, selectedSegmentId, selectedSliceId, selectedSliceRefs]);

  const activeSegment = activeSegmentId ? outline.draft.junctionSegments[activeSegmentId] : null;
  const selectedSliceSegment = selectedSliceRefs.find((ref) => Boolean(ref.junctionSegmentId))?.junctionSegmentId ?? null;
  const selectedJunctionSegment = selectedSliceSegment ? outline.draft.junctionSegments[selectedSliceSegment] : null;
  const selectedSliceIsLastInJunction = Boolean(selectedJunctionSegment && selectedJunctionSegment.sliceOrder.length === 1);

  const runTransaction = (transaction: OutlineCompositeTransaction) => {
    try {
      const next = applyOutlineTransactionWithHistory(outline, transaction);
      onOutlineChange(next);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '大纲事务执行失败');
    }
  };

  const runOps = (ops: OutlineAtomicOperation[], description: string) => {
    runTransaction(makeTransaction(ops, description));
  };

  const handleConfirmDialog = () => {
    if (!confirmDialog) {
      return;
    }

    switch (confirmDialog.action.type) {
      case 'restore-snapshot': {
        try {
          onOutlineChange(restoreOutlineSnapshot(outline, confirmDialog.action.snapshotId));
        } catch (error) {
          window.alert(error instanceof Error ? error.message : '恢复快照失败');
        }
        break;
      }
      case 'delete-line':
        runOps([{ type: 'DeleteStoryLine', lineId: confirmDialog.action.lineId }], '删除故事线');
        setSelectedSegmentId(null);
        setSelectedSliceId(null);
        break;
      case 'remove-last-junction-slice':
        runOps(
          [{ type: 'RemoveSlice', lineId: confirmDialog.action.lineId, sliceId: confirmDialog.action.sliceId }],
          '移除切片'
        );
        break;
      case 'delete-last-junction-slice':
        runOps(
          [{ type: 'DeleteSlice', lineId: confirmDialog.action.lineId, sliceId: confirmDialog.action.sliceId }],
          '删除切片'
        );
        break;
      case 'purge-slice':
        runOps([{ type: 'PurgeSlice', sliceId: confirmDialog.action.sliceId }], '彻底删除切片');
        setSelectedSliceId(null);
        break;
      default:
        break;
    }

    setConfirmDialog(null);
  };

  const handleUndo = () => {
    onOutlineChange(undoOutlineTransaction(outline));
  };

  const handleRedo = () => {
    onOutlineChange(redoOutlineTransaction(outline));
  };

  const handleSaveSnapshot = () => {
    const name = window.prompt('输入快照名称', `手动保存 ${new Date().toLocaleTimeString()}`);
    if (!name) {
      return;
    }
    try {
      onOutlineChange(saveOutlineSnapshot(outline, name));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '保存快照失败');
    }
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    setConfirmDialog({
      title: '恢复快照',
      description: '恢复前会自动备份当前草稿，并清空会话撤销栈。',
      confirmLabel: '确认恢复',
      action: { type: 'restore-snapshot', snapshotId },
    });
  };

  const handleCreateMainLine = () => {
    runOps([{ type: 'CreateMainLine', name: `主线 ${lines.length + 1}`, color: '' }], '创建主线');
  };

  const handleCreateBranchLine = () => {
    if (!activeLineId || !selectedSliceId) {
      window.alert('请先在激活线上选择一个切片，再创建支线');
      return;
    }
    runOps(
      [{
        type: 'CreateBranchLine',
        name: `${activeLine?.name ?? '主线'}支线`,
        color: '#44c9a4',
        sourceLineId: activeLineId,
        sourceSliceId: selectedSliceId,
      }],
      '创建支线'
    );
  };

  const handleCreateSlice = () => {
    if (!activeLineId) {
      window.alert('请先选择激活线');
      return;
    }
    const createdSliceId = makeSliceId();
    runOps(
      [
        {
          type: 'CreateSlice',
          sliceId: createdSliceId,
          title: `新切片 ${activeLineRefs.length + 1}`,
          content: '在此填写切片正文。',
        },
        {
          type: 'LinkSliceToLine',
          lineId: activeLineId,
          sliceId: createdSliceId,
        },
      ],
      '新建切片'
    );
    setSelectedSliceId(createdSliceId);
  };

  const handleLineSelect = (lineId: string) => {
    runTransaction(makeTransaction([{ type: 'SetActiveLine', lineId }], '切换激活线'));
  };

  const handleSliceSelect = (slice: Slice) => {
    setSelectedSliceId(slice.id);
    setRightTab('info');
    const segmentRef = refs.find((item) => item.sliceId === slice.id && Boolean(item.junctionSegmentId));
    setSelectedSegmentId(segmentRef?.junctionSegmentId ?? null);
  };

  const handleCreateJunctionSegment = () => {
    if (!activeLineId || !selectedSliceId || !selectedSliceOnActiveLine) {
      window.alert('请先在激活线上选择一个切片作为交汇切片');
      return;
    }
    const targetLine = lines.find((line) => line.id !== activeLineId);
    if (!targetLine) {
      window.alert('至少需要两条故事线才能创建交汇');
      return;
    }

    runOps(
      [
        {
          type: 'LinkSliceToLine',
          lineId: targetLine.id,
          sliceId: selectedSliceId,
        },
        {
          type: 'CreateJunctionSegment',
          lineIds: [activeLineId, targetLine.id],
          sliceIds: [selectedSliceId],
        },
      ],
      '创建交汇段'
    );
  };

  const handleJoinLineToSegment = () => {
    if (!activeLineId || !activeSegment) {
      window.alert('请先选中交汇段');
      return;
    }
    if (activeSegment.participatingLineIds.includes(activeLineId)) {
      window.alert('激活线已在该交汇段中');
      return;
    }

    runOps(
      [{ type: 'JoinLineToSegment', segmentId: activeSegment.id, lineId: activeLineId }],
      '接入交汇段'
    );
  };

  const handleDetachFromSegment = () => {
    if (!activeLineId || !activeSegment) {
      window.alert('请先选中交汇段');
      return;
    }
    if (!activeSegment.participatingLineIds.includes(activeLineId)) {
      window.alert('激活线不在该交汇段中');
      return;
    }

    runOps(
      [{ type: 'DetachLineFromJunction', segmentId: activeSegment.id, lineId: activeLineId }],
      '整段脱离'
    );
  };

  const handleBreakJunction = () => {
    if (!activeSegment) {
      window.alert('请先选中交汇段');
      return;
    }
    runOps([{ type: 'BreakJunction', segmentId: activeSegment.id }], '断开交汇');
    setSelectedSegmentId(null);
  };

  const handleDeleteActiveLine = () => {
    if (!activeLineId || !activeLine) {
      window.alert('请先选择要删除的激活线');
      return;
    }

    setConfirmDialog({
      title: `确认删除故事线：${activeLine.name}`,
      description: '删除故事线是破坏性操作，已为你生成影响预览。',
      details: [
        `线内切片关联：${activeLineRefCount}`,
        `将转为游离态切片：${activeLineToFloatingCount}`,
        `将标记为孤儿支线：${activeLineOrphanBranchCount}`,
        '故事线删除不进入回收站，仅可通过Undo/Redo或快照恢复。',
      ],
      confirmLabel: '确认删除故事线',
      danger: true,
      action: { type: 'delete-line', lineId: activeLineId },
    });
  };

  const handleUpdateSelectedSlice = (patch: Partial<Pick<Slice, 'title' | 'content' | 'narrativeTime' | 'narrativeLocation'>>) => {
    if (!selectedSlice) {
      return;
    }
    runOps([{ type: 'UpdateSliceContent', sliceId: selectedSlice.id, patch }], '编辑切片');
  };

  const handleRemoveFromActiveLine = () => {
    if (!selectedSlice || !activeLineId || !selectedSliceOnActiveLine) {
      return;
    }

    if (selectedSliceIsLastInJunction) {
      setConfirmDialog({
        title: '确认移除最后交汇切片',
        description: '当前为交汇段最后一个切片。继续移除将自动解散该交汇段，该切片进入游离态。是否继续？',
        confirmLabel: '继续移除',
        danger: true,
        action: { type: 'remove-last-junction-slice', lineId: activeLineId, sliceId: selectedSlice.id },
      });
      return;
    }

    runOps([{ type: 'RemoveSlice', lineId: activeLineId, sliceId: selectedSlice.id }], '移除切片');
  };

  const handleDeleteSelectedSlice = () => {
    if (!selectedSlice || !activeLineId || !selectedSliceOnActiveLine) {
      return;
    }

    if (selectedSliceIsLastInJunction) {
      setConfirmDialog({
        title: '确认删除最后交汇切片',
        description: '当前为交汇段最后一个切片。继续删除将自动解散该交汇段、移除线关联，并删除该切片（进入回收站）。是否继续？',
        confirmLabel: '继续删除',
        danger: true,
        action: { type: 'delete-last-junction-slice', lineId: activeLineId, sliceId: selectedSlice.id },
      });
      return;
    }

    runOps([{ type: 'DeleteSlice', lineId: activeLineId, sliceId: selectedSlice.id }], '删除切片');
  };

  const handleMoveToOrphanage = () => {
    if (!selectedSlice) {
      return;
    }
    runOps([{ type: 'MoveSliceToOrphanage', sliceId: selectedSlice.id }], '放入保留区');
  };

  const handleMoveToTrash = () => {
    if (!selectedSlice) {
      return;
    }
    runOps([{ type: 'MoveSliceToTrash', sliceId: selectedSlice.id }], '放入回收站');
  };

  const handleRestoreFromTrash = () => {
    if (!selectedSlice) {
      return;
    }
    runOps([{ type: 'RestoreSliceToOrphanage', sliceId: selectedSlice.id }], '恢复切片');
  };

  const handlePurgeSlice = () => {
    if (!selectedSlice) {
      return;
    }
    setConfirmDialog({
      title: '确认彻底删除切片',
      description: '彻底删除后不可恢复，确认继续吗？',
      confirmLabel: '彻底删除',
      danger: true,
      action: { type: 'purge-slice', sliceId: selectedSlice.id },
    });
  };

  const renderRightInfo = () => {
    if (!selectedSlice) {
      return <p className={styles.emptyHint}>点击任意切片查看详细信息</p>;
    }

    return (
      <div className={styles.formStack}>
        <label className={styles.formField}>
          <span>标题</span>
          <input
            value={selectedSlice.title}
            onChange={(event) => handleUpdateSelectedSlice({ title: event.target.value })}
            className={styles.input}
          />
        </label>
        <label className={styles.formField}>
          <span>叙事时间</span>
          <input
            value={selectedSlice.narrativeTime ?? ''}
            onChange={(event) => handleUpdateSelectedSlice({ narrativeTime: event.target.value })}
            className={styles.input}
            placeholder="例如：第三纪·深冬"
          />
        </label>
        <label className={styles.formField}>
          <span>地点</span>
          <input
            value={selectedSlice.narrativeLocation ?? ''}
            onChange={(event) => handleUpdateSelectedSlice({ narrativeLocation: event.target.value })}
            className={styles.input}
            placeholder="例如：苍月神殿"
          />
        </label>
        <label className={styles.formField}>
          <span>正文</span>
          <textarea
            value={selectedSlice.content}
            onChange={(event) => handleUpdateSelectedSlice({ content: event.target.value })}
            className={styles.textarea}
            rows={6}
          />
        </label>
      </div>
    );
  };

  const renderRightStructure = () => {
    if (!selectedSlice) {
      return <p className={styles.emptyHint}>先选择切片，再执行结构操作</p>;
    }

    return (
      <div className={styles.actionStack}>
        {selectedSliceOnActiveLine && (
          <>
            <button type="button" className={styles.actionButton} onClick={handleCreateJunctionSegment}>
              新建交汇段（当前切片）
            </button>
            <button type="button" className={styles.actionButton} onClick={handleRemoveFromActiveLine}>
              从当前线移除
            </button>
            <button type="button" className={`${styles.actionButton} ${styles.actionDanger}`} onClick={handleDeleteSelectedSlice}>
              删除切片（入回收站）
            </button>
          </>
        )}
        {(selectedSlice.status === 'FLOATING' || selectedSlice.status === 'ORPHANAGE') && (
          <>
            <button type="button" className={styles.actionButton} onClick={handleMoveToOrphanage}>
              放入保留区
            </button>
            <button type="button" className={styles.actionButton} onClick={handleMoveToTrash}>
              放入回收站
            </button>
          </>
        )}
        {selectedSlice.status === 'TRASH' && (
          <>
            <button type="button" className={styles.actionButton} onClick={handleRestoreFromTrash}>
              恢复到保留区
            </button>
            <button type="button" className={`${styles.actionButton} ${styles.actionDanger}`} onClick={handlePurgeSlice}>
              彻底删除
            </button>
          </>
        )}

        {activeSegment && (
          <>
            <div className={styles.segmentTitle}>当前交汇段：{activeSegment.id}</div>
            <button type="button" className={styles.actionButton} onClick={handleJoinLineToSegment}>
              激活线接入交汇段
            </button>
            <button type="button" className={styles.actionButton} onClick={handleDetachFromSegment}>
              激活线整段脱离
            </button>
            <button type="button" className={`${styles.actionButton} ${styles.actionDanger}`} onClick={handleBreakJunction}>
              断开交汇
            </button>
          </>
        )}
      </div>
    );
  };

  const renderRightCards = () => {
    if (!selectedSlice) {
      return <p className={styles.emptyHint}>选择切片后可查看可关联设定卡</p>;
    }

    if (settingCards.length === 0) {
      return <p className={styles.emptyHint}>当前故事暂无设定卡</p>;
    }

    return (
      <div className={styles.cardList}>
        {settingCards.map((card) => (
          <div key={card.id} className={styles.cardRow}>
            <span className={styles.cardDot} style={{ backgroundColor: card.color }} />
            <span className={styles.cardName}>{card.title}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <section className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.brand}>NARRATIVE OS</div>
        <div className={styles.activeLine}>
          {activeLineId ? `激活线：${outline.draft.lines[activeLineId]?.name ?? '未知'}` : '未选择激活线'}
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.buttonGhost} onClick={handleUndo} disabled={outline.undoStack.length === 0}>撤销</button>
          <button type="button" className={styles.buttonGhost} onClick={handleRedo} disabled={outline.redoStack.length === 0}>重做</button>
          <button type="button" className={styles.buttonGhost} onClick={handleSaveSnapshot}>保存快照</button>
          <button type="button" className={`${styles.buttonGhost} ${styles.buttonDanger}`} onClick={handleDeleteActiveLine} disabled={!activeLineId}>删除激活线</button>
          <button type="button" className={styles.buttonGhost} onClick={onBack}>返回</button>
          <button type="button" className={styles.buttonGhost} onClick={handleCreateBranchLine}>+ 新建支线</button>
          <button type="button" className={styles.buttonPrimary} onClick={handleCreateMainLine}>+ 新建主线</button>
        </div>
      </header>

      <div className={styles.mainLayout}>
        <aside className={styles.leftPanel}>
          <div className={styles.panelTitle}>Stories</div>
          <div className={styles.lineList}>
            {lines.map((line) => (
              <button
                key={line.id}
                type="button"
                className={`${styles.lineItem} ${line.id === activeLineId ? styles.lineItemActive : ''}`}
                onClick={() => handleLineSelect(line.id)}
              >
                <span className={styles.lineDot} style={{ backgroundColor: line.color }} />
                <span className={styles.lineName}>{line.name}</span>
                {line.isOrphan && <span className={styles.orphanBadge}>孤儿支线 · 派生自已删除故事线 {line.originalSourceLineName ?? ''}</span>}
              </button>
            ))}
            {lines.length === 0 && <p className={styles.emptyHint}>先创建主线，再开始大纲编辑。</p>}
          </div>

          <div className={styles.panelTitle}>Floating</div>
          <div className={styles.bucketList}>
            {floatingSlices.map((slice) => (
              <button key={slice.id} type="button" className={styles.bucketItem} onClick={() => handleSliceSelect(slice)}>
                {slice.title}
              </button>
            ))}
            {floatingSlices.length === 0 && <p className={styles.emptyHint}>暂无游离切片</p>}
          </div>

          <div className={styles.panelTitle}>Orphanage</div>
          <div className={styles.bucketList}>
            {orphanageSlices.map((slice) => (
              <button key={slice.id} type="button" className={styles.bucketItem} onClick={() => handleSliceSelect(slice)}>
                {slice.title}
              </button>
            ))}
            {orphanageSlices.length === 0 && <p className={styles.emptyHint}>暂无保留区切片</p>}
          </div>

          <div className={styles.panelTitle}>Trash</div>
          <div className={styles.bucketList}>
            {trashSlices.map((slice) => (
              <button key={slice.id} type="button" className={styles.bucketItem} onClick={() => handleSliceSelect(slice)}>
                {slice.title}
              </button>
            ))}
            {trashSlices.length === 0 && <p className={styles.emptyHint}>回收站为空</p>}
          </div>

          <div className={styles.panelTitle}>Cards</div>
          <div className={styles.bucketList}>
            {settingCards.map((card) => (
              <div key={card.id} className={styles.cardRow}>
                <span className={styles.cardDot} style={{ backgroundColor: card.color }} />
                <span className={styles.cardName}>{card.title}</span>
              </div>
            ))}
            {settingCards.length === 0 && <p className={styles.emptyHint}>暂无设定卡</p>}
          </div>

          <div className={styles.panelTitle}>Junction</div>
          <div className={styles.bucketList}>
            {junctionSegments.map((segment) => (
              <button
                key={segment.id}
                type="button"
                className={`${styles.bucketItem} ${activeSegmentId === segment.id ? styles.bucketItemActive : ''}`}
                onClick={() => setSelectedSegmentId(segment.id)}
              >
                {segment.id} · {segment.sliceOrder.length} 切片 · {segment.participatingLineIds.length} 线
              </button>
            ))}
            {junctionSegments.length === 0 && <p className={styles.emptyHint}>暂无交汇段</p>}
          </div>

          <div className={styles.panelTitle}>Snapshots</div>
          <div className={styles.bucketList}>
            {outline.snapshots.map((snapshot) => (
              <button
                key={snapshot.id}
                type="button"
                className={styles.bucketItem}
                onClick={() => handleRestoreSnapshot(snapshot.id)}
              >
                {snapshot.name} · {snapshot.source === 'AUTO_BACKUP' ? '自动' : '手动'}
              </button>
            ))}
            {outline.snapshots.length === 0 && <p className={styles.emptyHint}>暂无快照</p>}
          </div>
        </aside>

        <div className={styles.canvasZone}>
          <div className={styles.canvasToolbar}>
            <span>全知 / 聚焦</span>
            <span>100%</span>
            <span>滚轮缩放 · 拖动平移</span>
          </div>
          <div className={styles.canvas}>
            {activeLineId ? (
              <div className={styles.sliceRow}>
                {activeLineRefs.map((ref) => {
                  const slice = outline.draft.slices[ref.sliceId];
                  if (!slice) {
                    return null;
                  }
                  return (
                    <button
                      key={ref.id}
                      type="button"
                      className={`${styles.sliceCard} ${selectedSliceId === slice.id ? styles.sliceCardSelected : ''}`}
                      onClick={() => handleSliceSelect(slice)}
                    >
                      <span className={styles.sliceTitle}>{slice.title}</span>
                      <span className={styles.sliceMeta}>{slice.narrativeTime ?? '未设置叙事时间'}</span>
                    </button>
                  );
                })}
                <button type="button" className={styles.sliceAdd} onClick={handleCreateSlice}>+ 新建切片</button>
              </div>
            ) : (
              <div className={styles.emptyCanvas}>请选择激活线后开始编辑切片</div>
            )}
          </div>
        </div>

        <aside className={styles.rightPanel}>
          <div className={styles.panelTitle}>Inspector</div>
          <div className={styles.tabs}>
            <button
              type="button"
              className={`${styles.tabButton} ${rightTab === 'info' ? styles.tabButtonActive : ''}`}
              onClick={() => setRightTab('info')}
            >
              信息
            </button>
            <button
              type="button"
              className={`${styles.tabButton} ${rightTab === 'structure' ? styles.tabButtonActive : ''}`}
              onClick={() => setRightTab('structure')}
            >
              结构操作
            </button>
            <button
              type="button"
              className={`${styles.tabButton} ${rightTab === 'cards' ? styles.tabButtonActive : ''}`}
              onClick={() => setRightTab('cards')}
            >
              设定卡
            </button>
          </div>
          {rightTab === 'info' && renderRightInfo()}
          {rightTab === 'structure' && renderRightStructure()}
          {rightTab === 'cards' && renderRightCards()}
        </aside>
      </div>

      <footer className={styles.bottomBar}>
        <div>草稿已同步</div>
        <div>
          故事线 {lines.length} · 切片 {Object.keys(outline.draft.slices).length} · 游离 {floatingSlices.length} · 回收站 {trashSlices.length}
        </div>
      </footer>

      <ConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title ?? ''}
        description={confirmDialog?.description ?? ''}
        details={confirmDialog?.details}
        confirmLabel={confirmDialog?.confirmLabel ?? '确认'}
        danger={confirmDialog?.danger}
        onCancel={() => setConfirmDialog(null)}
        onConfirm={handleConfirmDialog}
      />
    </section>
  );
}
