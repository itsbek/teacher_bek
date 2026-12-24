/* Approach page: the mark draws itself; five reasons arrive five different ways, each with its own drawing.
   Ported from docs/v4/proto2/js/approach.js. The markup is rendered by app/[locale]/approach/page.tsx. */
import type { Core } from "./core";
import { INK, type InkName } from "./ink";
import { TURN } from "./peel";
import { $, $$, need, clamp, seg, release, settle, pop, setVar } from "./util";

export function mountApproach(B: Core): () => void {
  const { RM, TOUCH } = B;
  const unhooks: (() => void)[] = [];
  const frames = new Set<number>();
  /* k goes 0 → 1 once, over ms */
  const play = (ms: number, fn: (k: number) => void, delay = 0): void => {
    let t0 = 0;
    const f = (t: number): void => {
      frames.delete(id);
      t0 ||= t + delay;
      const k = clamp((t - t0) / ms);
      fn(k);
      if (k < 1) frames.add((id = requestAnimationFrame(f)));
    };
    let id = requestAnimationFrame(f);
    frames.add(id);
  };

  /* the hero mark draws itself once, on load: half drawn it reads as a stray bar */
  const hero = need(".a-hero");
  const mark = (k: number): void => {
    setVar(hero, "--am", release(seg(k, 0, 0.85)).toFixed(3));
    setVar(hero, "--ad", pop(seg(k, 0.7, 1)).toFixed(3));
  };
  if (RM) mark(1);
  else {
    mark(0);
    play(1100, mark, 200);
  }

  const ills = $$(".r-ill");
  ills.forEach((el) => {
    const name = el.dataset.ill as InkName | undefined;
    if (name && name in INK) el.innerHTML = INK[name]();
  });
  B.watchIll();

  const sec = need("#reasons");
  const rs = $$(".rs", sec);
  const dots = $$(".r-dots li", sec);
  const N = rs.length;
  if (TOUCH) {
    /* touch: five sheets in the flow; each settles and draws itself the first time it is seen */
    rs.forEach((el) => {
      const ill = $(".r-ill", el);
      const svg = ill && $<SVGSVGElement>("svg", ill);
      if (!ill || !svg) return;
      if (RM) {
        el.classList.add("in");
        return;
      }
      setVar(svg, "--k", "0");
      unhooks.push(B.enter(el, () => el.classList.add("in"), 0.15));
      unhooks.push(B.enter(ill, () => play(900, (k) => setVar(svg, "--k", k.toFixed(3))), 0.5));
    });
  } else if (!RM) {
    unhooks.push(
      B.addHook(() => {
        const r = sec.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        /* the page lies still under the turning cover first */
        const lead = innerHeight * TURN;
        const p = clamp((-r.top - lead) / (r.height - innerHeight - lead)) * N;
        rs.forEach((el, i) => {
          const local = p - i;
          const inK = settle(clamp((local + 0.15) / 0.3));
          const outK = settle(clamp((local - 0.85) / 0.3));
          const last = i === N - 1;
          const first = i === 0;
          const vin = first ? 1 : inK;
          const vout = last ? 0 : outK;
          setVar(el, "--in", vin.toFixed(3));
          setVar(el, "--out", vout.toFixed(3));
          setVar(el, "--o", Math.min(vin, 1 - vout).toFixed(3));
          el.classList.toggle("on", vin > 0.5 && vout < 0.5);
          const svg = $<SVGSVGElement>("svg", el);
          if (svg) setVar(svg, "--k", release(clamp((local + (first ? 0.3 : 0)) / 0.7)).toFixed(3));
        });
        const a = clamp(Math.floor(p), 0, N - 1);
        dots.forEach((d, i) => d.classList.toggle("on", i === a));
      }),
    );
  }
  return () => {
    unhooks.forEach((u) => u());
    frames.forEach(cancelAnimationFrame);
    frames.clear();
    rs.forEach((el) => el.classList.remove("in"));
    ills.forEach((el) => {
      el.innerHTML = "";
    });
  };
}
