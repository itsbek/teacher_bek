"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { track } from "@/lib/analytics";
import { getCore } from "@/lib/notebook/core";
import { ZALO_URL, errorKeyFor, postLead, useTurnstile, type ClientErrorCode } from "@/lib/leads/client";

/* "Your turn": a short chat that collects what Bek needs, then sends it to /api/contact.
   Port of docs/v4/proto2/js/talk.js. It renders into the same `.chat` / `.chat-in` markup the CSS styles,
   as two siblings inside the footer's #talk section. */

export interface ChatStrings {
  hi: string;
  who: [string, string];
  ageC: string;
  ageS: string;
  name: string;
  namePh: string;
  phone: string;
  phonePh: string;
  note: string;
  notePh: string;
  skip: string;
  next: string;
  consent: string;
  send: string;
  /** with {name} */
  done: string;
  zalo: string;
  copy: string;
  copied: string;
  /** with {name} {age} */
  msgChild: string;
  msgSelf: string;
  yrs: string;
  bad: string;
  badName: string;
  failZalo: string;
  /** shown when the anti-spam check could not load */
  captchaZalo: string;
  /** the `leads` namespace error messages, by errorKeyFor() key */
  errors: Record<string, string>;
}

interface ChatProps {
  locale: string;
  strings: ChatStrings;
}

interface Bubble {
  id: number;
  who: "bek" | "me";
  text: string;
  typing: boolean;
}

type Pending =
  | { kind: "chips"; opts: string[]; cls: string; resolve: (i: number) => void }
  | { kind: "field"; field: FieldKind; ph: string; resolve: (v: string) => void }
  | { kind: "summary" }
  | { kind: "after" }
  | null;

interface Collected {
  who: 0 | 1;
  age: number;
  name: string;
  phone: string;
  note: string;
}

const SEND_FLIGHT_MS = 1100;
const TYPING_MS = 250;
const HEADER_PX = 80;

type FieldKind = "name" | "tel" | "note";

/* The note travels inside `message` (server limit 2000, lib/leads/handler.ts), after the one-line greeting. */
const FIELDS = {
  name: { type: "text", autoComplete: "name", autoCapitalize: "words", enterKeyHint: "next", maxLength: 100 },
  tel: { type: "tel", autoComplete: "tel", autoCapitalize: "off", enterKeyHint: "next", maxLength: 30 },
  note: { type: "text", autoComplete: "off", autoCapitalize: "sentences", enterKeyHint: "done", maxLength: 500 },
} as const;

function BubbleView({ b }: { b: Bubble }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const cls = `bb ${b.who}${shown ? " in" : ""}${b.who === "bek" && !b.typing ? " said" : ""}`;
  return (
    <p className={cls}>
      {b.typing ? (
        <span className="typing">
          <i />
          <i />
          <i />
        </span>
      ) : (
        b.text
      )}
    </p>
  );
}

function Field({
  kind,
  ph,
  S,
  onDone,
  onFocus,
}: {
  kind: FieldKind;
  ph: string;
  S: ChatStrings;
  onDone: (v: string) => void;
  onFocus: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const f = FIELDS[kind];
  const optional = kind === "note";
  useEffect(() => {
    // on touch the first field waits for a tap, so the keyboard never opens by itself
    if (kind === "name" && document.documentElement.classList.contains("touch")) return;
    const id = setTimeout(() => input.current?.focus({ preventScroll: true }), 50);
    return () => clearTimeout(id);
  }, [kind]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = (input.current?.value ?? "").trim();
    if (!v && !optional) {
      input.current?.focus();
      return;
    }
    if (kind === "tel" && v.replace(/\D/g, "").length < 9) {
      setErr(S.bad);
      return;
    }
    if (kind === "name" && v.length < 2) {
      setErr(S.badName);
      return;
    }
    onDone(v);
  };
  return (
    <>
      <form className="fld" onSubmit={submit}>
        <input
          ref={input}
          className="inp"
          {...f}
          placeholder={ph}
          inputMode={kind === "tel" ? "tel" : undefined}
          aria-label={ph}
          required={!optional}
          onFocus={onFocus}
        />
        <button className="go mag" data-cur="send">
          {S.next} →
        </button>
        {optional && (
          <button type="button" className="skp" onClick={() => onDone("")}>
            {S.skip}
          </button>
        )}
      </form>
      <p className="err" aria-live="polite">
        {err}
      </p>
    </>
  );
}

export function Chat({ locale, strings: S }: ChatProps) {
  const chatRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [pending, setPending] = useState<Pending>(null);
  const [consent, setConsent] = useState(false);
  const [flying, setFlying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [active, setActive] = useState(false);
  const honeypot = useRef<HTMLInputElement>(null);
  const data = useRef<Collected>({ who: 0, age: 0, name: "", phone: "", note: "" });
  const startedAt = useRef(0);
  const started = useRef(false);
  const alive = useRef(false);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const ts = useTurnstile(active);
  const answered = useRef(false);
  const viewTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const wait = (ms: number) =>
    new Promise<void>((res) => {
      const id = setTimeout(() => {
        timers.current.delete(id);
        res();
      }, ms);
      timers.current.add(id);
    });

  /* One scroll per step, once everything has stopped moving: the new answer area is on the page and, on a
     phone, the keyboard has finished opening (visualViewport is what is left above it). Nothing moves before
     the visitor's first answer, so reading past the chat is never pulled back. */
  const scrollIn = (delay = 180) => {
    if (!answered.current) return;
    clearTimeout(viewTimer.current);
    viewTimer.current = setTimeout(() => {
      const box = boxRef.current;
      if (!box) return;
      const r = (box.querySelector(".fld") ?? box).getBoundingClientRect();
      const vv = window.visualViewport;
      const top = (vv?.offsetTop ?? 0) + HEADER_PX;
      const bottom = (vv?.offsetTop ?? 0) + (vv?.height ?? innerHeight) - 16;
      // bring the bottom into view, but never push the top under the header
      const y = r.top < top ? r.top - top : Math.max(0, Math.min(r.bottom - bottom, r.top - top));
      if (Math.abs(y) < 2) return;
      const core = getCore();
      if (core) core.scrollToY(core.sy() + y, 0.6);
      else scrollBy(0, y);
    }, delay);
  };

  const push = (who: "bek" | "me", text: string, typing = false): number => {
    const id = nextId.current++;
    setBubbles((l) => [...l, { id, who, text, typing }]);
    return id;
  };
  const bek = async (text: string): Promise<void> => {
    const id = push("bek", "", true);
    await wait(TYPING_MS);
    if (!alive.current) return;
    setBubbles((l) => l.map((b) => (b.id === id ? { ...b, text, typing: false } : b)));
    scrollIn();
  };
  const chips = (opts: string[], cls = ""): Promise<number> =>
    new Promise((resolve) => {
      setPending({
        kind: "chips",
        opts,
        cls,
        resolve: (i) => {
          setPending(null);
          answered.current = true;
          push("me", opts[i]);
          resolve(i);
        },
      });
    });
  const field = (kind: FieldKind, ph: string): Promise<string> =>
    new Promise((resolve) => {
      setPending({
        kind: "field",
        field: kind,
        ph,
        resolve: (v) => {
          setPending(null);
          if (v) push("me", v);
          resolve(v);
        },
      });
    });

  const compose = (): string => {
    const d = data.current;
    const base = (d.who === 0 ? S.msgChild : S.msgSelf).replace("{name}", d.name).replace("{age}", String(d.age));
    return base + (d.note ? " " + d.note : "");
  };

  const run = async (): Promise<void> => {
    startedAt.current = Date.now();
    const d = data.current;
    await bek(S.hi);
    if (!alive.current) return;
    d.who = (await chips(S.who)) === 0 ? 0 : 1;
    await bek(d.who === 0 ? S.ageC : S.ageS);
    if (!alive.current) return;
    const ages: string[] = [];
    for (let a = 5; a <= 17; a++) ages.push(a + S.yrs);
    d.age = (await chips(ages, "ages")) + 5;
    await bek(S.name);
    if (!alive.current) return;
    d.name = await field("name", S.namePh);
    await bek(S.phone);
    if (!alive.current) return;
    d.phone = await field("tel", S.phonePh);
    await bek(S.note);
    if (!alive.current) return;
    d.note = await field("note", S.notePh);
    setActive(true);
    setPending({ kind: "summary" });
    scrollIn();
  };

  useEffect(() => {
    alive.current = true;
    const t = timers.current;
    const onKeyboard = () => {
      if (boxRef.current?.contains(document.activeElement)) scrollIn();
    };
    window.visualViewport?.addEventListener("resize", onKeyboard);
    const host = chatRef.current?.parentElement;
    let io: IntersectionObserver | null = null;
    if (host) {
      io = new IntersectionObserver(
        (es) => {
          if (started.current || !es.some((e) => e.isIntersecting)) return;
          started.current = true;
          io?.disconnect();
          void run();
        },
        { threshold: 0.3 },
      );
      io.observe(host);
    }
    return () => {
      alive.current = false;
      io?.disconnect();
      window.visualViewport?.removeEventListener("resize", onKeyboard);
      clearTimeout(viewTimer.current);
      t.forEach(clearTimeout);
      t.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (): Promise<void> => {
    if (!consent || flying) return;
    if (ts.enabled && !ts.token) return;
    const d = data.current;
    setFlying(true);
    setFailed(false);
    const [res] = await Promise.all([
      postLead("/api/contact", {
        name: d.name,
        phone: d.phone,
        message: compose(),
        forWhom: d.who === 0 ? "child" : "self",
        level: String(d.age),
        consent: true,
        consentText: S.consent,
        locale,
        website: honeypot.current?.value ?? "",
        formStartedAt: startedAt.current,
        ...(ts.enabled ? { turnstileToken: ts.token } : {}),
      }),
      wait(SEND_FLIGHT_MS),
    ]);
    if (!alive.current) return;
    setFlying(false);
    if (res.ok) {
      track("generate_lead", { lead_source: "chat", site_language: locale });
      setPending(null);
      await bek(S.done.replace("{name}", d.name));
      if (!alive.current) return;
      setPending({ kind: "after" });
      scrollIn();
      return;
    }
    const code: ClientErrorCode = res.code;
    track("lead_error", { error_code: code });
    ts.reset();
    setFailed(true);
    await bek(S.errors[errorKeyFor(code)] ?? S.errors.errorNetwork);
    scrollIn();
  };

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard?.writeText(compose());
    } catch {
      /* clipboard unavailable: the message is still in the Zalo flow */
    }
    setCopied(true);
  };

  const zaloRow = (
    <div className="after-send">
      <a className="btn mag" href={ZALO_URL} target="_blank" rel="noopener noreferrer" data-cur="say hi">
        {S.zalo}
      </a>
      <button type="button" className="btn ghost mag" onClick={() => void copy()} data-cur="copy">
        {copied ? S.copied : S.copy}
      </button>
    </div>
  );

  return (
    <>
      <div className="chat" id="chat" ref={chatRef} aria-live="polite">
        {bubbles.map((b) => (
          <BubbleView key={b.id} b={b} />
        ))}
      </div>
      <div className="chat-in" id="chatIn" ref={boxRef}>
        {pending?.kind === "chips" && (
          <div className={`chips ${pending.cls}`}>
            {pending.opts.map((o, i) => (
              <button key={i} type="button" className="chip-o mag" data-cur="pick" onClick={() => pending.resolve(i)}>
                {o}
              </button>
            ))}
          </div>
        )}
        {pending?.kind === "field" && (
          <Field
            key={pending.field}
            kind={pending.field}
            ph={pending.ph}
            S={S}
            onDone={pending.resolve}
            onFocus={() => scrollIn(450)}
          />
        )}
        {pending?.kind === "summary" && (
          <div className="sum">
            <label className="cons">
              <input type="checkbox" id="cons" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>{S.consent}</span>
            </label>
            {/* honeypot: real visitors never see or fill this */}
            <input
              ref={honeypot}
              className="vh"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              defaultValue=""
            />
            {ts.enabled && <div ref={ts.containerRef} />}
            <button
              type="button"
              className={`send mag${flying ? " flying" : ""}`}
              id="send"
              disabled={!consent || flying || (ts.enabled && !ts.token)}
              data-cur="send"
              onClick={() => void send()}
            >
              <span>{S.send}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2 12 22 3l-6 19-4-8z" />
              </svg>
            </button>
            {(failed || ts.unavailable) && zaloRow}
            {ts.unavailable && <p className="err">{S.captchaZalo}</p>}
            {failed && !ts.unavailable && <p className="err">{S.failZalo}</p>}
          </div>
        )}
        {pending?.kind === "after" && zaloRow}
      </div>
    </>
  );
}
