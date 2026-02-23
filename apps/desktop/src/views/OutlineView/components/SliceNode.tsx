import { Handle, Position } from "@xyflow/react";
import type { NodeProps } from "@xyflow/react";
import { memo, useCallback } from "react";
import type { ID } from "../../../types/outline";

export interface SliceNodeData {
	sliceId: ID;
	title: string;
	narrativeTime?: string;
	isJunction: boolean;
	junctionSegmentId?: ID | null;
	lineColor: string;
	onClick?: (sliceId: ID) => void;
	[key: string]: unknown;
}

function SliceNodeComponent(props: NodeProps) {
	const data = props.data as SliceNodeData;
	const { sliceId, title, narrativeTime, isJunction, lineColor, onClick } = data;

	const handleClick = useCallback(() => {
		onClick?.(sliceId);
	}, [onClick, sliceId]);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				onClick?.(sliceId);
			}
		},
		[onClick, sliceId],
	);

	return (
		<button
			type="button"
			className={`slice-node ${isJunction ? "slice-node--junction" : ""}`}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
			style={{ "--line-color": lineColor } as React.CSSProperties}
		>
			<Handle
				type="target"
				position={Position.Left}
				className="slice-node__handle"
			/>
			<div className="slice-node__content">
				{isJunction && (
					<span className="slice-node__junction-badge" title="交汇段">
						⇌
					</span>
				)}
				<span className="slice-node__title">{title}</span>
				{narrativeTime && (
					<span className="slice-node__meta">{narrativeTime}</span>
				)}
			</div>
			<Handle
				type="source"
				position={Position.Right}
				className="slice-node__handle"
			/>
		</button>
	);
}

export const SliceNode = memo(SliceNodeComponent);
