import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type Props = {
  ariaLabel?: string;
  className?: string;
  value: string;
  options: SelectOption[];
  disabled?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
};

export function SelectMenu({
  ariaLabel,
  className,
  value,
  options,
  disabled,
  placeholder = "Select…",
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUp(spaceBelow < 210 && spaceAbove > spaceBelow);
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const active = listRef.current.querySelector<HTMLButtonElement>(
      '[aria-selected="true"]',
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const moveSelection = (delta: number) => {
    const enabled = options.filter((o) => !o.disabled);
    if (!enabled.length) return;
    const idx = enabled.findIndex((o) => o.value === value);
    const next =
      enabled[
        idx < 0
          ? 0
          : (idx + delta + enabled.length) % enabled.length
      ];
    if (next) onChange(next.value);
  };

  return (
    <div
      ref={wrapRef}
      className={"select-anchor" + (className ? " " + className : "") + (open ? " is-open" : "")}
    >
      <select
        className="select-native-proxy"
        aria-label={ariaLabel}
        tabIndex={-1}
        disabled={disabled}
        value={value}
        onFocus={() => triggerRef.current?.focus()}
        onChange={(e) => {
          setOpen(false);
          onChange(e.target.value);
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        type="button"
        className="select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) setOpen(true);
            else moveSelection(1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) setOpen(true);
            else moveSelection(-1);
          }
        }}
      >
        <span className="select-trigger-text">
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          size={15}
          className={"select-chevron" + (open ? " is-open" : "")}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          className={"menu select-menu" + (openUp ? " is-up" : "")}
          aria-label={ariaLabel}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                className="select-option"
                disabled={opt.disabled}
                aria-selected={isSelected}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <span className="select-option-label">{opt.label}</span>
                {isSelected && (
                  <Check size={14} className="select-check" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
