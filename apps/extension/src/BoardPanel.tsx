import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type DragEventHandler,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  GripVertical,
  Layers,
  MoreHorizontal,
  Plus,
  Trash2,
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
  remove?: () => void;
  menu: boolean;
  toggleMenu: () => void;
  dragBoard?: DragEventHandler<HTMLElement>;
  endDrag: () => void;
  drop?: DragEventHandler<HTMLElement>;
  writableBoard: boolean;
};
export function BoardPanel(p: Props) {
  const boardRef = useRef<HTMLElement>(null);
  const clickTimer = useRef<number>();
  const dragActive = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [dropTarget, setDropTarget] = useState(false);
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

  const startBoardDrag = (e: DragEvent<HTMLElement>) => {
    if (!p.dragBoard) return;
    if (
      e.target instanceof Element &&
      e.target.closest(
        ".card, .menu, .board-add, .board-more, .show-links, .empty-board-add, a, input",
      )
    ) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    p.dragBoard(e);
    if (boardRef.current && e.dataTransfer?.setDragImage) {
      const rect = boardRef.current.getBoundingClientRect();
      const ox = Math.max(16, Math.min(rect.width - 16, e.clientX - rect.left));
      const oy = Math.max(12, Math.min(48, e.clientY - rect.top));
      e.dataTransfer.setDragImage(boardRef.current, ox, oy);
    }
    dragActive.current = true;
    requestAnimationFrame(() => {
      if (dragActive.current) setDragging(true);
    });
  };

  const stopBoardDrag = (e: DragEvent<HTMLElement>) => {
    e.stopPropagation();
    dragActive.current = false;
    setDragging(false);
    p.endDrag();
  };

  const blockActionDrag: DragEventHandler<HTMLElement> = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <section
      ref={boardRef}
      className={
        "board" +
        (dragging ? " is-dragging" : "") +
        (!dragging && dropTarget ? " is-drop-target" : "")
      }
      aria-label={p.name + " board"}
      draggable={!!p.dragBoard}
      onDragStart={startBoardDrag}
      onDragEnd={stopBoardDrag}
      onDragOver={
        p.drop
          ? (e) => {
              e.preventDefault();
              if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
              if (!dragging) setDropTarget(true);
            }
          : undefined
      }
      onDragLeave={
        p.drop
          ? (e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDropTarget(false);
              }
            }
          : undefined
      }
      onDrop={
        p.drop
          ? (e) => {
              setDropTarget(false);
              p.drop?.(e);
            }
          : undefined
      }
    >
      <div className="board-head">
        {p.dragBoard && (
          <span
            className="board-grip"
            title="Drag board to reorder"
            aria-hidden="true"
          >
            <GripVertical size={14} />
          </span>
        )}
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
          onDragStart={startBoardDrag}
          onDragEnd={stopBoardDrag}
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
            draggable={false}
            onDragStart={blockActionDrag}
            onClick={p.add}
          >
            <Plus size={15} />
          </button>
        )}
        {(p.launch || p.moveUp || p.remove) && (
          <div className="menu-anchor">
            <button
              type="button"
              className="board-more"
              aria-label={"Board actions for " + p.name}
              title="Board actions"
              aria-expanded={p.menu}
              draggable={false}
              onDragStart={blockActionDrag}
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
                {p.remove && (
                  <>
                    {(p.launch || p.moveUp) && <hr />}
                    <button
                      type="button"
                      className="menu-danger"
                      onClick={p.remove}
                    >
                      <Trash2 size={15} />
                      Delete board
                    </button>
                  </>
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
            <button
              type="button"
              className="empty-board-add"
              draggable={false}
              onDragStart={blockActionDrag}
              onClick={p.add}
            >
              <Plus size={14} />
              Add a link
            </button>
          )}
        </BoardDropZone>
      )}
    </section>
  );
}
