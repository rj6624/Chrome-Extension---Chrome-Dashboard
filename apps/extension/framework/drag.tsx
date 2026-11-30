import React from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  closestCenter,
  pointerWithin,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
export const nativeDrag = false;
export function DragSurface({
  children,
  onMove,
}: {
  children: React.ReactNode;
  onMove: (from: string, to: string) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) => {
        if (!args.pointerCoordinates) return closestCenter(args);
        const hits = pointerWithin(args);
        return hits.sort((a, b) => Number(String(a.id).startsWith("board:")) - Number(String(b.id).startsWith("board:")));
      }}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id)
          onMove(String(active.id), String(over.id));
      }}
    >
      {children}
    </DndContext>
  );
}
export function DragItem({
  children,
  id,
  enabled,
}: {
  children: React.ReactNode;
  id: string;
  enabled: boolean;
}) {
  const item = useDraggable({ id, disabled: !enabled }),
    target = useDroppable({ id, disabled: !enabled });
  return (
    <div
      className={"drag-item" + (target.isOver ? " drag-over" : "")}
      ref={(node) => {
        item.setNodeRef(node);
        target.setNodeRef(node);
      }}
    >
      {children}
      {enabled && (
        <button
          className="drag-handle"
          {...item.attributes}
          {...item.listeners}
          ref={item.setActivatorNodeRef}
          aria-label="Reorder bookmark"
        >
          <GripVertical size={14} />
        </button>
      )}
    </div>
  );
}

export function BoardDropZone({ id, enabled, children }: { id: string; enabled: boolean; children: React.ReactNode }) {
  const target = useDroppable({ id, disabled: !enabled });
  return <div ref={target.setNodeRef} className={target.isOver ? "drag-over" : undefined}>{children}</div>;
}
