import type { ReactNode } from 'react';
import type { ID, OutlineDraft, OutlineViewState } from '../../types/outline';
import styles from './OutlineView.module.css';

export interface OutlineViewProps {
  storyId: ID;
  draft: OutlineDraft;
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
  onDraftChange: (draft: OutlineDraft) => void;
  children?: ReactNode;
}

export function OutlineView({
  storyId,
  draft,
  viewState,
  onViewStateChange,
  onDraftChange,
}: OutlineViewProps) {
  return (
    <div className={styles.container}>
      <TopBar
        storyId={storyId}
        draft={draft}
        viewState={viewState}
        onViewStateChange={onViewStateChange}
      />
      <div className={styles.main}>
        <LeftPanel
          draft={draft}
          viewState={viewState}
          onViewStateChange={onViewStateChange}
        />
        <div className={styles.center}>
          <CanvasToolbar
            viewState={viewState}
            onViewStateChange={onViewStateChange}
          />
          <Canvas
            draft={draft}
            viewState={viewState}
            onViewStateChange={onViewStateChange}
            onDraftChange={onDraftChange}
          />
        </div>
        <RightPanel
          draft={draft}
          viewState={viewState}
          onViewStateChange={onViewStateChange}
          onDraftChange={onDraftChange}
        />
      </div>
      <div className={styles.divider} />
      <EditZone
        draft={draft}
        viewState={viewState}
        onViewStateChange={onViewStateChange}
        onDraftChange={onDraftChange}
      />
    </div>
  );
}

interface TopBarProps {
  storyId: ID;
  draft: OutlineDraft;
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
}

function TopBar({ draft, viewState }: TopBarProps) {
  const activeLine = viewState.activeContext.activeLineId
    ? draft.lines[viewState.activeContext.activeLineId]
    : null;

  return (
    <header className={styles.topBar}>
      <div className={styles.topBarLeft}>
        <span className={styles.brand}>NARRATIVE OS</span>
        <div className={styles.activeLineSelector}>
          <span
            className={styles.activeLineDot}
            style={{ backgroundColor: activeLine?.color ?? 'var(--slate-400)' }}
          />
          <span className={styles.activeLineName}>
            {activeLine?.name ?? '未选择激活线'}
          </span>
          {activeLine && (
            <span className={styles.activeLineType}>
              {activeLine.type === 'MAIN' ? '主线' : '支'}
            </span>
          )}
        </div>
        <span className={styles.separator}>|</span>
        <div className={styles.undoRedo}>
          <button type="button" className={styles.iconBtn} disabled title="撤销 (⌘Z)">
            ↩
          </button>
          <button type="button" className={styles.iconBtn} disabled title="重做 (⌘⇧Z)">
            ↪
          </button>
        </div>
      </div>
      <div className={styles.topBarCenter}>
        <span className={styles.projectName}>故事大纲</span>
      </div>
      <div className={styles.topBarRight}>
        <button type="button" className={styles.textBtn}>
          + 新建主线
        </button>
        <button type="button" className={styles.textBtn}>
          📷 保存版本
        </button>
        <button type="button" className={styles.iconBtn}>
          ⋯
        </button>
      </div>
    </header>
  );
}

interface LeftPanelProps {
  draft: OutlineDraft;
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
}

function LeftPanel({ draft }: LeftPanelProps) {
  return (
    <aside className={styles.leftPanel}>
      <section className={styles.leftSection}>
        <h3 className={styles.sectionTitle}>游离区</h3>
        <ul className={styles.itemList}>
          {draft.floatingSliceIds.map((id) => {
            const slice = draft.slices[id];
            if (!slice) return null;
            return (
              <li key={id} className={styles.item}>
                <span className={styles.itemIcon}>◌</span>
                <span className={styles.itemText}>{slice.title}</span>
              </li>
            );
          })}
          {draft.floatingSliceIds.length === 0 && (
            <li className={styles.emptyItem}>暂无游离切片</li>
          )}
        </ul>
      </section>

      <section className={styles.leftSection}>
        <h3 className={styles.sectionTitle}>保留区</h3>
        <ul className={styles.itemList}>
          {draft.orphanageSliceIds.map((id) => {
            const slice = draft.slices[id];
            if (!slice) return null;
            return (
              <li key={id} className={styles.item}>
                <span className={styles.itemIcon}>◎</span>
                <span className={styles.itemText}>{slice.title}</span>
              </li>
            );
          })}
          {draft.orphanageSliceIds.length === 0 && (
            <li className={styles.emptyItem}>暂无保留切片</li>
          )}
        </ul>
      </section>

      <section className={styles.leftSection}>
        <h3 className={styles.sectionTitle}>
          回收站
          <span className={styles.badge}>{draft.trashSliceIds.length}</span>
        </h3>
        <p className={styles.hint}>30天后自动清除</p>
      </section>

      <section className={styles.leftSection}>
        <h3 className={styles.sectionTitle}>设定卡</h3>
        <ul className={styles.itemList}>
          {Object.values(draft.cards).map((card) => (
            <li key={card.id} className={styles.item}>
              <span
                className={styles.cardDot}
                style={{ backgroundColor: getCardColor(card.type) }}
              />
              <span className={styles.itemText}>{card.title}</span>
            </li>
          ))}
          {Object.keys(draft.cards).length === 0 && (
            <li className={styles.emptyItem}>暂无设定卡</li>
          )}
        </ul>
        <button type="button" className={styles.addBtn}>+ 新建设定卡</button>
      </section>
    </aside>
  );
}

function getCardColor(type: string): string {
  const colors: Record<string, string> = {
    CHARACTER: 'var(--coral-400)',
    LOCATION: 'var(--teal-400)',
    ORGANIZATION: 'var(--violet-400)',
    RULE: 'var(--amber-400)',
    ITEM: 'var(--rose-400)',
    CUSTOM: 'var(--slate-400)',
  };
  return colors[type] ?? 'var(--slate-400)';
}

interface CanvasToolbarProps {
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
}

function CanvasToolbar({ viewState, onViewStateChange }: CanvasToolbarProps) {
  const toggleViewMode = () => {
    const newMode: CanvasViewMode = viewState.canvasViewMode === 'overview' ? 'focus' : 'overview';
    onViewStateChange({ canvasViewMode: newMode });
  };

  const handleZoom = (delta: number) => {
    const newZoom = Math.max(0.25, Math.min(4, viewState.canvasZoom + delta));
    onViewStateChange({ canvasZoom: newZoom });
  };

  const fitToWindow = () => {
    onViewStateChange({ canvasZoom: 1 });
  };

  return (
    <div className={styles.canvasToolbar}>
      <div className={styles.toolbarLeft}>
        <button
          type="button"
          className={`${styles.modeBtn} ${viewState.canvasViewMode === 'overview' ? styles.active : ''}`}
          onClick={toggleViewMode}
        >
          全知
        </button>
        <button
          type="button"
          className={`${styles.modeBtn} ${viewState.canvasViewMode === 'focus' ? styles.active : ''}`}
          onClick={toggleViewMode}
        >
          聚焦
        </button>
      </div>
      <div className={styles.toolbarRight}>
        <button type="button" className={styles.zoomBtn} onClick={fitToWindow}>
          适应窗口
        </button>
        <button type="button" className={styles.zoomBtn} onClick={() => handleZoom(-0.1)}>
          -
        </button>
        <span className={styles.zoomValue}>{Math.round(viewState.canvasZoom * 100)}%</span>
        <button type="button" className={styles.zoomBtn} onClick={() => handleZoom(0.1)}>
          +
        </button>
      </div>
      <span className={styles.hint}>滚轮缩放 · 拖动平移</span>
    </div>
  );
}

interface CanvasProps {
  draft: OutlineDraft;
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
  onDraftChange: (draft: OutlineDraft) => void;
}

function Canvas({ draft }: CanvasProps) {
  const lines = Object.values(draft.lines).sort((a, b) => {
    if (a.type === 'MAIN' && b.type !== 'MAIN') return -1;
    if (a.type !== 'MAIN' && b.type === 'MAIN') return 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  return (
    <div className={styles.canvas}>
      <div className={styles.canvasContent}>
        {lines.length === 0 && (
          <div className={styles.emptyCanvas}>
            <p>暂无故事线</p>
            <button type="button" className={styles.createBtn}>创建第一条主线</button>
          </div>
        )}
        {lines.map((line) => (
          <div key={line.id} className={styles.lineRow}>
            <div
              className={styles.lineLabel}
              style={{ borderLeftColor: line.color }}
            >
              <span className={styles.lineName}>{line.name}</span>
              <span className={styles.lineType}>
                {line.type === 'MAIN' ? '主线' : '支线'}
              </span>
              {line.isOrphan && (
                <span className={styles.orphanTag}>⚠ 孤儿</span>
              )}
            </div>
            <div className={styles.lineContent}>
              <LineSlices draft={draft} lineId={line.id} />
            </div>
          </div>
        ))}
      </div>
      <button type="button" className={styles.fab} title="新建切片">
        +
      </button>
    </div>
  );
}

interface LineSlicesProps {
  draft: OutlineDraft;
  lineId: ID;
}

function LineSlices({ draft, lineId }: LineSlicesProps) {
  const refs = Object.values(draft.lineSliceRefs)
    .filter((ref) => ref.lineId === lineId)
    .sort((a, b) => a.position - b.position);

  if (refs.length === 0) {
    return <div className={styles.emptyLine}>点击 + 添加切片</div>;
  }

  return (
    <div className={styles.slicesRow}>
      {refs.map((ref) => {
        const slice = draft.slices[ref.sliceId];
        if (!slice) return null;
        const isJunction = Boolean(ref.junctionSegmentId);

        return (
          <div
            key={ref.id}
            className={`${styles.sliceCard} ${isJunction ? styles.junctionSlice : ''}`}
          >
            {isJunction && <span className={styles.junctionBadge}>⇌</span>}
            <span className={styles.sliceTitle}>{slice.title}</span>
            {slice.narrativeTime && (
              <span className={styles.sliceMeta}>{slice.narrativeTime}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface RightPanelProps {
  draft: OutlineDraft;
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
  onDraftChange: (draft: OutlineDraft) => void;
}

function RightPanel({ draft, viewState, onViewStateChange }: RightPanelProps) {
  if (!viewState.rightPanelOpen || !viewState.activeContext.focusType) {
    return null;
  }

  const { focusType, focusTargetId, activeLineId } = viewState.activeContext;

  const renderContent = () => {
    if (focusType === 'LINE' && activeLineId) {
      const line = draft.lines[activeLineId];
      if (!line) return <p>故事线不存在</p>;
      return (
        <>
          <div className={styles.panelHeader}>
            <span
              className={styles.panelDot}
              style={{ backgroundColor: line.color }}
            />
            <span className={styles.panelTitle}>{line.name}</span>
            <span className={styles.panelType}>
              {line.type === 'MAIN' ? '主线' : '支线'}
            </span>
          </div>
          <div className={styles.panelTabs}>
            <button type="button" className={`${styles.tab} ${styles.activeTab}`}>信息</button>
            <button type="button" className={styles.tab}>结构操作</button>
            <button type="button" className={styles.tab}>设定卡</button>
          </div>
          <div className={styles.panelContent}>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>名称</span>
              <input type="text" value={line.name} readOnly />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>类型</span>
              <span>{line.type === 'MAIN' ? '主线' : '支线'}</span>
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>切片数</span>
              <span>{Object.values(draft.lineSliceRefs).filter(r => r.lineId === line.id).length}</span>
            </div>
          </div>
        </>
      );
    }

    if (focusType === 'SLICE' && focusTargetId) {
      const slice = draft.slices[focusTargetId];
      if (!slice) return <p>切片不存在</p>;
      const line = activeLineId ? draft.lines[activeLineId] : null;

      return (
        <>
          <div className={styles.panelHeader}>
            {line && (
              <span
                className={styles.panelDot}
                style={{ backgroundColor: line.color }}
              />
            )}
            <span className={styles.panelTitle}>切片 · {slice.title}</span>
          </div>
          <div className={styles.panelTabs}>
            <button type="button" className={`${styles.tab} ${styles.activeTab}`}>信息</button>
            <button type="button" className={styles.tab}>结构操作</button>
            <button type="button" className={styles.tab}>设定卡</button>
          </div>
          <div className={styles.panelContent}>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>标题</span>
              <input type="text" value={slice.title} readOnly />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>叙事时间</span>
              <input type="text" value={slice.narrativeTime ?? ''} readOnly />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>地点</span>
              <input type="text" value={slice.narrativeLocation ?? ''} readOnly />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>正文摘要</span>
              <p className={styles.contentPreview}>
                {slice.content.slice(0, 100) || '（无内容）'}
                {slice.content.length > 100 && '...'}
              </p>
            </div>
          </div>
        </>
      );
    }

    if (focusType === 'SEGMENT' && focusTargetId) {
      const segment = draft.junctionSegments[focusTargetId];
      if (!segment) return <p>交汇段不存在</p>;

      const participatingLines = segment.participatingLineIds
        .map(id => draft.lines[id])
        .filter(Boolean);
      const slices = segment.sliceOrder
        .map(id => draft.slices[id])
        .filter(Boolean);

      return (
        <>
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>⇌ 交汇段 · SEG-{focusTargetId.slice(0, 6)}</span>
            <span className={styles.panelType}>{participatingLines.length} 条线</span>
          </div>
          <div className={styles.panelTabs}>
            <button type="button" className={`${styles.tab} ${styles.activeTab}`}>信息</button>
            <button type="button" className={styles.tab}>结构操作</button>
            <button type="button" className={styles.tab}>设定卡</button>
          </div>
          <div className={styles.panelContent}>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>参与故事线</span>
              <ul className={styles.lineList}>
                {participatingLines.map(l => (
                  <li key={l.id}>
                    <span className={styles.panelDot} style={{ backgroundColor: l.color }} />
                    {l.name}
                    <span className={styles.lineType}>{l.type === 'MAIN' ? '主线' : '支线'}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>切片数</span>
              <span>{slices.length}</span>
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>切片列表</span>
              <p>{slices.map(s => s.title).join(' → ')}</p>
            </div>
          </div>
        </>
      );
    }

    return <p>请选择一个对象</p>;
  };

  return (
    <aside className={styles.rightPanel}>
      <button
        type="button"
        className={styles.closeBtn}
        onClick={() => onViewStateChange({ rightPanelOpen: false })}
      >
        ×
      </button>
      {renderContent()}
    </aside>
  );
}

interface EditZoneProps {
  draft: OutlineDraft;
  viewState: OutlineViewState;
  onViewStateChange: (updates: Partial<OutlineViewState>) => void;
  onDraftChange: (draft: OutlineDraft) => void;
}

function EditZone({ draft, viewState, onViewStateChange }: EditZoneProps) {
  if (!viewState.editZoneOpen) {
    return null;
  }

  const { activeLineId } = viewState.activeContext;
  const activeLine = activeLineId ? draft.lines[activeLineId] : null;

  if (!activeLine) {
    return (
      <div className={styles.editZone}>
        <div className={styles.editPlaceholder}>请先选择一条故事线</div>
      </div>
    );
  }

  const isJunctionMode = viewState.editZoneMode === 'junction';

  const refs = Object.values(draft.lineSliceRefs)
    .filter((ref) => ref.lineId === activeLineId)
    .sort((a, b) => a.position - b.position);

  return (
    <div
      className={styles.editZone}
      style={{ height: viewState.editZoneHeight }}
    >
      <div className={styles.editHeader} style={{ backgroundColor: `${activeLine.color}15` }}>
        <div className={styles.editTitle}>
          <span
            className={styles.editDot}
            style={{ backgroundColor: activeLine.color }}
          />
          <span>{activeLine.name}</span>
          {isJunctionMode ? (
            <span className={styles.editMode}>[段内编辑]</span>
          ) : (
            <span className={styles.editMode}>[编辑中]</span>
          )}
        </div>
        <div className={styles.editInfo}>
          <span>{refs.length} 切片</span>
          {isJunctionMode && (
            <button
              type="button"
              className={styles.exitBtn}
              onClick={() => onViewStateChange({
                editZoneMode: 'normal',
                activeContext: {
                  ...viewState.activeContext,
                  focusType: 'LINE',
                  focusTargetId: activeLineId,
                },
              })}
            >
              退出段内编辑 ×
            </button>
          )}
        </div>
      </div>
      <div className={styles.editToolbar}>
        <button type="button" className={styles.toolBtn}>+ 新建切片</button>
        <button type="button" className={styles.toolBtn}>⇌ 新建交汇段</button>
        <button type="button" className={styles.toolBtn}>→⊕ 接入交汇段</button>
        <span className={styles.toolHint}>拖拽重排</span>
      </div>
      <div className={styles.timeline}>
        {refs.length === 0 && (
          <div className={styles.timelineEmpty}>点击 + 添加第一个切片</div>
        )}
        {refs.map((ref, index) => {
          const slice = draft.slices[ref.sliceId];
          if (!slice) return null;
          const isJunction = Boolean(ref.junctionSegmentId);

          return (
            <div key={ref.id} className={styles.timelineCardWrapper}>
              {isJunction && index > 0 && !refs[index - 1]?.junctionSegmentId && (
                <div className={styles.segmentStart}>
                  <span>SEG-{ref.junctionSegmentId?.slice(0, 6)}</span>
                </div>
              )}
              <div className={`${styles.timelineCard} ${isJunction ? styles.junctionCard : ''}`}>
                {isJunction && <span className={styles.junctionTag}>⇌</span>}
                <span className={styles.timelineTitle}>{slice.title}</span>
                {slice.narrativeTime && (
                  <span className={styles.timelineMeta}>{slice.narrativeTime}</span>
                )}
              </div>
              {isJunction && (index === refs.length - 1 || !refs[index + 1]?.junctionSegmentId) && (
                <div className={styles.segmentEnd} />
              )}
            </div>
          );
        })}
        <button type="button" className={styles.addSliceBtn}>+</button>
      </div>
    </div>
  );
}

export default OutlineView;
