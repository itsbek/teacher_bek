/* What every scene of the story shares: a lifetime (everything attached here is removed by dispose()), timers,
   listeners and a small clock. Scenes expose seek(p): the desktop edition feeds it scroll progress, the touch
   edition feeds it time. */
import type { Core } from "../core";
import { clamp } from "../util";

export interface StoryStrings {
  /** aria-label of the draggable "why" */
  whyAria: string;
  /** after a dog is picked (HTML) */
  picked: string;
  /** marking for each guess (HTML) */
  answers: { goed: string; went: string; wented: string };
  /** the header chip: "Page" … "cover" */
  chipCover: string;
  /** "page" — the handwritten page number word */
  pageWord: string;
}

export interface Ctx {
  B: Core;
  S: StoryStrings;
  /** a phone-sized page: fewer rows, smaller handwriting */
  small: boolean;
  signal: AbortSignal;
  alive: () => boolean;
  later: (ms: number, f: () => void) => () => void;
  on: <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => void;
  /** run fn(0…1) over `ms`, then done(). With reduced motion it jumps to the end */
  play: (ms: number, fn: (k: number) => void, done?: () => void) => () => void;
  /** frame hook, removed with the scene */
  hook: (h: (y: number, t: number) => void) => void;
  /** put a drawing into an element; emptied again on dispose */
  draw: (el: Element, html: string) => void;
  /** run on dispose */
  undo: (f: () => void) => void;
  dispose: () => void;
}

export function makeCtx(B: Core, S: StoryStrings): Ctx {
  const ac = new AbortController();
  const undos: (() => void)[] = [];
  let alive = true;
  const c: Ctx = {
    B,
    S,
    small: innerWidth < (B.TOUCH ? 600 : 700),
    signal: ac.signal,
    alive: () => alive,
    later(ms, f) {
      const id = setTimeout(() => alive && f(), ms);
      undos.push(() => clearTimeout(id));
      return () => clearTimeout(id);
    },
    on(el, type, fn) {
      el.addEventListener(type, fn as EventListener, { signal: ac.signal });
    },
    play(ms, fn, done) {
      let stopped = false;
      if (B.RM) {
        fn(1);
        done?.();
        return () => undefined;
      }
      const t0 = performance.now();
      const f = (): void => {
        if (!alive || stopped) return;
        const k = clamp((performance.now() - t0) / ms);
        fn(k);
        if (k < 1) requestAnimationFrame(f);
        else done?.();
      };
      f();
      return () => {
        stopped = true;
      };
    },
    hook(h) {
      undos.push(B.addHook(h));
    },
    draw(el, html) {
      el.innerHTML = html;
      undos.push(() => {
        el.innerHTML = "";
      });
    },
    undo: (f) => void undos.push(f),
    dispose() {
      alive = false;
      ac.abort();
      undos.reverse().forEach((f) => f());
    },
  };
  return c;
}

/** Position in the page, ignoring transforms and the hold of a turning page (getBoundingClientRect would not). */
export function pageTop(el: HTMLElement): number {
  let y = 0;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
}
