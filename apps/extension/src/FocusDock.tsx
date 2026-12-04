import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

export type PomodoroMode = "focus" | "short" | "long";
export type FocusWidgetId = "pomodoro" | "notes" | "tasks";
export type FocusWidgetsState = Record<FocusWidgetId, boolean>;

export const DEFAULT_FOCUS_WIDGETS: FocusWidgetsState = {
  pomodoro: true,
  notes: true,
  tasks: true,
};

const WIDGETS_KEY = "workspace-focus-widgets";

export function readInitialFocusWidgets(): FocusWidgetsState {
  try {
    const raw = localStorage.getItem(WIDGETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FocusWidgetsState>;
      return {
        pomodoro: parsed.pomodoro ?? true,
        notes: parsed.notes ?? true,
        tasks: parsed.tasks ?? true,
      };
    }
    if (localStorage.getItem("workspace-focus-dock") === "off") {
      return { pomodoro: false, notes: false, tasks: false };
    }
  } catch {}
  return { ...DEFAULT_FOCUS_WIDGETS };
}

export async function syncFocusWidgetsFromStorage(): Promise<FocusWidgetsState | null> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return null;
  try {
    const res = await chrome.storage.local.get(WIDGETS_KEY);
    const val = res[WIDGETS_KEY] as Partial<FocusWidgetsState> | undefined;
    if (val) {
      return {
        pomodoro: val.pomodoro ?? true,
        notes: val.notes ?? true,
        tasks: val.tasks ?? true,
      };
    }
  } catch {}
  return null;
}

export function persistFocusWidgets(next: FocusWidgetsState): void {
  try {
    localStorage.setItem(WIDGETS_KEY, JSON.stringify(next));
  } catch {}
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    try {
      void chrome.storage.local.set({ [WIDGETS_KEY]: next });
    } catch {}
  }
}

export type PomodoroState = {
  mode: PomodoroMode;
  running: boolean;
  endAt: number | null;
  remainingMs: number;
  cycle: number;
  muted: boolean;
};

export type FocusTask = {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
};

const POMODORO_KEY = "workspace-pomodoro";
const NOTES_KEY = "workspace-notes";
const TASKS_KEY = "workspace-tasks";

export const MODE_DURATION_MS: Record<PomodoroMode, number> = {
  focus: 25 * 60_000,
  short: 5 * 60_000,
  long: 15 * 60_000,
};

export const MODE_LABEL: Record<PomodoroMode, string> = {
  focus: "Focus",
  short: "Short Break",
  long: "Long Break",
};

const DEFAULT_POMODORO: PomodoroState = {
  mode: "focus",
  running: false,
  endAt: null,
  remainingMs: MODE_DURATION_MS.focus,
  cycle: 0,
  muted: false,
};

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && !!chrome.storage?.local;
}

async function readLocal<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(key);
      if (res[key] !== undefined) return res[key] as T;
    } catch {}
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw) as T;
  } catch {}
  return fallback;
}

async function writeLocal<T>(key: string, value: T): Promise<void> {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  if (hasChromeStorage()) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch {}
  }
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return (
    String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0")
  );
}

function playCompletionChime(): void {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;
    for (const [offset, freq] of [
      [0, 587.33],
      [0.18, 880],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.12, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.48);
    }
    setTimeout(() => void ctx.close().catch(() => {}), 900);
  } catch {}
}

function nextPhase(prev: PomodoroState): PomodoroState {
  if (prev.mode === "focus") {
    const completed = prev.cycle + 1;
    if (completed >= 4) {
      return {
        ...prev,
        mode: "long",
        running: false,
        endAt: null,
        remainingMs: MODE_DURATION_MS.long,
        cycle: 4,
      };
    }
    return {
      ...prev,
      mode: "short",
      running: false,
      endAt: null,
      remainingMs: MODE_DURATION_MS.short,
      cycle: completed,
    };
  }
  return {
    ...prev,
    mode: "focus",
    running: false,
    endAt: null,
    remainingMs: MODE_DURATION_MS.focus,
    cycle: prev.mode === "long" ? 0 : prev.cycle,
  };
}

export function usePomodoroTimer() {
  const [state, setState] = useState<PomodoroState>(DEFAULT_POMODORO);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void readLocal<PomodoroState>(POMODORO_KEY, DEFAULT_POMODORO).then((s) => {
      if (!active) return;
      if (s.running && s.endAt && s.endAt <= Date.now()) {
        const advanced = nextPhase(s);
        setState(advanced);
        void writeLocal(POMODORO_KEY, advanced);
      } else {
        setState(s);
      }
    });
    if (!hasChromeStorage()) return () => { active = false; };
    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === "local" && changes[POMODORO_KEY]?.newValue) {
        setState(changes[POMODORO_KEY].newValue as PomodoroState);
        setNow(Date.now());
      }
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);

  useEffect(() => {
    if (!state.running) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (state.endAt && current >= state.endAt) {
        const advanced = nextPhase(state);
        if (!state.muted) playCompletionChime();
        setState(advanced);
        void writeLocal(POMODORO_KEY, advanced);
      }
    }, 500);
    return () => clearInterval(id);
  }, [state]);

  const update = useCallback((fn: (prev: PomodoroState) => PomodoroState) => {
    setState((prev) => {
      const next = fn(prev);
      void writeLocal(POMODORO_KEY, next);
      return next;
    });
    setNow(Date.now());
  }, []);

  const displayMs =
    state.running && state.endAt
      ? Math.max(0, state.endAt - now)
      : state.remainingMs;

  const setMode = useCallback(
    (mode: PomodoroMode) => {
      update((prev) => ({
        ...prev,
        mode,
        running: false,
        endAt: null,
        remainingMs: MODE_DURATION_MS[mode],
      }));
    },
    [update],
  );

  const toggleRun = useCallback(() => {
    update((prev) => {
      if (prev.running && prev.endAt) {
        return {
          ...prev,
          running: false,
          remainingMs: Math.max(1000, prev.endAt - Date.now()),
          endAt: null,
        };
      }
      const duration =
        prev.remainingMs > 0 ? prev.remainingMs : MODE_DURATION_MS[prev.mode];
      return {
        ...prev,
        running: true,
        remainingMs: duration,
        endAt: Date.now() + duration,
      };
    });
  }, [update]);

  const reset = useCallback(() => {
    update((prev) => ({
      ...prev,
      running: false,
      endAt: null,
      remainingMs: MODE_DURATION_MS[prev.mode],
    }));
  }, [update]);

  const skip = useCallback(() => {
    update((prev) => nextPhase(prev));
  }, [update]);

  const toggleMute = useCallback(() => {
    update((prev) => ({ ...prev, muted: !prev.muted }));
  }, [update]);

  return {
    state,
    displayMs,
    setMode,
    toggleRun,
    reset,
    skip,
    toggleMute,
  };
}

export type PomodoroController = ReturnType<typeof usePomodoroTimer>;

type Props = {
  pomodoro: PomodoroController;
  widgets: FocusWidgetsState;
  onCloseWidget: (id: FocusWidgetId) => void;
  onNotify?: (msg: string) => void;
};

export function FocusDock({
  pomodoro,
  widgets,
  onCloseWidget,
  onNotify,
}: Props) {
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);
  const [tasks, setTasks] = useState<FocusTask[]>([]);
  const [taskInput, setTaskInput] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      readLocal<string>(NOTES_KEY, ""),
      readLocal<FocusTask[]>(TASKS_KEY, []),
    ]).then(([savedNotes, savedTasks]) => {
      if (!active) return;
      setNotes(typeof savedNotes === "string" ? savedNotes : "");
      setTasks(Array.isArray(savedTasks) ? savedTasks : []);
    });
    if (!hasChromeStorage()) return () => { active = false; };
    const onChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== "local") return;
      if (changes[NOTES_KEY] && typeof changes[NOTES_KEY].newValue === "string") {
        setNotes(changes[NOTES_KEY].newValue);
      }
      if (changes[TASKS_KEY] && Array.isArray(changes[TASKS_KEY].newValue)) {
        setTasks(changes[TASKS_KEY].newValue as FocusTask[]);
      }
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChange);
    };
  }, []);

  const handleNotesChange = (value: string) => {
    setNotes(value);
    void writeLocal(NOTES_KEY, value);
  };

  const handleCopyNotes = async () => {
    if (!notes.trim()) return;
    try {
      await navigator.clipboard.writeText(notes);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      onNotify?.("Notes copied");
    } catch {}
  };

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = taskInput.trim();
    if (!text) return;
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : String(Date.now());
    const next: FocusTask[] = [
      { id, text: text.slice(0, 200), done: false, createdAt: Date.now() },
      ...tasks,
    ];
    setTasks(next);
    setTaskInput("");
    void writeLocal(TASKS_KEY, next);
  };

  const toggleTask = (id: string) => {
    const next = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasks(next);
    void writeLocal(TASKS_KEY, next);
  };

  const removeTask = (id: string) => {
    const next = tasks.filter((t) => t.id !== id);
    setTasks(next);
    void writeLocal(TASKS_KEY, next);
  };

  const clearDoneTasks = () => {
    const next = tasks.filter((t) => !t.done);
    setTasks(next);
    void writeLocal(TASKS_KEY, next);
  };

  const { state, displayMs, setMode, toggleRun, reset, skip, toggleMute } =
    pomodoro;
  const doneCount = tasks.filter((t) => t.done).length;
  const activeDot = state.mode === "focus" ? state.cycle : Math.max(0, state.cycle - 1);

  return (
    <aside className="focus-dock" aria-label="Productivity focus panel">
      {widgets.pomodoro && (
      <section className="focus-card pomodoro-card" aria-labelledby="focus-pomodoro-title">
        <header className="focus-card-head">
          <h2 id="focus-pomodoro-title">Pomodoro</h2>
          <div className="focus-card-actions">
            <button
              type="button"
              className="focus-icon-btn"
              aria-label={state.muted ? "Unmute timer chime" : "Mute timer chime"}
              title={state.muted ? "Unmute chime" : "Mute chime"}
              onClick={toggleMute}
            >
              {state.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <button
              type="button"
              className="focus-icon-btn"
              aria-label="Hide Pomodoro"
              title="Close Pomodoro"
              onClick={() => onCloseWidget("pomodoro")}
            >
              <X size={14} />
            </button>
          </div>
        </header>

        <div className="pomodoro-modes" role="group" aria-label="Timer mode">
          {(["focus", "short", "long"] as const).map((m) => (
            <button
              key={m}
              type="button"
              className="pomodoro-mode-btn"
              aria-pressed={state.mode === m}
              onClick={() => setMode(m)}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>

        <div className="pomodoro-readout" aria-live="off">
          {formatClock(displayMs)}
        </div>

        <div
          className="pomodoro-dots"
          aria-label={`Focus round ${Math.min(4, state.cycle + (state.mode === "focus" ? 1 : 0))} of 4`}
        >
          {[0, 1, 2, 3].map((dot) => (
            <span
              key={dot}
              className={
                "pomodoro-dot" +
                (dot < state.cycle ? " is-done" : "") +
                (dot === activeDot && state.running ? " is-active" : "")
              }
            />
          ))}
        </div>

        <div className="pomodoro-controls">
          <button
            type="button"
            className="pomodoro-ctrl-btn"
            aria-label="Reset timer"
            title="Reset timer"
            onClick={reset}
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            className="pomodoro-play-btn"
            aria-label={state.running ? "Pause timer" : "Start timer"}
            title={state.running ? "Pause" : "Start"}
            onClick={toggleRun}
          >
            {state.running ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button
            type="button"
            className="pomodoro-ctrl-btn"
            aria-label="Skip to next phase"
            title="Next phase"
            onClick={skip}
          >
            <SkipForward size={15} />
          </button>
        </div>
      </section>
      )}

      {widgets.notes && (
      <section className="focus-card notes-card" aria-labelledby="focus-notes-title">
        <header className="focus-card-head">
          <h2 id="focus-notes-title">Notes</h2>
          <div className="focus-card-actions">
            {notes.trim() && (
              <>
                <button
                  type="button"
                  className="focus-icon-btn"
                  aria-label="Copy notes"
                  title="Copy notes"
                  onClick={() => void handleCopyNotes()}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
                <button
                  type="button"
                  className="focus-icon-btn"
                  aria-label="Clear notes"
                  title="Clear notes"
                  onClick={() => handleNotesChange("")}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
            <button
              type="button"
              className="focus-icon-btn"
              aria-label="Hide Notes"
              title="Close Notes"
              onClick={() => onCloseWidget("notes")}
            >
              <X size={14} />
            </button>
          </div>
        </header>
        <textarea
          className="focus-notes-input"
          aria-label="Quick notes"
          placeholder="Write quick notes, scratchpad ideas, or today's focus..."
          value={notes}
          onChange={(e) => handleNotesChange(e.target.value)}
        />
      </section>
      )}

      {widgets.tasks && (
      <section className="focus-card tasks-card" aria-labelledby="focus-tasks-title">
        <header className="focus-card-head">
          <h2 id="focus-tasks-title">
            Tasks
            {tasks.length > 0 && (
              <span className="focus-count-pill">
                {doneCount}/{tasks.length}
              </span>
            )}
          </h2>
          <div className="focus-card-actions">
            {doneCount > 0 && (
              <button
                type="button"
                className="focus-clear-btn"
                onClick={clearDoneTasks}
              >
                Clear done
              </button>
            )}
            <button
              type="button"
              className="focus-icon-btn"
              aria-label="Hide Tasks"
              title="Close Tasks"
              onClick={() => onCloseWidget("tasks")}
            >
              <X size={14} />
            </button>
          </div>
        </header>

        <form className="focus-task-form" onSubmit={addTask}>
          <input
            type="text"
            aria-label="New task"
            placeholder="Add a quick task..."
            maxLength={200}
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
          />
          <button
            type="submit"
            className="focus-task-add-btn"
            aria-label="Add task"
            title="Add task"
            disabled={!taskInput.trim()}
          >
            <Plus size={14} />
          </button>
        </form>

        {tasks.length === 0 ? (
          <p className="focus-tasks-empty">No tasks yet. Add what matters today.</p>
        ) : (
          <ul className="focus-task-list">
            {tasks.map((t) => (
              <li
                key={t.id}
                className={"focus-task-item" + (t.done ? " is-done" : "")}
              >
                <label className="focus-task-label">
                  <input
                    type="checkbox"
                    checked={t.done}
                    onChange={() => toggleTask(t.id)}
                  />
                  <span className="focus-task-text">{t.text}</span>
                </label>
                <button
                  type="button"
                  className="focus-task-del"
                  aria-label={"Remove " + t.text}
                  onClick={() => removeTask(t.id)}
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}
    </aside>
  );
}
