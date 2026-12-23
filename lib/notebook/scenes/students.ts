/* 6 · one task, three students: a sketchbook, a folded note with one lie in it, a stopwatch.
   A year later, on the same page: two sentences, one "have"; a timeline draws the difference. */
import type { Ctx } from "./ctx";
import { INK } from "../ink";
import { NOTEBOOK } from "../content";
import { $$, need, release, seg, settle, setVar } from "../util";

export function threeWays(c: Ctx) {
  const ill1 = need("#ill1");
  const ill3 = need("#ill3");
  c.draw(ill1, INK.sketchbook());
  c.draw(ill3, INK.stopwatch());
  const book = need<SVGSVGElement>("svg", ill1);
  const watch = need<SVGSVGElement>("svg", ill3);
  const note = need("#note");
  const count = need("#wc");
  const spoken = need("#spoken");
  const said = NOTEBOOK.spoken.split(" ");
  let timer: ReturnType<typeof setInterval> | undefined;
  let caught: (() => void) | null = null;
  const stop = (): void => {
    clearInterval(timer);
    timer = undefined;
  };
  c.undo(stop);
  return {
    sketch: (k: number): void => setVar(book, "--k", release(k).toFixed(3)),
    /** the note unfolds; a moment later the lie is caught */
    unfold(k: number): void {
      setVar(note, "--uf", settle(k).toFixed(3));
      if (k > 0.98 && !caught) caught = c.later(c.B.RM ? 0 : 900, () => note.classList.add("caught"));
      else if (k < 0.9 && caught) {
        caught();
        caught = null;
        note.classList.remove("caught");
      }
    },
    watch: (k: number): void => setVar(watch, "--k", release(k).toFixed(3)),
    /** ten seconds, count the words */
    startWatch(): void {
      if (timer) return;
      const show = (n: number): void => {
        const w = Math.min(said.length, Math.floor((n * said.length) / 34));
        setVar(watch, "--sa", n * 9 + "deg");
        spoken.textContent = said.slice(0, w).join(" ");
        count.textContent = String(w);
      };
      if (c.B.RM) return show(40);
      let n = 0;
      timer = setInterval(() => {
        show(++n);
        if (n >= 40) clearInterval(timer);
      }, 250);
    },
    resetWatch(): void {
      if (!timer) return;
      stop();
      setVar(watch, "--sa", "0deg");
      spoken.textContent = "";
      count.textContent = "0";
    },
  };
}

export function twoSentences(c: Ctx) {
  const cards = $$(".k-s");
  const kb = need(".kb");
  const why = need(".k-why");
  $$(".k-ill").forEach((e) => c.draw(e, INK.key()));
  return {
    seek(p: number): void {
      cards.forEach((el, i) => {
        setVar(el, "--a", release(seg(p, 0.02 + i * 0.1, 0.14 + i * 0.1)).toFixed(3));
        setVar(el, "--m", release(seg(p, 0.3 + i * 0.05, 0.38 + i * 0.05)).toFixed(3));
      });
      setVar(kb, "--arc", settle(seg(p, 0.22, 0.4)).toFixed(3));
      setVar(why, "--w", release(seg(p, 0.42, 0.52)).toFixed(3));
    },
  };
}
