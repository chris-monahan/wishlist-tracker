"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

// The few small drawings used for controls, all in one thin-line style.

const PATHS = {
  up: "M12 19V5M5.5 11.5 12 5l6.5 6.5",
  down: "M12 5v14M18.5 12.5 12 19l-6.5-6.5",
  plus: "M12 5.5v13M5.5 12h13",
  trash: "M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 10.5v6M14 10.5v6",
  chat: "M5 5.5h14A1.5 1.5 0 0 1 20.5 7v8a1.5 1.5 0 0 1-1.5 1.5h-7.5L8 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  side: "M4.5 5.5h15v13h-15zM14.5 5.5v13",
  more: "",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "more" ? (
        <g fill="currentColor" stroke="none">
          <circle cx="5.5" cy="12" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="18.5" cy="12" r="1.5" />
        </g>
      ) : (
        <path d={PATHS[name]} />
      )}
    </svg>
  );
}

interface IconButtonProps {
  icon: IconName;
  /** Read out by screen readers, and shown when the button is pointed at. */
  label: string;
  className?: string;
  disabled?: boolean;
  /** For a button that switches something on and off: whether it is on. */
  pressed?: boolean;
  onClick(): void;
}

export function IconButton({ icon, label, className, disabled, pressed, onClick }: IconButtonProps) {
  return (
    <button type="button" className={`iconbtn ${className ?? ""}`} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}

export interface MenuItem {
  label: string;
  /** Shown, but not to be chosen just now. */
  disabled?: boolean;
  run(): void;
}

/** The least room, in pixels, kept between an open menu and the edge of the screen. */
const EDGE = 8;

/**
 * A "more" button that opens a short menu of things written out in words.
 * Opened with the mouse it leaves the cursor where it was; opened from the
 * keyboard it takes the keys: arrows to move, Enter to choose, Escape to leave.
 */
export function MoreMenu({ items, onLeave }: { items: MenuItem[]; onLeave(): void }) {
  const [open, setOpen] = useState(false);
  const [byKeyboard, setByKeyboard] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLSpanElement>(null);

  // The menu hangs from its button, which may be near either edge of the
  // screen. Wherever that is, it is nudged sideways until all of it shows.
  useLayoutEffect(() => {
    const el = menu.current;
    if (!open || !el) return;
    const place = () => {
      el.style.transform = "";
      const box = el.getBoundingClientRect();
      const room = document.documentElement.clientWidth;
      const nudge = box.left < EDGE ? EDGE - box.left : box.right > room - EDGE ? Math.max(room - EDGE - box.right, EDGE - box.left) : 0;
      if (nudge) el.style.transform = `translateX(${Math.round(nudge)}px)`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (byKeyboard) wrap.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    // Opened with the mouse, the menu never holds the cursor, so Escape is
    // listened for on the whole page. Only the menu closes: whatever is
    // being typed underneath is left alone.
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || wrap.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open, byKeyboard]);

  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    const all = Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (to: number) => {
      e.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at < 0 ? all.length - 1 : at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      onLeave();
    } else if (e.key === "Tab") setOpen(false);
  };

  const toggle = (e: MouseEvent) => {
    // A click that comes from the keyboard carries no click count.
    setByKeyboard(e.detail === 0);
    setOpen((o) => !o);
  };

  if (items.length === 0) return null;
  return (
    <span className="more" ref={wrap} onKeyDown={keys}>
      <button type="button" className="iconbtn" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        <Icon name="more" />
      </button>
      {open && (
        <span role="menu" className="menu" ref={menu}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.run();
              }}
            >
              {item.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
