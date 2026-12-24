/* 2b · the silence: the child is asked for one sentence. Half-words come and go, then nothing. */
import type { Ctx } from "./ctx";
import { NOTEBOOK } from "../content";
import { need, rng } from "../util";

export function silence(c: Ctx) {
  const hes = need("#hes");
  const txt = need("#hesTxt");
  const host = need("#ghosts");
  const { small } = c;
  c.draw(host, "");
  const r = rng(8);
  const ghosts: HTMLSpanElement[] = [];
  const placed: [number, number][] = [];
  NOTEBOOK.ghosts.slice(0, small ? 10 : undefined).forEach((w) => {
    for (let tries = 0; tries < 80; tries++) {
      const x = (small ? 22 : 10) + r() * (small ? 56 : 80);
      /* touch: two bands, between the question, the answer and the caption */
      const y = c.B.TOUCH ? (r() < 0.5 ? 30 : 59) + r() * 9 : 22 + r() * 62;
      const middle = !c.B.TOUCH && y > 36 && y < 66;
      if (middle || placed.some(([px, py]) => Math.abs(px - x) < (small ? 30 : 16) && Math.abs(py - y) < 7)) continue;
      placed.push([x, y]);
      const s = document.createElement("span");
      s.textContent = w;
      s.style.cssText = `left:${x}%;top:${y}%;font-size:${(18 + r() * 22).toFixed(0)}px;--r:${((r() - 0.5) * 12).toFixed(1)}deg;--go:${(0.55 + r() * 0.4).toFixed(2)}`;
      host.appendChild(s);
      ghosts.push(s);
      return;
    }
  });
  /* touch hears three attempts in about four seconds; the desktop stage holds long enough for all six */
  const all: readonly string[] = NOTEBOOK.fillers;
  const lines = c.B.TOUCH ? [all[0], all[2], all[5]] : all;
  let on = false,
    n = 0;
  let timers: ReturnType<typeof setTimeout>[] = [];
  const at = (ms: number, f: () => void): void => void timers.push(setTimeout(f, ms));
  const ghost = (): void => {
    if (n < ghosts.length) ghosts[n++].classList.add("on");
  };
  /** a half-word that would lie on something to read is left out (text wraps differently on every screen) */
  const clearText = (): void => {
    const text = [need(".hes-ask", hes), need(".hes-cap", hes), need(".hes-line", hes)].map((el) => el.getBoundingClientRect());
    const box = hes.getBoundingClientRect();
    const hit = ghosts.map((g) => {
      const a = g.getBoundingClientRect();
      return a.left < box.left || a.right > box.right || text.some((b) => a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 6 && a.bottom > b.top - 6);
    });
    ghosts.forEach((g, i) => (g.hidden = hit[i]));
  };
  const reset = (): void => {
    if (!on) return;
    on = false;
    timers.forEach(clearTimeout);
    timers = [];
    txt.textContent = "";
    n = 0;
    ghosts.forEach((g) => g.classList.remove("on"));
    hes.classList.remove("ask", "done");
  };
  c.undo(reset);
  return {
    el: hes,
    reset,
    start(): void {
      if (on) return;
      on = true;
      if (c.B.TOUCH) clearText();
      hes.classList.add("ask");
      if (c.B.RM) {
        txt.textContent = lines.slice(0, 3).join(" ");
        ghosts.forEach((g) => g.classList.add("on"));
        hes.classList.add("done");
        return;
      }
      let t = 120;
      lines.forEach((s, i) => {
        const last = i === lines.length - 1;
        for (let k = 1; k <= s.length; k++) at(t + k * 42, () => (txt.textContent = s.slice(0, k)));
        t += s.length * 42;
        at(t + 80, () => {
          for (let g = 0; g < Math.ceil(ghosts.length / lines.length); g++) ghost();
        });
        t += last ? 900 : 480;
        if (last && c.B.TOUCH) return;
        for (let k = s.length - 1; k >= 0; k--) at(t + (s.length - k) * 14, () => (txt.textContent = s.slice(0, k)));
        t += s.length * 14 + 160;
      });
      at(t, () => {
        while (n < ghosts.length) ghost();
        hes.classList.add("done");
      });
    },
  };
}
