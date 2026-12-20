"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  title: string;
  /** What will happen, in a sentence or two. */
  children: ReactNode;
  yes: string;
  no: string;
  onYes(): void;
  onNo(): void;
}

/**
 * A short question put in front of the page, for the few things worth
 * stopping someone over. Escape, or a click outside it, answers no.
 */
export function Ask({ title, children, yes, no, onYes, onNo }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const heading = useId();

  // Shown the browser's own way, which keeps the keyboard inside it and
  // dims the page behind.
  useEffect(() => {
    const el = box.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={box}
      className="ask"
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        onNo();
      }}
      onClick={(e) => {
        // A click on the dimmed page lands on the dialog itself, not on anything in it.
        if (e.target === box.current) onNo();
      }}
    >
      <div className="ask-body">
        <h2 id={heading}>{title}</h2>
        <div className="ask-words">{children}</div>
        <div className="ask-answers">
          {/* First, so that it is where the keyboard starts: the answer that changes nothing. */}
          <button type="button" className="textbtn" onClick={onNo}>
            {no}
          </button>
          <button type="button" className="btn" onClick={onYes}>
            {yes}
          </button>
        </div>
      </div>
    </dialog>
  );
}
