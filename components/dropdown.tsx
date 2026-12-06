"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";

export interface DropdownOption {
  value: string;
  label: string;
}

export function Dropdown({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  searchable,
  placeholder = "Select...",
}: {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  searchable?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);
  const showSearch = searchable ?? options.length > 8;
  const trimmed = query.trim().toLowerCase();
  const compactQuery = trimmed.replace(/[\s-_]+/g, "");
  const filtered = trimmed
    ? options.filter((o) => {
        const lower = o.label.toLowerCase();
        if (lower.includes(trimmed)) return true;
        return compactQuery.length > 0 && lower.replace(/[\s-_]+/g, "").includes(compactQuery);
      })
    : options;
  const visible = filtered.slice(0, 60);

  return (
    <div ref={ref} className={cx("relative inline-block", className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cx(
          "flex h-9 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-xs font-medium text-ink shadow-[0_1px_2px_rgba(20,26,51,0.04)] transition",
          open ? "border-accent ring-4 ring-accent/15" : "border-[#e4e8f0] hover:border-[#cfd6e4] hover:bg-[#fafbfd]",
        )}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <svg
          width="13"
          height="13"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden
          className={cx("shrink-0 text-muted transition-transform", open ? "rotate-180" : "")}
        >
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 top-10 z-50 w-full min-w-[240px] overflow-hidden rounded-2xl border border-[#e4e8f0] bg-white shadow-[0_18px_45px_-12px_rgba(20,26,51,0.25)]"
        >
          {showSearch ? (
            <div className="border-b border-[#eef1f7] bg-[#f9fafc] p-2">
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by SKU or name..."
                className="h-8 w-full rounded-lg border border-[#e4e8f0] bg-white px-2.5 text-xs text-ink outline-none focus:border-accent"
              />
            </div>
          ) : null}
          <div className="max-h-[260px] overflow-y-auto p-1.5">
            {visible.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted">No matches</p>
            ) : (
              visible.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={cx(
                      "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition",
                      active ? "bg-[#eef5ff] font-semibold text-[#1b6de0]" : "text-ink hover:bg-[#f6f8fc]",
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active ? <span aria-hidden>✓</span> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
