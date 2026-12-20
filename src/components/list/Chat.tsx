"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ChatMessage, EntryView } from "@/lib/types";
import { call } from "./call";
import { useList } from "./context";
import { Icon, IconButton } from "./Icon";
import { Prose } from "./Links";

// The secret chat on a gift: a few plain remarks between the people who
// might give it. Folded away under the entry until someone opens it.

/** A short "when" for a message: the time if it was today, otherwise the day. */
function when(at: number): string {
  const date = new Date(at);
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString([], { day: "numeric", month: "short" });
}

// A gift's chat is drawn in two places. Its mark sits in the gift's text
// column, straight under the words, so it is never pushed down by a tall
// column of names beside it. Its panel, when open, sits beneath both columns
// so it can run the full width of the gift.

/** The small mark under a gift's words that opens and closes its chat. */
export function ChatMark({ entry }: { entry: EntryView | undefined }) {
  const { relation, chat } = useList();
  if (!relation.seesClaims || !entry || entry.kind !== "gift") return null;
  const open = chat.open === entry.id;
  const said = entry.chat?.said ?? 0;
  const isNew = !open && (entry.chat?.newest ?? 0) > Math.max(chat.since, chat.readUpTo.get(entry.id) ?? 0);
  // On a gift nobody has said anything about, the mark stays out of sight until the gift is pointed at.
  const quiet = said === 0 && !isNew && !open;
  const spoken = `Secret chat${said === 1 ? ", 1 message" : said > 1 ? `, ${said} messages` : ""}${isNew ? ", something new" : ""}`;
  return (
    <div className="chat-mark">
      <button type="button" className={quiet ? "chatline reveal" : "chatline"} aria-label={spoken} title="Secret chat" aria-expanded={open} onClick={() => chat.toggle(entry.id)}>
        <Icon name="chat" />
        {said > 0 && <span className="chat-count">{said}</span>}
        {isNew && <span className="chat-dot" />}
      </button>
    </div>
  );
}

/** A gift's chat itself, when it is the one that is open. */
export function ChatPanel({ entry }: { entry: EntryView | undefined }) {
  const { relation, chat } = useList();
  if (!relation.seesClaims || !entry || entry.kind !== "gift" || chat.open !== entry.id) return null;
  return <Chat entry={entry} />;
}

function Chat({ entry }: { entry: EntryView }) {
  const { offline, author, forSelf, chat, refresh, textSize } = useList();
  const [messages, setMessages] = useState<ChatMessage[] | null>(offline ? (chat.samples[entry.id] ?? []) : null);
  const [draft, setDraft] = useState(() => chat.unsent.get(entry.id) ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const url = `/api/entries/${entry.id}/chat`;

  // Fetched again whenever the list's regular look at the server shows something has changed here.
  // Who is getting it goes in by name, not by number: one person letting go
  // as another steps in leaves the number as it was.
  const stamp = `${entry.chat?.said}:${entry.chat?.newest}:${entry.getting?.map((p) => p.id).join(",")}`;
  useEffect(() => {
    if (offline) return;
    let stale = false;
    call<{ messages: ChatMessage[] }>("GET", url)
      .then((r) => !stale && setMessages(r.messages))
      .catch((e: unknown) => !stale && setProblem(e instanceof Error ? e.message : "The chat couldn’t be loaded."));
    return () => {
      stale = true;
    };
  }, [offline, stamp, url]);

  // The chat has a limited height, so it is kept scrolled to the latest thing said.
  const shown = messages?.length ?? 0;
  const { atSide } = chat;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [shown, atSide]);

  const newest = entry.chat?.newest ?? 0;
  const { markRead, focus } = chat;
  useEffect(() => markRead(entry.id, newest), [entry.id, markRead, newest]);

  const wantsFocus = focus === entry.id;
  useEffect(() => {
    if (wantsFocus) box.current?.focus();
  }, [wantsFocus]);

  // What is typed but not sent is remembered, so closing the chat by accident loses nothing.
  const { unsent, close } = chat;
  useEffect(() => {
    if (draft) unsent.set(entry.id, draft);
    else unsent.delete(entry.id);
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, entry.id, unsent, textSize]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setProblem(null);
    // The box is cleared straight away, so anything typed while this is on its way isn't wiped when it lands.
    setDraft("");
    if (offline) {
      setMessages((all) => [...(all ?? []), { id: `local-${Date.now()}`, kind: "said", by: { id: "me", name: "You" }, mine: true, body, at: Date.now() }]);
      return;
    }
    try {
      setMessages((await call<{ messages: ChatMessage[] }>("POST", url, { body })).messages);
      void refresh();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That couldn’t be sent.");
      // Hand the words back, unless something else has been typed since.
      setDraft((now) => now || body);
    }
  };

  const takeBack = async (id: string) => {
    const taken = messages?.find((m) => m.id === id);
    setMessages((all) => (all ?? []).filter((m) => m.id !== id));
    if (offline) return;
    try {
      await call("DELETE", `/api/messages/${id}`);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That couldn’t be deleted.");
      // It is still there, so it goes back where it was.
      if (taken) setMessages((all) => (!all || all.some((m) => m.id === id) ? all : [...all, taken].sort((a, b) => a.at - b.at)));
    }
    void refresh();
  };

  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  /** Escape, from anywhere in the chat, puts it away and hands the keyboard back to the mark that opened it. */
  const leave = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    const opener = e.currentTarget.closest("article")?.querySelector<HTMLElement>(".chatline");
    close();
    opener?.focus();
  };

  return (
    <div className={atSide ? "chat is-side" : "chat"} role="group" aria-label={`Secret chat about ${entry.title || "this gift"}`} onKeyDown={leave}>
      <div className="chat-head">
        <span className="chat-title">Secret chat</span>
        <span className="chat-tools">
          <IconButton icon="side" label={atSide ? "Move the chat back under the gift" : "Move the chat out to the side"} className="chat-side-toggle" pressed={atSide} onClick={() => chat.setAtSide(!atSide)} />
          <IconButton icon="close" label="Close the chat" onClick={close} />
        </span>
      </div>
      {/* Only shown when the chat is out at the side, away from the gift it is about. */}
      {entry.title && <p className="chat-gift">{entry.title}</p>}
      <p className="chat-about">{forSelf ? `Between everyone but ${author}, who can’t see any of this.` : "Everyone who has joined can see this."}</p>
      {messages == null ? (
        <p className="chat-quiet">Loading…</p>
      ) : (
        messages.length > 0 && (
          <ol className="chat-log" ref={log}>
            {messages.map((m) =>
              m.kind === "said" ? (
                <li key={m.id} className="chat-said">
                  <span className="chat-who">{m.mine ? "You" : m.by.name}</span>
                  <span className="chat-words">
                    <Prose text={m.body} />
                  </span>
                  <span className="chat-meta">
                    <time dateTime={new Date(m.at).toISOString()}>{when(m.at)}</time>
                    {m.mine && (
                      <button type="button" className="textbtn" onClick={() => void takeBack(m.id)}>
                        Delete
                      </button>
                    )}
                  </span>
                </li>
              ) : (
                <li key={m.id} className="chat-event">
                  {m.kind === "getting" ? (m.mine ? "You’re getting this" : `${m.by.name} is getting this`) : m.mine ? "You’ve decided not to get this" : `${m.by.name} has decided not to get this`}
                  <time dateTime={new Date(m.at).toISOString()}>{when(m.at)}</time>
                </li>
              ),
            )}
          </ol>
        )
      )}
      {problem && (
        <p className="chat-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="chat-form">
        <textarea
          ref={box}
          rows={1}
          value={draft}
          maxLength={1000}
          placeholder={entry.mine ? "Say what you’re getting, if it helps…" : "Say something to the others…"}
          aria-label="Your message"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={keys}
        />
        <button type="button" className="textbtn" disabled={!draft.trim()} onClick={() => void send()}>
          Send
        </button>
      </div>
    </div>
  );
}
