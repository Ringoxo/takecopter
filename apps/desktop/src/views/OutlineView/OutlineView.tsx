import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ID, CanvasViewMode } from '../../types/outline';
import { useOutlineState } from '../../hooks/useOutlineState';
import { OutlineProvider } from './OutlineContext';
import { CanvasControlProvider, useCanvasControl } from './CanvasControlContext';
import { ToastProvider, useToast } from './ToastContext';
import useOutline from './useOutline';
import { FlowCanvas } from './components/FlowCanvas';
import styles from './OutlineView.module.css';

export interface OutlineViewProps {
  storyId: ID;
  children?: ReactNode;
}

export function OutlineView({ storyId }: OutlineViewProps) {
  const state = useOutlineState({ storyId });

  return (
    <OutlineProvider state={state}>
      <ToastProvider>
        <CanvasControlProvider>
          <div className={styles.container}>
            <TopBar />
            <div className={styles.main}>
              <LeftPanel />
              <div className={styles.center}>
                <CanvasToolbar />
                <FlowCanvas />
              </div>
              <RightPanel />
            </div>
            <div className={styles.divider} />
            <EditZone />
          </div>
        </CanvasControlProvider>
      </ToastProvider>
    </OutlineProvider>
  );
}

function TopBar() {
  const { draft, viewState, createMainLine } = useOutline();
  const { addToast } = useToast();
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [versionName, setVersionName] = useState('');
  const activeLine = viewState.activeContext.activeLineId
    ? draft.lines[viewState.activeContext.activeLineId]
    : null;

  const handleCreateMainLine = () => {
    const colors = ['#E57373', '#64B5F6', '#81C784', '#FFD54F', '#BA68C8', '#4DD0E1'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    createMainLine('新主线', randomColor);
  };

  const handleSaveVersion = () => {
    if (!versionName.trim()) {
      addToast('请输入版本名称', 'warning');
      return;
    }
    const timestamp = new Date().toLocaleString('zh-CN');
    addToast(`版本 "${versionName}" 已保存 (${timestamp})`, 'success');
    setVersionName('');
    setShowVersionModal(false);
  };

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
        <button type="button" className={styles.textBtn} onClick={handleCreateMainLine}>
          + 新建主线
        </button>
        <button 
          type="button" 
          className={styles.textBtn}
          onClick={() => setShowVersionModal(true)}
        >
          📷 保存版本
        </button>
        <button type="button" className={styles.iconBtn}>
          ⋯
        </button>
      </div>
      {showVersionModal && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true">
          <div className={styles.modal}>
            <h3 className={styles.modalTitle}>保存版本</h3>
            <input
              type="text"
              className={styles.modalInput}
              placeholder="输入版本名称..."
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveVersion();
                if (e.key === 'Escape') setShowVersionModal(false);
              }}
            />
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalBtn}
                onClick={() => setShowVersionModal(false)}
              >
                取消
              </button>
              <button
                type="button"
                className={`${styles.modalBtn} ${styles.modalBtnPrimary}`}
                onClick={handleSaveVersion}
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function LeftPanel() {
  const { draft, focusSlice, focusCard, createCard, restoreSliceFromTrash, updateViewState } = useOutline();
  const [showTrash, setShowTrash] = useState(false);

  const handleCreateCard = () => {
    createCard('CUSTOM', '新设定卡');
  };

  const handleSliceClick = (sliceId: ID) => {
    focusSlice(sliceId);
    updateViewState({ rightPanelOpen: true });
  };

  const handleCardClick = (cardId: ID) => {
    focusCard(cardId);
    updateViewState({ rightPanelOpen: true });
  };

  const handleTrashToggle = () => {
    setShowTrash(!showTrash);
  };

  const handleRestoreFromTrash = (sliceId: ID) => {
    restoreSliceFromTrash(sliceId);
  };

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
                <button
                  type="button"
                  className={styles.itemBtn}
                  onClick={() => handleSliceClick(id)}
                >
                  <span className={styles.itemIcon}>◌</span>
                  <span className={styles.itemText}>{slice.title}</span>
                </button>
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
                <button
                  type="button"
                  className={styles.itemBtn}
                  onClick={() => handleSliceClick(id)}
                >
                  <span className={styles.itemIcon}>◎</span>
                  <span className={styles.itemText}>{slice.title}</span>
                </button>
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
          <button
            type="button"
            className={styles.trashToggle}
            onClick={handleTrashToggle}
            aria-expanded={showTrash}
          >
            回收站
            <span className={styles.badge}>{draft.trashSliceIds.length}</span>
            <span className={styles.trashArrow}>{showTrash ? '▼' : '▶'}</span>
          </button>
        </h3>
        {showTrash && (
          <ul className={styles.itemList}>
            {draft.trashSliceIds.map((id) => {
              const slice = draft.slices[id];
              if (!slice) return null;
              return (
                <li key={id} className={`${styles.item} ${styles.trashItem}`}>
                  <span className={styles.itemIcon}>🗑</span>
                  <span className={styles.itemText}>{slice.title}</span>
                  <button
                    type="button"
                    className={styles.restoreBtn}
                    onClick={() => handleRestoreFromTrash(id)}
                    title="恢复"
                  >
                    ↩
                  </button>
                </li>
              );
            })}
            {draft.trashSliceIds.length === 0 && (
              <li className={styles.emptyItem}>回收站为空</li>
            )}
          </ul>
        )}
        {!showTrash && <p className={styles.hint}>30天后自动清除</p>}
      </section>

      <section className={styles.leftSection}>
        <h3 className={styles.sectionTitle}>设定卡</h3>
        <ul className={styles.itemList}>
          {Object.values(draft.cards).map((card) => (
            <li key={card.id} className={styles.item}>
              <button
                type="button"
                className={styles.itemBtn}
                onClick={() => handleCardClick(card.id)}
              >
                <span
                  className={styles.cardDot}
                  style={{ backgroundColor: getCardColor(card.type) }}
                />
                <span className={styles.itemText}>{card.title}</span>
              </button>
            </li>
          ))}
          {Object.keys(draft.cards).length === 0 && (
            <li className={styles.emptyItem}>暂无设定卡</li>
          )}
        </ul>
        <button type="button" className={styles.addBtn} onClick={handleCreateCard}>
          + 新建设定卡
        </button>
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

function CanvasToolbar() {
  const { viewState, updateViewState } = useOutline();
  const canvasControl = useCanvasControl();

  const toggleViewMode = () => {
    const newMode: CanvasViewMode = viewState.canvasViewMode === 'overview' ? 'focus' : 'overview';
    updateViewState({ canvasViewMode: newMode });
  };

  const handleZoomIn = () => {
    canvasControl.zoomIn();
  };

  const handleZoomOut = () => {
    canvasControl.zoomOut();
  };

  const fitToWindow = () => {
    canvasControl.fitView();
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
        <button type="button" className={styles.zoomBtn} onClick={handleZoomOut}>
          -
        </button>
        <span className={styles.zoomValue}>{Math.round(viewState.canvasZoom * 100)}%</span>
        <button type="button" className={styles.zoomBtn} onClick={handleZoomIn}>
          +
        </button>
      </div>
      <span className={styles.hint}>滚轮缩放 · 拖动平移</span>
    </div>
  );
}

function RightPanel() {
  const { 
    draft, 
    viewState, 
    updateViewState, 
    updateSlice, 
    moveSliceToOrphanage, 
    moveSliceToTrash,
    unlinkSliceFromLine,
    linkCardToSlice,
    unlinkCardFromSlice,
    breakJunctionSegment
  } = useOutline();
  const [activeTab, setActiveTab] = useState<'info' | 'structure' | 'cards'>('info');
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [showCardPicker, setShowCardPicker] = useState(false);

  if (!viewState.rightPanelOpen || !viewState.activeContext.focusType) {
    return null;
  }

  const { focusType, focusTargetId, activeLineId } = viewState.activeContext;

  const renderTabs = (showStructure = true, showCards = true) => (
    <div className={styles.panelTabs}>
      <button
        type="button"
        className={`${styles.tab} ${activeTab === 'info' ? styles.activeTab : ''}`}
        onClick={() => setActiveTab('info')}
      >
        信息
      </button>
      {showStructure && (
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'structure' ? styles.activeTab : ''}`}
          onClick={() => setActiveTab('structure')}
        >
          结构操作
        </button>
      )}
      {showCards && (
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'cards' ? styles.activeTab : ''}`}
          onClick={() => setActiveTab('cards')}
        >
          设定卡
        </button>
      )}
    </div>
  );

  const renderContent = () => {
    if (focusType === 'LINE' && activeLineId) {
      const line = draft.lines[activeLineId];
      if (!line) return <p>故事线不存在</p>;
      const refs = Object.values(draft.lineSliceRefs)
        .filter(r => r.lineId === line.id)
        .sort((a, b) => a.position - b.position);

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
          {renderTabs()}
          <div className={styles.panelContent}>
            {activeTab === 'info' && (
              <>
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
                  <span>{refs.length}</span>
                </div>
              </>
            )}
            {activeTab === 'structure' && (
              <div className={styles.structureOps}>
                <p className={styles.opsHint}>可用操作：</p>
                <button type="button" className={styles.opsBtn} disabled>
                  创建分支线
                </button>
                <button type="button" className={styles.opsBtn} disabled>
                  合并到主线
                </button>
                <button type="button" className={styles.opsBtn} disabled>
                  删除故事线
                </button>
              </div>
            )}
            {activeTab === 'cards' && (
              <div className={styles.cardsList}>
                <p className={styles.emptyHint}>暂无关联设定卡</p>
                <button type="button" className={styles.addCardBtn}>
                  + 关联设定卡
                </button>
              </div>
            )}
          </div>
        </>
      );
    }

    if (focusType === 'SLICE' && focusTargetId) {
      const slice = draft.slices[focusTargetId];
      if (!slice) return <p>切片不存在</p>;
      const line = activeLineId ? draft.lines[activeLineId] : null;
      const linkedCards = Object.values(draft.cardLinks)
        .filter(link => link.sliceId === slice.id)
        .map(link => draft.cards[link.cardId])
        .filter(Boolean);

      const handleStartEdit = (field: string, value: string) => {
        setEditingField(field);
        setEditValue(value);
      };

      const handleSaveEdit = () => {
        if (editingField && focusTargetId) {
          if (editingField === 'title') {
            updateSlice(focusTargetId, { title: editValue });
          } else if (editingField === 'narrativeTime') {
            updateSlice(focusTargetId, { narrativeTime: editValue });
          } else if (editingField === 'narrativeLocation') {
            updateSlice(focusTargetId, { narrativeLocation: editValue });
          } else if (editingField === 'content') {
            updateSlice(focusTargetId, { content: editValue });
          }
        }
        setEditingField(null);
        setEditValue('');
      };

      const handleCancelEdit = () => {
        setEditingField(null);
        setEditValue('');
      };

      const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
          handleSaveEdit();
        } else if (e.key === 'Escape') {
          handleCancelEdit();
        }
      };

      const handleMoveToOrphanage = () => {
        if (activeLineId) {
          unlinkSliceFromLine(activeLineId, slice.id);
          moveSliceToOrphanage(slice.id);
          updateViewState({ rightPanelOpen: false });
        }
      };

      const handleMoveToTrash = () => {
        if (activeLineId) {
          unlinkSliceFromLine(activeLineId, slice.id);
        }
        moveSliceToTrash(slice.id);
        updateViewState({ rightPanelOpen: false });
      };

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
          {renderTabs()}
          <div className={styles.panelContent}>
            {activeTab === 'info' && (
              <>
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>标题</span>
                  {editingField === 'title' ? (
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onBlur={handleSaveEdit}
                      onKeyDown={handleKeyDown}
                    />
                  ) : (
                    <button
                      type="button"
                      className={styles.editableField}
                      onClick={() => handleStartEdit('title', slice.title)}
                    >
                      {slice.title}
                    </button>
                  )}
                </div>
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>叙事时间</span>
                  {editingField === 'narrativeTime' ? (
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onBlur={handleSaveEdit}
                      onKeyDown={handleKeyDown}
                    />
                  ) : (
                    <button
                      type="button"
                      className={styles.editableField}
                      onClick={() => handleStartEdit('narrativeTime', slice.narrativeTime ?? '')}
                    >
                      {slice.narrativeTime || '（点击编辑）'}
                    </button>
                  )}
                </div>
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>地点</span>
                  {editingField === 'narrativeLocation' ? (
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onBlur={handleSaveEdit}
                      onKeyDown={handleKeyDown}
                    />
                  ) : (
                    <button
                      type="button"
                      className={styles.editableField}
                      onClick={() => handleStartEdit('narrativeLocation', slice.narrativeLocation ?? '')}
                    >
                      {slice.narrativeLocation || '（点击编辑）'}
                    </button>
                  )}
                </div>
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>正文摘要</span>
                  {editingField === 'content' ? (
                    <textarea
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onBlur={handleSaveEdit}
                      onKeyDown={handleKeyDown}
                      rows={4}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`${styles.editableField} ${styles.contentField}`}
                      onClick={() => handleStartEdit('content', slice.content)}
                    >
                      {slice.content.slice(0, 100) || '（无内容）'}
                      {slice.content.length > 100 && '...'}
                    </button>
                  )}
                </div>
              </>
            )}
            {activeTab === 'structure' && (
              <div className={styles.structureOps}>
                <p className={styles.opsHint}>可用操作：</p>
                <button 
                  type="button" 
                  className={styles.opsBtn}
                  onClick={handleMoveToOrphanage}
                >
                  移至保留区
                </button>
                <button type="button" className={styles.opsBtn} disabled>
                  创建分支线
                </button>
                <button type="button" className={styles.opsBtn} disabled>
                  接入交汇段
                </button>
                <button 
                  type="button" 
                  className={`${styles.opsBtn} ${styles.dangerBtn}`}
                  onClick={handleMoveToTrash}
                >
                  移至回收站
                </button>
              </div>
            )}
            {activeTab === 'cards' && (
              <div className={styles.cardsList}>
                {linkedCards.length > 0 ? (
                  <ul className={styles.cardItems}>
                    {linkedCards.map(card => {
                      const link = Object.values(draft.cardLinks).find(
                        l => l.cardId === card.id && l.sliceId === focusTargetId
                      );
                      return (
                        <li key={card.id} className={styles.cardItem}>
                          <span
                            className={styles.cardDot}
                            style={{ backgroundColor: getCardColor(card.type) }}
                          />
                          <span className={styles.cardTitle}>{card.title}</span>
                          <span className={styles.cardType}>{card.type}</span>
                          <button
                            type="button"
                            className={styles.unlinkBtn}
                            onClick={() => {
                              if (link) {
                                unlinkCardFromSlice(focusTargetId, card.id, link.linkType);
                              }
                            }}
                            title="取消关联"
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className={styles.emptyHint}>暂无关联设定卡</p>
                )}
                {showCardPicker ? (
                  <div className={styles.cardPicker}>
                    <select
                      className={styles.cardSelect}
                      onChange={(e) => {
                        if (e.target.value && focusTargetId) {
                          linkCardToSlice(focusTargetId, e.target.value, 'APPEARS');
                          setShowCardPicker(false);
                        }
                      }}
                      defaultValue=""
                    >
                      <option value="" disabled>选择设定卡...</option>
                      {Object.values(draft.cards)
                        .filter(c => !linkedCards.find(lc => lc.id === c.id))
                        .map(c => (
                          <option key={c.id} value={c.id}>{c.title} ({c.type})</option>
                        ))
                      }
                    </select>
                    <button
                      type="button"
                      className={styles.cancelBtn}
                      onClick={() => setShowCardPicker(false)}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button 
                    type="button" 
                    className={styles.addCardBtn}
                    onClick={() => setShowCardPicker(true)}
                  >
                    + 关联设定卡
                  </button>
                )}
              </div>
            )}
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

      const handleBreakSegment = () => {
        breakJunctionSegment(focusTargetId);
        updateViewState({ rightPanelOpen: false });
      };

      return (
        <>
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>⇌ 交汇段 · SEG-{focusTargetId.slice(0, 6)}</span>
            <span className={styles.panelType}>{participatingLines.length} 条线</span>
          </div>
          {renderTabs()}
          <div className={styles.panelContent}>
            {activeTab === 'info' && (
              <>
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
              </>
            )}
            {activeTab === 'structure' && (
              <div className={styles.structureOps}>
                <p className={styles.opsHint}>可用操作：</p>
                <button 
                  type="button" 
                  className={`${styles.opsBtn} ${styles.dangerBtn}`}
                  onClick={handleBreakSegment}
                >
                  解离交汇段
                </button>
                <button type="button" className={styles.opsBtn} disabled>
                  添加参与线
                </button>
                <button type="button" className={styles.opsBtn} disabled>
                  移除参与线
                </button>
              </div>
            )}
            {activeTab === 'cards' && (
              <div className={styles.cardsList}>
                <p className={styles.emptyHint}>交汇段暂不支持设定卡</p>
              </div>
            )}
          </div>
        </>
      );
    }

    if (focusType === 'CARD' && focusTargetId) {
      const card = draft.cards[focusTargetId];
      if (!card) return <p>设定卡不存在</p>;

      const linkedSlices = Object.values(draft.cardLinks)
        .filter(link => link.cardId === card.id)
        .map(link => draft.slices[link.sliceId])
        .filter(Boolean);

      return (
        <>
          <div className={styles.panelHeader}>
            <span
              className={styles.panelDot}
              style={{ backgroundColor: getCardColor(card.type) }}
            />
            <span className={styles.panelTitle}>{card.title}</span>
            <span className={styles.panelType}>{card.type}</span>
          </div>
          {renderTabs(false, false)}
          <div className={styles.panelContent}>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>类型</span>
              <span>{card.type}</span>
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>摘要</span>
              <p className={styles.contentPreview}>{card.summary || '（无摘要）'}</p>
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>关联切片</span>
              <span>{linkedSlices.length}</span>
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
        onClick={() => updateViewState({ rightPanelOpen: false })}
      >
        ×
      </button>
      {renderContent()}
    </aside>
  );
}

function EditZone() {
  const { 
    draft, 
    viewState, 
    updateViewState, 
    createSlice, 
    linkSliceToLine, 
    focusSlice, 
    reorderSliceInLine,
    createJunctionSegment,
    attachSliceToJunction,
    detachSliceFromJunction
  } = useOutline();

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

  const handleAddSlice = () => {
    const slice = createSlice('新切片');
    if (activeLineId) {
      linkSliceToLine(activeLineId, slice.id);
    }
  };

  const handleSliceClick = (sliceId: ID) => {
    focusSlice(sliceId);
    updateViewState({ rightPanelOpen: true });
  };

  const handleMoveSlice = (sliceId: ID, direction: 'left' | 'right') => {
    if (!activeLineId) return;
    const currentIndex = refs.findIndex(r => r.sliceId === sliceId);
    if (currentIndex === -1) return;

    const newIndex = direction === 'left' 
      ? Math.max(0, currentIndex - 1) 
      : Math.min(refs.length - 1, currentIndex + 1);
    
    if (newIndex !== currentIndex) {
      const newPosition = refs[newIndex].position + (direction === 'left' ? -500 : 500);
      reorderSliceInLine(activeLineId, sliceId, newPosition);
    }
  };

  const handleCreateJunction = () => {
    if (!activeLineId || refs.length < 1) return;
    
    const nonJunctionRefs = refs.filter(r => !r.junctionSegmentId);
    if (nonJunctionRefs.length < 1) return;
    
    const lastRef = nonJunctionRefs[nonJunctionRefs.length - 1];
    const segment = createJunctionSegment([activeLineId], [lastRef.sliceId]);
    attachSliceToJunction(activeLineId, lastRef.sliceId, segment.id);
  };

  const handleAttachToJunction = () => {
    if (!activeLineId || refs.length < 1) return;
    
    const nonJunctionRefs = refs.filter(r => !r.junctionSegmentId);
    if (nonJunctionRefs.length < 1) return;
    
    const existingSegments = Object.values(draft.junctionSegments);
    if (existingSegments.length === 0) {
      handleCreateJunction();
      return;
    }
    
    const lastRef = nonJunctionRefs[nonJunctionRefs.length - 1];
    const segment = existingSegments[existingSegments.length - 1];
    attachSliceToJunction(activeLineId, lastRef.sliceId, segment.id);
  };

  const handleDetachFromJunction = (sliceId: ID) => {
    if (!activeLineId) return;
    detachSliceFromJunction(activeLineId, sliceId);
  };

  const junctionCount = refs.filter(r => r.junctionSegmentId).length;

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
              onClick={() => updateViewState({
                editZoneMode: 'normal',
                activeContext: {
                  ...viewState.activeContext,
                  focusType: 'LINE',
                  focusTargetId: activeLineId ?? null,
                },
              })}
            >
              退出段内编辑 ×
            </button>
          )}
        </div>
      </div>
      <div className={styles.editToolbar}>
        <button type="button" className={styles.toolBtn} onClick={handleAddSlice}>+ 新建切片</button>
        <button 
          type="button" 
          className={styles.toolBtn} 
          onClick={handleCreateJunction}
          disabled={refs.length < 1}
        >
          ⇌ 新建交汇段
        </button>
        <button 
          type="button" 
          className={styles.toolBtn} 
          onClick={handleAttachToJunction}
          disabled={refs.length < 1}
        >
          →⊕ 接入交汇段
        </button>
        <span className={styles.toolHint}>
          {junctionCount > 0 ? `${junctionCount} 个交汇切片` : '点击卡片聚焦 · 左右键重排'}
        </span>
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
              <div className={styles.timelineCardContainer}>
                <button
                  type="button"
                  className={`${styles.timelineCard} ${isJunction ? styles.junctionCard : ''}`}
                  onClick={() => handleSliceClick(slice.id)}
                  title={slice.title}
                >
                  {isJunction && <span className={styles.junctionTag}>⇌</span>}
                  <span className={styles.timelineTitle}>{slice.title}</span>
                  {slice.narrativeTime && (
                    <span className={styles.timelineMeta}>{slice.narrativeTime}</span>
                  )}
                </button>
                <div className={styles.cardArrows}>
                  <button
                    type="button"
                    className={styles.arrowBtn}
                    onClick={() => handleMoveSlice(slice.id, 'left')}
                    disabled={index === 0}
                    title="左移"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className={styles.arrowBtn}
                    onClick={() => handleMoveSlice(slice.id, 'right')}
                    disabled={index === refs.length - 1}
                    title="右移"
                  >
                    ›
                  </button>
                  {isJunction && (
                    <button
                      type="button"
                      className={`${styles.arrowBtn} ${styles.detachBtn}`}
                      onClick={() => handleDetachFromJunction(slice.id)}
                      title="脱离交汇段"
                    >
                      ⋮
                    </button>
                  )}
                </div>
              </div>
              {isJunction && (index === refs.length - 1 || !refs[index + 1]?.junctionSegmentId) && (
                <div className={styles.segmentEnd} />
              )}
            </div>
          );
        })}
        <button type="button" className={styles.addSliceBtn} onClick={handleAddSlice}>+</button>
      </div>
    </div>
  );
}
