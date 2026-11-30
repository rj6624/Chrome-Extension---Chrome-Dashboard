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
afterEach(cleanup);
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
