/**
 * 故事大纲叙事结构管理系统 — 类型定义
 * 基于 PRD v1.3（2026-02-22）
 * 
 * 设计原则：
 *  1. 所有跨线结构操作以"全成全败"事务提交
 *  2. 切片是可被多线共享的独立实体，通过 LineSliceRef 建立多对多关联
 *  3. 交汇段（JunctionSegment）是"切片共享结构"的显式容器
 *  4. 切片有独立生命周期，支持软删除（回收站），非切片对象直接物理删除
 *  5. 草稿（Draft）是唯一工作副本；版本快照是草稿某时刻的完整镜像
 */

// ──────────────────────────────────────────────────────────
// § 1 基础类型与枚举
// ──────────────────────────────────────────────────────────

/** 系统全局唯一 ID，采用 UUID v4 */
export type ID = string;

/** ISO 8601 时间戳字符串 */
export type ISODateString = string;

/**
 * 故事线类型。
 * 类型在创建时确定，后续不因结构变更而改变。
 */
export const LineType = {
  /** 主线：无前置依赖，作为叙事起点 */
  MAIN: 'MAIN',
  /** 支线：从某条故事线的某个切片派生而出 */
  BRANCH: 'BRANCH',
} as const;
export type LineType = typeof LineType[keyof typeof LineType];

/**
 * 切片的业务状态。
 * 状态机：
 *   ATTACHED / JUNCTIONED
 *       ↓ 从所有线移除（引用数归零）
 *   FLOATING
 *       ↓ 用户主动保留        ↓ 用户放入回收站
 *   ORPHANAGE              TRASH
 *       ↓ 保留区清理                ↓ 彻底删除
 *                          PURGED
 */
export const SliceStatus = {
  /** 在线：被至少 1 条故事线引用 */
  ATTACHED: 'ATTACHED',
  /** 交汇：被 2 条及以上故事线共享（隶属于交汇段） */
  JUNCTIONED: 'JUNCTIONED',
  /** 游离：不被任何故事线引用，但未被删除 */
  FLOATING: 'FLOATING',
  /** 保留区：游离切片中用户明确保留的集合 */
  ORPHANAGE: 'ORPHANAGE',
  /** 回收站：软删除，30 天后可彻底删除 */
  TRASH: 'TRASH',
  /** 彻底删除：不可恢复 */
  PURGED: 'PURGED',
} as const;
export type SliceStatus = typeof SliceStatus[keyof typeof SliceStatus];

/**
 * 设定卡类型（大纲专用）。
 * 用户可自定义扩展。
 */
export const OutlineCardType = {
  CHARACTER: 'CHARACTER',
  LOCATION: 'LOCATION',
  ORGANIZATION: 'ORGANIZATION',
  RULE: 'RULE',
  ITEM: 'ITEM',
  CUSTOM: 'CUSTOM',
} as const;
export type OutlineCardType = typeof OutlineCardType[keyof typeof OutlineCardType];

/**
 * 切片-设定卡关联类型。
 * 支持多选，支持用户自定义。
 */
export const CardLinkType = {
  APPEARS: 'APPEARS',
  MENTIONS: 'MENTIONS',
  CHANGES: 'CHANGES',
  FIRST_APPEARANCE: 'FIRST_APPEARANCE',
  DEATH: 'DEATH',
  TRANSFORM: 'TRANSFORM',
  LEAVES: 'LEAVES',
  CUSTOM: 'CUSTOM',
} as const;
export type CardLinkType = typeof CardLinkType[keyof typeof CardLinkType];

// ──────────────────────────────────────────────────────────
// § 2 核心实体
// ──────────────────────────────────────────────────────────

/**
 * 故事线实体。
 * 通过 LineSliceRef（多对多中间表）维护"线上的有序切片序列"。
 */
export interface StoryLine {
  id: ID;
  storyId: ID;
  type: LineType;
  name: string;
  color: string;

  /** 仅当 type === BRANCH 时有效 */
  sourceLineId?: ID;
  sourceSliceId?: ID;

  /** 孤儿支线标志 */
  isOrphan: boolean;
  originalSourceLineName?: string;

  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/**
 * 切片实体。
 * 切片是最小叙事单元，内容完全独立，可被多条线共享。
 */
export interface Slice {
  id: ID;
  storyId: ID;
  title: string;
  content: string;

  /** 叙事内时间 */
  narrativeTime?: string;
  /** 叙事发生地点 */
  narrativeLocation?: string;
  /** 叙事涉及人物 */
  narrativeCharacters?: string[];

  status: SliceStatus;

  /** 引用计数：当前被多少条故事线引用 */
  referenceCount: number;

  /** 回收站删除时间 */
  trashedAt?: ISODateString;

  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/**
 * 故事线与切片之间的多对多关联。
 * position 采用浮点数（fractional indexing），支持无需整体重排的高效插入。
 */
export interface LineSliceRef {
  id: ID;
  lineId: ID;
  sliceId: ID;
  /** 切片在该故事线中的顺序位置 */
  position: number;
  /** 若该切片属于某个交汇段，记录交汇段 ID */
  junctionSegmentId?: ID | null;
  createdAt: ISODateString;
  updatedAt?: ISODateString;
}

/**
 * 交汇故事段。
 * 是"2条及以上故事线共享的连续切片序列"的显式结构容器。
 */
export interface JunctionSegment {
  id: ID;
  storyId: ID;
  /** 参与此交汇段的故事线 ID 列表（≥ 2） */
  participatingLineIds: ID[];
  /** 段内切片的有序 ID 列表（≥ 1） */
  sliceOrder: ID[];
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/**
 * 设定卡实体（大纲专用）。
 */
export interface OutlineCard {
  id: ID;
  storyId: ID;
  type: OutlineCardType;
  customTypeName?: string;
  title: string;
  summary?: string;
  content?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/**
 * 切片与设定卡之间的多对多关联。
 */
export interface CardLink {
  id: ID;
  sliceId: ID;
  cardId: ID;
  linkType: CardLinkType;
  customLinkTypeName?: string;
  createdAt: ISODateString;
}

// ──────────────────────────────────────────────────────────
// § 3 上下文与焦点（会话级）
// ──────────────────────────────────────────────────────────

/**
 * 焦点对象类型。
 */
export type FocusType = 'LINE' | 'SEGMENT' | 'SLICE' | 'CARD' | null;

/**
 * 激活线与焦点状态（会话级，不持久化）。
 */
export interface ActiveContext {
  /** 当前激活线 ID */
  activeLineId: ID | null;
  /** 当前焦点对象类型 */
  focusType: FocusType;
  /** 焦点对象 ID */
  focusTargetId: ID | null;
}

// ──────────────────────────────────────────────────────────
// § 4 草稿、快照与撤销栈
// ──────────────────────────────────────────────────────────

/**
 * 草稿（Draft）——用户当前正在编辑的工作副本。
 */
export interface OutlineDraft {
  id: ID;
  storyId: ID;
  
  /** 故事线表 */
  lines: Record<ID, StoryLine>;
  /** 切片表 */
  slices: Record<ID, Slice>;
  /** 线-切片引用表 */
  lineSliceRefs: Record<ID, LineSliceRef>;
  /** 交汇段表 */
  junctionSegments: Record<ID, JunctionSegment>;
  /** 设定卡表 */
  cards: Record<ID, OutlineCard>;
  /** 设定卡关联表 */
  cardLinks: Record<ID, CardLink>;

  /** 保留区切片 ID 集合 */
  orphanageSliceIds: ID[];
  /** 游离切片 ID 集合 */
  floatingSliceIds: ID[];
  /** 回收站切片 ID 集合 */
  trashSliceIds: ID[];

  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/**
 * 版本快照（Snapshot）。
 */
export interface OutlineSnapshot {
  id: ID;
  storyId: ID;
  name: string;
  source: 'USER' | 'AUTO_BACKUP';
  /** 快照完整包含的草稿内容（JSON 序列化） */
  draftContentJson: string;
  createdAt: ISODateString;
}

/**
 * 撤销/重做历史栈（会话级）。
 */
export interface UndoRedoStack {
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
}

export interface HistoryEntry {
  description: string;
  /** 操作前的草稿快照（JSON 序列化） */
  beforeStateJson: string;
  createdAt: ISODateString;
}

// ──────────────────────────────────────────────────────────
// § 5 操作参数类型
// ──────────────────────────────────────────────────────────

/**
 * 切片插入位置。
 */
export interface InsertPosition {
  type: 'AFTER_SLICE' | 'BEFORE_SLICE' | 'END_OF_LINE' | 'START_OF_LINE';
  referenceSliceId?: ID;
}

// ──────────────────────────────────────────────────────────
// § 6 原子操作类型
// ──────────────────────────────────────────────────────────

/** 设置激活线 */
export interface OpSetActiveLine {
  type: 'SetActiveLine';
  lineId: ID;
}

/** 创建主线 */
export interface OpCreateMainLine {
  type: 'CreateMainLine';
  name: string;
  color: string;
}

/** 创建支线 */
export interface OpCreateBranchLine {
  type: 'CreateBranchLine';
  name: string;
  color: string;
  sourceLineId: ID;
  sourceSliceId: ID;
}

/** 删除故事线 */
export interface OpDeleteLine {
  type: 'DeleteLine';
  lineId: ID;
}

/** 标记孤儿支线 */
export interface OpMarkAsOrphanBranch {
  type: 'MarkAsOrphanBranch';
  lineId: ID;
  originalSourceLineName: string;
}

/** 创建切片 */
export interface OpCreateSlice {
  type: 'CreateSlice';
  title: string;
  content: string;
  narrativeTime?: string;
  narrativeLocation?: string;
  narrativeCharacters?: string[];
}

/** 克隆切片 */
export interface OpCloneSlice {
  type: 'CloneSlice';
  sliceId: ID;
}

/** 将切片关联到故事线 */
export interface OpLinkSliceToLine {
  type: 'LinkSliceToLine';
  lineId: ID;
  sliceId: ID;
  insertPosition: InsertPosition;
  junctionSegmentId?: ID;
}

/** 从故事线移除切片引用 */
export interface OpUnlinkSliceFromLine {
  type: 'UnlinkSliceFromLine';
  lineId: ID;
  sliceId: ID;
}

/** 重排普通切片 */
export interface OpReorderSliceInLine {
  type: 'ReorderSliceInLine';
  lineId: ID;
  sliceId: ID;
  newPosition: InsertPosition;
}

/** 更新切片内容 */
export interface OpUpdateSliceContent {
  type: 'UpdateSliceContent';
  sliceId: ID;
  patch: Partial<Pick<Slice, 'title' | 'content' | 'narrativeTime' | 'narrativeLocation' | 'narrativeCharacters'>>;
}

/** 创建交汇段 */
export interface OpCreateJunctionSegment {
  type: 'CreateJunctionSegment';
  lineIds: ID[];
  sliceIds: ID[];
  initialOrder: ID[];
}

/** 从交汇段移除切片 */
export interface OpRemoveSliceFromJunction {
  type: 'RemoveSliceFromJunction';
  segmentId: ID;
  sliceId: ID;
}

/** 交汇段内切片重排 */
export interface OpReorderSliceInJunction {
  type: 'ReorderSliceInJunction';
  segmentId: ID;
  sliceId: ID;
  newPosition: InsertPosition;
}

/** 将指定线从交汇段整段剥离 */
export interface OpDetachLineFromJunction {
  type: 'DetachLineFromJunction';
  segmentId: ID;
  lineId: ID;
}

/** 解散交汇段结构 */
export interface OpDissolveJunction {
  type: 'DissolveJunction';
  segmentId: ID;
}

/** 将故事线接入已有交汇段 */
export interface OpJoinLineToSegment {
  type: 'JoinLineToSegment';
  segmentId: ID;
  lineId: ID;
  insertPositionInLine: InsertPosition;
}

/** 将切片移入游离态 */
export interface OpMoveSliceToFloating {
  type: 'MoveSliceToFloating';
  sliceId: ID;
}

/** 将切片放入保留区 */
export interface OpMoveSliceToOrphanage {
  type: 'MoveSliceToOrphanage';
  sliceId: ID;
}

/** 将切片移入回收站 */
export interface OpMoveSliceToTrash {
  type: 'MoveSliceToTrash';
  sliceId: ID;
}

/** 从回收站恢复切片至保留区 */
export interface OpRestoreSliceToOrphanage {
  type: 'RestoreSliceToOrphanage';
  sliceId: ID;
}

/** 彻底删除切片 */
export interface OpPurgeSlice {
  type: 'PurgeSlice';
  sliceId: ID;
}

/** 创建设定卡 */
export interface OpCreateCard {
  type: 'CreateCard';
  cardType: OutlineCardType;
  customTypeName?: string;
  title: string;
  summary?: string;
  content?: string;
}

/** 更新设定卡内容 */
export interface OpUpdateCard {
  type: 'UpdateCard';
  cardId: ID;
  patch: Partial<Pick<OutlineCard, 'title' | 'summary' | 'content' | 'type' | 'customTypeName'>>;
}

/** 删除设定卡 */
export interface OpDeleteCard {
  type: 'DeleteCard';
  cardId: ID;
}

/** 在切片上添加设定卡关联 */
export interface OpAddCardLink {
  type: 'AddCardLink';
  sliceId: ID;
  cardId: ID;
  linkType: CardLinkType;
  customLinkTypeName?: string;
}

/** 移除切片上的设定卡关联 */
export interface OpRemoveCardLink {
  type: 'RemoveCardLink';
  sliceId: ID;
  cardId: ID;
  linkType: CardLinkType;
}

/** 保存版本快照 */
export interface OpSaveSnapshot {
  type: 'SaveSnapshot';
  name: string;
}

/** 恢复版本快照 */
export interface OpRestoreSnapshot {
  type: 'RestoreSnapshot';
  snapshotId: ID;
}

/** 撤销 */
export interface OpUndo {
  type: 'Undo';
}

/** 重做 */
export interface OpRedo {
  type: 'Redo';
}

/** 所有原子操作的联合类型 */
export type AtomicOperation =
  | OpSetActiveLine
  | OpCreateMainLine
  | OpCreateBranchLine
  | OpDeleteLine
  | OpMarkAsOrphanBranch
  | OpCreateSlice
  | OpCloneSlice
  | OpLinkSliceToLine
  | OpUnlinkSliceFromLine
  | OpReorderSliceInLine
  | OpUpdateSliceContent
  | OpCreateJunctionSegment
  | OpRemoveSliceFromJunction
  | OpReorderSliceInJunction
  | OpDetachLineFromJunction
  | OpDissolveJunction
  | OpJoinLineToSegment
  | OpMoveSliceToFloating
  | OpMoveSliceToOrphanage
  | OpMoveSliceToTrash
  | OpRestoreSliceToOrphanage
  | OpPurgeSlice
  | OpCreateCard
  | OpUpdateCard
  | OpDeleteCard
  | OpAddCardLink
  | OpRemoveCardLink
  | OpSaveSnapshot
  | OpRestoreSnapshot
  | OpUndo
  | OpRedo;

// ──────────────────────────────────────────────────────────
// § 7 复合事务
// ──────────────────────────────────────────────────────────

/**
 * 通用复合事务容器（全成全败）。
 */
export interface CompositeTransaction {
  idempotencyKey: string;
  description: string;
  ops: AtomicOperation[];
}

// ──────────────────────────────────────────────────────────
// § 8 视图状态
// ──────────────────────────────────────────────────────────

/**
 * 画布视图模式。
 */
export type CanvasViewMode = 'overview' | 'focus';

/**
 * 编辑区模式。
 */
export type EditZoneMode = 'normal' | 'junction';

/**
 * 大纲视图状态。
 */
export interface OutlineViewState {
  /** 当前故事 ID */
  storyId: ID | null;
  /** 激活上下文 */
  activeContext: ActiveContext;
  /** 画布视图模式 */
  canvasViewMode: CanvasViewMode;
  /** 画布缩放比例 */
  canvasZoom: number;
  /** 编辑区模式 */
  editZoneMode: EditZoneMode;
  /** 当前选中的交汇段 ID（段内编辑时） */
  activeSegmentId: ID | null;
  /** 右栏是否展开 */
  rightPanelOpen: boolean;
  /** 编辑区是否展开 */
  editZoneOpen: boolean;
  /** 编辑区高度 */
  editZoneHeight: number;
}

// ──────────────────────────────────────────────────────────
// § 9 派生数据类型
// ──────────────────────────────────────────────────────────

/**
 * 故事线上的切片序列（用于时间线渲染）。
 */
export interface LineSliceSequence {
  lineId: ID;
  line: StoryLine;
  slices: Array<{
    slice: Slice;
    ref: LineSliceRef;
    isJunction: boolean;
    junctionSegmentId?: ID;
  }>;
}

/**
 * 交汇段详情（用于 UI 展示）。
 */
export interface JunctionSegmentDetail {
  segment: JunctionSegment;
  participatingLines: StoryLine[];
  slices: Slice[];
}

/**
 * 设定卡追溯信息。
 */
export interface CardTraceInfo {
  card: OutlineCard;
  links: Array<{
    link: CardLink;
    slice: Slice;
    lineIds: ID[];
  }>;
}
