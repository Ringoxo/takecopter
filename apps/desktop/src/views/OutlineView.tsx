import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Button } from '../components/ui';
import type { SettingCard, TreeNode } from '../types';
import styles from './OutlineView.module.css';

type LineKind = 'MAIN' | 'BRANCH';
type ViewMode = 'focus' | 'omniscient';
type RightTab = 'info' | 'structure' | 'cards';
type ResizeTarget = 'left' | 'right' | 'bottom' | null;
type JunctionEditScope = 'shared' | 'current' | null;
type Selection =
  | { type: 'line'; id: string }
  | { type: 'slice'; id: string }
  | { type: 'segment'; id: string }
  | null;

interface OutlineLine {
  id: string;
  name: string;
  kind: LineKind;
  color: string;
  isOrphan: boolean;
  sourceLabel?: string;
}

interface OutlineSlice {
  id: string;
  lineId: string;
  title: string;
  narrativeTime: string;
  location: string;
  body: string;
  isJunction: boolean;
}

interface JunctionSegment {
  id: string;
  label: string;
  lineIds: string[];
  sliceIds: string[];
}

interface OutlineViewProps {
  treeData: TreeNode[];
  cards: SettingCard[];
  onTreeChange: (tree: TreeNode[]) => void;
  onNavigateSetting: () => void;
}

interface ConfirmDialogState {
  kind: 'detach' | 'break' | 'delete-line' | 'delete-slice' | null;
  title: string;
  message: string;
  details: string[];
  confirmLabel: string;
  danger?: boolean;
}

const LINE_COLORS = ['#5b7cf6', '#e05c7f', '#44c9a4', '#f5a623', '#8b5cf6'];

function toOutlineLines(treeData: TreeNode[]): OutlineLine[] {
  if (treeData.length === 0) {
    return [
      {
        id: 'line-main-1',
        name: '命运之轮',
        kind: 'MAIN',
        color: LINE_COLORS[0],
        isOrphan: false,
      },
      {
        id: 'line-main-2',
        name: '血脉传承',
        kind: 'MAIN',
        color: LINE_COLORS[1],
        isOrphan: false,
      },
      {
        id: 'line-branch-1',
        name: '沈晚儿视角',
        kind: 'BRANCH',
        color: LINE_COLORS[2],
        isOrphan: true,
        sourceLabel: '派生自已删除故事线：旧主线',
      },
    ];
  }

  return treeData.map((node, index) => ({
    id: node.id,
    name: node.title,
    kind: index < 2 ? 'MAIN' : 'BRANCH',
    color: LINE_COLORS[index % LINE_COLORS.length],
    isOrphan: index === 2,
    sourceLabel: index === 2 ? '派生自已删除故事线：旧主线' : undefined,
  }));
}

function toOutlineSlices(treeData: TreeNode[], lines: OutlineLine[]): OutlineSlice[] {
  const slices: OutlineSlice[] = [];

  lines.forEach((line, lineIndex) => {
    const root = treeData.find((item) => item.id === line.id);
    const scenes = root?.children ?? [];

    if (scenes.length > 0) {
      scenes.forEach((scene, sceneIndex) => {
        slices.push({
          id: scene.id,
          lineId: line.id,
          title: scene.title,
          narrativeTime: `T+${lineIndex + 1}.${sceneIndex + 1}`,
          location: `地点 ${sceneIndex + 1}`,
          body: `${scene.title} 的正文草稿。`,
          isJunction: lineIndex < 2 && sceneIndex >= 1 && sceneIndex <= 2,
        });
      });
      return;
    }

    for (let i = 0; i < 4; i += 1) {
      slices.push({
        id: `${line.id}-slice-${i + 1}`,
        lineId: line.id,
        title: `切片 ${i + 1}`,
        narrativeTime: `T+${lineIndex + 1}.${i + 1}`,
        location: `地点 ${i + 1}`,
        body: `这是 ${line.name} 的第 ${i + 1} 个切片。`,
        isJunction: lineIndex < 2 && i >= 1 && i <= 2,
      });
    }
  });

  return slices;
}

function updateTreeTitles(treeData: TreeNode[], lines: OutlineLine[], slices: OutlineSlice[]): TreeNode[] {
  return treeData.map((lineNode) => {
    const nextLine = lines.find((line) => line.id === lineNode.id);
    const nextChildren = lineNode.children.map((child) => {
      const nextSlice = slices.find((slice) => slice.id === child.id);
      if (!nextSlice) {
        return child;
      }
      return {
        ...child,
        title: nextSlice.title,
      };
    });

    return {
      ...lineNode,
      title: nextLine?.name ?? lineNode.title,
      children: nextChildren,
    };
  });
}

export function OutlineView({ treeData, cards, onTreeChange, onNavigateSetting }: OutlineViewProps) {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const initialLines = useMemo(() => toOutlineLines(treeData), [treeData]);
  const [lines, setLines] = useState<OutlineLine[]>(initialLines);
  const [slices, setSlices] = useState<OutlineSlice[]>(() => toOutlineSlices(treeData, initialLines));
  const [activeLineId, setActiveLineId] = useState<string>(initialLines[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<ViewMode>('focus');
  const [zoom, setZoom] = useState(76);
  const [leftWidth, setLeftWidth] = useState(220);
  const [rightWidth, setRightWidth] = useState(300);
  const [editHeight, setEditHeight] = useState(220);
  const [selection, setSelection] = useState<Selection>(null);
  const [rightTab, setRightTab] = useState<RightTab>('info');
  const [toast, setToast] = useState('');
  const [resizeTarget, setResizeTarget] = useState<ResizeTarget>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    kind: null,
    title: '',
    message: '',
    details: [],
    confirmLabel: '确认',
  });
  const [junctionEditScope, setJunctionEditScope] = useState<JunctionEditScope>(null);
  const [isScopeDialogOpen, setIsScopeDialogOpen] = useState(false);

  const segments = useMemo<JunctionSegment[]>(() => {
    const activeLines = lines.slice(0, 2).map((item) => item.id);
    const shared = slices.filter((item) => item.isJunction).slice(0, 3).map((item) => item.id);
    if (activeLines.length < 2 || shared.length === 0) {
      return [];
    }
    return [{ id: 'seg-01', label: 'SEG-01', lineIds: activeLines, sliceIds: shared }];
  }, [lines, slices]);

  const activeLine = lines.find((line) => line.id === activeLineId) ?? lines[0] ?? null;
  const selectedSlice = selection?.type === 'slice' ? slices.find((item) => item.id === selection.id) ?? null : null;
  const selectedLine = selection?.type === 'line' ? lines.find((item) => item.id === selection.id) ?? null : null;
  const selectedSegment = selection?.type === 'segment' ? segments.find((item) => item.id === selection.id) ?? null : null;

  const floatingItems = slices.slice(0, 3);
  const orphanageItems = slices.slice(3, 5);
  const trashItems = slices.slice(5, 7);

  const activeLineSlices = activeLine ? slices.filter((item) => item.lineId === activeLine.id) : [];
  const editMode = selectedSegment ? 'junction' : 'normal';

  useEffect(() => {
    if (!resizeTarget) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const rect = pageRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }

      if (resizeTarget === 'left') {
        const next = Math.min(360, Math.max(180, event.clientX - rect.left));
        setLeftWidth(next);
        return;
      }

      if (resizeTarget === 'right') {
        const next = Math.min(420, Math.max(260, rect.right - event.clientX));
        setRightWidth(next);
        return;
      }

      const next = Math.min(380, Math.max(180, rect.bottom - 22 - event.clientY));
      setEditHeight(next);
    };

    const handlePointerUp = () => {
      setResizeTarget(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [resizeTarget]);

  const commitTreeTitles = (nextLines: OutlineLine[], nextSlices: OutlineSlice[]) => {
    if (treeData.length === 0) {
      return;
    }
    onTreeChange(updateTreeTitles(treeData, nextLines, nextSlices));
  };

  const handleLineNameChange = (lineId: string, name: string) => {
    const next = lines.map((line) => (line.id === lineId ? { ...line, name } : line));
    setLines(next);
    commitTreeTitles(next, slices);
  };

  const handleSlicePatch = (sliceId: string, patch: Partial<OutlineSlice>) => {
    const next = slices.map((slice) => (slice.id === sliceId ? { ...slice, ...patch } : slice));
    setSlices(next);
    commitTreeTitles(lines, next);
  };

  const openConfirm = (kind: NonNullable<ConfirmDialogState['kind']>) => {
    if (kind === 'detach') {
      const lineName = activeLine?.name ?? '当前激活线';
      const segmentSlices = selectedSegment?.sliceIds.length ?? 0;
      const participantCount = selectedSegment?.lineIds.length ?? 0;
      setConfirmDialog({
        kind,
        title: `整段脱离（Detach）· ${lineName}`,
        message: `当前激活线将从 ${selectedSegment?.label ?? '交汇段'} 脱离并生成独立副本序列。`,
        details: [
          `将生成 ${segmentSlices} 个独立副本切片`,
          participantCount === 2 ? '当前交汇段仅 2 条参与线，操作将升级为 Break Junction' : '其余参与线保持交汇不变',
        ],
        confirmLabel: participantCount === 2 ? '确认脱离（含升级）' : '确认脱离',
      });
      return;
    }

    if (kind === 'break') {
      const participantCount = selectedSegment?.lineIds.length ?? 0;
      const sliceCount = selectedSegment?.sliceIds.length ?? 0;
      setConfirmDialog({
        kind,
        title: `断开交汇（Break Junction）· ${selectedSegment?.label ?? ''}`,
        message: '解散交汇段，所有参与线不再共享此段，各自独立演化。',
        details: [
          `${participantCount} 条故事线受影响`,
          `各线将各自生成 ${sliceCount} 个副本切片`,
          '可通过当前会话撤销或版本快照恢复',
        ],
        confirmLabel: '确认断开交汇',
        danger: true,
      });
      return;
    }

    if (kind === 'delete-line') {
      const lineName = selectedLine?.name ?? '当前故事线';
      const affectedSlices = slices.filter((item) => item.lineId === selectedLine?.id).length;
      setConfirmDialog({
        kind,
        title: `删除故事线 · ${lineName}`,
        message: '此操作不可直接撤销（可依赖会话撤销或版本恢复）。',
        details: [
          `将移除 ${affectedSlices} 个切片关联`,
          '删除后故事线不进入回收站',
          '交汇段将自动处理该线退出参与关系',
        ],
        confirmLabel: '确认删除',
        danger: true,
      });
      return;
    }

    setConfirmDialog({
      kind,
      title: `删除切片 · ${selectedSlice?.title ?? ''}`,
      message: selectedSlice?.isJunction
        ? '该切片属于交汇段，删除将影响所有参与线。'
        : '删除后切片进入回收站。',
      details: [
        selectedSlice?.isJunction ? '删除会同步作用于交汇段所有参与线' : '仅影响当前故事线',
        '可通过撤销或版本恢复找回',
      ],
      confirmLabel: '确认删除切片',
      danger: true,
    });
  };

  const closeConfirm = () => {
    setConfirmDialog({ kind: null, title: '', message: '', details: [], confirmLabel: '确认' });
  };

  const executeConfirm = () => {
    if (confirmDialog.kind === 'delete-line' && selectedLine) {
      const nextLines = lines.filter((line) => line.id !== selectedLine.id);
      const nextSlices = slices.filter((slice) => slice.lineId !== selectedLine.id);
      setLines(nextLines);
      setSlices(nextSlices);
      setSelection(null);
      setToast(`已删除故事线：${selectedLine.name}`);
      closeConfirm();
      return;
    }

    if (confirmDialog.kind === 'delete-slice' && selectedSlice) {
      const nextSlices = slices.filter((slice) => slice.id !== selectedSlice.id);
      setSlices(nextSlices);
      setSelection(null);
      setToast(`已删除切片：${selectedSlice.title}`);
      closeConfirm();
      return;
    }

    if (confirmDialog.kind === 'detach') {
      setToast('已执行整段脱离（演示态），副本序列已生成。');
      closeConfirm();
      return;
    }

    if (confirmDialog.kind === 'break') {
      setSlices((prev) => prev.map((slice) => ({ ...slice, isJunction: false })));
      setSelection(null);
      setToast('已断开交汇，所有切片副本独立。');
      closeConfirm();
    }
  };

  return (
    <div ref={pageRef} className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.brand}>NARRATIVE OS</div>
        <div className={styles.activeLineSwitch}>
          <span className={styles.dot} style={{ background: activeLine?.color ?? '#5b7cf6' }} />
          <select
            value={activeLineId}
            onChange={(event) => setActiveLineId(event.target.value)}
            className={styles.lineSelect}
            aria-label="切换激活线"
          >
            {lines.map((line) => (
              <option key={line.id} value={line.id}>
                {line.name} · {line.kind}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.topActions}>
          <button type="button" className={styles.iconBtn} aria-label="撤销">↩</button>
          <button type="button" className={styles.iconBtn} aria-label="重做">↪</button>
          <button type="button" className={`${styles.tabBtn} ${styles.activeTabBtn}`}>大纲</button>
          <button type="button" className={styles.tabBtn} onClick={onNavigateSetting}>设定卡</button>
          <button
            type="button"
            className={styles.tabBtn}
            onClick={() => setToast('版本页将在下一阶段实现')}
          >
            版本
          </button>
        </div>
        <div className={styles.topRight}>
          <Button size="sm" variant="secondary">+ 新建主线</Button>
          <Button size="sm" variant="primary">保存版本</Button>
        </div>
      </header>

      <div className={styles.mainArea} style={{ '--left-width': `${leftWidth}px`, '--right-width': `${rightWidth}px` } as CSSProperties}>
        <aside className={styles.leftPanel}>
          <section className={styles.panelBlock}>
            <h3>游离区 {floatingItems.length}</h3>
            {floatingItems.map((item) => (
              <button key={item.id} type="button" className={styles.listItem} onClick={() => setSelection({ type: 'slice', id: item.id })}>
                ◌ {item.title}
              </button>
            ))}
          </section>
          <section className={styles.panelBlock}>
            <h3>保留区 {orphanageItems.length}</h3>
            {orphanageItems.map((item) => (
              <button key={item.id} type="button" className={styles.listItem} onClick={() => setSelection({ type: 'slice', id: item.id })}>
                ◎ {item.title}
              </button>
            ))}
          </section>
          <section className={styles.panelBlock}>
            <h3>回收站 {trashItems.length}</h3>
            {trashItems.map((item) => (
              <button key={item.id} type="button" className={styles.listItem} onClick={() => setSelection({ type: 'slice', id: item.id })}>
                🗑 {item.title}
              </button>
            ))}
          </section>
          <section className={styles.panelBlock}>
            <h3>设定卡 {cards.length}</h3>
            {cards.slice(0, 6).map((card) => (
              <div key={card.id} className={styles.cardItem}>
                <span className={styles.cardDot} style={{ background: card.color }} />
                <span>{card.title}</span>
              </div>
            ))}
          </section>
        </aside>

        <button
          type="button"
          className={styles.resizeVertical}
          aria-label="调整左栏宽度"
          onPointerDown={() => setResizeTarget('left')}
        />

        <section className={styles.centerZone}>
          <div className={styles.canvasToolbar}>
            <div className={styles.canvasButtons}>
              <button type="button" onClick={() => setViewMode('omniscient')} className={viewMode === 'omniscient' ? styles.activeTool : ''}>全知</button>
              <button type="button" onClick={() => setViewMode('focus')} className={viewMode === 'focus' ? styles.activeTool : ''}>聚焦</button>
              <button type="button" onClick={() => setZoom(76)}>适应窗口</button>
              <button type="button" onClick={() => setZoom((value) => Math.max(25, value - 10))}>-</button>
              <span>{zoom}%</span>
              <button type="button" onClick={() => setZoom((value) => Math.min(400, value + 10))}>+</button>
            </div>
            <p>滚轮缩放 - 拖动平移</p>
          </div>

          <div className={styles.canvasViewport}>
            <div className={styles.canvas} style={{ transform: `scale(${zoom / 100})` }}>
              {lines.map((line) => {
                const lineSlices = slices.filter((item) => item.lineId === line.id);
                return (
                  <div key={line.id} className={styles.lineRow}>
                    <button type="button" className={styles.lineBadge} onClick={() => setSelection({ type: 'line', id: line.id })}>
                      <span className={styles.dot} style={{ background: line.color }} />
                      <span>{line.name}</span>
                      <small>{line.kind}</small>
                      {line.isOrphan ? <em>⚠ 孤儿</em> : null}
                    </button>
                    <div className={styles.sliceTrack}>
                      {lineSlices.map((slice) => (
                        <button
                          key={slice.id}
                          type="button"
                          className={`${styles.sliceNode} ${selection?.type === 'slice' && selection.id === slice.id ? styles.sliceSelected : ''}`}
                          onClick={() => {
                            setSelection({ type: 'slice', id: slice.id });
                            if (slice.isJunction) {
                              setJunctionEditScope(null);
                            }
                          }}
                        >
                          {slice.isJunction ? <span className={styles.junctionBadge}>⇌</span> : null}
                          <strong>{viewMode === 'omniscient' ? '●' : slice.title}</strong>
                          {viewMode === 'focus' ? <span>{slice.narrativeTime}</span> : null}
                          {viewMode === 'focus' ? <span>{slice.location}</span> : null}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

              {segments.map((segment) => (
                <button key={segment.id} type="button" className={styles.segmentOverlay} onClick={() => setSelection({ type: 'segment', id: segment.id })}>
                  JUNCTION · {segment.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <button
          type="button"
          className={styles.resizeVertical}
          aria-label="调整右栏宽度"
          onPointerDown={() => setResizeTarget('right')}
        />

        <aside className={`${styles.rightPanel} ${selection ? styles.rightOpen : ''}`}>
          <div className={styles.rightHeader}>
            <h3>
              {selectedLine ? `${selectedLine.name} · ${selectedLine.kind}` : null}
              {selectedSlice ? `切片 · ${selectedSlice.title}` : null}
              {selectedSegment ? `⇌ 交汇段 · ${selectedSegment.label}` : null}
              {!selection ? '未选择对象' : null}
            </h3>
            <button type="button" onClick={() => setSelection(null)}>×</button>
          </div>
          <div className={styles.rightTabs}>
            <button type="button" onClick={() => setRightTab('info')} className={rightTab === 'info' ? styles.activeTabBtn : ''}>信息</button>
            <button type="button" onClick={() => setRightTab('structure')} className={rightTab === 'structure' ? styles.activeTabBtn : ''}>结构操作</button>
            <button type="button" onClick={() => setRightTab('cards')} className={rightTab === 'cards' ? styles.activeTabBtn : ''}>设定卡</button>
          </div>

          {rightTab === 'info' && selectedLine ? (
            <div className={styles.formBlock}>
              <label>
                名称
                <input value={selectedLine.name} onChange={(event) => handleLineNameChange(selectedLine.id, event.target.value)} />
              </label>
              <p>类型：{selectedLine.kind}</p>
              {selectedLine.sourceLabel ? <p>{selectedLine.sourceLabel}</p> : null}
            </div>
          ) : null}

          {rightTab === 'info' && selectedSlice ? (
            <div className={styles.formBlock}>
              {selectedSlice.isJunction ? (
                <div className={styles.scopeBar}>
                  <span>编辑作用域：</span>
                  <button type="button" onClick={() => setIsScopeDialogOpen(true)}>
                    {junctionEditScope === 'shared' ? '共享修改（影响所有参与线）' : junctionEditScope === 'current' ? '仅当前线（需先 Detach）' : '选择作用域'}
                  </button>
                </div>
              ) : null}
              <label>
                标题
                <input
                  disabled={selectedSlice.isJunction && junctionEditScope === null}
                  value={selectedSlice.title}
                  onChange={(event) => handleSlicePatch(selectedSlice.id, { title: event.target.value })}
                />
              </label>
              <label>
                叙事时间
                <input
                  disabled={selectedSlice.isJunction && junctionEditScope === null}
                  value={selectedSlice.narrativeTime}
                  onChange={(event) => handleSlicePatch(selectedSlice.id, { narrativeTime: event.target.value })}
                />
              </label>
              <label>
                地点
                <input
                  disabled={selectedSlice.isJunction && junctionEditScope === null}
                  value={selectedSlice.location}
                  onChange={(event) => handleSlicePatch(selectedSlice.id, { location: event.target.value })}
                />
              </label>
              <label>
                正文
                <textarea
                  rows={5}
                  disabled={selectedSlice.isJunction && junctionEditScope === null}
                  value={selectedSlice.body}
                  onChange={(event) => handleSlicePatch(selectedSlice.id, { body: event.target.value })}
                />
              </label>
            </div>
          ) : null}

          {rightTab === 'info' && selectedSegment ? (
            <div className={styles.formBlock}>
              <p>参与故事线：{selectedSegment.lineIds.length}</p>
              <p>切片数：{selectedSegment.sliceIds.length}</p>
              <Button size="sm" variant="secondary">+ 添加参与线</Button>
            </div>
          ) : null}

          {rightTab === 'structure' ? (
            <div className={styles.actionGroup}>
              {selectedSlice ? <Button size="sm" variant="secondary">从当前线移除</Button> : null}
              {selectedSlice ? <Button size="sm" variant="danger" onClick={() => openConfirm('delete-slice')}>删除切片</Button> : null}
              {selectedSegment ? <Button size="sm" variant="secondary" onClick={() => openConfirm('detach')}>整段脱离（Detach）</Button> : null}
              {selectedSegment ? <Button size="sm" variant="danger" onClick={() => openConfirm('break')}>断开交汇（Break）</Button> : null}
              {selectedLine ? <Button size="sm" variant="danger" onClick={() => openConfirm('delete-line')}>删除故事线</Button> : null}
            </div>
          ) : null}

          {rightTab === 'cards' ? (
            <div className={styles.actionGroup}>
              {cards.slice(0, 8).map((card) => (
                <button key={card.id} type="button" className={styles.cardLink}>
                  <span className={styles.cardDot} style={{ background: card.color }} />
                  <span>{card.title}</span>
                </button>
              ))}
              <Button size="sm" variant="ghost">+ 添加</Button>
            </div>
          ) : null}
        </aside>
      </div>

      <button
        type="button"
        className={styles.resizeHorizontal}
        aria-label="调整下方编辑区高度"
        onPointerDown={() => setResizeTarget('bottom')}
      />

      <section className={styles.editZone} style={{ height: `${editHeight}px` }}>
        <header className={styles.editHeader}>
          <div>
            <strong>{activeLine?.name ?? '未选择故事线'}</strong>
            <span>{editMode === 'junction' ? ' [段内编辑]' : ' [编辑中]'}</span>
          </div>
          <small>{activeLineSlices.length} 切片</small>
        </header>
        <div className={styles.editTools}>
          <Button size="sm" variant="secondary">+ 新建切片</Button>
          <Button size="sm" variant="secondary">⇌ 新建交汇段</Button>
          <Button size="sm" variant="secondary">→⊕ 接入交汇段</Button>
        </div>
        <div className={styles.timeline}>
          {activeLineSlices.map((slice) => (
            <button
              key={slice.id}
              type="button"
              className={`${styles.timelineCard} ${slice.isJunction ? styles.timelineJunction : ''}`}
              onClick={() => setSelection({ type: 'slice', id: slice.id })}
            >
              {slice.isJunction ? <span>⇌</span> : null}
              <strong>{slice.title}</strong>
              <small>{slice.narrativeTime}</small>
            </button>
          ))}
          <button type="button" className={styles.addCard}>＋</button>
        </div>
      </section>

      <footer className={styles.pageStatus}>
        <span>草稿已同步</span>
        <span>{lines.length} 条故事线</span>
        <span>{slices.length} 切片</span>
        <span>{segments.length} 交汇段</span>
      </footer>

      {toast ? (
        <div className={styles.toast}>
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')}>关闭</button>
        </div>
      ) : null}

      {confirmDialog.kind ? (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-label={confirmDialog.title}>
          <div className={styles.modalCard}>
            <h3>{confirmDialog.title}</h3>
            <p>{confirmDialog.message}</p>
            <ul>
              {confirmDialog.details.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className={styles.modalActions}>
              <Button size="sm" variant="ghost" onClick={closeConfirm}>取消</Button>
              <Button size="sm" variant={confirmDialog.danger ? 'danger' : 'primary'} onClick={executeConfirm}>
                {confirmDialog.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {isScopeDialogOpen && selectedSlice?.isJunction ? (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-label="编辑交汇切片作用域确认">
          <div className={styles.modalCard}>
            <h3>编辑交汇切片作用域确认</h3>
            <p>此切片被多条故事线共享，请先选择修改作用域。</p>
            <div className={styles.scopeActions}>
              <button
                type="button"
                className={styles.scopeOption}
                onClick={() => {
                  setJunctionEditScope('shared');
                  setIsScopeDialogOpen(false);
                }}
              >
                共享修改（影响所有参与线）
              </button>
              <button
                type="button"
                className={styles.scopeOption}
                onClick={() => {
                  setJunctionEditScope('current');
                  setIsScopeDialogOpen(false);
                  setToast('已切换到仅当前线模式，请先执行 Detach 后再编辑。');
                }}
              >
                仅当前线（需先 Detach）
              </button>
            </div>
            <div className={styles.modalActions}>
              <Button size="sm" variant="ghost" onClick={() => setIsScopeDialogOpen(false)}>取消</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
