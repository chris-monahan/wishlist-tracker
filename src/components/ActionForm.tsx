"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

export interface FieldSpec {
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  defaultValue?: string;
  hint?: string;
  maxLength?: number;
}

interface Props {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  fields?: FieldSpec[];
  hidden?: Record<string, string>;
  submit: string;
  /** Styles the button as the page's one prominent action. */
  prominent?: boolean;
  /** Extra controls between the fields and the button. */
  children?: ReactNode;
  /** Links shown beside the button. */
  aside?: ReactNode;
  /** Use when several forms share a page, so each isn't its own page column. */
  bare?: boolean;
}

/** One of the site's few plain forms. Shows what the server said beneath the fields. */
export function ActionForm({ action, fields = [], hidden = {}, submit, prominent, children, aside, bare }: Props) {
  const [state, run, pending] = useActionState(action, null);
  // Submitted by hand so that what was typed stays put when the server says no.
  const submitForm = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  };
  return (
    <form action={run} onSubmit={submitForm} className={bare ? undefined : "form"} style={bare ? { display: "grid", gap: 20 } : undefined}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}
          <input name={f.name} type={f.type ?? "text"} autoComplete={f.autoComplete ?? "off"} defaultValue={f.defaultValue} maxLength={f.maxLength ?? 200} required />
          {f.hint && <span className="hint">{f.hint}</span>}
        </label>
      ))}
      {children}
      {state?.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state?.done && (
        <p className="done" role="status">
          {state.done}
        </p>
      )}
      <div className="row">
        <button className={prominent ? "btn berry" : "btn"} disabled={pending}>
          {submit}
        </button>
        {aside}
      </div>
    </form>
  );
}
