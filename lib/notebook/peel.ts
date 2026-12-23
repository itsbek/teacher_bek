/* A page turning over like paper, not a board on a hinge.
   The bottom-right corner lifts first, then the fold line sweeps right → left. Everything past the fold is cut
   away from the page (clip-path), so the next page shows underneath; the cut part is drawn again, mirrored
   across the fold, as the back of the sheet lying over the page (the "flap"), shaded like curved paper.
   Desktop only. peel(stage, p, W, H): p = 0 flat, 1 fully turned. Pure 2D. */

import { clamp, settle } from "./util";

interface Flap {
  wrap: HTMLDivElement;
  sheet: HTMLDivElement;
  last: number;
  size: number;
}

const flaps = new WeakMap<HTMLElement, Flap>();

function flapFor(stage: HTMLElement): Flap {
  let f = flaps.get(stage);
  if (f && f.wrap.isConnected) return f;
  const wrap = document.createElement("div");
  wrap.className = "peel";
  wrap.setAttribute("aria-hidden", "true");
  const sheet = document.createElement("div");
  sheet.className = "peel-back";
  wrap.appendChild(sheet);
  stage.appendChild(wrap);
  f = { wrap, sheet, last: -1, size: 0 };
  flaps.set(stage, f);
  return f;
}

type Pt = [number, number];

/** W, H: the size of the page itself, measured by the caller so nothing is read back mid-frame */
export function peel(stage: HTMLElement, p: number, W: number, H: number): void {
  const f = flapFor(stage);
  const k = Math.round(p * 1000) / 1000;
  if (k === f.last) return;
  f.last = k;
  if (k <= 0) {
    stage.style.clipPath = "";
    f.wrap.style.display = "none";
    return;
  }
  // fold position and tilt: the tilt is largest mid-turn and gone at both ends, so the corner leads
  const X = W * (1 - k);
  const s = H * 0.2 * Math.sin(Math.PI * Math.min(1, k * 1.15));
  const T: Pt = [X + s, 0]; // fold meets the top edge
  const B: Pt = [X - s, H]; // fold meets the bottom edge
  // the page keeps everything left of the fold
  stage.style.clipPath = `polygon(0 0, ${T[0].toFixed(1)}px 0, ${B[0].toFixed(1)}px ${H}px, 0 ${H}px)`;

  // the part that was cut away (inside the page): fold top, page corners right of the fold, fold bottom
  if (B[0] >= W) return void (f.wrap.style.display = "none");
  const cut: Pt[] = [];
  if (T[0] < W) cut.push([T[0], 0], [W, 0]);
  else cut.push([W, (H * (T[0] - W)) / (T[0] - B[0])]); // the fold leaves through the right edge
  cut.push([W, H], [B[0], H]);

  // frame aligned with the fold: dir runs down the fold, n points into the cut side
  const dx = B[0] - T[0];
  const len = Math.hypot(dx, H);
  const dir: Pt = [dx / len, H / len];
  const n: Pt = [dir[1], -dir[0]];
  const loc = cut.map(([x, y]): Pt => {
    const rx = x - T[0];
    return [rx * n[0] + y * n[1], rx * dir[0] + y * dir[1]]; // [distance from fold, position along fold]
  });
  const vMin = Math.min(0, ...loc.map((q) => q[1]));
  const U = Math.max(1, ...loc.map((q) => q[0]));
  // the flap keeps one size and only moves (transform, from the page's top left corner: see .peel): its right edge
  // lies on the fold, and the shading is as wide as the paper that shows (U), against that edge
  const w = Math.ceil(Math.hypot(W, H)),
    st = f.wrap.style;
  if (f.size !== w) {
    f.size = w;
    st.width = st.height = w + "px";
  }
  st.display = "block";
  st.transform = `translate(${(T[0] + vMin * dir[0] - w).toFixed(1)}px,${(vMin * dir[1]).toFixed(1)}px) rotate(${Math.atan2(-dx, H).toFixed(4)}rad)`;
  // the mirrored cut: a point d past the fold lands d before it
  f.sheet.style.clipPath = `polygon(${loc.map(([u, v]) => `${(w - u).toFixed(1)}px ${(v - vMin).toFixed(1)}px`).join(",")})`;
  f.sheet.style.backgroundSize = `${U.toFixed(0)}px 100%`;
  // the curl is softer as the sheet lies flatter
  st.setProperty("--pk", Math.sin(Math.PI * k).toFixed(3));
}

export function unpeel(stage: HTMLElement): void {
  stage.style.clipPath = "";
  const f = flaps.get(stage);
  if (f) {
    f.wrap.remove();
    flaps.delete(stage);
  }
}

/* While a page turns, the page underneath must lie still, as in a real notebook. In the scroll flow it is still
   rising into place, so it is held at the top by exactly the distance it still has to travel (`top`). */
const held = new WeakMap<HTMLElement, number>();

export function holdUnder(under: HTMLElement | null, top: number): void {
  if (!under) return;
  const want = top > 0 ? -top : 0;
  if (Math.abs(want - (held.get(under) ?? 0)) < 0.5 && want !== 0) return;
  if (want === 0 && !held.get(under)) return;
  held.set(under, want);
  under.style.translate = want ? `0 ${want.toFixed(1)}px` : "";
}

/** One turning page. `left`: how far its bottom edge is below the bottom of the screen; `next`: top of the page below;
    W, H: size of the page; vh: height of the screen */
export function turnPage(el: HTMLElement, stage: HTMLElement, under: HTMLElement | null, left: number, next: number, W: number, H: number, vh: number): void {
  const reach = vh * 0.55;
  const to = left >= reach ? 0 : left <= -vh ? 1 : settle(clamp(1 - left / reach));
  peel(stage, to, W, H);
  holdUnder(under, to > 0 && to < 1 ? next : 0);
  el.classList.toggle("gone", to > 0.995);
}
