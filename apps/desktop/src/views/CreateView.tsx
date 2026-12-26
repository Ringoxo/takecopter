import { useCallback, useMemo, useState } from 'react';
import { Button, Card, Panel } from '../components/ui';
import type { SettingCard, TreeNode } from '../types';
import styles from './CreateView.module.css';

interface CreateViewProps {
  treeData: TreeNode[];
  settingCards: SettingCard[];
  onTreeChange: (tree: TreeNode[]) => void;
  onSettingCardsChange: (cards: SettingCard[]) => void;
}

interface GraphNode {
  node: TreeNode;
  depth: number;
  parentId?: string;
}

interface AiSuggestion {
  id: string;
  title: string;
  detail: string;
  kind: 'add-anchor' | 'add-branch' | 'link-setting' | 'add-conflict-note';
  status: 'pending' | 'accepted' | 'dismissed';
  targetSettingId?: string;
}

const typeIcons: Record<TreeNode['type'], string> = {
  ep: 'EP',
  scene: 'SC',
  shot: 'SH',
  take: 'TK',
};

const typeColors: Record<TreeNode['type'], string> = {
  ep: 'var(--coral-400)',
  scene: 'var(--violet-400)',
  shot: 'var(--teal-400)',
  take: 'var(--amber-400)',
};

const settingTypeLabel: Record<SettingCard['type'], string> = {
  character: '角色',
  location: '地点',
  item: '道具',
  event: '事件',
};

const settingColorPalette = ['var(--coral-400)', 'var(--violet-400)', 'var(--teal-400)', 'var(--amber-400)', 'var(--rose-400)'];

function cloneTree(nodes: TreeNode[]): TreeNode[] {
  return nodes.map((node) => ({
    ...node,
    children: cloneTree(node.children),
  }));
}

function findNode(nodes: TreeNode[], id: string): TreeNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    const child = findNode(node.children, id);
    if (child) {
      return child;
    }
  }
  return null;
}

function findParent(nodes: TreeNode[], id: string): TreeNode | null {
  for (const node of nodes) {
    if (node.children.some((child) => child.id === id)) {
      return node;
    }
    const childParent = findParent(node.children, id);
    if (childParent) {
      return childParent;
    }
  }
  return null;
}

function updateNode(nodes: TreeNode[], id: string, updater: (node: TreeNode) => TreeNode): TreeNode[] {
  return nodes.map((node) => {
    if (node.id === id) {
      return updater(node);
    }
    return {
      ...node,
      children: updateNode(node.children, id, updater),
    };
  });
}

function flattenVisibleNodes(nodes: TreeNode[], expanded: Set<string>, depth = 0, parentId?: string, acc: GraphNode[] = []): GraphNode[] {
  for (const node of nodes) {
    acc.push({ node, depth, parentId });
    if (node.children.length > 0 && expanded.has(node.id)) {
      flattenVisibleNodes(node.children, expanded, depth + 1, node.id, acc);
    }
  }
  return acc;
}

function collectBranchNodes(nodes: TreeNode[], acc: TreeNode[] = []): TreeNode[] {
  for (const node of nodes) {
    if (node.timelineRole === 'branch') {
      acc.push(node);
    }
    collectBranchNodes(node.children, acc);
  }
  return acc;
}

function createNode(type: TreeNode['type'], index: number, timelineRole: 'main' | 'branch' = 'main', branchLabel?: string): TreeNode {
  const map: Record<TreeNode['type'], string> = {
    ep: '章节',
    scene: '场景',
    shot: '镜头',
    take: '拍次',
  };
  const idPrefix: Record<TreeNode['type'], string> = {
    ep: 'ep',
    scene: 'sc',
    shot: 'sh',
    take: 'tk',
  };
  return {
    id: `${idPrefix[type]}-${Date.now()}-${index}`,
    type,
    title: `${map[type]} ${index}`,
    children: [],
    timelineRole,
    branchLabel,
    description: '',
    content: '',
    linkedSettingCardIds: [],
    anchorEventCardIds: [],
    eventBindings: [],
    aiGuideNotes: [],
    ...(type === 'take' ? { isSelected: false } : {}),
  };
}

function makeLocalSettingCard(type: SettingCard['type'], title: string, index: number): SettingCard {
  return {
    id: `card-local-${Date.now()}-${index}`,
    title,
    type,
    summary: '',
    color: settingColorPalette[index % settingColorPalette.length],
    position: {
      x: 120 + (index % 5) * 56,
      y: 100 + (index % 4) * 56,
    },
    relations: [],
  };
}

export function CreateView({ treeData, settingCards, onTreeChange, onSettingCardsChange }: CreateViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState(treeData[0]?.id ?? '');
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    treeData.slice(0, 2).forEach((root) => {
      ids.add(root.id);
    });
    return ids;
  });
  const [outlineDraft, setOutlineDraft] = useState(treeData[0]?.title ?? '霓虹之潮');
  const [isEditingOutline, setIsEditingOutline] = useState(false);
  const [selectedReferenceCardId, setSelectedReferenceCardId] = useState('');
  const [selectedAnchorEventId, setSelectedAnchorEventId] = useState('');
  const [selectedBindingEventId, setSelectedBindingEventId] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestion[]>([]);

  const visibleNodes = useMemo(() => flattenVisibleNodes(treeData, expandedNodes), [expandedNodes, treeData]);
  const selectedNode = useMemo(() => {
    if (!selectedNodeId) {
      return treeData[0] ?? null;
    }
    return findNode(treeData, selectedNodeId) ?? treeData[0] ?? null;
  }, [selectedNodeId, treeData]);
  const branchNodes = useMemo(() => collectBranchNodes(treeData), [treeData]);
  const eventCards = useMemo(() => settingCards.filter((card) => card.type === 'event'), [settingCards]);

  const selectedLinkedCards = useMemo(() => {
    if (!selectedNode) {
      return [] as SettingCard[];
    }
    const ids = new Set(selectedNode.linkedSettingCardIds ?? []);
    return settingCards.filter((card) => ids.has(card.id));
  }, [selectedNode, settingCards]);

  const selectedAnchorCards = useMemo(() => {
    if (!selectedNode) {
      return [] as SettingCard[];
    }
    const ids = new Set(selectedNode.anchorEventCardIds ?? []);
    return eventCards.filter((card) => ids.has(card.id));
  }, [eventCards, selectedNode]);

  const commitTree = useCallback(
    (next: TreeNode[], nextSelectedId?: string) => {
      onTreeChange(next);
      if (nextSelectedId) {
        setSelectedNodeId(nextSelectedId);
      }
    },
    [onTreeChange]
  );

  const updateSelectedNode = useCallback(
    (updater: (node: TreeNode) => TreeNode) => {
      if (!selectedNode) {
        return;
      }
      const next = updateNode(cloneTree(treeData), selectedNode.id, updater);
      commitTree(next, selectedNode.id);
    },
    [commitTree, selectedNode, treeData]
  );

  const toggleExpand = useCallback((id: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const addNodeFromSelection = useCallback(() => {
    const snapshot = cloneTree(treeData);
    if (!selectedNode) {
      const nextNode = createNode('ep', snapshot.length + 1, 'main');
      commitTree([nextNode, ...snapshot], nextNode.id);
      setExpandedNodes((prev) => new Set(prev).add(nextNode.id));
      return;
    }

    if (selectedNode.type === 'take') {
      const parent = findParent(snapshot, selectedNode.id);
      if (!parent) {
        return;
      }
      const count = parent.children.filter((child) => child.type === 'take').length + 1;
      const nextNode = createNode('take', count, selectedNode.timelineRole ?? 'main', selectedNode.branchLabel);
      const next = updateNode(snapshot, parent.id, (node) => ({
        ...node,
        children: [...node.children, nextNode],
      }));
      commitTree(next, nextNode.id);
      return;
    }

    const nextTypeMap: Record<'ep' | 'scene' | 'shot', TreeNode['type']> = {
      ep: 'scene',
      scene: 'shot',
      shot: 'take',
    };
    const nextType = nextTypeMap[selectedNode.type];
    const count = selectedNode.children.filter((child) => child.type === nextType).length + 1;
    const nextNode = createNode(nextType, count, selectedNode.timelineRole ?? 'main', selectedNode.branchLabel);
    const next = updateNode(snapshot, selectedNode.id, (node) => ({
      ...node,
      children: [...node.children, nextNode],
    }));
    setExpandedNodes((prev) => new Set(prev).add(selectedNode.id));
    commitTree(next, nextNode.id);
  }, [commitTree, selectedNode, treeData]);

  const createBranchFromSelected = useCallback(() => {
    if (!selectedNode || selectedNode.type === 'take') {
      return false;
    }
    if ((selectedNode.timelineRole ?? 'main') === 'branch') {
      return false;
    }

    const nextTypeMap: Record<'ep' | 'scene' | 'shot', TreeNode['type']> = {
      ep: 'scene',
      scene: 'shot',
      shot: 'take',
    };
    const nextType = nextTypeMap[selectedNode.type];
    const branchCount = branchNodes.length + 1;
    const nextNode = createNode(nextType, selectedNode.children.length + 1, 'branch', `支线 ${branchCount}`);
    const next = updateNode(cloneTree(treeData), selectedNode.id, (node) => ({
      ...node,
      children: [...node.children, nextNode],
    }));
    setExpandedNodes((prev) => new Set(prev).add(selectedNode.id));
    commitTree(next, nextNode.id);
    return true;
  }, [branchNodes.length, commitTree, selectedNode, treeData]);

  const saveOutlineTitle = useCallback(() => {
    const nextTitle = outlineDraft.trim();
    if (!nextTitle) {
      return;
    }
    if (treeData.length === 0) {
      const rootNode = createNode('ep', 1, 'main');
      rootNode.title = nextTitle;
      commitTree([rootNode], rootNode.id);
      setExpandedNodes((prev) => new Set(prev).add(rootNode.id));
      setIsEditingOutline(false);
      return;
    }
    const rootId = treeData[0].id;
    const next = updateNode(cloneTree(treeData), rootId, (node) => ({
      ...node,
      title: nextTitle,
    }));
    commitTree(next, selectedNode?.id);
    setIsEditingOutline(false);
  }, [commitTree, outlineDraft, selectedNode?.id, treeData]);

  const createSettingCard = useCallback(
    (type: SettingCard['type'], title: string) => {
      const created = makeLocalSettingCard(type, title, settingCards.length + 1);
      onSettingCardsChange([...settingCards, created]);
      return created;
    },
    [onSettingCardsChange, settingCards]
  );

  const addLinkedSetting = useCallback(
    (settingId: string) => {
      if (!settingId) {
        return;
      }
      updateSelectedNode((node) => ({
        ...node,
        linkedSettingCardIds: Array.from(new Set([...(node.linkedSettingCardIds ?? []), settingId])),
      }));
      setSelectedReferenceCardId('');
    },
    [updateSelectedNode]
  );

  const createAndLinkSetting = useCallback(
    (type: SettingCard['type']) => {
      if (!selectedNode) {
        return;
      }
      const created = createSettingCard(type, `${selectedNode.title} ${settingTypeLabel[type]}`);
      addLinkedSetting(created.id);
    },
    [addLinkedSetting, createSettingCard, selectedNode]
  );

  const removeLinkedSetting = useCallback(
    (settingId: string) => {
      updateSelectedNode((node) => ({
        ...node,
        linkedSettingCardIds: (node.linkedSettingCardIds ?? []).filter((id) => id !== settingId),
      }));
    },
    [updateSelectedNode]
  );

  const addAnchorEvent = useCallback(
    (eventId: string) => {
      if (!eventId) {
        return;
      }
      updateSelectedNode((node) => ({
        ...node,
        anchorEventCardIds: Array.from(new Set([...(node.anchorEventCardIds ?? []), eventId])),
      }));
      setSelectedAnchorEventId('');
    },
    [updateSelectedNode]
  );

  const createAnchorEvent = useCallback(() => {
    if (!selectedNode) {
      return;
    }
    const created = createSettingCard('event', `${selectedNode.title} 锚点事件`);
    addAnchorEvent(created.id);
  }, [addAnchorEvent, createSettingCard, selectedNode]);

  const removeAnchorEvent = useCallback(
    (eventId: string) => {
      updateSelectedNode((node) => ({
        ...node,
        anchorEventCardIds: (node.anchorEventCardIds ?? []).filter((id) => id !== eventId),
        eventBindings: (node.eventBindings ?? []).filter((binding) => binding.eventCardId !== eventId),
      }));
    },
    [updateSelectedNode]
  );

  const ensureBinding = useCallback(
    (eventId: string) => {
      if (!eventId) {
        return;
      }
      updateSelectedNode((node) => {
        const exists = (node.eventBindings ?? []).some((binding) => binding.eventCardId === eventId);
        if (exists) {
          return node;
        }
        return {
          ...node,
          eventBindings: [
            ...(node.eventBindings ?? []),
            {
              eventCardId: eventId,
              branchNodeIds: [],
              linkedSettingCardIds: [],
            },
          ],
        };
      });
      setSelectedBindingEventId('');
    },
    [updateSelectedNode]
  );

  const removeBinding = useCallback(
    (eventId: string) => {
      updateSelectedNode((node) => ({
        ...node,
        eventBindings: (node.eventBindings ?? []).filter((binding) => binding.eventCardId !== eventId),
      }));
    },
    [updateSelectedNode]
  );

  const toggleBindingBranch = useCallback(
    (eventId: string, branchId: string) => {
      updateSelectedNode((node) => ({
        ...node,
        eventBindings: (node.eventBindings ?? []).map((binding) => {
          if (binding.eventCardId !== eventId) {
            return binding;
          }
          const has = binding.branchNodeIds.includes(branchId);
          return {
            ...binding,
            branchNodeIds: has ? binding.branchNodeIds.filter((id) => id !== branchId) : [...binding.branchNodeIds, branchId],
          };
        }),
      }));
    },
    [updateSelectedNode]
  );

  const toggleBindingSetting = useCallback(
    (eventId: string, settingId: string) => {
      updateSelectedNode((node) => ({
        ...node,
        eventBindings: (node.eventBindings ?? []).map((binding) => {
          if (binding.eventCardId !== eventId) {
            return binding;
          }
          const has = binding.linkedSettingCardIds.includes(settingId);
          return {
            ...binding,
            linkedSettingCardIds: has
              ? binding.linkedSettingCardIds.filter((id) => id !== settingId)
              : [...binding.linkedSettingCardIds, settingId],
          };
        }),
      }));
    },
    [updateSelectedNode]
  );

  const generateAiSuggestions = useCallback(() => {
    if (!selectedNode) {
      return;
    }
    const suggestions: AiSuggestion[] = [];

    if ((selectedNode.anchorEventCardIds ?? []).length === 0) {
      suggestions.push({
        id: `${Date.now()}-anchor`,
        title: '建议添加转折锚点',
        detail: '当前节点缺少关键转折事件，建议插入一个“决策型锚点”以增强剧情抓力。',
        kind: 'add-anchor',
        status: 'pending',
      });
    }

    if ((selectedNode.timelineRole ?? 'main') === 'main' && selectedNode.type !== 'take') {
      const hasBranchChild = selectedNode.children.some((child) => (child.timelineRole ?? 'main') === 'branch');
      if (!hasBranchChild) {
        suggestions.push({
          id: `${Date.now()}-branch`,
          title: '建议创建支线分叉',
          detail: '该主线节点具备分叉潜力，可创建一条支线测试另一种叙事结果。',
          kind: 'add-branch',
          status: 'pending',
        });
      }
    }

    if ((selectedNode.linkedSettingCardIds ?? []).length === 0) {
      const candidate = settingCards.find((card) => card.type !== 'event');
      if (candidate) {
        suggestions.push({
          id: `${Date.now()}-setting`,
          title: '建议补充设定引用',
          detail: `建议关联「${candidate.title}」，提升该节点世界信息密度。`,
          kind: 'link-setting',
          targetSettingId: candidate.id,
          status: 'pending',
        });
      }
    }

    if (!selectedNode.description?.trim()) {
      suggestions.push({
        id: `${Date.now()}-conflict`,
        title: '建议补充冲突句',
        detail: '可添加一句“角色目标 vs 阻力”的冲突描述，增强故事推进驱动力。',
        kind: 'add-conflict-note',
        status: 'pending',
      });
    }

    setAiSuggestions(suggestions);
  }, [selectedNode, settingCards]);

  const applySuggestion = useCallback(
    (suggestion: AiSuggestion) => {
      if (!selectedNode) {
        return;
      }
      if (suggestion.kind === 'add-anchor') {
        createAnchorEvent();
      } else if (suggestion.kind === 'add-branch') {
        createBranchFromSelected();
      } else if (suggestion.kind === 'link-setting' && suggestion.targetSettingId) {
        addLinkedSetting(suggestion.targetSettingId);
      } else if (suggestion.kind === 'add-conflict-note') {
        updateSelectedNode((node) => ({
          ...node,
          description: `${node.description?.trim() ? `${node.description} ` : ''}冲突：主角必须在时间耗尽前完成选择。`,
        }));
      }

      setAiSuggestions((prev) => prev.map((item) => (item.id === suggestion.id ? { ...item, status: 'accepted' } : item)));
    },
    [addLinkedSetting, createAnchorEvent, createBranchFromSelected, selectedNode, updateSelectedNode]
  );

  return (
    <div className={styles.page}>
      <div className={styles.bgMesh} aria-hidden="true" />
      <div className={styles.bgGlowA} aria-hidden="true" />
      <div className={styles.bgGlowB} aria-hidden="true" />

      <Panel side="left" width="340px" className={styles.leftPanel}>
        <div className={styles.panelHeader}>
          <div>
            <p className={styles.panelEyebrow}>Story Graph</p>
            <h3>多彩叙事分支图</h3>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={addNodeFromSelection}>+ 节点</Button>
        </div>

        <div className={styles.outlineTitleBlock}>
          {isEditingOutline ? (
            <div className={styles.outlineEditor}>
              <input
                value={outlineDraft}
                className={styles.outlineInput}
                onChange={(event) => setOutlineDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    saveOutlineTitle();
                  }
                }}
              />
              <Button type="button" variant="secondary" size="sm" onClick={saveOutlineTitle}>保存</Button>
            </div>
          ) : (
            <button
              type="button"
              className={styles.outlineTitleButton}
              onClick={() => {
                setOutlineDraft(treeData[0]?.title ?? '霓虹之潮');
                setIsEditingOutline(true);
              }}
            >
              <span>{treeData[0]?.title ?? '霓虹之潮'}</span>
              <span className={styles.outlineEditHint}>编辑</span>
            </button>
          )}
        </div>

        <div className={styles.treeWrap}>
          <svg className={styles.branchSvg} viewBox={`0 0 320 ${Math.max(220, visibleNodes.length * 48)}`} preserveAspectRatio="none" aria-hidden="true">
            {visibleNodes
              .filter((item) => item.parentId)
              .map((item) => {
                const childIndex = visibleNodes.findIndex((node) => node.node.id === item.node.id);
                const parentIndex = visibleNodes.findIndex((node) => node.node.id === item.parentId);
                if (parentIndex < 0 || childIndex < 0) {
                  return null;
                }
                const startX = visibleNodes[parentIndex].depth * 28 + 30;
                const startY = parentIndex * 48 + 24;
                const endX = item.depth * 28 + 30;
                const endY = childIndex * 48 + 24;
                return (
                  <path
                    key={`${item.parentId}-${item.node.id}`}
                    d={`M ${startX} ${startY} C ${startX + 20} ${startY}, ${endX - 20} ${endY}, ${endX} ${endY}`}
                    className={styles.branchPath}
                  />
                );
              })}
          </svg>

          <nav className={styles.treeList} aria-label="故事分支树">
            {visibleNodes.map(({ node, depth }) => {
              const isSelected = selectedNode?.id === node.id;
              const hasChildren = node.children.length > 0;
              const isExpanded = expandedNodes.has(node.id);
              return (
                <div key={node.id} className={styles.treeRow} style={{ paddingLeft: `${depth * 24 + 12}px` }}>
                  <div className={styles.treeNodeWrap}>
                    {hasChildren ? (
                      <button
                        type="button"
                        className={`${styles.expandBtn} ${isExpanded ? styles.expanded : ''}`}
                        aria-label={isExpanded ? '折叠节点' : '展开节点'}
                        onClick={() => toggleExpand(node.id)}
                      >
                        ▸
                      </button>
                    ) : (
                      <span className={styles.expandPlaceholder} />
                    )}
                    <button
                      type="button"
                      className={`${styles.treeNode} ${isSelected ? styles.activeNode : ''}`}
                      onClick={() => setSelectedNodeId(node.id)}
                    >
                      <span className={styles.nodeChip} style={{ background: typeColors[node.type] }}>{typeIcons[node.type]}</span>
                      <span className={styles.nodeText}>{node.title}</span>
                      <span className={`${styles.roleBadge} ${node.timelineRole === 'branch' ? styles.branch : styles.main}`}>
                        {node.timelineRole === 'branch' ? node.branchLabel ?? '支线' : '主线'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </nav>
        </div>
      </Panel>

      <main className={styles.centerStage}>
        <header className={styles.hero}>
          <div className={styles.heroText}>
            <p>CYBER NARRATIVE STUDIO</p>
            <h2>{selectedNode?.title ?? '请选择节点开始创作'}</h2>
            <div className={styles.heroBadges}>
              <span>{selectedNode?.timelineRole === 'branch' ? selectedNode.branchLabel ?? '支线' : '主线'}</span>
              <span>{selectedNode?.type ? typeIcons[selectedNode.type] : 'EP'}</span>
              <span>{selectedAnchorCards.length} 锚点</span>
              <span>{selectedLinkedCards.length} 设定引用</span>
            </div>
          </div>
          <svg className={styles.heroVector} viewBox="0 0 220 120" aria-hidden="true">
            <defs>
              <linearGradient id="heroLine" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff6a59" />
                <stop offset="50%" stopColor="#7f6cff" />
                <stop offset="100%" stopColor="#2dd4bf" />
              </linearGradient>
            </defs>
            <circle cx="40" cy="60" r="8" fill="#ff6a59" />
            <circle cx="108" cy="30" r="8" fill="#7f6cff" />
            <circle cx="184" cy="70" r="8" fill="#2dd4bf" />
            <path d="M 40 60 C 72 48, 84 42, 108 30" stroke="url(#heroLine)" strokeWidth="3" fill="none" />
            <path d="M 108 30 C 136 38, 164 54, 184 70" stroke="url(#heroLine)" strokeWidth="3" fill="none" />
          </svg>
        </header>

        {selectedNode ? (
          <section className={styles.editorGrid}>
            <Card variant="glass" className={styles.editorCard}>
              <h4>叙事内容</h4>
              <label htmlFor="node-title">标题</label>
              <input
                id="node-title"
                className={styles.fieldInput}
                value={selectedNode.title}
                onChange={(event) => updateSelectedNode((node) => ({ ...node, title: event.target.value }))}
              />

              <label htmlFor="node-role">叙事角色</label>
              <select
                id="node-role"
                className={styles.fieldInput}
                value={selectedNode.timelineRole ?? 'main'}
                onChange={(event) =>
                  updateSelectedNode((node) => ({
                    ...node,
                    timelineRole: event.target.value === 'branch' ? 'branch' : 'main',
                    branchLabel: event.target.value === 'branch' ? node.branchLabel ?? '支线' : undefined,
                  }))
                }
              >
                <option value="main">主线</option>
                <option value="branch">支线</option>
              </select>

              <div className={styles.quickActions}>
                <Button type="button" variant="secondary" size="sm" onClick={createBranchFromSelected}>从此处分叉</Button>
                <Button type="button" variant="ghost" size="sm" onClick={addNodeFromSelection}>新增子节点</Button>
              </div>

              <label htmlFor="node-description">冲突描述</label>
              <textarea
                id="node-description"
                className={styles.fieldArea}
                rows={3}
                value={selectedNode.description ?? ''}
                onChange={(event) => updateSelectedNode((node) => ({ ...node, description: event.target.value }))}
              />

              <label htmlFor="node-content">正文</label>
              <textarea
                id="node-content"
                className={styles.fieldAreaTall}
                rows={7}
                value={selectedNode.content ?? ''}
                onChange={(event) => updateSelectedNode((node) => ({ ...node, content: event.target.value }))}
                placeholder="在这里进行故事线创作，支持 @ 方式引用设定卡。"
              />
            </Card>

            <Card variant="glass" className={styles.editorCard}>
              <h4>锚点事件</h4>
              <div className={styles.rowActions}>
                <Button type="button" size="sm" variant="secondary" onClick={createAnchorEvent}>新建锚点事件</Button>
                <select
                  className={styles.inlineSelect}
                  value={selectedAnchorEventId}
                  onChange={(event) => setSelectedAnchorEventId(event.target.value)}
                >
                  <option value="">引用已有事件</option>
                  {eventCards.map((card) => (
                    <option key={card.id} value={card.id}>{card.title}</option>
                  ))}
                </select>
                <Button type="button" size="sm" variant="ghost" onClick={() => addAnchorEvent(selectedAnchorEventId)}>添加</Button>
              </div>

              <div className={styles.pillList}>
                {selectedAnchorCards.map((card) => (
                  <span key={card.id} className={styles.anchorPill}>
                    {card.title}
                    <button type="button" onClick={() => removeAnchorEvent(card.id)} aria-label={`移除锚点 ${card.title}`}>×</button>
                  </span>
                ))}
                {selectedAnchorCards.length === 0 && <p className={styles.emptyHint}>暂无锚点事件</p>}
              </div>

              <h4>事件绑定（多分支/多设定）</h4>
              <div className={styles.rowActions}>
                <select
                  className={styles.inlineSelect}
                  value={selectedBindingEventId}
                  onChange={(event) => setSelectedBindingEventId(event.target.value)}
                >
                  <option value="">选择一个锚点事件</option>
                  {selectedAnchorCards.map((card) => (
                    <option key={card.id} value={card.id}>{card.title}</option>
                  ))}
                </select>
                <Button type="button" size="sm" variant="ghost" onClick={() => ensureBinding(selectedBindingEventId)}>绑定编辑</Button>
              </div>

              {(selectedNode.eventBindings ?? []).map((binding) => {
                const eventCard = settingCards.find((card) => card.id === binding.eventCardId);
                if (!eventCard) {
                  return null;
                }
                return (
                  <div key={binding.eventCardId} className={styles.bindingCard}>
                    <div className={styles.bindingHeader}>
                      <strong>{eventCard.title}</strong>
                      <button type="button" onClick={() => removeBinding(binding.eventCardId)}>移除</button>
                    </div>
                    <p>关联分支</p>
                    <div className={styles.checkWrap}>
                      {branchNodes.map((branch) => (
                        <label key={branch.id}>
                          <input
                            type="checkbox"
                            checked={binding.branchNodeIds.includes(branch.id)}
                            onChange={() => toggleBindingBranch(binding.eventCardId, branch.id)}
                          />
                          {branch.branchLabel ?? branch.title}
                        </label>
                      ))}
                    </div>
                    <p>关联设定</p>
                    <div className={styles.checkWrap}>
                      {settingCards
                        .filter((card) => card.type !== 'event')
                        .map((card) => (
                          <label key={card.id}>
                            <input
                              type="checkbox"
                              checked={binding.linkedSettingCardIds.includes(card.id)}
                              onChange={() => toggleBindingSetting(binding.eventCardId, card.id)}
                            />
                            {card.title}
                          </label>
                        ))}
                    </div>
                  </div>
                );
              })}
            </Card>
          </section>
        ) : (
          <div className={styles.emptyState}>请选择一个节点开始创作</div>
        )}
      </main>

      <Panel side="right" width="360px" className={styles.rightPanel}>
        <div className={styles.panelHeader}>
          <div>
            <p className={styles.panelEyebrow}>Links & AI</p>
            <h3>设定与引导</h3>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={generateAiSuggestions}>手动触发 AI</Button>
        </div>

        <Card variant="outline" className={styles.sideCard}>
          <h4>设定引用</h4>
          <div className={styles.rowActions}>
            <select
              className={styles.inlineSelect}
              value={selectedReferenceCardId}
              onChange={(event) => setSelectedReferenceCardId(event.target.value)}
            >
              <option value="">引用已有设定</option>
              {settingCards
                .filter((card) => card.type !== 'event')
                .map((card) => (
                  <option key={card.id} value={card.id}>{card.title}</option>
                ))}
            </select>
            <Button type="button" size="sm" variant="ghost" onClick={() => addLinkedSetting(selectedReferenceCardId)}>添加</Button>
          </div>

          <div className={styles.quickCreateRow}>
            <Button type="button" size="sm" variant="ghost" onClick={() => createAndLinkSetting('character')}>+ 角色卡</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => createAndLinkSetting('location')}>+ 地点卡</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => createAndLinkSetting('item')}>+ 道具卡</Button>
          </div>

          <div className={styles.linkedList}>
            {selectedLinkedCards.map((card) => (
              <div key={card.id} className={styles.linkedItem}>
                <span className={styles.linkedDot} style={{ background: card.color }} />
                <div>
                  <strong>{card.title}</strong>
                  <small>{settingTypeLabel[card.type]}</small>
                </div>
                <button type="button" onClick={() => removeLinkedSetting(card.id)} aria-label={`移除 ${card.title}`}>×</button>
              </div>
            ))}
            {selectedLinkedCards.length === 0 && <p className={styles.emptyHint}>暂无设定引用</p>}
          </div>
        </Card>

        <Card variant="outline" className={styles.sideCard}>
          <h4>AI 引导建议（手动）</h4>
          <div className={styles.aiList}>
            {aiSuggestions.map((item) => (
              <div key={item.id} className={styles.aiItem}>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
                <div className={styles.aiActions}>
                  <Button type="button" size="sm" variant="secondary" onClick={() => applySuggestion(item)} disabled={item.status !== 'pending'}>
                    {item.status === 'accepted' ? '已采纳' : '采纳'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setAiSuggestions((prev) => prev.map((value) => (value.id === item.id ? { ...value, status: 'dismissed' } : value)))}
                    disabled={item.status !== 'pending'}
                  >
                    忽略
                  </Button>
                </div>
              </div>
            ))}
            {aiSuggestions.length === 0 && <p className={styles.emptyHint}>点击“手动触发 AI”获取推进建议</p>}
          </div>
        </Card>
      </Panel>
    </div>
  );
}
