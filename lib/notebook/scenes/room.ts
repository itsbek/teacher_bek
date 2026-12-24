/* 10 · the room: drawn in pencil, then the photograph develops over the drawing. Without this script the photograph is
   simply there (CSS default). The drawing starts as soon as the frame peeks in, and hurries when the reader scrolls on,
   so nobody passes by without seeing the photograph. */
import type { Ctx } from "./ctx";
import { need, seg, setVar, settle } from "../util";

const TRACE: [string, number, number][] = [
  ["M130 0 L512 262 L1076 262 L1400 0", 0, 0.14],
  ["M512 262 L512 660 L1030 660 L1076 262", 0.08, 0.22],
  ["M40 892 L512 660 M1030 660 L1536 930", 0.14, 0.28],
  ["M602 322 L990 322 L990 652 L602 652 Z M794 322 L794 652", 0.22, 0.38],
  ["M668 596 L898 596 L938 672 L640 676 Z", 0.32, 0.46],
  ["M652 678 L652 862 M924 674 L924 862 M672 600 L672 760 M896 600 L896 760", 0.4, 0.52],
  ["M702 680 C700 670 836 670 838 682 L836 760 L704 760 Z M706 760 L702 900 M834 760 L842 884 M770 760 L774 860", 0.46, 0.6],
  ["M94 366 L318 392 L318 578 L96 595 Z", 0.52, 0.66],
  ["M422 522 L512 520 L512 686 L426 686 Z M424 578 L512 576 M424 632 L512 630", 0.58, 0.72],
  ["M36 722 L376 634 L376 800 L40 892 Z M36 722 L60 716 M120 700 L120 870 M182 682 L182 852 M240 668 L240 834 M294 654 L294 820", 0.62, 0.78],
  ["M1104 418 L1500 366 L1500 684 L1104 558 Z M1278 396 L1278 604", 0.7, 0.86],
  ["M1252 790 L1384 790 L1380 892 L1254 892 Z", 0.78, 0.92],
  [
    "M1074 904 C1074 884 1184 884 1184 904 C1184 924 1074 924 1074 904 Z M1218 910 C1220 892 1322 892 1324 912 C1322 930 1220 930 1218 910 Z M1200 958 C1204 938 1290 936 1292 958 C1290 980 1204 980 1200 958 Z M1356 972 C1358 952 1446 952 1448 972 C1446 994 1358 994 1356 972 Z",
    0.86,
    1,
  ],
];

export function room(c: Ctx) {
  if (c.B.RM) return;
  const sec = need("#room");
  const frame = need(".room-photo", sec);
  const img = need<HTMLImageElement>("img", frame);
  /* arrived in the middle of the page (reload, back button): leave the photograph alone */
  if (frame.getBoundingClientRect().top < innerHeight) return;
  c.draw(need("#trace"), TRACE.map(([d, s, e]) => `<path pathLength="1" d="${d}" style="--s:${s};--e:${e}"/>`).join(""));
  const show = (k: number): void => {
    setVar(sec, "--rt", (1 - Math.pow(1 - seg(k, 0, 0.66), 2)).toFixed(3));
    setVar(sec, "--rp", settle(seg(k, 0.64, 1)).toFixed(3));
  };
  show(0);
  c.undo(() => ["--rt", "--rp"].forEach((v) => sec.style.removeProperty(v)));
  c.undo(
    c.B.enter(
      frame,
      () => {
        let k = 0,
          last = performance.now();
        const f = (): void => {
          if (!c.alive()) return;
          const now = performance.now();
          const r = frame.getBoundingClientRect();
          const late = r.top + r.height / 2 < innerHeight * 0.45;
          k = Math.min(1, k + ((now - last) / 1900) * (late ? 3 : 1));
          last = now;
          /* a photograph that is still loading: the drawing waits for it */
          if (!img.complete) k = Math.min(k, 0.64);
          show(k);
          if (k < 1) requestAnimationFrame(f);
        };
        f();
      },
      0.12,
    ),
  );
}
