/* 3 · the week piles up on the study desk as sticky notes, then the reader (or the scroll) clears it.
   Four rows of three, in desk-drawing units: the desktop is at y = 92, centre x = 160. Seeded: same every visit. */
import type { Ctx } from "./ctx";
import { INK } from "../ink";
import { $$, clamp, need, pop, rng, setVar } from "../util";

interface Tag {
  el: HTMLElement;
  i: number;
  x: number;
  y: number;
  r: number;
  o: number;
  vx: number;
  vy: number;
  out: boolean;
  drag: boolean;
  fly: boolean;
  back: boolean;
  auto: boolean;
}

const PILE = [3, 3, 3, 3, 2, 2];
const DESK_W = 320,
  DESK_TOP = -70;

export function desk(c: Ctx) {
  const bag = need("#bag");
  const taken = need("#taken");
  const rel = need("#rel");
  const tags = $$(".tag", bag);
  const N = tags.length;
  c.draw(need("#bagIll"), INK.desk());
  const r = rng(21);
  const rest: [number, number, number][] = [];
  for (let row = 0, i = 0; i < N; row++) {
    const n = Math.min(PILE[row] ?? 2, N - i);
    for (let k = 0; k < n; k++, i++)
      rest.push([-29 * (n - 1) + k * 58 + (r() - 0.5) * 8 + (row % 2 ? 12 : -12), 46 - row * 33 - r() * 3, (r() - 0.5) * 14]);
  }
  const fall = tags.map((): [number, number] => [(r() - 0.5) * 220, (r() - 0.5) * 120]);
  let acc = 0;
  const delay = tags.map(() => (acc += 0.5 + r() * 0.9));
  const span = acc + 1;
  const A: Tag[] = tags.map((el, i) => ({ el, i, x: 0, y: 0, r: 0, o: 1, vx: 0, vy: 0, out: false, drag: false, fly: false, back: false, auto: false }));
  let vh = innerHeight;
  let unit = 1,
    drop = 0,
    gone = 0,
    autoN = 0;
  const paint = (a: Tag): void => {
    setVar(a.el, "--x", a.x.toFixed(1) + "px");
    setVar(a.el, "--y", a.y.toFixed(1) + "px");
    setVar(a.el, "--r", a.r.toFixed(1) + "deg");
    setVar(a.el, "--o", a.o.toFixed(2));
  };
  const home = (i: number): [number, number, number] => [rest[i][0] * unit, (rest[i][1] - DESK_TOP) * unit, rest[i][2]];
  const count = (): void => {
    const s = gone + " / " + N;
    if (taken.textContent !== s) taken.textContent = s;
    rel.classList.toggle("on", gone >= 2);
  };
  /** one step of the physics; true while something still moves */
  const step = (): boolean => {
    let busy = false;
    for (const a of A) {
      if (a.drag) {
        busy = true;
        continue;
      }
      const [hx, hy, hr] = home(a.i);
      if (!a.fly) {
        const k = pop(clamp(drop * span - delay[a.i]));
        a.x = hx + (1 - k) * fall[a.i][0];
        a.y = hy - (1 - k) * vh * 0.7;
        a.r = hr + (1 - k) * fall[a.i][1];
        a.o = k > 0 ? 1 : 0;
      } else if (a.back) {
        a.x += (hx - a.x) * 0.16;
        a.y += (hy - a.y) * 0.16;
        a.r += (hr - a.r) * 0.16;
        if (Math.hypot(hx - a.x, hy - a.y) < 0.6) a.fly = a.back = false;
        busy = true;
      } else if (a.o > 0) {
        a.vy += 0.9;
        a.x += a.vx;
        a.y += a.vy;
        a.r += a.vx * 0.3;
        a.o = Math.max(0, a.o - 0.03);
        busy = true;
      }
      paint(a);
    }
    return busy;
  };
  let running = false;
  const run = (): void => {
    if (running) return;
    running = true;
    const f = (): void => {
      running = c.alive() && step();
      if (running) requestAnimationFrame(f);
    };
    f();
  };
  const takeOut = (a: Tag, vx?: number, vy?: number): void => {
    if (a.out) return;
    a.out = a.fly = true;
    a.back = false;
    a.vx = vx ?? (a.x < 0 ? -11 : 11) + (a.i % 3) - 1;
    a.vy = vy ?? -16;
    a.el.tabIndex = -1;
    a.el.classList.add("off");
    gone++;
    count();
    run();
  };
  const putBack = (a: Tag): void => {
    if (!a.out) return;
    a.out = false;
    a.fly = a.back = true;
    a.o = 1;
    a.x = (a.x < 0 ? -0.5 : 0.5) * innerWidth;
    a.y = -innerHeight * 0.3;
    a.el.tabIndex = 0;
    a.el.classList.remove("off");
    gone--;
    count();
    run();
  };
  A.forEach((a) => {
    let sx = 0,
      sy = 0,
      ox = 0,
      oy = 0;
    let trail: [number, number, number][] = [];
    c.on(a.el, "pointerdown", (e) => {
      if (a.out || a.fly) return;
      a.drag = true;
      a.el.setPointerCapture(e.pointerId);
      [sx, sy, ox, oy] = [e.clientX, e.clientY, a.x, a.y];
      trail = [[sx, sy, performance.now()]];
    });
    c.on(a.el, "pointermove", (e) => {
      if (!a.drag) return;
      a.x = ox + e.clientX - sx;
      a.y = oy + e.clientY - sy;
      a.r = (e.clientX - sx) * 0.05;
      paint(a);
      trail.push([e.clientX, e.clientY, performance.now()]);
      if (trail.length > 6) trail.shift();
    });
    c.on(a.el, "pointerup", () => {
      if (!a.drag) return;
      a.drag = false;
      const f = trail[0],
        l = trail[trail.length - 1];
      const dt = Math.max(16, l[2] - f[2]),
        vx = ((l[0] - f[0]) / dt) * 16,
        vy = ((l[1] - f[1]) / dt) * 16,
        moved = Math.hypot(a.x - ox, a.y - oy);
      if (moved < 6) takeOut(a);
      else if (moved > 90 || Math.hypot(vx, vy) > 5) takeOut(a, vx * 1.2, vy * 1.2);
      else {
        a.fly = a.back = true;
        run();
      }
    });
    /* the browser took the gesture for a scroll: the note goes back to the pile, it is not "taken" */
    c.on(a.el, "pointercancel", () => {
      if (!a.drag) return;
      a.drag = false;
      a.fly = a.back = true;
      run();
    });
    /* keyboard and screen readers (a pointer tap was already handled above) */
    c.on(a.el, "click", (e) => {
      if (e.detail === 0) takeOut(a);
    });
  });
  c.undo(() => tags.forEach((t) => t.classList.remove("off")));
  return {
    el: bag,
    N,
    measure(): void {
      vh = innerHeight;
      unit = bag.offsetWidth / DESK_W;
      setVar(bag, "--tk", (bag.offsetWidth / 360).toFixed(3));
      count();
      step();
    },
    /** 0 nothing has landed → 1 the whole week is on the desk */
    fill(k: number): void {
      if (k === drop) return;
      drop = k;
      if (!running) step();
    },
    /** desktop: the scroll clears `n` notes, and puts them back on the way up */
    clear(n: number): void {
      while (autoN < n) {
        const a = A.find((t) => !t.out);
        autoN++;
        if (!a) continue;
        takeOut(a, (Math.random() - 0.5) * 24, -16);
        a.auto = true;
      }
      while (autoN > n) {
        const a = [...A].reverse().find((t) => t.out && t.auto);
        autoN--;
        if (!a) continue;
        a.auto = false;
        putBack(a);
      }
    },
  };
}
