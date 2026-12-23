/* 5 · a gap in a sentence. Tap an answer or drag it in; it is marked by hand, and every guess gets a real reply. */
import type { Ctx } from "./ctx";
import { INK } from "../ink";
import { $, $$, clamp, need, pop, release, setVar } from "../util";

export function guess(c: Ctx) {
  const { answers } = c.S;
  type Answer = keyof typeof answers;
  const isAnswer = (v: string): v is Answer => v in answers;
  const sent = need(".sent");
  const gap = need("#gap");
  const gapW = need("#gapW");
  const mark = need("#mark");
  const resp = need("#resp");
  const opts = $$(".opt");
  if (!$(".wd", sent)) {
    const out: Node[] = [];
    [...sent.childNodes].forEach((n) => {
      if (n instanceof Element) {
        n.classList.add("wd");
        out.push(n);
        return;
      }
      (n.textContent ?? "").split(/(\s+)/).filter(Boolean).forEach((t) => {
        if (/^\s+$/.test(t)) return out.push(document.createTextNode(t));
        const w = document.createElement("span");
        w.className = "wd";
        w.textContent = t;
        return out.push(w);
      });
    });
    sent.replaceChildren(...out);
  }
  const words = $$(".wd", sent);
  words.forEach((w, i) => setVar(w, "--rz", (i % 2 ? -1 : 1) * (6 + i * 3) + "deg"));

  const choose = (btn: HTMLElement): void => {
    const v = btn.dataset.v ?? "";
    if (!isAnswer(v)) return;
    const ok = v === "went";
    opts.forEach((o) => {
      o.classList.toggle("is-ok", o === btn && ok);
      o.classList.toggle("is-no", o === btn && !ok);
    });
    gapW.textContent = v;
    gapW.className = "gap-w";
    void gapW.offsetWidth; // the same answer twice lands twice
    gapW.className = "gap-w land " + (ok ? "ok" : "no");
    mark.innerHTML = `<span class="${ok ? "ok" : "no"}">${ok ? INK.tick() : INK.cross()}</span>`;
    const s = $<SVGSVGElement>("svg", mark);
    if (s) c.play(420, (k) => setVar(s, "--k", release(k).toFixed(3)));
    resp.innerHTML = answers[v];
  };
  const near = (x: number, y: number): boolean => {
    const g = gap.getBoundingClientRect();
    return x > g.left - 70 && x < g.right + 70 && y > g.top - 70 && y < g.bottom + 70;
  };
  opts.forEach((b) => {
    let from: [number, number] | null = null,
      drag = false;
    const letGo = (): void => {
      from = null;
      drag = false;
      b.classList.remove("drag");
      b.style.transform = "";
      gap.classList.remove("hot");
    };
    c.on(b, "pointerdown", (e) => {
      from = [e.clientX, e.clientY];
      b.setPointerCapture(e.pointerId);
    });
    c.on(b, "pointermove", (e) => {
      if (!from) return;
      const dx = e.clientX - from[0],
        dy = e.clientY - from[1];
      if (!drag && Math.hypot(dx, dy) > 6) {
        drag = true;
        b.classList.add("drag");
      }
      if (!drag) return;
      b.style.transform = `translate(${dx}px,${dy}px) rotate(${(dx * 0.04).toFixed(1)}deg)`;
      gap.classList.toggle("hot", near(e.clientX, e.clientY));
    });
    c.on(b, "pointerup", (e) => {
      const hit = from && (!drag || near(e.clientX, e.clientY));
      letGo();
      if (hit) choose(b);
    });
    c.on(b, "pointercancel", letGo);
    c.on(b, "click", (e) => {
      if (e.detail === 0) choose(b); // keyboard and screen readers
    });
  });
  return {
    sent,
    /** the words of the sentence drop into place */
    seek(k: number): void {
      words.forEach((w, i) => setVar(w, "--d", pop(clamp((k * (words.length + 2)) / 2 - i * 0.5)).toFixed(3)));
    },
  };
}
