/* 1 · cover: "why" stretches when it is pulled, and opens the notebook when it is pulled far enough */
import type { Ctx } from "./ctx";
import { pageTop } from "./ctx";
import { $, $$, clamp, need, release, setVar } from "../util";

export function cover(c: Ctx) {
  const { B } = c;
  const hero = need("#hero");
  const why = need("#why");
  const curve = need<SVGSVGElement>(".why-curve");
  let pull = 0,
    vel = 0,
    pulling = false,
    touched = false,
    hov = 0,
    px0 = 0;
  $$(".hx", hero).forEach((h) => setVar(h, "--d", h.dataset.dir ?? "0"));
  const open = (): void => {
    const w = $("#wall");
    if (w) B.scrollToY(pageTop(w), 1.4);
  };
  const paint = (): void => {
    setVar(why, "--pull", pull.toFixed(3));
    setVar(why, "--o", Math.max(hov, Math.abs(pull) * 1.3, 0.15).toFixed(3));
    setVar(curve, "--pull", pull.toFixed(3));
  };
  /** one step of the spring; true while it still moves */
  const step = (): boolean => {
    if (!pulling) {
      vel = (vel - pull * 0.15) * 0.8;
      pull += vel;
      if (Math.abs(pull) < 0.0005 && Math.abs(vel) < 0.0005) pull = vel = 0;
    }
    paint();
    return pulling || pull !== 0;
  };
  let springing = false;
  const spring = (): void => {
    if (springing) return;
    springing = true;
    const f = (): void => {
      springing = c.alive() && step();
      if (springing) requestAnimationFrame(f);
    };
    f();
  };
  const demo = (done?: () => void): void => {
    pulling = true;
    spring();
    c.play(700, (k) => (pull = Math.sin((k * Math.PI) / 2) * 0.55), () => {
      pulling = false;
      if (done) c.later(200, done);
    });
  };
  if (!B.RM) {
    c.on(why, "pointerdown", (e) => {
      pulling = touched = true;
      px0 = e.clientX;
      why.setPointerCapture(e.pointerId);
      spring();
    });
    c.on(why, "pointermove", (e) => {
      if (pulling) pull = clamp((e.clientX - px0) / (innerWidth * 0.4), -0.3, 1);
    });
    c.on(why, "pointerup", (e) => {
      const tap = Math.abs(e.clientX - px0) < 6;
      const far = pull > 0.62;
      pulling = false;
      if (far) open();
      else if (tap) demo(open);
    });
    /* the browser took the gesture for a scroll: just let go */
    c.on(why, "pointercancel", () => {
      pulling = false;
    });
  }
  why.tabIndex = 0;
  why.setAttribute("role", "button");
  why.setAttribute("aria-label", c.S.whyAria);
  c.on(why, "keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    touched = true;
    if (B.RM) open();
    else demo(open);
  });
  paint();
  return {
    hero,
    /** the pen line under "why" draws itself, then the word is pulled once to show that it can be */
    intro(): void {
      c.play(1100, (k) => setVar(curve, "--wc", release(k).toFixed(3)));
      if (!B.RM) c.later(2200, () => !touched && B.sy() < 40 && demo());
    },
    /** desktop: the word opens as the pointer comes near */
    hover(d: number): void {
      const to = d < 220 ? 1 - d / 220 : 0;
      if (Math.abs(to - hov) < 0.004) return;
      hov += (to - hov) * 0.12;
      if (!springing) paint();
    },
  };
}
