// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  defaults,
  blankFields,
  HOME,
  INBOX,
  stamp,
} from "../../packages/domain";
vi.mock("../../apps/extension/src/config", () => ({
  configured: false,
  portal: () => "#account",
  config: {
    origin: "https://example.invalid",
    issuer: "fixture",
    audience: "extension",
    keys: {},
  },
}));
vi.mock("../../apps/extension/src/db", () => ({
  add: vi.fn().mockRejectedValue(Error("Save failed: storage quota reached")),
  change: vi.fn(),
  order: (a: { position: number; id: string }, b: { position: number; id: string }) =>
    a.position - b.position || a.id.localeCompare(b.id),
}));
import { Editor } from "../../apps/extension/src/ui";
import { SiteMark } from "../../apps/extension/src/SiteMark";
import { WorkspaceBar } from "../../apps/extension/src/WorkspaceBar";
import { BoardPanel } from "../../apps/extension/src/BoardPanel";
import {
  DEFAULT_FOCUS_WIDGETS,
  FocusDock,
  usePomodoroTimer,
  type FocusWidgetId,
  type FocusWidgetsState,
} from "../../apps/extension/src/FocusDock";
afterEach(() => {
  cleanup();
  localStorage.clear();
});
it("keeps form text after failed persistence and does not report success", async () => {
  const done = vi.fn(),
    data = {
      preferences: defaults,
      spaces: [{ id: HOME, name: "Workspace", ...stamp() }],
      boards: [
        {
          id: INBOX,
          name: "Inbox",
          spaceId: HOME,
          collapsed: false,
          ...stamp(),
        },
      ],
      bookmarks: [],
    };
  render(
    <Editor
      data={data}
      initial={{ ...blankFields(), title: "Draft", url: "https://example.com" }}
      done={done}
    />,
  );
  fireEvent.change(screen.getByLabelText("Note"), {
    target: { value: "Keep this draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save bookmark" }));
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain("storage quota"),
  );
  expect((screen.getByLabelText("Note") as HTMLTextAreaElement).value).toBe(
    "Keep this draft",
  );
  expect(done).not.toHaveBeenCalled();
});

it("renders bundled brand SVG or smart domain initials without generic subdomain letters", () => {
  const { container, rerender } = render(
    <SiteMark domain="in.pinterest.com" url="https://in.pinterest.com/" />,
  );
  expect(container.querySelector(".site-mark.red svg")).not.toBeNull();
  expect(container.textContent).toBe("");

  rerender(<SiteMark domain="www.fieo.org" url="https://www.fieo.org/" />);
  expect(container.textContent).toBe("F");

  rerender(<SiteMark domain="www.xe.com" url="https://www.xe.com/" />);
  expect(container.textContent).toBe("X");

  rerender(<SiteMark domain="docs.jay.co.in" url="https://docs.jay.co.in/" />);
  expect(container.textContent).toBe("J");
});

it("supports Pomodoro mode switching, persistent quick notes, focus tasks, and independent widget close", () => {
  function Harness() {
    const pomodoro = usePomodoroTimer();
    const [widgets, setWidgets] = React.useState<FocusWidgetsState>({
      ...DEFAULT_FOCUS_WIDGETS,
    });
    const close = (id: FocusWidgetId) =>
      setWidgets((prev) => ({ ...prev, [id]: false }));
    return <FocusDock pomodoro={pomodoro} widgets={widgets} onCloseWidget={close} />;
  }
  render(<Harness />);
  expect(screen.getByText("25:00")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Short Break" }));
  expect(screen.getByText("05:00")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Long Break" }));
  expect(screen.getByText("15:00")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Quick notes"), {
    target: { value: "Make portfolio for Nova Edge" },
  });
  expect((screen.getByLabelText("Quick notes") as HTMLTextAreaElement).value).toBe(
    "Make portfolio for Nova Edge",
  );

  fireEvent.change(screen.getByLabelText("New task"), {
    target: { value: "Review bookmarks" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
  expect(screen.getByText("Review bookmarks")).toBeTruthy();

  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByText("1/1")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Hide Pomodoro" }));
  expect(screen.queryByRole("heading", { name: "Pomodoro" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Notes" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: /^Tasks/ })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Hide Notes" }));
  expect(screen.queryByRole("heading", { name: "Notes" })).toBeNull();
  expect(screen.getByRole("heading", { name: /^Tasks/ })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Hide Tasks" }));
  expect(screen.queryByRole("heading", { name: /^Tasks/ })).toBeNull();
});

it("exposes delete controls only for custom pages in WorkspaceBar and Workspace menu", () => {
  const go = vi.fn();
  const deletePage = vi.fn();
  const custom = { ...stamp(1), id: crypto.randomUUID(), name: "Design" };
  const baseProps = {
    spaces: [{ ...stamp(0), id: HOME, name: "Workspace" }, custom],
    access: "Trial active",
    privateView: false,
    dark: true,
    searchOpen: false,
    widgets: { pomodoro: false, notes: false, tasks: false },
    timerRunning: false,
    timerText: "25:00",
    menuOpen: true,
    onMenu: vi.fn(),
    go,
    addPage: vi.fn(),
    deletePage,
    addBoard: vi.fn(),
    addLink: vi.fn(),
    onSearch: vi.fn(),
    onToggleWidget: vi.fn(),
    onPrivacy: vi.fn(),
    onTheme: vi.fn(),
    onImport: vi.fn(),
    capture: vi.fn(),
    onGuide: vi.fn(),
    onTour: vi.fn(),
  };

  const { rerender } = render(<WorkspaceBar {...baseProps} page={HOME} />);
  expect(screen.queryByRole("button", { name: "Delete Main page" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete current page" })).toBeNull();

  const tabDelete = screen.getByRole("button", { name: "Delete Design page" });
  fireEvent.click(tabDelete);
  expect(deletePage).toHaveBeenCalledTimes(1);
  expect(deletePage).toHaveBeenCalledWith(custom);
  expect(go).not.toHaveBeenCalled();

  rerender(<WorkspaceBar {...baseProps} page={custom.id} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete current page" }));
  expect(deletePage).toHaveBeenCalledTimes(2);
  expect(deletePage).toHaveBeenLastCalledWith(custom);
});

it("shows left/right chevron buttons and translates wheel delta when page tabs overflow", () => {
  const spaces = [
    { ...stamp(0), id: HOME, name: "Workspace" },
    ...Array.from({ length: 8 }, (_, idx) => ({
      ...stamp(idx + 1),
      id: crypto.randomUUID(),
      name: `Page ${idx + 1}`,
    })),
  ];
  render(
    <WorkspaceBar
      spaces={spaces}
      page={HOME}
      access="Trial active"
      privateView={false}
      dark={true}
      searchOpen={false}
      widgets={{ pomodoro: false, notes: false, tasks: false }}
      timerRunning={false}
      timerText="25:00"
      menuOpen={false}
      onMenu={vi.fn()}
      go={vi.fn()}
      addPage={vi.fn()}
      deletePage={vi.fn()}
      addBoard={vi.fn()}
      addLink={vi.fn()}
      onSearch={vi.fn()}
      onToggleWidget={vi.fn()}
      onPrivacy={vi.fn()}
      onTheme={vi.fn()}
      onImport={vi.fn()}
      capture={vi.fn()}
      onGuide={vi.fn()}
      onTour={vi.fn()}
    />,
  );

  const nav = screen.getByRole("navigation", { name: "Pages" });
  expect(screen.getByRole("button", { name: "Add page" }).closest("nav")).toBeNull();
  expect(screen.queryByRole("button", { name: "Scroll pages right" })).toBeNull();

  let scrollLeftVal = 0;
  Object.defineProperty(nav, "clientWidth", { value: 240, configurable: true });
  Object.defineProperty(nav, "scrollWidth", { value: 640, configurable: true });
  Object.defineProperty(nav, "scrollLeft", {
    get: () => scrollLeftVal,
    set: (v: number) => {
      scrollLeftVal = Math.max(0, Math.min(400, v));
    },
    configurable: true,
  });
  (nav as HTMLElement).scrollBy = ((arg?: ScrollToOptions | number) => {
    const left = typeof arg === "number" ? arg : (arg?.left ?? 0);
    scrollLeftVal = Math.max(0, Math.min(400, scrollLeftVal + left));
  }) as typeof nav.scrollBy;

  fireEvent(window, new Event("resize"));
  const prevBtn = screen.getByRole("button", { name: "Scroll pages left" }) as HTMLButtonElement;
  const nextBtn = screen.getByRole("button", { name: "Scroll pages right" }) as HTMLButtonElement;
  expect(prevBtn.disabled).toBe(true);
  expect(nextBtn.disabled).toBe(false);

  fireEvent.click(nextBtn);
  expect(scrollLeftVal).toBeGreaterThan(0);
  expect(prevBtn.disabled).toBe(false);

  fireEvent.wheel(nav, { deltaY: 80 });
  expect(scrollLeftVal).toBeGreaterThan(200);

  fireEvent.click(prevBtn);
  expect(scrollLeftVal).toBeLessThan(200);
});

it("shows Delete board action in BoardPanel menu only when remove handler is provided", () => {
  const remove = vi.fn();
  const baseProps = {
    id: crypto.randomUUID(),
    name: "Alfaz",
    count: 1,
    collapsed: false,
    toggle: vi.fn(),
    launch: vi.fn(),
    menu: true,
    toggleMenu: vi.fn(),
    endDrag: vi.fn(),
    writableBoard: true,
  };

  const { rerender } = render(
    <BoardPanel {...baseProps} id={INBOX} name="Inbox">
      <div />
    </BoardPanel>,
  );
  expect(screen.queryByRole("button", { name: "Delete board" })).toBeNull();

  rerender(
    <BoardPanel {...baseProps} remove={remove}>
      <div />
    </BoardPanel>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete board" }));
  expect(remove).toHaveBeenCalledTimes(1);
});
