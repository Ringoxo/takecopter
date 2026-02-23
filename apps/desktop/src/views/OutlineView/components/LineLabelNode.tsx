import type { NodeProps } from "@xyflow/react";
import { memo, useCallback } from "react";
import type { ID, LineType } from "../../../types/outline";

export interface LineLabelNodeData {
	lineId: ID;
	name: string;
	type: LineType;
	color: string;
	isOrphan: boolean;
	isActive: boolean;
	onClick?: (lineId: ID) => void;
	[key: string]: unknown;
}

function LineLabelNodeComponent(props: NodeProps) {
	const data = props.data as LineLabelNodeData;
	const { lineId, name, type, color, isOrphan, isActive, onClick } = data;

	const handleClick = useCallback(() => {
		onClick?.(lineId);
	}, [onClick, lineId]);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				onClick?.(lineId);
			}
		},
		[onClick, lineId],
	);

	return (
		<button
			type="button"
			className={`line-label-node ${isActive ? "line-label-node--active" : ""}`}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
			style={{ "--line-color": color } as React.CSSProperties}
		>
			<div className="line-label-node__color-bar" />
			<div className="line-label-node__content">
				<span className="line-label-node__name">{name}</span>
				<span className="line-label-node__type">
					{type === "MAIN" ? "主线" : "支线"}
				</span>
				{isOrphan && (
					<span className="line-label-node__orphan-tag">⚠ 孤儿</span>
				)}
			</div>
		</button>
	);
}

export const LineLabelNode = memo(LineLabelNodeComponent);
