"use client";

import { ArrowUp } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/ui";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The "@partial name" right before the cursor, if the user is typing a mention. */
function mentionQuery(value: string, caret: number) {
  const before = value.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/.exec(before);
  return m ? { start: before.length - m[2].length - 1, query: m[2].toLowerCase() } : null;
}

/**
 * Auto-growing message box. Enter sends, Shift+Enter adds a new line.
 * Type @ to mention someone from `people` (arrow keys + Enter/Tab to pick).
 */
export function Composer({
  value,
  onChange,
  onSend,
  placeholder,
  disabled,
  people = [],
  online,
  autoFocus,
  compact,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  disabled?: boolean;
  people?: Profile[];
  online?: Set<string>;
  autoFocus?: boolean;
  compact?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const [closedAt, setClosedAt] = useState<string | null>(null); // Esc hides the list for this text

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const mention = closedAt === value ? null : mentionQuery(value, caret);
  const matches = useMemo(() => {
    if (!mention) return [];
    const q = mention.query;
    return people
      .filter((p) => {
        const name = p.full_name.toLowerCase();
        return p.status === "approved" && (!q || name.startsWith(q) || name.split(/\s+/).some((w) => w.startsWith(q)));
      })
      .slice(0, 6);
  }, [mention, people]);
  const open = matches.length > 0;
  const active = Math.min(pick, matches.length - 1);

  function choose(p: Profile) {
    if (!mention) return;
    const next = `${value.slice(0, mention.start)}@${p.full_name} ${value.slice(caret)}`;
    const pos = mention.start + p.full_name.length + 2;
    onChange(next);
    setPick(0);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(pos, pos);
      setCaret(pos);
    });
  }

  return (
    <div className="relative">
      {open && (
        <div className="absolute inset-x-0 bottom-full z-20 mb-2 overflow-hidden rounded-3xl border border-line bg-paper p-1.5 shadow-xl" role="listbox">
          <p className="px-3 pt-1 pb-1.5 text-[11px] font-semibold tracking-wide text-faint uppercase">Mention someone</p>
          {matches.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={i === active}
              className={cn("flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left", i === active ? "bg-lime" : "hover:bg-cream-2")}
              onMouseDown={(e) => {
                e.preventDefault(); // keep focus in the textarea
                choose(p);
              }}
              onMouseEnter={() => setPick(i)}
            >
              <Avatar profile={p} size={28} online={online ? online.has(p.id) : undefined} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.full_name}</span>
              <span className="truncate text-xs text-muted">{p.title || p.role}</span>
            </button>
          ))}
        </div>
      )}
      <div
        className={cn(
          "flex items-end gap-2 rounded-[26px] border border-line-strong bg-paper p-1.5 pl-4 transition focus-within:border-ink focus-within:ring-4 focus-within:ring-lime/40",
          compact && "rounded-[22px]",
        )}
      >
        <textarea
          ref={ref}
          rows={1}
          autoFocus={autoFocus}
          enterKeyHint="enter"
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-faint"
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setCaret(e.target.selectionStart ?? e.target.value.length);
            setPick(0);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
          onKeyDown={(e) => {
            if (open) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setPick((active + step + matches.length) % matches.length);
                return;
              }
              if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
                // picking a person (works on phones too)
                e.preventDefault();
                choose(matches[active]);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setClosedAt(value);
                return;
              }
            }
            // Keyboards on phones: Enter is a new line and the arrow button sends (like WhatsApp).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !window.matchMedia("(pointer: coarse)").matches) {
              e.preventDefault();
              onSend();
            }
          }}
        />
        <button
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-lime transition hover:bg-ink-800 active:scale-95 disabled:bg-cream-2 disabled:text-faint lg:h-10 lg:w-10"
          onMouseDown={(e) => e.preventDefault() /* keep the keyboard open after sending */}
          onClick={onSend}
          disabled={disabled || !value.trim()}
          aria-label="Send message"
        >
          <ArrowUp size={19} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
