/* The story, desktop edition: pinned pages driven by the scroll, turning over like paper. Every scrubbed value
   reverses cleanly on the way up. The scenes themselves live in ./scenes and are shared with the touch edition
   (story-touch.ts). Markup: app/[locale]/page.tsx. mountStory() returns a cleanup that removes all it added. */
import type { Core } from "./core";
import { $, $$, clamp, need, pop, release, seg, settle, setVar } from "./util";
import { TURN, turnPage, unpeel } from "./peel";
import { makeCtx, pageTop, type StoryStrings } from "./scenes/ctx";
import { cover } from "./scenes/cover";
import { notebook, ownWords, pageHeads, type PageHead } from "./scenes/writing";
import { silence } from "./scenes/silence";
import { desk } from "./scenes/desk";
import { door } from "./scenes/door";
import { guess } from "./scenes/guess";
import { threeWays, twoSentences } from "./scenes/students";
import { room } from "./scenes/room";
import { pageCount, PAGES } from "./scenes/pages";

const ORDER = ["cover", ...PAGES];
/** cover to "own": every page before "about" */
const TURNS = ORDER.indexOf("about");

export function mountStory(B: Core, S: StoryStrings): () => void {
  const { RM, FINE } = B;
  const c = makeCtx(B, S);
  const front = cover(c);
  const book = notebook(c);
  const quiet = silence(c);
  const table = desk(c);
  const gate = door(c);
  const gap = guess(c);
  const ways = threeWays(c);
  const pair = twoSentences(c);
  const own = ownWords(c);
  const heads = pageHeads(c);
  const showPage = pageCount(c);
  room(c);

  const secs = ORDER.map((id) => need("#" + id));
  [...need("main").children].forEach((el, i, all) => ((el as HTMLElement).style.zIndex = String(all.length - i)));
  const stages = secs.map((el) => $(":scope > .stage", el) ?? el);
  const wallLines = $$(".wall-lines li");
  const blot = need("#blot");
  const abPhoto = need(".ab-photo");
  const abImg = need(".ab-photo i");
  const abName = need(".ab-name");
  const why = need("#why");

  /* everything the frame needs to know about the layout, read once */
  let vw = innerWidth,
    vh = innerHeight;
  let geo: { top: number; h: number; pw: number; ph: number }[] = [];
  let written: PageHead[] = [];
  let nbAt: [number, number] = [0, 0];
  let whyAt: [number, number] = [0, 0];
  const layout = (): void => {
    vw = document.documentElement.clientWidth;
    vh = innerHeight;
    book.build();
    own.build();
    written = heads.build();
    table.measure();
    /* a page lies still under the turning one for TURN screens before its own scene starts */
    geo = secs.map((el, i) => {
      const lead = !RM && el.classList.contains("under") ? vh * TURN : 0;
      return { top: pageTop(el) + lead, h: el.offsetHeight - lead, pw: stages[i].clientWidth, ph: stages[i].clientHeight };
    });
    const a = book.el.getBoundingClientRect(),
      b = stages[1].getBoundingClientRect(),
      w = why.getBoundingClientRect();
    nbAt = [a.left - b.left, a.top - b.top];
    whyAt = [w.left + w.width / 2, w.top + scrollY + w.height / 2];
    if (RM) finish();
    B.wake();
  };
  /** reduced motion: every scene in its final state */
  const finish = (): void => {
    book.seek(1, 1, false);
    own.seek(1, 1);
    written.forEach((h) => h.seek(1));
    table.fill(1);
    gate.seek(1);
    gap.seek(1);
    ways.sketch(1);
    ways.unfold(1);
    ways.watch(1);
    ways.startWatch();
    pair.seek(1);
    quiet.start();
  };

  const scene: Record<string, (p: number, el: HTMLElement) => void> = {
    wall(p, el) {
      book.seek(seg(p, 0.05, 0.34), seg(p, 0, 0.08), p < 0.36);
      wallLines.forEach((l, k) => setVar(l, "--a", release(seg(p, 0.05 + k * 0.065, 0.1 + k * 0.065)).toFixed(3)));
      const t = book.tip();
      setVar(el, "--bx", (nbAt[0] + (t?.x ?? 0) - 3).toFixed(0) + "px");
      setVar(el, "--by", (nbAt[1] + (t?.y ?? 0) - 58).toFixed(0) + "px");
      const k = seg(p, 0.36, 0.44);
      setVar(blot, "--bs", ((Math.pow(k, 1.6) * Math.hypot(vw, vh)) / 12).toFixed(2));
      if (k > 0.6) el.dataset.toneNow = "dark";
      else delete el.dataset.toneNow;
      setVar(el, "--ho", seg(p, 0.43, 0.47).toFixed(3));
      if (p > 0.45) quiet.start();
      else if (p < 0.41) quiet.reset();
    },
    test(p) {
      setVar(table.el, "--fall", (1 - pop(seg(p, 0, 0.1))).toFixed(3));
      table.fill(seg(p, 0.06, 0.34));
      table.clear(Math.floor(seg(p, 0.4, 0.68) * table.N));
    },
    turn: (p) => gate.seek(p),
    wrong: () => undefined,
    six(p, el) {
      /* four steps sideways: three students, then the two sentences. The page starts to turn at p = .83 */
      const u = seg(p, 0.02, 0.64);
      let h = 0;
      for (let k = 0; k < 4; k++) h += settle(seg(u, k / 4 + 0.05, (k + 1) / 4 - 0.04)) / 4;
      setVar(el, "--hx", h.toFixed(4));
      ways.sketch(seg(h, 0.08, 0.25));
      ways.unfold(seg(h, 0.34, 0.48));
      ways.watch(seg(h, 0.57, 0.73));
      if (h > 0.73) ways.startWatch();
      else ways.resetWatch();
      pair.seek(0.54 * seg(p, 0.55, 0.79));
    },
    own: (p) => own.seek(seg(p, 0.03, 0.38), seg(p, 0.38, 0.48)),
    about(_p, el) {
      const g = geo[ORDER.indexOf("about")];
      const k = clamp((vh - (g.top - B.sy())) / (vh + g.h));
      setVar(abPhoto, "--cv", settle(seg(k, 0.05, 0.38)).toFixed(3));
      setVar(abPhoto, "--py", ((k - 0.5) * -60).toFixed(1) + "px");
      setVar(abImg, "--pi", ((k - 0.5) * 40).toFixed(1) + "px");
      setVar(abName, "--ny", ((k - 0.5) * 140).toFixed(1) + "px");
      setVar(el, "--am", release(seg(k, 0.12, 0.55)).toFixed(3));
      setVar(el, "--ad", pop(seg(k, 0.5, 0.62)).toFixed(3));
    },
  };

  if (!RM)
    c.hook((y) => {
      if (!geo.length) return;
      if (y < vh * 1.2) {
        setVar(front.hero, "--split", settle(clamp(y / (vh * 0.55))).toFixed(4));
        const [mx, my, seen] = B.mouse();
        if (seen && FINE) front.hover(Math.hypot(mx - whyAt[0], my - (whyAt[1] - y)));
      }
      let page = 0;
      ORDER.forEach((id, i) => {
        const g = geo[i];
        const at = g.top - y;
        if (at <= vh * 0.5) page = i;
        /* pinned pages turn; the last two simply scroll */
        if (i < TURNS) turnPage(secs[i], stages[i], at + g.h - vh, g.pw, g.ph, vh);
        const near = at < vh * 1.3 && at + g.h > -vh * 0.2;
        secs[i].classList.toggle("onscreen", near);
        if (near) scene[id]?.(clamp(-at / Math.max(1, g.h - vh)), secs[i]);
        if (near && id === "wrong") gap.seek(clamp((vh * 0.6 - at) / (vh * 0.6)));
      });
      showPage(page);
      for (const h of written) {
        const at = geo[secs.indexOf(h.sec)].top - y;
        if (at < vh && at > -vh * 4) h.seek(clamp((vh * 0.9 - at) / (vh * 0.7)));
      }
    });
  c.on(gate.knob, "click", () => {
    const g = geo[ORDER.indexOf("turn")];
    if (g && !RM) B.scrollToY(g.top + (g.h - vh) * 0.52, 1.6);
  });

  /* paper leans toward the pointer */
  if (FINE && !RM)
    $$(".k-s, .ab-art, .folded").forEach((el) => {
      el.classList.add("tilt");
      c.on(el, "pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5,
          y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(900px) rotateY(${(x * 10).toFixed(2)}deg) rotateX(${(-y * 8).toFixed(2)}deg)`;
      });
      c.on(el, "pointerleave", () => (el.style.transform = ""));
      c.undo(() => {
        el.classList.remove("tilt");
        el.style.transform = "";
      });
    });

  void B.ready.then(() => {
    if (!c.alive()) return;
    layout();
    front.intro();
  });
  let rz: ReturnType<typeof setTimeout> | undefined;
  c.on(window, "resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => c.alive() && layout(), 160);
  });
  B.watchIll();

  return () => {
    clearTimeout(rz);
    stages.forEach(unpeel);
    c.dispose();
  };
}
