import {
	Background,
	BackgroundVariant,
	type Edge,
	MarkerType,
	type Node,
	ReactFlow,
	ReactFlowProvider,
	useEdgesState,
	useNodesState,
	useReactFlow,
	type Viewport,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import "@xyflow/react/dist/style.css";

import type { ID, LineSliceRef, Slice } from "../../../types/outline";
import { useCanvasControlOptional } from "../CanvasControlContext";
import useOutline from "../useOutline";
import styles from "./FlowCanvas.module.css";
import { JunctionSegmentNode, type JunctionSegmentNodeData } from "./JunctionSegmentNode";
import { LineLabelNode, type LineLabelNodeData } from "./LineLabelNode";
import { SliceNode, type SliceNodeData } from "./SliceNode";

const LANE_HEIGHT = 80;
const LANE_GAP = 8;
const LABEL_WIDTH = 140;
const SLICE_WIDTH = 90;
const SLICE_GAP = 12;
const PADDING = 24;
const JUNCTION_PADDING = 8;

const nodeTypes = {
	slice: SliceNode,
	lineLabel: LineLabelNode,
	junctionSegment: JunctionSegmentNode,
};

function FlowCanvasInner() {
	const {
		draft,
		viewState,
		focusSlice,
		focusLine,
		setActiveLine,
		updateViewState,
		createMainLine,
	} = useOutline();

	const canvasControl = useCanvasControlOptional();
	const flowInstance = useReactFlow();
	const initialFitDone = useRef(false);

	useEffect(() => {
		if (canvasControl) {
			canvasControl.registerFlowInstance({
				fitView: (opts) => flowInstance.fitView(opts),
				zoomIn: (opts) => flowInstance.zoomIn(opts),
				zoomOut: (opts) => flowInstance.zoomOut(opts),
				setViewport: (vp) => flowInstance.setViewport(vp),
				getViewport: () => flowInstance.getViewport(),
			});
			return () => canvasControl.unregisterFlowInstance();
		}
		return undefined;
	}, [canvasControl, flowInstance]);

	const displayLines = useMemo(() => {
		const allLines = Object.values(draft.lines).sort((a, b) => {
			if (a.type === "MAIN" && b.type !== "MAIN") return -1;
			if (a.type !== "MAIN" && b.type === "MAIN") return 1;
			return a.createdAt.localeCompare(b.createdAt);
		});

		if (viewState.canvasViewMode === "focus" && viewState.activeContext.activeLineId) {
			return allLines.filter((line) => line.id === viewState.activeContext.activeLineId);
		}

		return allLines;
	}, [draft.lines, viewState.canvasViewMode, viewState.activeContext.activeLineId]);

	const getLineSlices = useCallback(
		(lineId: ID): Array<{ slice: Slice; ref: LineSliceRef }> => {
			const refs = Object.values(draft.lineSliceRefs)
				.filter((ref) => ref.lineId === lineId)
				.sort((a, b) => a.position - b.position);

			return refs
				.map((ref) => {
					const slice = draft.slices[ref.sliceId];
					return slice ? { slice, ref } : null;
				})
				.filter(
					(item): item is { slice: Slice; ref: LineSliceRef } => item !== null,
				);
		},
		[draft.lineSliceRefs, draft.slices],
	);

	const nodes = useMemo(() => {
		const nodeList: Node[] = [];
		const junctionSegmentBounds: Map<ID, {
			minX: number;
			maxX: number;
			minY: number;
			maxY: number;
			lineIds: Set<ID>;
			sliceCount: number;
		}> = new Map();

		displayLines.forEach((line, lineIndex) => {
			const y = lineIndex * (LANE_HEIGHT + LANE_GAP) + PADDING;

			nodeList.push({
				id: `label-${line.id}`,
				type: "lineLabel",
				position: { x: PADDING, y },
				data: {
					lineId: line.id,
					name: line.name,
					type: line.type,
					color: line.color,
					isOrphan: line.isOrphan,
					isActive: viewState.activeContext.activeLineId === line.id,
					onClick: (id: ID) => {
						setActiveLine(id);
						focusLine(id);
						updateViewState({ editZoneOpen: true, rightPanelOpen: true });
					},
				} satisfies LineLabelNodeData,
				draggable: false,
				selectable: false,
			});

			const lineSlices = getLineSlices(line.id);
			lineSlices.forEach(({ slice, ref }, sliceIndex) => {
				const x =
					PADDING +
					LABEL_WIDTH +
					PADDING +
					sliceIndex * (SLICE_WIDTH + SLICE_GAP);
				const isJunction = Boolean(ref.junctionSegmentId);

				nodeList.push({
					id: `slice-${slice.id}-${line.id}`,
					type: "slice",
					position: { x, y },
					data: {
						sliceId: slice.id,
						title: slice.title,
						narrativeTime: slice.narrativeTime,
						isJunction,
						junctionSegmentId: ref.junctionSegmentId,
						lineColor: line.color,
						onClick: (id: ID) => {
							focusSlice(id);
							updateViewState({ rightPanelOpen: true });
						},
					} satisfies SliceNodeData,
					draggable: false,
					selectable: false,
				});

				if (ref.junctionSegmentId) {
					const bounds = junctionSegmentBounds.get(ref.junctionSegmentId);
					const sliceRight = x + SLICE_WIDTH;
					const sliceBottom = y + 60;

					if (bounds) {
						bounds.minX = Math.min(bounds.minX, x);
						bounds.maxX = Math.max(bounds.maxX, sliceRight);
						bounds.minY = Math.min(bounds.minY, y);
						bounds.maxY = Math.max(bounds.maxY, sliceBottom);
						bounds.lineIds.add(line.id);
						bounds.sliceCount += 1;
					} else {
						junctionSegmentBounds.set(ref.junctionSegmentId, {
							minX: x,
							maxX: sliceRight,
							minY: y,
							maxY: sliceBottom,
							lineIds: new Set([line.id]),
							sliceCount: 1,
						});
					}
				}
			});
		});

		junctionSegmentBounds.forEach((bounds, segmentId) => {
			const segment = draft.junctionSegments[segmentId];
			if (!segment) return;

			const participatingLines = Array.from(bounds.lineIds)
				.map((lineId) => {
					const line = draft.lines[lineId];
					return line ? { id: line.id, name: line.name, color: line.color } : null;
				})
				.filter((l): l is { id: ID; name: string; color: string } => l !== null);

			const width = bounds.maxX - bounds.minX + JUNCTION_PADDING * 2;
			const height = bounds.maxY - bounds.minY + JUNCTION_PADDING * 2 + 44;

			nodeList.unshift({
				id: `junction-${segmentId}`,
				type: "junctionSegment",
				position: {
					x: bounds.minX - JUNCTION_PADDING,
					y: bounds.minY - JUNCTION_PADDING - 28,
				},
				data: {
					segmentId,
					participatingLines,
					sliceCount: bounds.sliceCount,
				} satisfies JunctionSegmentNodeData,
				draggable: false,
				selectable: false,
				width,
				height,
			});
		});

		return nodeList;
	}, [
		displayLines,
		getLineSlices,
		viewState.activeContext.activeLineId,
		setActiveLine,
		focusLine,
		focusSlice,
		updateViewState,
		draft.junctionSegments,
		draft.lines,
	]);

	const edges = useMemo(() => {
		const edgeList: Edge[] = [];

		displayLines.forEach((line) => {
			const lineSlices = getLineSlices(line.id);

			for (let i = 0; i < lineSlices.length - 1; i++) {
				const currentSlice = lineSlices[i].slice;
				const nextSlice = lineSlices[i + 1].slice;

				edgeList.push({
					id: `edge-${currentSlice.id}-${nextSlice.id}-${line.id}`,
					source: `slice-${currentSlice.id}-${line.id}`,
					target: `slice-${nextSlice.id}-${line.id}`,
					type: "smoothstep",
					animated: false,
					style: {
						stroke: line.color,
						strokeWidth: 2,
					},
					markerEnd: {
						type: MarkerType.ArrowClosed,
						color: line.color,
						width: 12,
						height: 12,
					},
				});
			}
		});

		return edgeList;
	}, [displayLines, getLineSlices]);

	const [nodesState, setNodes, onNodesChange] = useNodesState(nodes);
	const [edgesState, setEdges, onEdgesChange] = useEdgesState(edges);

	useEffect(() => {
		setNodes(nodes);
		setEdges(edges);
	}, [nodes, edges, setNodes, setEdges]);

	useEffect(() => {
		if (displayLines.length > 0 && !initialFitDone.current) {
			const timer = setTimeout(() => {
				flowInstance.fitView({
					padding: 0.2,
					minZoom: 0.25,
					maxZoom: 1,
				});
				initialFitDone.current = true;
			}, 100);
			return () => clearTimeout(timer);
		}
		return undefined;
	}, [displayLines.length, flowInstance]);

	const handleCreateFirstLine = useCallback(() => {
		const colors = [
			"#E57373",
			"#64B5F6",
			"#81C784",
			"#FFD54F",
			"#BA68C8",
			"#4DD0E1",
		];
		const randomColor = colors[Math.floor(Math.random() * colors.length)];
		const line = createMainLine("新主线", randomColor);
		setActiveLine(line.id);
		updateViewState({ editZoneOpen: true });
	}, [createMainLine, setActiveLine, updateViewState]);

	if (displayLines.length === 0) {
		return (
			<div className={styles.canvas}>
				<div className={styles.emptyCanvas}>
					<p>暂无故事线</p>
					<button
						type="button"
						className={styles.createBtn}
						onClick={handleCreateFirstLine}
					>
						创建第一条主线
					</button>
				</div>
				<button type="button" className={styles.fab} title="新建切片">
					+
				</button>
			</div>
		);
	}

	return (
		<div className={styles.canvas}>
			<ReactFlow
				nodes={nodesState}
				edges={edgesState}
				onNodesChange={onNodesChange}
				onEdgesChange={onEdgesChange}
				nodeTypes={nodeTypes}
				fitView
				fitViewOptions={{ padding: 0.2, minZoom: 0.25, maxZoom: 1 }}
				minZoom={0.25}
				maxZoom={4}
				defaultViewport={{ x: 0, y: 0, zoom: viewState.canvasZoom }}
				onMoveEnd={(_event: MouseEvent | TouchEvent | null, viewport: Viewport) => {
					updateViewState({ canvasZoom: viewport.zoom });
				}}
				panOnScroll
				selectionOnDrag={false}
				panOnDrag
				preventScrolling={false}
				nodesDraggable={false}
				nodesConnectable={false}
				elementsSelectable={false}
				proOptions={{ hideAttribution: true }}
			>
				<Background
					variant={BackgroundVariant.Dots}
					gap={20}
					size={1}
					color="var(--slate-300)"
				/>
			</ReactFlow>
			<button type="button" className={styles.fab} title="新建切片">
				+
			</button>
		</div>
	);
}

export function FlowCanvas() {
	return (
		<ReactFlowProvider>
			<FlowCanvasInner />
		</ReactFlowProvider>
	);
}
