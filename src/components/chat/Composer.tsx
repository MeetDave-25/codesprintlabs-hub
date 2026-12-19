"use client";

import { ArrowUp } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

/** Auto-growing message box. Enter sends, Shift+Enter adds a new line. */
export function Composer({
  value,
  onChange,
  onSend,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  return (
    <div className="flex items-end gap-2 rounded-[26px] border border-line-strong bg-paper p-1.5 pl-4 transition focus-within:border-ink focus-within:ring-4 focus-within:ring-lime/40">
      <textarea
        ref={ref}
        rows={1}
        enterKeyHint="send"
        className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-faint"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSend();
          }
        }}
      />
      <button
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-lime transition hover:bg-ink-800 active:scale-95 disabled:bg-cream-2 disabled:text-faint"
        onClick={onSend}
        disabled={disabled || !value.trim()}
        aria-label="Send message"
      >
        <ArrowUp size={19} strokeWidth={2.5} />
      </button>
    </div>
  );
}
