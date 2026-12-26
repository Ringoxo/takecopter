export type OutlineId = string;

export type LineType = 'MAIN' | 'BRANCH';

export type SliceStatus = 'ATTACHED' | 'JUNCTIONED' | 'FLOATING' | 'ORPHANAGE' | 'TRASH' | 'PURGED';

export interface StoryLine {
  id: OutlineId;
  type: LineType;
  name: string;
  color: string;
  sourceLineId?: OutlineId;
  sourceSliceId?: OutlineId;
  isOrphan: boolean;
  originalSourceLineName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Slice {
  id: OutlineId;
  title: string;
  content: string;
  narrativeTime?: string;
  narrativeLocation?: string;
  narrativeCharacters?: string[];
  status: SliceStatus;
  referenceCount: number;
  trashedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LineSliceRef {
  id: OutlineId;
  lineId: OutlineId;
  sliceId: OutlineId;
  position: number;
  junctionSegmentId?: OutlineId | null;
  createdAt: string;
}

export interface JunctionSegment {
  id: OutlineId;
  participatingLineIds: OutlineId[];
  sliceOrder: OutlineId[];
  createdAt: string;
  updatedAt: string;
}

export interface OutlineDraft {
  id: OutlineId;
  lines: Record<OutlineId, StoryLine>;
  slices: Record<OutlineId, Slice>;
  lineSliceRefs: Record<OutlineId, LineSliceRef>;
  junctionSegments: Record<OutlineId, JunctionSegment>;
  cards: Record<string, unknown>;
  cardLinks: Record<string, unknown>;
  orphanageSliceIds: OutlineId[];
  floatingSliceIds: OutlineId[];
  trashSliceIds: OutlineId[];
  createdAt: string;
  updatedAt: string;
}

export interface ActiveContext {
  activeLineId: OutlineId | null;
  focusType: 'LINE' | 'SEGMENT';
  focusTargetId: OutlineId | null;
}

export interface OutlineSnapshot {
  id: OutlineId;
  name: string;
  source: 'USER' | 'AUTO_BACKUP';
  draftContent: OutlineDraft;
  createdAt: string;
}

export interface OutlineWorkspace {
  draft: OutlineDraft;
  activeContext: ActiveContext;
  snapshots: OutlineSnapshot[];
  handledIdempotencyKeys: string[];
  undoStack: OutlineDraft[];
  redoStack: OutlineDraft[];
}

export interface CreateMainLineOp {
  type: 'CreateMainLine';
  lineId?: OutlineId;
  name: string;
  color: string;
}

export interface CreateBranchLineOp {
  type: 'CreateBranchLine';
  lineId?: OutlineId;
  name: string;
  color: string;
  sourceLineId: OutlineId;
  sourceSliceId: OutlineId;
}

export interface SetActiveLineOp {
  type: 'SetActiveLine';
  lineId: OutlineId;
}

export interface CreateSliceOp {
  type: 'CreateSlice';
  sliceId?: OutlineId;
  title: string;
  content: string;
}

export interface LinkSliceToLineOp {
  type: 'LinkSliceToLine';
  lineId: OutlineId;
  sliceId: OutlineId;
  position?: number;
  junctionSegmentId?: OutlineId;
}

export interface CreateJunctionSegmentOp {
  type: 'CreateJunctionSegment';
  segmentId?: OutlineId;
  lineIds: OutlineId[];
  sliceIds: OutlineId[];
  initialOrder?: OutlineId[];
}

export interface JoinLineToSegmentOp {
  type: 'JoinLineToSegment';
  segmentId: OutlineId;
  lineId: OutlineId;
}

export interface DetachLineFromJunctionOp {
  type: 'DetachLineFromJunction';
  segmentId: OutlineId;
  lineId: OutlineId;
}

export interface BreakJunctionOp {
  type: 'BreakJunction';
  segmentId: OutlineId;
}

export interface DeleteStoryLineOp {
  type: 'DeleteStoryLine';
  lineId: OutlineId;
}

export interface RemoveSliceOp {
  type: 'RemoveSlice';
  lineId: OutlineId;
  sliceId: OutlineId;
}

export interface DeleteSliceOp {
  type: 'DeleteSlice';
  lineId: OutlineId;
  sliceId: OutlineId;
}

export interface UnlinkSliceFromLineOp {
  type: 'UnlinkSliceFromLine';
  lineId: OutlineId;
  sliceId: OutlineId;
}

export interface MoveSliceToOrphanageOp {
  type: 'MoveSliceToOrphanage';
  sliceId: OutlineId;
}

export interface MoveSliceToTrashOp {
  type: 'MoveSliceToTrash';
  sliceId: OutlineId;
}

export interface RestoreSliceToOrphanageOp {
  type: 'RestoreSliceToOrphanage';
  sliceId: OutlineId;
}

export interface PurgeSliceOp {
  type: 'PurgeSlice';
  sliceId: OutlineId;
}

export interface UpdateSliceContentOp {
  type: 'UpdateSliceContent';
  sliceId: OutlineId;
  patch: Partial<Pick<Slice, 'title' | 'content' | 'narrativeTime' | 'narrativeLocation' | 'narrativeCharacters'>>;
}

export type OutlineAtomicOperation =
  | CreateMainLineOp
  | CreateBranchLineOp
  | SetActiveLineOp
  | CreateSliceOp
  | LinkSliceToLineOp
  | CreateJunctionSegmentOp
  | JoinLineToSegmentOp
  | DetachLineFromJunctionOp
  | BreakJunctionOp
  | DeleteStoryLineOp
  | RemoveSliceOp
  | DeleteSliceOp
  | UnlinkSliceFromLineOp
  | MoveSliceToOrphanageOp
  | MoveSliceToTrashOp
  | RestoreSliceToOrphanageOp
  | PurgeSliceOp
  | UpdateSliceContentOp;

export interface OutlineCompositeTransaction {
  idempotencyKey: string;
  description: string;
  ops: OutlineAtomicOperation[];
}
