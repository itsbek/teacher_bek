/* Single-line ink illustrations, hand-authored. Every stroke has pathLength=1 and draws itself from one
   CSS variable on its <svg>: --k (0→1). Each stroke has its own window [s,e] inside that progress.
   Ported from docs/v4/proto2/js/ink.js — paths and timings unchanged. */

export interface InkPath {
  d: string;
  s: number;
  e: number;
  c: string;
}

export const P = (d: string, s = 0, e = 1, c = ""): InkPath => ({ d, s, e, c });

export const svg = (vb: string, paths: InkPath[], extra = "", cls = ""): string => {
  const w = +vb.split(" ")[2];
  const g = Math.max(1, w / 120);
  return `<svg class="ill ${cls}" viewBox="${vb}" style="--sw:${Math.max(1.8, w / 90).toFixed(2)}" aria-hidden="true">${paths
    .map(
      (p, i) =>
        `<path class="ink ${p.c}" pathLength="1" d="${p.d}" style="--s:${p.s};--e:${p.e}"/><path class="ink ghost ${p.c}" pathLength="1" d="${p.d}" transform="translate(${(i % 2 ? 0.9 : -0.7) * g} ${(i % 3 ? 0.6 : -0.8) * g})" style="--s:${Math.min(0.98, p.s + 0.04)};--e:${Math.min(1, p.e + 0.04)}"/>`,
    )
    .join("")}${extra}</svg>`;
};

export const INK = {
  pen: (): string =>
    svg("0 0 40 170", [
      P("M14 8 C14 3 26 3 26 8 L26 108 L20 132 L14 108 Z"),
      P("M20 132 L20 150", 0.4, 0.7),
      P("M26 18 H31 V70", 0.5, 1),
      P("M14 96 H26", 0.6, 1),
    ]),
  /** a study desk, side view. viewBox includes room above the top (y < 0) for the pile of notes */
  desk: (): string =>
    svg("0 -70 320 290", [
      P("M8 92 L312 92 L312 104 L8 104 Z", 0, 0.35),
      P("M22 104 L22 214 M36 104 L36 214", 0.25, 0.5),
      P("M22 196 L36 196", 0.45, 0.55),
      P("M214 104 L214 214 L302 214 L302 104", 0.3, 0.55),
      P("M214 140 L302 140 M214 176 L302 176", 0.5, 0.65),
      P("M250 122 L266 122 M250 158 L266 158 M250 194 L266 194", 0.6, 0.72),
      P("M18 92 L18 80 L62 80 L62 92 M22 80 L22 70 L58 70 L58 80 M26 70 L24 61 L56 59 L56 70", 0.62, 0.82),
      P("M268 92 L298 92 M283 92 L283 84 L270 44 L294 20", 0.7, 0.88),
      P("M284 14 L312 30 L304 40 L278 24 Z", 0.82, 1),
    ]),
  dog: (): string =>
    svg(
      "0 0 220 150",
      [
        P(
          "M30 58 C31 46 40 36 54 34 C64 33 72 36 77 42 C81 48 85 56 94 61 C112 67 140 66 163 61 C170 60 174 62 175 68 C177 80 172 90 165 95 L166 124 C166 127 163 129 160 129 L154 129 L152 101 C140 103 124 103 112 101 L110 129 L104 129 C101 129 99 127 99 124 L98 98 C90 94 83 86 79 78 C74 76 66 74 58 73 C48 72 38 70 32 66 C29 64 29 61 30 58 Z",
          0,
          0.7,
        ),
        P("M62 37 C55 41 53 54 57 62 C61 61 65 54 67 44", 0.55, 0.75),
        P("M174 64 C184 58 190 48 192 36", 0.7, 0.85, "tail"),
        P("M145 101 L143 127 L138 127 M120 102 L118 126 L113 126", 0.75, 0.9, "ink-g"),
        P("M80 74 C84 70 88 65 90 60", 0.85, 1, "ink-b"),
        P("M33 66 C38 68 43 68 46 66", 0.8, 0.95),
      ],
      '<circle cx="31" cy="57" r="4" fill="currentColor"/><circle cx="47" cy="45" r="2.8" fill="currentColor"/>',
    ),
  tick: (): string => svg("0 0 52 48", [P("M8 26 L20 38 L44 10")]),
  cross: (): string => svg("0 0 52 52", [P("M12 12 L40 40", 0, 0.5), P("M40 12 L12 40", 0.5, 1)]),
  sketchbook: (): string => {
    const r: InkPath[] = [];
    for (let i = 0; i < 9; i++) r.push(P(`M${60 + i * 36} 34 c0 -16 12 -16 12 0`, 0.02 * i, 0.3 + 0.02 * i));
    return svg("0 0 440 320", [
      P("M30 40 H410 V300 H30 Z", 0, 0.25),
      ...r,
      P("M70 270 L70 110 L380 96 L382 272 L68 272", 0.3, 0.5),
      P("M100 260 L100 210 L250 206 L252 262", 0.45, 0.6),
      P("M100 210 L102 182 L140 180 L140 208", 0.5, 0.65),
      P("M270 120 L360 118 L362 200 L272 202 Z", 0.55, 0.75),
      P("M316 119 L317 201 M271 160 L361 158", 0.7, 0.85),
      P("M180 110 L182 150 M162 150 L202 148 L196 168 L168 170 Z", 0.8, 1),
    ]);
  },
  stopwatch: (): string => {
    const t: InkPath[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x1 = 110 + Math.sin(a) * 74;
      const y1 = 130 - Math.cos(a) * 74;
      const x2 = 110 + Math.sin(a) * 84;
      const y2 = 130 - Math.cos(a) * 84;
      t.push(P(`M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, 0.4 + i * 0.03, 0.5 + i * 0.03));
    }
    return svg(
      "0 0 220 240",
      [P("M110 34 m-96 96 a96 96 0 1 0 192 0 a96 96 0 1 0 -192 0", 0, 0.45), P("M96 22 H124 M110 22 V34", 0.3, 0.5), P("M176 52 L190 38", 0.35, 0.55), ...t],
      '<g class="sw-hand"><path class="ink ink-b" d="M110 130 L110 64" style="stroke-width:3"/><circle cx="110" cy="130" r="5" fill="var(--blue)"/></g>',
    );
  },
  key: (): string =>
    svg("0 0 260 150", [
      P("M40 76 a28 28 0 1 0 .1 0", 0, 0.3),
      P("M68 76 H150 M128 76 V98 M146 76 V92", 0.25, 0.55),
      P("M174 58 V40 a24 24 0 0 1 48 0 V58", 0.5, 0.7),
      P("M162 58 H234 V136 H162 Z", 0.6, 0.85),
      P("M198 88 a8 8 0 1 0 .1 0 M198 104 V118", 0.8, 1),
    ]),
  glass: (): string =>
    svg(
      "0 0 200 240",
      [
        P("M50 30 L66 214 C67 222 72 226 80 226 L120 226 C128 226 133 222 134 214 L150 30", 0, 0.45),
        P("M44 30 H156", 0.35, 0.5),
        P("M60 110 C80 102 120 118 140 110", 0.5, 0.7),
        P("M150 30 C158 46 162 58 160 70 M160 82 a3 3 0 1 0 .1 0", 0.7, 1),
      ],
      "",
      "glass",
    ),
  eraser: (): string =>
    svg("0 0 280 200", [
      P("M40 150 L170 30 L210 70 L80 190 Z", 0, 0.4),
      P("M150 48 L190 88", 0.35, 0.5),
      P("M30 160 C70 150 90 170 130 158 C170 146 190 168 240 156", 0.5, 0.75, "ink-g"),
      P("M30 180 C60 174 80 186 120 178", 0.7, 1, "ink-g"),
    ]),
  cards: (): string =>
    svg("0 0 240 220", [
      P("M30 110 H210 V200 H30 Z", 0, 0.35),
      P("M30 110 L60 80 H180 L210 110", 0.25, 0.5),
      P("M80 120 V40 H170 V120", 0.5, 0.8, "ink-b"),
      P("M96 62 H150 M96 80 H138", 0.75, 1, "ink-b"),
    ]),
  plant: (): string =>
    svg("0 0 200 260", [
      P("M60 230 H140 L130 250 H70 Z", 0, 0.2),
      P("M100 230 C100 180 96 140 104 90 C108 60 104 40 100 22", 0.15, 0.55, "ink-b"),
      P("M102 160 C80 150 66 156 60 170 C78 176 92 172 102 160", 0.45, 0.65, "ink-b"),
      P("M104 110 C126 98 142 104 148 118 C130 124 116 120 104 110", 0.55, 0.75, "ink-b"),
      P("M70 230 L70 40 M130 230 L130 40", 0.6, 0.85),
      P("M70 90 H130 M70 150 H130", 0.8, 1),
    ]),
  ruler: (): string => {
    const t: InkPath[] = [];
    for (let v = 5; v <= 17; v++) {
      const x = 30 + (v - 5) * (540 / 12);
      t.push(P(`M${x.toFixed(1)} 20 V${v % 2 ? 52 : 40}`, 0.2 + (v - 5) * 0.05, 0.3 + (v - 5) * 0.05));
    }
    return svg("0 0 600 110", [P("M10 10 H590 V100 H10 Z", 0, 0.3), ...t]);
  },
  ticket: (): string =>
    svg("0 0 700 260", [
      P("M20 20 H680 V100 a30 30 0 0 0 0 60 V240 H20 V160 a30 30 0 0 0 0 -60 Z", 0, 0.6),
      P("M250 30 V230", 0.55, 1, "ink-g"),
    ]),
} as const;

export type InkName = keyof typeof INK;
