/* Classes and Approach live in the same notebook as the story: handwritten page headings and, on desktop, a first
   page that turns over like a cover. The wrapper (cover), the paper classes, z-indexes and page numbers are
   rendered by the page markup; this only animates it. mountPaper() returns a cleanup that removes all it added. */
import type { Core } from "./core";
import { make as write } from "./write";
import { $, clamp, seg, setVar } from "./util";
import { holdUnder, turnPage, unpeel } from "./peel";
import { pageTop } from "./scenes/ctx";

const NS = "http://www.w3.org/2000/svg";

/** handwritten headings, in the steady pen of a seventeen-year-old: selector → text (English lesson content) */
const HEADS: Record<string, string> = {
  ".dial": "How old?",
  "#week": "My timetable",
  ".tk": "Free week",
  ".faq": "Questions",
  "#reasons": "Five reasons",
};

interface Head {
  sec: HTMLElement;
  seek: (k: number) => void;
}

export function mountPaper(B: Core): () => void {
  const { RM, TOUCH } = B;
  const mob = innerWidth < (TOUCH ? 600 : 700);
  let alive = true;
  const heads: Head[] = [];
  const created: SVGElement[] = [];
  const main = $("main");
  const turns = main ? [...main.querySelectorAll<HTMLElement>(".turns")] : [];

  const stops: (() => void)[] = [];
  const write900 = (seek: (k: number) => void): void => {
    const t0 = performance.now();
    const f = (): void => {
      if (!alive) return;
      const k = clamp((performance.now() - t0) / 900);
      seek(k);
      if (k < 1) requestAnimationFrame(f);
    };
    f();
  };
  const under = (el: HTMLElement): HTMLElement | null => el.nextElementSibling as HTMLElement | null;

  void B.ready.then(() => {
    if (!alive) return;
    Object.entries(HEADS).forEach(([sel, txt], i) => {
      const sec = $(sel);
      if (!sec) return;
      const host = $(".stage", sec) ?? sec;
      const size = mob ? 22 : 32;
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("class", "pghead");
      svg.setAttribute("aria-hidden", "true");
      host.appendChild(svg);
      created.push(svg);
      const wr = write(svg, txt, { font: "cursive", size, x: 4, y: size * 0.92, jitter: 0.12, seed: 90 + i, cls: "grown", press: 1 });
      const wd = Math.ceil(wr.width()) + 12;
      const H = Math.ceil(size * 1.45);
      svg.setAttribute("viewBox", `0 0 ${wd} ${H}`);
      svg.style.width = wd + "px";
      svg.style.height = H + "px";
      const u = document.createElementNS(NS, "path");
      u.setAttribute("pathLength", "1");
      u.setAttribute("class", "pg-u");
      u.setAttribute("d", `M2 ${H - 5} C${wd * 0.3} ${H - 1} ${wd * 0.6} ${H - 8} ${wd - 4} ${H - 4}`);
      svg.appendChild(u);
      const seek = (k: number): void => {
        wr.set(seg(k, 0, 0.85));
        setVar(u, "--k", seg(k, 0.82, 1).toFixed(3));
      };
      if (RM) seek(1);
      else if (TOUCH) stops.push(B.enter(svg, () => write900(seek)));
      else heads.push({ sec, seek });
    });
  });

  const unhook = B.addHook((y) => {
    if (RM || TOUCH) return;
    const vh = innerHeight;
    /* all reads first, then the writes */
    const at = heads.map((h) => pageTop(h.sec) - y);
    const pages = turns.map((el) => {
      const next = under(el);
      const stage = $<HTMLElement>(":scope > .stage", el) ?? el;
      return { el, next, stage, w: stage.clientWidth, h: stage.clientHeight, left: pageTop(el) + el.offsetHeight - y - vh, top: next ? pageTop(next) - y : 0 };
    });
    heads.forEach((h, i) => {
      if (at[i] < vh && at[i] > -vh * 8) h.seek(clamp((vh * 0.9 - at[i]) / (vh * 0.7)));
    });
    for (const p of pages) turnPage(p.el, p.stage, p.next, p.left, p.top, p.w, p.h, vh);
  });

  return () => {
    alive = false;
    unhook();
    stops.forEach((f) => f());
    created.forEach((el) => el.parentNode?.removeChild(el));
    for (const el of turns) {
      unpeel(el.querySelector<HTMLElement>(":scope > .stage") ?? el);
      holdUnder(under(el), 0);
      el.classList.remove("gone");
    }
  };
}
