"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ChatMessage, EntryView } from "@/lib/types";
import { call } from "./call";
import { useList } from "./context";

// The secret chat on a gift: a few plain remarks between the people who
// might give it. Folded away under the entry until someone opens it.

/** A short "when" for a message: the time if it was today, otherwise the day. */
function when(at: number): string {
  const date = new Date(at);
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString([], { day: "numeric", month: "short" });
}

/** The line under a gift that opens its chat, and the chat itself when open. */
export function ChatLine({ entry }: { entry: EntryView | undefined }) {
  const { relation, chat } = useList();
  if (!relation.seesClaims || !entry || entry.kind !== "gift") return null;
  const open = chat.open.has(entry.id);
  const said = entry.chat?.said ?? 0;
  const isNew = !open && (entry.chat?.newest ?? 0) > Math.max(chat.since, chat.readUpTo.get(entry.id) ?? 0);
  // On a gift nobody has said anything about, the line stays out of sight and
  // takes up no room until the gift is pointed at.
  const quiet = said === 0 && !isNew && !open;
  return (
    <div className={quiet ? "chat-wrap is-quiet" : "chat-wrap"}>
      <button type="button" className={quiet ? "chatline reveal" : "chatline"} aria-expanded={open} onClick={() => chat.toggle(entry.id)}>
        Secret chat{said > 0 && ` · ${said}`}
        {isNew && <span className="chat-new">new</span>}
      </button>
      {open && <Chat entry={entry} />}
    </div>
  );
}

function Chat({ entry }: { entry: EntryView }) {
  const { offline, author, forSelf, chat, refresh } = useList();
  const [messages, setMessages] = useState<ChatMessage[] | null>(offline ? (chat.samples[entry.id] ?? []) : null);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const url = `/api/entries/${entry.id}/chat`;

  // Fetched again whenever the list's regular look at the server shows something has changed here.
  const stamp = `${entry.chat?.said}:${entry.chat?.newest}:${entry.getting?.length}:${entry.mine}`;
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

  const newest = entry.chat?.newest ?? 0;
  const { markRead, focus } = chat;
  useEffect(() => markRead(entry.id, newest), [entry.id, markRead, newest]);

  const wantsFocus = focus === entry.id;
  useEffect(() => {
    if (wantsFocus) box.current?.focus();
  }, [wantsFocus]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setProblem(null);
    if (offline) {
      setMessages((all) => [...(all ?? []), { id: `local-${Date.now()}`, kind: "said", by: { id: "me", name: "You" }, mine: true, body, at: Date.now() }]);
      setDraft("");
      return;
    }
    try {
      setMessages((await call<{ messages: ChatMessage[] }>("POST", url, { body })).messages);
      setDraft("");
      void refresh();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That couldn’t be sent.");
    }
  };

  const takeBack = async (id: string) => {
    setMessages((all) => (all ?? []).filter((m) => m.id !== id));
    if (offline) return;
    try {
      await call("DELETE", `/api/messages/${id}`);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That couldn’t be deleted.");
    }
    void refresh();
  };

  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <div className="chat" role="group" aria-label={`Secret chat about ${entry.title || "this gift"}`}>
      <p className="chat-about">{forSelf ? `Between everyone but ${author}, who can’t see any of this.` : "Everyone who has joined can see this."}</p>
      {messages == null ? (
        <p className="chat-quiet">Loading…</p>
      ) : (
        messages.length > 0 && (
          <ol className="chat-log">
            {messages.map((m) =>
              m.kind === "said" ? (
                <li key={m.id} className="chat-said">
                  <span className="chat-who">{m.mine ? "You" : m.by.name}</span>
                  <span className="chat-words">{m.body}</span>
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
