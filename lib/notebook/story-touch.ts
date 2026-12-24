/* The story, touch edition (phones, tablets, narrow windows). Nothing is pinned and nothing is scrubbed: the pages are
   sheets of paper that slide over each other with native scrolling, each scene plays once when it arrives, and the
   reader's hands do the rest: open the door, clear the desk, answer, pick a dog, swipe through the students' cards.
   Same scenes as the desktop edition (./scenes); layout in styles/touch.css. */
import type { Core } from "./core";
import { $, $$, need, pop, release, seg, setVar, settle } from "./util";
import { makeCtx, pageTop, type StoryStrings } from "./scenes/ctx";
import { cover } from "./scenes/cover";
import { notebook, ownWords, pageHeads } from "./scenes/writing";
import { silence } from "./scenes/silence";
import { desk } from "./scenes/desk";
import { door } from "./scenes/door";
import { guess } from "./scenes/guess";
import { threeWays, twoSentences } from "./scenes/students";
import { room } from "./scenes/room";
import { pageCount, PAGES } from "./scenes/pages";

const ORDER = ["cover", ...PAGES];

export function mountTouchStory(B: Core, S: StoryStrings): () => void {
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

  /* the introduction to the three students stands above their cards instead of being the first one */
  const track = need("#track");
  const intro = need(".p0", track);
  track.before(intro);
  c.undo(() => track.prepend(intro));

  /* ── sheets: each page sticks when its last line is on screen, and the next one slides over it ── */
  let geo: { top: number; h: number }[] = [];
  let dark = Infinity;
  let vh = innerHeight;
  const main = need("main");
  const measure = (): void => {
    /* React removes the page a moment before the cleanup runs */
    if (!quiet.el.isConnected) return;
    vh = innerHeight;
    /* touch.css rests each sheet on its last line, in svh: a toolbar that shows or hides must not move it */
    secs.forEach((el) => setVar(el, "--sheet", el.offsetHeight + "px"));
    let y = pageTop(main);
    geo = secs.map((el) => {
      const g = { top: y, h: el.offsetHeight };
      y += g.h;
      return g;
    });
    dark = geo[1].top + quiet.el.offsetTop;
  };
  c.hook((y) => {
    if (!geo.length) return;
    let page = 0;
    geo.forEach((g, i) => {
      if (g.top - y <= vh * 0.5) page = i;
      const over = i < geo.length - 1 ? geo[i + 1].top - y : Infinity;
      const covered = over <= -2;
      /* a covered sheet is not worth painting, but it must be back long before a quick swipe up can show it */
      secs[i].classList.toggle("away", over <= -vh * 1.5);
      secs[i].classList.toggle("covered", covered);
      secs[i].classList.toggle("onscreen", !covered && g.top - y < vh);
    });
    /* the header turns white while the black page is under it */
    if (dark - y <= 36) secs[1].dataset.toneNow = "dark";
    else delete secs[1].dataset.toneNow;
    showPage(page);
  });

  let width = 0;
  let rows = 0,
    said = 0;
  const layout = (): void => {
    width = innerWidth;
    book.build();
    own.build();
    table.measure();
    /* rebuilt after a rotation: what was already written stays written */
    book.seek(rows, 1, false);
    own.seek(said, said);
    measure();
    B.wake();
  };

  const scenes = (): void => {
    const on = (sel: string, fn: () => void, amount?: number): void => c.undo(B.enter(need(sel), fn, amount));
    heads.build().forEach((h) => on(`.pg-${h.sec.id}`, () => c.play(700, h.seek)));

    on("#nb", () =>
      c.play(2400, (k) => {
        rows = k;
        book.seek(k, seg(k, 0, 0.25), k < 1);
      }),
    );
    on("#hes", quiet.start, 0.45);

    table.fill(0);
    on("#bag", () => c.play(1500, (k) => table.fill(k)));

    /* the door waits for a hand; if nobody knocks, it opens by itself so that nobody misses what is behind it */
    let opened = false;
    const open = (): void => {
      if (opened) return;
      opened = true;
      c.play(1300, (k) => gate.seek(0.2 + 0.34 * k));
    };
    gate.seek(0.05);
    on("#turn .door3d", () => {
      c.play(600, (k) => !opened && gate.seek(0.05 + 0.15 * k));
      c.later(3200, open);
    });
    c.on(need<HTMLElement>("#turn .door-panel"), "click", open);

    gap.seek(0);
    on(".sent", () => c.play(700, (k) => gap.seek(k)));

    on("#ill1", () => c.play(1200, ways.sketch), 0.6);
    on("#note", () => c.play(700, ways.unfold), 0.6);
    on("#ill3", () => c.play(900, ways.watch, ways.startWatch), 0.6);

    pair.seek(0.24);
    on(".kb", () => c.play(1300, (k) => pair.seek(0.24 + 0.3 * k)), 0.5);

    on(".write", () =>
      c.play(3000, (k) => {
        said = k;
        own.seek(seg(k, 0, 0.88), seg(k, 0.88, 1));
      }),
    );

    const ab = need("#about");
    on(".ab-art", () =>
      c.play(1200, (k) => {
        setVar(ab, "--am", release(seg(k, 0.1, 0.85)).toFixed(3));
        setVar(ab, "--ad", pop(seg(k, 0.8, 1)).toFixed(3));
        setVar(need(".ab-photo"), "--cv", settle(seg(k, 0, 0.5)).toFixed(3));
      }),
    );
    if (!B.RM) setVar(need(".ab-photo"), "--cv", 0);
  };

  /* the cards: dots that follow the thumb */
  const cards = $$(".panel", track);
  const dots = document.createElement("div");
  dots.className = "cards-dots";
  dots.setAttribute("aria-hidden", "true");
  dots.innerHTML = cards.map(() => "<i></i>").join("");
  track.after(dots);
  c.undo(() => dots.remove());
  const io = new IntersectionObserver((es) => es.forEach((e) => dots.children[cards.indexOf(e.target as HTMLElement)]?.classList.toggle("on", e.intersectionRatio > 0.6)), {
    root: track,
    threshold: [0, 0.6, 1],
  });
  cards.forEach((el) => io.observe(el));
  c.undo(() => io.disconnect());

  void B.ready.then(() => {
    if (!c.alive()) return;
    layout();
    front.intro();
    scenes();
    B.watchIll();
    /* images and late text change heights; a toolbar sliding away does not */
    const ro = new ResizeObserver(() => {
      measure();
      B.wake();
    });
    secs.forEach((el) => ro.observe($(":scope > .stage", el) ?? el));
    c.undo(() => ro.disconnect());
  });
  let rz: ReturnType<typeof setTimeout> | undefined;
  c.on(window, "resize", () => {
    if (innerWidth === width) return;
    clearTimeout(rz);
    rz = setTimeout(() => c.alive() && layout(), 160);
  });

  return () => {
    clearTimeout(rz);
    c.dispose();
  };
}
