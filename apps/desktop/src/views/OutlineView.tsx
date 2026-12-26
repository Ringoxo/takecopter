import { useCallback, useMemo, useState } from 'react';
import { Button, Card, Panel } from '../components/ui';
import type { SettingCard, TreeNode } from '../types';
import styles from './OutlineView.module.css';

interface OutlineViewProps {
  treeData: TreeNode[];
  settingCards: SettingCard[];
  onTreeChange: (tree: TreeNode[]) => void;
}

interface FlatNode {
  node: TreeNode;
  depth: number;
  parentId?: string;
}

const typeLabel: Record<TreeNode['type'], string> = {
  ep: 'EP',
  scene: 'SC',
  shot: 'SH',
  take: 'TK',
};

const typeColor: Record<TreeNode['type'], string> = {
  ep: '#ff5d87',
  scene: '#7c63ff',
  shot: '#3bd9ff',
  take: '#ffcf3a',
};

function cloneTree(nodes: TreeNode[]): TreeNode[] {
  return nodes.map((node) => ({ ...node, children: cloneTree(node.children) }));
}

function flattenVisible(nodes: TreeNode[], expanded: Set<string>, depth = 0, parentId?: string, acc: FlatNode[] = []): FlatNode[] {
  for (const node of nodes) {
    acc.push({ node, depth, parentId });
    if (node.children.length > 0 && expanded.has(node.id)) {
      flattenVisible(node.children, expanded, depth + 1, node.id, acc);
    }
  }
  return acc;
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

function createNode(type: TreeNode['type'], index: number): TreeNode {
  const idPrefix: Record<TreeNode['type'], string> = {
    ep: 'ep',
    scene: 'sc',
    shot: 'sh',
    take: 'tk',
  };

  return {
    id: `${idPrefix[type]}-${Date.now()}-${index}`,
    type,
    title: `新${typeLabel[type]}节点 ${index}`,
    children: [],
    ...(type === 'take' ? { isSelected: false } : {}),
  };
}

export function OutlineView({ treeData, settingCards, onTreeChange }: OutlineViewProps) {
  const [selectedId, setSelectedId] = useState(treeData[0]?.id ?? '');
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(() => {
    const value = new Set<string>();
    treeData.slice(0, 2).forEach((item) => {
      value.add(item.id);
    });
    return value;
  });

  const selectedNode = useMemo(() => {
    if (!selectedId) {
      return treeData[0] ?? null;
    }
    return findNode(treeData, selectedId) ?? treeData[0] ?? null;
  }, [selectedId, treeData]);

  const visibleNodes = useMemo(() => flattenVisible(treeData, expandedNodes), [expandedNodes, treeData]);

  const settingCandidates = useMemo(() => settingCards.slice(0, 6), [settingCards]);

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

  const commitTree = useCallback(
    (next: TreeNode[], selectedNodeId?: string) => {
      onTreeChange(next);
      if (selectedNodeId) {
        setSelectedId(selectedNodeId);
      }
    },
    [onTreeChange]
  );

  const addNode = useCallback(() => {
    const snapshot = cloneTree(treeData);
    if (!selectedNode) {
      const nextNode = createNode('ep', snapshot.length + 1);
      commitTree([nextNode, ...snapshot], nextNode.id);
      setExpandedNodes((prev) => new Set(prev).add(nextNode.id));
      return;
    }

    if (selectedNode.type === 'take') {
      const parent = findParent(snapshot, selectedNode.id);
      if (!parent) {
        return;
      }
      const count = parent.children.filter((node) => node.type === 'take').length + 1;
      const nextNode = createNode('take', count);
      const next = updateNode(snapshot, parent.id, (node) => ({ ...node, children: [...node.children, nextNode] }));
      commitTree(next, nextNode.id);
      return;
    }

    const nextTypeMap: Record<'ep' | 'scene' | 'shot', TreeNode['type']> = {
      ep: 'scene',
      scene: 'shot',
      shot: 'take',
    };
    const nextType = nextTypeMap[selectedNode.type];
    const count = selectedNode.children.filter((node) => node.type === nextType).length + 1;
    const nextNode = createNode(nextType, count);
    const next = updateNode(snapshot, selectedNode.id, (node) => ({ ...node, children: [...node.children, nextNode] }));
    setExpandedNodes((prev) => new Set(prev).add(selectedNode.id));
    commitTree(next, nextNode.id);
  }, [commitTree, selectedNode, treeData]);

  const renameSelected = useCallback(
    (value: string) => {
      if (!selectedNode) {
        return;
      }
      const next = value.trim();
      if (!next) {
        return;
      }
      commitTree(updateNode(cloneTree(treeData), selectedNode.id, (node) => ({ ...node, title: next })), selectedNode.id);
    },
    [commitTree, selectedNode, treeData]
  );

  return (
    <div className={styles.page}>
      <div className={styles.glowA} aria-hidden="true" />
      <div className={styles.glowB} aria-hidden="true" />
      <div className={styles.gridFx} aria-hidden="true" />

      <Panel side="left" width="320px" className={styles.leftRail}>
        <div className={styles.railHeader}>
          <div>
            <p className={styles.eyebrow}>Outline Graph</p>
            <h3>大纲分支网络</h3>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={addNode}>+ 节点</Button>
        </div>

        <div className={styles.graphArea}>
          <svg className={styles.pathLayer} viewBox={`0 0 320 ${Math.max(220, visibleNodes.length * 46)}`} preserveAspectRatio="none" aria-hidden="true">
            {visibleNodes
              .filter((item) => item.parentId)
              .map((item) => {
                const childIndex = visibleNodes.findIndex((row) => row.node.id === item.node.id);
                const parentIndex = visibleNodes.findIndex((row) => row.node.id === item.parentId);
                if (childIndex < 0 || parentIndex < 0) {
                  return null;
                }
                const startX = visibleNodes[parentIndex].depth * 24 + 20;
                const startY = parentIndex * 46 + 23;
                const endX = item.depth * 24 + 20;
                const endY = childIndex * 46 + 23;
                return (
                  <path
                    key={`${item.parentId}-${item.node.id}`}
                    d={`M ${startX} ${startY} C ${startX + 18} ${startY}, ${endX - 18} ${endY}, ${endX} ${endY}`}
                    className={styles.branchPath}
                  />
                );
              })}
          </svg>

          <nav className={styles.nodeList} aria-label="大纲节点列表">
            {visibleNodes.map(({ node, depth }) => {
              const hasChildren = node.children.length > 0;
              const isExpanded = expandedNodes.has(node.id);
              const active = selectedNode?.id === node.id;
              return (
                <div key={node.id} className={styles.nodeRow} style={{ paddingLeft: `${depth * 20 + 10}px` }}>
                  <div className={styles.nodeRowInner}>
                    {hasChildren ? (
                      <button
                        type="button"
                        className={`${styles.expandButton} ${isExpanded ? styles.expanded : ''}`}
                        onClick={() => toggleExpand(node.id)}
                        aria-label={isExpanded ? '折叠节点' : '展开节点'}
                      >
                        ▸
                      </button>
                    ) : (
                      <span className={styles.expandPlaceholder} />
                    )}

                    <button
                      type="button"
                      className={`${styles.nodeButton} ${active ? styles.activeNode : ''}`}
                      onClick={() => setSelectedId(node.id)}
                    >
                      <span className={styles.typeChip} style={{ backgroundColor: typeColor[node.type] }}>{typeLabel[node.type]}</span>
                      <span className={styles.nodeTitle}>{node.title}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </nav>
        </div>
      </Panel>

      <div className={styles.mainStage}>
        <header className={styles.hero}>
          <div>
            <p className={styles.eyebrow}>Future Story Lab</p>
            <h2>{selectedNode?.title ?? '请选择节点'}</h2>
          </div>
          <svg className={styles.heroVector} viewBox="0 0 220 80" aria-hidden="true">
            <defs>
              <linearGradient id="outlineGlowLine" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff5d87" />
                <stop offset="50%" stopColor="#7c63ff" />
                <stop offset="100%" stopColor="#3bd9ff" />
              </linearGradient>
            </defs>
            <circle cx="20" cy="40" r="6" fill="#ff5d87" />
            <circle cx="102" cy="20" r="6" fill="#7c63ff" />
            <circle cx="186" cy="52" r="6" fill="#3bd9ff" />
            <path d="M 20 40 C 46 28, 72 26, 102 20" stroke="url(#outlineGlowLine)" strokeWidth="3" fill="none" />
            <path d="M 102 20 C 136 26, 158 40, 186 52" stroke="url(#outlineGlowLine)" strokeWidth="3" fill="none" />
          </svg>
        </header>

        <div className={styles.cardGrid}>
          <Card variant="glass" className={styles.editorCard}>
            <h4>节点编辑</h4>
            <label htmlFor="outline-node-title">节点标题</label>
            <input
              id="outline-node-title"
              className={styles.input}
              value={selectedNode?.title ?? ''}
              onChange={(event) => renameSelected(event.target.value)}
              placeholder="输入节点标题"
            />

            <label htmlFor="outline-node-note">故事节拍</label>
            <textarea id="outline-node-note" className={styles.textarea} rows={7} placeholder="在这里写下节点节拍、冲突、情绪与镜头语言。" />

            <div className={styles.actionRow}>
              <Button type="button" variant="secondary" size="sm">生成分支建议</Button>
              <Button type="button" variant="ghost" size="sm">锚点建议</Button>
            </div>
          </Card>

          <Card variant="glass" className={styles.editorCard}>
            <h4>科技感提示卡</h4>
            <ul className={styles.tipsList}>
              <li>将分支线的“冲突节点”放在视觉中段，节奏更有爆发力。</li>
              <li>每条支线建议绑定一个核心角色设定，提升可追踪性。</li>
              <li>在主线每 3-5 个节点插入一次转折锚点，保持叙事张力。</li>
            </ul>
            <div className={styles.neonPills}>
              <span>主线强度</span>
              <span>支线冲突</span>
              <span>情绪峰值</span>
            </div>
          </Card>
        </div>
      </div>

      <Panel side="right" width="320px" className={styles.rightRail}>
        <div className={styles.railHeader}>
          <div>
            <p className={styles.eyebrow}>References</p>
            <h3>设定映射</h3>
          </div>
        </div>

        <Card variant="outline" className={styles.referenceCard}>
          <h4>关联设定</h4>
          <div className={styles.referenceList}>
            {settingCandidates.map((card) => (
              <div key={card.id} className={styles.referenceItem}>
                <span className={styles.referenceDot} style={{ backgroundColor: card.color }} />
                <div>
                  <strong>{card.title}</strong>
                  <small>{card.type}</small>
                </div>
              </div>
            ))}
            {settingCandidates.length === 0 && <p className={styles.emptyText}>暂无可引用设定卡</p>}
          </div>
          <Button type="button" variant="ghost" size="sm" className={styles.fullWidth}>添加设定引用</Button>
        </Card>

        <Card variant="outline" className={styles.referenceCard}>
          <h4>视觉氛围</h4>
          <div className={styles.vectorDeck}>
            <svg viewBox="0 0 240 120" aria-hidden="true">
              <defs>
                <linearGradient id="vectorDeckLine" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffcf3a" />
                  <stop offset="100%" stopColor="#7c63ff" />
                </linearGradient>
              </defs>
              <rect x="8" y="8" width="224" height="104" rx="12" fill="rgba(15,22,54,0.8)" stroke="rgba(255,255,255,0.24)" />
              <path d="M 24 90 C 64 32, 108 110, 150 48 C 170 20, 204 76, 220 58" stroke="url(#vectorDeckLine)" strokeWidth="3" fill="none" />
            </svg>
          </div>
        </Card>
      </Panel>
    </div>
  );
}
