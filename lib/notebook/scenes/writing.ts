/* Everything that is written by hand: the notebook rows (age 6), the free sentence (age 17) and the page headings */
import type { Ctx } from "./ctx";
import { INK } from "../ink";
import { NOTEBOOK, type HeadId } from "../content";
import { $, clamp, need, release, seg, setVar } from "../util";
import { make as write, type Written, type WriteOptions } from "../write";

const NS = "http://www.w3.org/2000/svg";
const TIP_X = 17,
  TIP_Y = 128;

function movePen(pen: HTMLElement, pt: DOMPoint | null, show: boolean): void {
  if (pt) {
    setVar(pen, "--px", (pt.x - TIP_X).toFixed(1) + "px");
    setVar(pen, "--py", (pt.y - TIP_Y).toFixed(1) + "px");
  }
  setVar(pen, "--po", pt && show ? 1 : 0);
}

/** age 6: a page fills with grammar tables while a counter runs */
export function notebook(c: Ctx) {
  const nb = need("#nb");
  const svg = need<SVGSVGElement>("#nbSvg");
  const pen = need("#nbPen");
  const cnt = need("#cnt");
  c.draw(pen, INK.pen());
  c.draw(svg, "");
  const all: readonly string[] = NOTEBOOK.rows;
  const rows = c.small ? all.filter((r) => r.length <= 20).slice(0, 9) : all.slice(0, 14);
  const lines = c.small ? 12 : 18;
  let W: Written[] = [];
  let tip: DOMPoint | null = null;
  return {
    el: nb,
    /** where the pen is, in the notebook's own pixels */
    tip: () => tip,
    build(): void {
      const w = nb.clientWidth,
        h = nb.clientHeight,
        lh = h / lines;
      let sv = "";
      for (let i = 3; i < lines; i++)
        sv += `<line class="rule" pathLength="1" x1="0" y1="${(i * lh).toFixed(1)}" x2="${w}" y2="${(i * lh).toFixed(1)}"/>`;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.innerHTML = sv;
      W = rows.map((t, i) => {
        const o: WriteOptions = { font: "print", size: lh * 0.74, x: w * 0.04, y: (3 + i) * lh - lh * 0.16, jitter: 0.9, seed: 11 + i, cls: "kid", press: 1 };
        const wr = write(svg, t, o);
        const fit = (w * 0.92) / (wr.width() + 1);
        if (fit >= 1) return wr;
        wr.g.remove();
        return write(svg, t, { ...o, size: (o.size ?? 32) * fit });
      });
    },
    /** k: 0 empty page → 1 every row written */
    seek(k: number, rules: number, showPen: boolean): void {
      setVar(svg, "--rk", release(rules).toFixed(3));
      const at = k * W.length;
      W.forEach((wr, i) => {
        const q = wr.set(clamp(at - i));
        if (q && at - i > 0 && at - i <= 1) tip = q;
      });
      movePen(pen, tip, showPen && k > 0);
      const n = String(Math.round(k * 212));
      if (cnt.textContent !== n) cnt.textContent = n;
    },
  };
}

/** age 17: the sentence, in one steady hand */
export function ownWords(c: Ctx) {
  const line = need<SVGSVGElement>("#wline");
  const say = need("#say");
  const box = need(".write");
  const pen = document.createElement("div");
  pen.className = "nb-pen own-pen";
  pen.innerHTML = INK.pen();
  box.appendChild(pen);
  c.undo(() => pen.remove());
  c.draw(line, "");
  let W: Written | null = null;
  let under: SVGPathElement[] = [];
  return {
    build(): void {
      const w = box.clientWidth;
      line.innerHTML = "";
      /* desktop: the page is one window high, so the writing follows its height too */
      const size = c.small ? 40 : Math.min(92, w / 11, c.B.TOUCH ? 92 : innerHeight * 0.1);
      W = write(line, (say.textContent ?? "").replace(/\s+/g, " ").trim(), {
        font: "cursive", size, x: 4, y: size * 0.95, maxW: w - 12, lh: 1.25, jitter: 0.15, seed: 3, cls: "grown", press: 1,
      });
      const H = W.height + size * 0.4;
      line.setAttribute("viewBox", `0 0 ${w} ${H}`);
      line.style.height = H + "px";
      under = W.boxes
        .filter((b) => /^(lot\.?|I['’]ve|started)$/.test(b.w))
        .map((b) => {
          const u = document.createElementNS(NS, "path");
          const mid = (b.x0 + b.x1) / 2;
          u.setAttribute("class", "uline");
          u.setAttribute("pathLength", "1");
          u.setAttribute("d", `M${b.x0 - 4} ${b.y + size * 0.2} C${mid} ${b.y + size * 0.3} ${mid} ${b.y + size * 0.12} ${b.x1 + 6} ${b.y + size * 0.22}`);
          line.appendChild(u);
          return u;
        });
    },
    /** k: the sentence; u: the three underlines */
    seek(k: number, u: number): void {
      if (!W) return;
      movePen(pen, W.set(k), k > 0 && k < 1);
      under.forEach((el, n) => setVar(el, "--k", seg(u, n * 0.25, n * 0.25 + 0.5).toFixed(3)));
    },
  };
}

export interface PageHead {
  sec: HTMLElement;
  seek: (k: number) => void;
}

/** the handwritten heading in the margin of every page: the hand grows up with the student */
export function pageHeads(c: Ctx): { build: () => PageHead[] } {
  let svgs: SVGSVGElement[] = [];
  const clear = (): void => {
    svgs.forEach((s) => s.remove());
    svgs = [];
  };
  c.undo(clear);
  return {
    build() {
      clear();
      const out: PageHead[] = [];
      (Object.entries(NOTEBOOK.heads) as [HeadId, (typeof NOTEBOOK.heads)[HeadId]][]).forEach(([id, [txt, font, jitter]], n) => {
        const sec = $("#" + id);
        const host = sec && (id === "wall" ? $(".nb-wrap", sec) : ($(".stage, .lay", sec) ?? sec));
        if (!sec || !host) return;
        const size = c.small ? 24 : 34;
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("class", "pghead pg-" + id);
        svg.setAttribute("aria-hidden", "true");
        host.appendChild(svg);
        svgs.push(svg);
        const print = font === "print";
        const wr = write(svg, txt, { font, size, x: 4, y: size * 0.92, jitter, seed: 40 + n, cls: print ? "kid" : "grown", press: 1 });
        const w = Math.ceil(wr.width()) + 12,
          h = Math.ceil(size * 1.45);
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.style.width = w + "px";
        svg.style.height = h + "px";
        const u = document.createElementNS(NS, "path");
        u.setAttribute("pathLength", "1");
        u.setAttribute("class", "pg-u " + (print ? "ruler" : "pen"));
        u.setAttribute("d", print ? `M2 ${h - 4} L${w - 4} ${h - 4}` : `M2 ${h - 5} C${w * 0.3} ${h - 1} ${w * 0.6} ${h - 8} ${w - 4} ${h - 4}`);
        svg.appendChild(u);
        out.push({
          sec,
          seek(k) {
            wr.set(seg(k, 0, 0.85));
            setVar(u, "--k", seg(k, 0.82, 1).toFixed(3));
          },
        });
      });
      return out;
    },
  };
}
