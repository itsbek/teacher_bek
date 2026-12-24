/* 4 · the rule is written on a closed door; "why?" is the handle. Behind it: light, two plain sentences, four dogs. */
import type { Ctx } from "./ctx";
import { INK } from "../ink";
import { NOTEBOOK } from "../content";
import { $, $$, need, release, seg, settle, setVar } from "../util";

export function door(c: Ctx) {
  const sec = need("#turn");
  const stage = need(".stage", sec);
  const panel = need(".door3d", sec);
  const dogs = need("#dogs");
  const pick = need("#pick");
  c.draw(dogs, "");
  for (let i = 0; i < 4; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dog";
    b.dataset.cur = "pick";
    b.innerHTML = INK.dog() + `<b>${NOTEBOOK.dog.a}</b>`;
    b.setAttribute("aria-label", NOTEBOOK.dog.aria);
    c.on(b, "click", () => {
      dogs.classList.add("picked");
      $$(".dog", dogs).forEach((d) => {
        d.classList.toggle("chosen", d === b);
        const label = $("b", d);
        if (label) label.textContent = d === b ? NOTEBOOK.dog.the : NOTEBOOK.dog.a;
      });
      pick.innerHTML = c.S.picked;
    });
    dogs.appendChild(b);
  }
  /* the rule appears word by word, left to right */
  const rule = need(".rule", sec);
  if (!$(".rw", rule)) {
    let n = 0;
    const walk = (el: Node): void =>
      [...el.childNodes].forEach((node) => {
        if (node.nodeType === 1) return walk(node);
        if (node.nodeType !== 3) return;
        const out = (node.textContent ?? "").split(/(\s+)/).filter(Boolean).map((t) => {
          if (/^\s+$/.test(t)) return document.createTextNode(t);
          const w = document.createElement("span");
          w.className = "rw";
          w.style.setProperty("--i", String(n++));
          w.textContent = t;
          return w;
        });
        (node as ChildNode).replaceWith(...out);
      });
    walk(rule);
    rule.style.setProperty("--n", String(n));
  }
  return {
    sec,
    knob: need("#knob"),
    /** p: .06–.2 the rule writes itself · .2–.36 the door opens · .28–.54 light, sentences, dogs */
    seek(p: number): void {
      /* read before writing: the light starts at the handle side of the door */
      const d = panel.getBoundingClientRect(),
        s = stage.getBoundingClientRect();
      setVar(sec, "--lx", (((d.left + d.width * 0.3 - s.left) / s.width) * 100).toFixed(1) + "%");
      setVar(sec, "--ly", (((d.top + d.height / 2 - s.top) / s.height) * 100).toFixed(1) + "%");
      setVar(sec, "--slide", (1 - release(seg(p, 0, 0.1))).toFixed(3));
      setVar(sec, "--wr2", release(seg(p, 0.06, 0.2)).toFixed(3));
      setVar(sec, "--open", settle(seg(p, 0.2, 0.36)).toFixed(3));
      setVar(sec, "--f", settle(seg(p, 0.28, 0.46)).toFixed(3));
      setVar(sec, "--lo", seg(p, 0.22, 0.32).toFixed(3));
      setVar(sec, "--lr", (seg(p, 0.24, 0.46) * 1.6).toFixed(3));
      setVar(sec, "--dg", seg(p, 0.46, 0.54).toFixed(3));
      sec.classList.toggle("opened", p > 0.4);
    },
  };
}
