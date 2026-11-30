import { useEffect, useRef, type ReactNode, type DragEventHandler } from "react";
import {
  ChevronDown,
  GripVertical,
  Layers,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import { BoardDropZone } from "./drag";

type Props = {
  id: string;
  name: string;
  count: number;
  collapsed: boolean;
  children: ReactNode;
  toggle: () => void;
  add?: () => void;
  launch?: () => void;
  moveUp?: () => void;
  menu: boolean;
  toggleMenu: () => void;
  dragBoard?: DragEventHandler;
  endDrag: () => void;
  drop?: DragEventHandler;
  writableBoard: boolean;
};
export function BoardPanel(p: Props) {
  const clickTimer = useRef<number>();
  useEffect(() => () => clearTimeout(clickTimer.current), []);

  const handleTitleClick = () => {
    if (!p.launch) {
      p.toggle();
      return;
    }
    clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      p.toggle();
    }, 180);
  };

  const handleTitleDoubleClick = () => {
    clearTimeout(clickTimer.current);
    p.launch?.();
  };

  return (
    <section
      className="board"
      aria-label={p.name + " board"}
      onDragOver={p.drop ? (e) => e.preventDefault() : undefined}
      onDrop={p.drop}
    >
      <div className="board-head">
        <button
          type="button"
          className="board-title"
          aria-expanded={!p.collapsed}
          title={
            (p.collapsed ? "Expand " : "Collapse ") +
            p.name +
            (p.launch ? " · Double-click to open all links" : "")
          }
          onClick={handleTitleClick}
          onDoubleClick={p.launch ? handleTitleDoubleClick : undefined}
          draggable={!!p.dragBoard}
          onDragStart={p.dragBoard}
          onDragEnd={p.endDrag}
        >
          <span className="board-title-text">{p.name}</span>
          <span className="board-count" aria-hidden="true">
            {p.count}
          </span>
          <ChevronDown className="fold-indicator" size={13} />
        </button>
        {p.add && (
          <button
            type="button"
            className="board-add"
            aria-label={"Add bookmark to " + p.name}
            title="Add bookmark to this board"
            onClick={p.add}
          >
            <Plus size={15} />
          </button>
        )}
        {(p.launch || p.moveUp) && (
          <div className="menu-anchor">
            <button
              type="button"
              className="board-more"
              aria-label={"Board actions for " + p.name}
              title="Board actions"
              aria-expanded={p.menu}
              onClick={p.toggleMenu}
            >
              <MoreHorizontal size={16} />
            </button>
            {p.menu && (
              <div className="menu">
                {p.launch && (
                  <button type="button" onClick={p.launch}>
                    <Layers size={15} />
                    Open board links
                  </button>
                )}
                {p.moveUp && (
                  <button type="button" onClick={p.moveUp}>
                    <GripVertical size={15} />
                    Move board up
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {!p.collapsed && (
        <BoardDropZone id={"board:" + p.id} enabled={p.writableBoard}>
          {p.children}
          {p.count === 0 && p.add && (
            <button type="button" className="empty-board-add" onClick={p.add}>
              <Plus size={14} />
              Add a link
            </button>
          )}
        </BoardDropZone>
      )}
    </section>
  );
}
