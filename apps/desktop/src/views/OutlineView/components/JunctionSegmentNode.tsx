import { type NodeProps } from "@xyflow/react";
import { memo } from "react";
import styles from "./FlowCanvas.module.css";

export interface JunctionSegmentNodeData {
	segmentId: string;
	participatingLines: Array<{ id: string; name: string; color: string }>;
	sliceCount: number;
}

function JunctionSegmentNodeComponent(props: NodeProps) {
	const data = props.data as unknown as JunctionSegmentNodeData;
	const { segmentId, participatingLines, sliceCount } = data;

	return (
		<div className={styles.junctionSegmentNode}>
			<div className={styles.junctionSegmentBorder} />
			<div className={styles.junctionSegmentLabel}>
				<span className={styles.junctionSegmentId}>SEG-{segmentId.slice(0, 6)}</span>
				<span className={styles.junctionSegmentInfo}>
					{sliceCount} 切片 · {participatingLines.length} 线
				</span>
			</div>
			<div className={styles.junctionSegmentLines}>
				{participatingLines.slice(0, 3).map((line) => (
					<span
						key={line.id}
						className={styles.junctionSegmentLineDot}
						style={{ backgroundColor: line.color }}
						title={line.name}
					/>
				))}
				{participatingLines.length > 3 && (
					<span className={styles.junctionSegmentMore}>+{participatingLines.length - 3}</span>
				)}
			</div>
		</div>
	);
}

export const JunctionSegmentNode = memo(JunctionSegmentNodeComponent);
