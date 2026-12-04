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
}));
import { Editor } from "../../apps/extension/src/ui";
import { SiteMark } from "../../apps/extension/src/SiteMark";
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
