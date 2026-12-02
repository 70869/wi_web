import { type CSSProperties, useEffect, useRef, useState } from "react";
import { getTheme, subscribeTheme, type Theme } from "@/lib/theme";

/*
 * AsciiField: wired-in's backdrop, drawn in characters. A slow flowing field picks a glyph
 * per cell from a density ramp built on wi's own marks ( - ), the brightest cells turn
 * wi green, and the pointer warms the characters around it. Now and then a stretch of a row
 * types out an easter egg (movement tech, our apps, our roots) in green, holds, and lets go.
 */

/** Density ramp, light to heavy. Index 0 is blank. */
const RAMP = " .·-:=+()*#";
const CHARSET = "abcdefghijklmnopqrstuvwxyz0123456789_@";
const GLYPHS = [...(RAMP + CHARSET)];
const MESSAGE_SECONDS = 7;
const WORDS = [
  "wired-in",
  "for the scene",
  "bhop",
  "edgebug",
  "128tick",
  "jumpbug",
  "longjump",
  "flashboost",
  "lovetaps",
  "since 2017",
  "cleanup",
  "yap",
  "surf",
  "kz",
];
/** Words as a tiny texture: one row per word, R = glyph index + 1 per letter, 0 past the end. */
function wordTable(words: readonly string[], width: number, glyphs: readonly string[]) {
  const data = new Uint8Array(width * words.length * 4);
  words.forEach((word, row) => {
    [...word].forEach((ch, col) => {
      data[(row * width + col) * 4] = Math.max(0, glyphs.indexOf(ch)) + 1;
    });
  });
  return data;
}

const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a,0.0,1.0); }`;
const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

/*
 * Two passes. The field only changes per character cell, so the expensive part (noise,
 * pointer glow, easter eggs) runs once per cell into a tiny texture, one texel per cell.
 * The second pass, per pixel, only looks that up and stamps the glyph. ~100x less work
 * than running the noise for every pixel, which kept the GPU busy while scrolling.
 */

/** Pass 1, one fragment per cell. Out: r = density, g = word letter?, b = word glyph + 1. */
const CELL_FRAG = `${PRECISION}
uniform vec2 uRes; uniform float uTime; uniform vec2 uPointer; uniform float uLevel;
uniform vec2 uCell; uniform sampler2D uWords; uniform float uWordCount; uniform float uWordLen;
uniform float uCustomWord; uniform float uCustomPhase; uniform vec2 uWordStart;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }
float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
void main(){
  vec2 cell=floor(gl_FragCoord.xy);
  float m=min(uRes.x,uRes.y);
  vec2 c=((cell+0.5)*uCell-0.5*uRes)/m;
  vec2 ptr=uPointer*(uRes/m)*0.5;
  float t=uTime;

  // Two drifting noise layers, folded together, with a long slow wave running through.
  float f=fbm(c*1.9+vec2(t*0.13,-t*0.09));
  f=0.6*f+0.4*fbm(c*3.2-vec2(t*0.08,t*0.11)+f*1.6);
  float wave=0.5+0.5*sin(c.x*2.6+c.y*1.3-t*0.95+f*4.0);
  float v=f*0.8+wave*0.28-0.16;

  vec2 dp=c-ptr;
  float near=exp(-dot(dp,dp)*6.0);
  v+=near*(0.3+uLevel*0.25);
  v=clamp(v,0.0,0.999);

  // Easter eggs: rows split into 18-cell slots; now and then a slot types out a word,
  // holds it, and lets it go. Each slot keeps its own clock so words come and go apart.
  float slot=floor(cell.x/18.0);
  vec2 sid=vec2(slot,cell.y);
  float phase=t/9.0+hash(sid+3.1)*17.0;
  float epoch=floor(phase);
  float life=fract(phase);
  float shown=step(hash(sid+epoch*1.73),0.02);
  float word=floor(hash(sid*1.31+epoch*0.7)*uWordCount);
  float k=cell.x-slot*18.0-2.0;
  if(uCustomWord>0.5){
    // Each message types into the same cells on a regular cadence.
    shown=1.0-step(0.5,abs(cell.y-uWordStart.y));
    word=0.0;
    k=cell.x-uWordStart.x;
    life=uCustomPhase;
  }
  float raw=floor(texture2D(uWords, vec2((k+0.5)/uWordLen,(word+0.5)/uWordCount)).r*255.0+0.5);
  float inWord=shown*step(0.0,k)*step(k,uWordLen-1.0)*step(0.5,raw);
  float typed=step(k*0.012,life-0.02)*(1.0-step(0.86+k*0.004,life));
  gl_FragColor=vec4(v, inWord*typed, raw/255.0, 1.0);
}`;

/** Pass 2, per pixel: read this pixel's cell and draw its glyph. */
const DRAW_FRAG = `${PRECISION}
uniform vec2 uCell; uniform vec2 uGrid; uniform sampler2D uCells; uniform vec2 uRes;
uniform float uMasked; uniform vec2 uMaskAt; uniform vec2 uMaskSize; uniform vec2 uStops[10];
// The fade, drawn here rather than with CSS mask-image: Chrome sometimes drops a CSS mask on
// a canvas that redraws every frame, flashing the whole unfaded field for a frame.
// Same maths as radial-gradient(ellipse W% H% at X% Y%, stops...), top-left origin.
float fade(vec2 frag){
  if(uMasked<0.5) return 1.0;
  vec2 p=vec2(frag.x/uRes.x, 1.0-frag.y/uRes.y);
  float d=length((p-uMaskAt)/uMaskSize);
  float a=d<=uStops[0].x ? uStops[0].y : 0.0;
  for(int i=0;i<9;i++){
    vec2 s0=uStops[i]; vec2 s1=uStops[i+1];
    if(d>s0.x && d<=s1.x) a=mix(s0.y,s1.y,(d-s0.x)/max(s1.x-s0.x,1e-4));
  }
  return a;
}
uniform float uCount; uniform sampler2D uAtlas; uniform float uInk; uniform float uRampCount;
uniform vec3 uPaper; uniform vec3 uInkCol; uniform vec3 uAccent; uniform vec3 uAccentDeep;
void main(){
  vec2 frag=gl_FragCoord.xy;
  vec2 cell=floor(frag/uCell);
  vec2 local=fract(frag/uCell);
  vec4 d=texture2D(uCells,(cell+0.5)/uGrid);
  float v=d.r;
  float letter=step(0.5,d.g);
  float raw=floor(d.b*255.0+0.5);
  float ramp=min(floor(v*uRampCount),uRampCount-1.0);

  float glyphIdx=mix(ramp, raw-1.0, letter);
  float g=texture2D(uAtlas, vec2((glyphIdx+local.x)/uCount, 1.0-local.y)).a;

  vec3 bg=mix(uPaper,uInkCol,uInk);
  vec3 ink=mix(uInkCol,uPaper,uInk);
  vec3 sig=mix(uAccentDeep,uAccent,uInk);
  float hot=smoothstep(0.6,0.88,v);
  vec3 glyph=mix(mix(ink,sig,hot), sig, letter);
  // Kept quiet: a texture behind the page, not a feature competing with the copy.
  float alpha=mix(mix(0.13,0.17,uInk)+hot*0.32, 0.6, letter);
  gl_FragColor=vec4(mix(bg,glyph,g*alpha*fade(frag)),1.0);
}`;
export type Surface = "base" | "inverse";
type RGB = [number, number, number];

const INK: RGB = [0.039, 0.039, 0.039]; // #0a0a0a
const ACCENT: RGB = [0.0, 1.0, 0.533]; // #00ff88
const ACCENT_DEEP: RGB = [0.0, 0.56, 0.3]; // #008f4d, green on paper
const PAPER: Record<Theme, RGB> = {
  light: [0.969, 0.969, 0.949], // #f7f7f2
  dark: [0.949, 0.949, 0.925], // #f2f2ec
};

/** Base surface in dark, or an inverse block in light, gets the ink variant (green on black). */
function paletteFor(theme: Theme, surface: Surface) {
  const inkVariant = (theme === "dark") !== (surface === "inverse");
  return { paper: PAPER[theme], inkMix: inkVariant ? 1 : 0 };
}

const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    if (import.meta.env.DEV) console.warn("AsciiField shader:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** One row of glyphs, white on transparent, one cell each. */
function drawAtlas(width: number, height: number, glyphs: readonly string[]) {
  const atlas = document.createElement("canvas");
  atlas.width = width * glyphs.length;
  atlas.height = height;
  const ctx = atlas.getContext("2d");
  if (!ctx) return atlas;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontHeight = Math.min(height, width / 0.62);
  ctx.font = `500 ${Math.round(fontHeight * 0.78)}px "JetBrains Mono Variable", ui-monospace, monospace`;
  for (let i = 1; i < glyphs.length; i++) {
    if (i === RAMP.length) {
      ctx.font = `600 ${Math.round(fontHeight * 0.72)}px "JetBrains Mono Variable", ui-monospace, monospace`;
    }
    ctx.fillText(glyphs[i], (i + 0.5) * width, height * 0.54, width);
  }
  return atlas;
}

/** A radial fade: ellipse radii and centre as fractions of the canvas, then [offset, alpha] stops. */
type Fade = { size: [number, number]; at: [number, number]; stops: [number, number][] };
const SOFT: [number, number][] = [
  [0, 1],
  [0.18, 0.97],
  [0.32, 0.88],
  [0.45, 0.72],
  [0.57, 0.52],
  [0.68, 0.32],
  [0.78, 0.16],
  [0.87, 0.06],
  [0.96, 0],
];
const WIDE: [number, number][] = [
  [0, 1],
  [0.3, 0.9],
  [0.52, 0.6],
  [0.7, 0.28],
  [0.85, 0.08],
  [0.96, 0],
];
/** Fades per placement, for phones and for 768px and up. */
const FADES: Record<FadeName, { phone: Fade; wide: Fade }> = {
  hero: {
    phone: { size: [0.78, 0.3], at: [0.5, 0.35], stops: SOFT },
    wide: { size: [0.52, 0.4], at: [0.5, 0.41], stops: SOFT },
  },
  cta: {
    phone: { size: [0.9, 0.32], at: [0.5, 0.12], stops: WIDE },
    wide: { size: [0.34, 0.62], at: [0.88, 0.44], stops: WIDE },
  },
  band: (() => {
    const band: Fade = {
      size: [0.7, 0.8],
      at: [0.5, 0],
      stops: [
        [0, 1],
        [0.35, 0.8],
        [0.6, 0.4],
        [0.8, 0.12],
        [0.95, 0],
      ],
    };
    return { phone: band, wide: band };
  })(),
};
export type FadeName = "hero" | "cta" | "band";

type Props = {
  surface?: Surface;
  /** Radial fade drawn into the field (no CSS mask needed). */
  fade?: FadeName;
  /** Character cell height in CSS pixels; width follows a monospace ratio. */
  cell?: number;
  /** Cycles through these messages. Pass an empty list to draw only the background. */
  messages?: readonly string[];
  className?: string;
  style?: CSSProperties;
};

export function AsciiField({
  surface = "base",
  cell = 16,
  fade,
  messages,
  className = "",
  style,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  /** Bumped when the browser hands back a lost WebGL context, to rebuild everything on it. */
  const [generation, setGeneration] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `generation` only forces a rebuild; setup reads the rest
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Shader compiles and the first frames are the heaviest main-thread work on the page. Wait
    // until the browser is idle so they don't hold up the hero text or hydration.
    let teardown: (() => void) | undefined;
    let cancelled = false;
    const begin = () => {
      if (!cancelled) teardown = setup(canvas);
    };
    // Safari has no requestIdleCallback yet.
    const hasIdle = typeof requestIdleCallback === "function";
    const idle = hasIdle ? requestIdleCallback(begin, { timeout: 1500 }) : setTimeout(begin, 300);
    return () => {
      cancelled = true;
      if (hasIdle) cancelIdleCallback(idle as number);
      else clearTimeout(idle);
      teardown?.();
    };
  }, [cell, surface, fade, messages, generation]);

  function setup(canvas: HTMLCanvasElement): (() => void) | undefined {
    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      setFailed(true);
      return;
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const cellFs = compile(gl, gl.FRAGMENT_SHADER, CELL_FRAG);
    const drawFs = compile(gl, gl.FRAGMENT_SHADER, DRAW_FRAG);
    const link = (fs: WebGLShader | null) => {
      const program = gl.createProgram();
      if (!vs || !fs || !program) return null;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.bindAttribLocation(program, 0, "a");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        if (import.meta.env.DEV) console.warn("AsciiField link:", gl.getProgramInfoLog(program));
        return null;
      }
      return program;
    };
    const cellProgram = link(cellFs);
    const drawProgram = link(drawFs);
    if (!cellProgram || !drawProgram) {
      setFailed(true);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Unit 1: the phrases (exact lookups, so nearest filtering).
    const customWords = messages?.length ? messages : undefined;
    const phrases = messages === undefined ? WORDS : [messages[0] ?? ""];
    const wordLength = (customWords ?? WORDS).reduce(
      (length, word) => Math.max(length, [...word].length),
      1,
    );
    let glyphs = customWords ? [...new Set([...GLYPHS, ...customWords[0]])] : GLYPHS;
    const words = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, words);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      wordLength,
      phrases.length,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      wordTable(phrases, wordLength, glyphs),
    );

    // Unit 0: the glyph atlas.
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Unit 2: the per-cell field, rendered by pass 1 and read by pass 2.
    gl.activeTexture(gl.TEXTURE2);
    const cells = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, cells);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const framebuffer = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE0);
    const grid = { cols: 0, rows: 0, cellW: 0, cellH: 0 };

    const cu = (name: string) => gl.getUniformLocation(cellProgram, name);
    const du = (name: string) => gl.getUniformLocation(drawProgram, name);
    const cRes = cu("uRes");
    const cCell = cu("uCell");
    const uTime = cu("uTime");
    const uPointer = cu("uPointer");
    const uLevel = cu("uLevel");
    const uWordStart = cu("uWordStart");
    const uCustomPhase = cu("uCustomPhase");
    const dCell = du("uCell");
    const dRes = du("uRes");
    const uMaskAt = du("uMaskAt");
    const uMaskSize = du("uMaskSize");
    const uStops = du("uStops");
    const uMasked = du("uMasked");
    const wideQuery = matchMedia("(min-width: 768px)");
    const setFade = () => {
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform1f(uMasked, fade ? 1 : 0);
      if (!fade) return;
      const f = FADES[fade][wideQuery.matches ? "wide" : "phone"];
      // Pad to the shader's 10 stops by repeating the last one.
      const stops = Array.from({ length: 10 }, (_, i) => f.stops[Math.min(i, f.stops.length - 1)]);
      gl.uniform2f(uMaskAt, f.at[0], f.at[1]);
      gl.uniform2f(uMaskSize, f.size[0], f.size[1]);
      gl.uniform2fv(uStops, stops.flat() as number[]);
    };
    const uGrid = du("uGrid");
    const uInk = du("uInk");
    const uPaper = du("uPaper");
    const uInkCol = du("uInkCol");
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
    gl.useProgram(cellProgram);
    gl.uniform1i(cu("uWords"), 1);
    gl.uniform1f(cu("uWordCount"), phrases.length);
    gl.uniform1f(cu("uWordLen"), wordLength);
    gl.uniform1f(cu("uCustomWord"), customWords ? 1 : 0);
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
    gl.useProgram(drawProgram);
    gl.uniform1i(du("uAtlas"), 0);
    gl.uniform1i(du("uCells"), 2);
    const uGlyphCount = du("uCount");
    gl.uniform1f(du("uRampCount"), RAMP.length);
    gl.uniform3fv(du("uAccent"), ACCENT);
    gl.uniform3fv(du("uAccentDeep"), ACCENT_DEEP);

    const setPalette = () => {
      const p = paletteFor(getTheme(), surface);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform3fv(uPaper, p.paper);
      gl.uniform3fv(uInkCol, INK);
      gl.uniform1f(uInk, p.inkMix);
    };
    setPalette();

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: 0.3, y: 0.1 };
    const target = { x: 0.3, y: 0.1 };
    let kick = 0;
    let level = 0;
    let time = 12;
    let messageTime = MESSAGE_SECONDS * 0.5;
    let messageIndex = 0;
    let last = 0;
    let raf = 0;
    let visible = false;
    let atlasKey = "";
    let disposed = false;

    const draw = (t: number) => {
      if (!grid.cols) return;
      // Pass 1: the field, one texel per cell.
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, grid.cols, grid.rows);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(cellProgram);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uPointer, pointer.x, pointer.y);
      gl.uniform1f(uLevel, level);
      if (customWords) {
        const phase = messageTime / MESSAGE_SECONDS;
        const index = Math.floor(phase);
        gl.uniform1f(uCustomPhase, phase - index);
        if (index !== messageIndex) {
          messageIndex = index;
          const word = customWords[index];
          glyphs = [...new Set([...GLYPHS, ...word])];
          gl.activeTexture(gl.TEXTURE1);
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            0,
            0,
            wordLength,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            wordTable([word], wordLength, glyphs),
          );
          gl.activeTexture(gl.TEXTURE0);
          uploadAtlas(grid.cellW, grid.cellH);
        }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Pass 2: glyphs, per pixel.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform1f(uGlyphCount, glyphs.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const uploadAtlas = (w: number, h: number) => {
      const key = `${w}x${h}:${glyphs.join("")}`;
      if (key === atlasKey) return;
      atlasKey = key;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas(w, h, glyphs));
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, wideQuery.matches ? 2 : 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const cellH = Math.round(cell * dpr);
      const baseWidth = Math.round(cell * 0.62 * dpr);
      const cellW = customWords
        ? Math.max(1, Math.min(baseWidth, Math.floor(w / (wordLength + 2))))
        : baseWidth;
      grid.cellW = cellW;
      grid.cellH = cellH;
      uploadAtlas(cellW, cellH);
      const cols = Math.ceil(w / cellW);
      const rows = Math.ceil(h / cellH);
      if (cols !== grid.cols || rows !== grid.rows) {
        grid.cols = cols;
        grid.rows = rows;
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, cells);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cells, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(cellProgram);
      gl.uniform2f(cRes, w, h);
      gl.uniform2f(cCell, cellW, cellH);
      if (customWords) {
        const wide = wideQuery.matches;
        const anchor = fade ? FADES[fade][wide ? "wide" : "phone"].at[0] : 0.5;
        const left = Math.round((w * anchor) / cellW - wordLength / 2);
        const lastStart = Math.floor(w / cellW) - wordLength - 1;
        const row = Math.floor((h * (wide ? 0.73 : 0.78)) / cellH);
        gl.uniform2f(uWordStart, Math.max(0, Math.min(left, lastStart)), row);
      }
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform2f(dCell, cellW, cellH);
      gl.uniform2f(uGrid, cols, rows);
      gl.uniform2f(dRes, w, h);
      setFade();
      // Resizing the backing store clears it; paint now rather than show a blank frame.
      draw(time);
      canvas.dataset.ready = "";
    };

    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;
      time = (time + dt) % 900;
      if (customWords) messageTime = (messageTime + dt) % (MESSAGE_SECONDS * customWords.length);
      const ease = 1 - Math.exp(-dt * 2.2);
      pointer.x += (target.x - pointer.x) * ease;
      pointer.y += (target.y - pointer.y) * ease;
      kick *= Math.exp(-dt * 1.5);
      level += (kick * 0.5 - level) * (1 - Math.exp(-dt * 3));
      draw(time);
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (reduced || raf || !visible || document.hidden) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      kick = Math.min(1, kick + Math.hypot(x - target.x, y - target.y) * 0.5);
      target.x = x;
      target.y = y;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    // The GPU can drop the context (driver reset, too many contexts). Without this the field
    // goes blank and never comes back; with it the browser restores it and we rebuild.
    const onLost = (event: Event) => {
      event.preventDefault();
      stop();
    };
    const onRestored = () => setGeneration((n) => n + 1);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    intersection.observe(canvas);
    const unsubscribe = subscribeTheme(() => {
      setPalette();
      if (reduced || !raf) draw(time);
    });
    // Redraw the glyphs once the mono font has loaded, so the atlas isn't a fallback face.
    document.fonts?.ready.then(() => {
      if (disposed) return;
      atlasKey = "";
      resize();
    });

    if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    resize();

    return () => {
      disposed = true;
      stop();
      resizeObserver.disconnect();
      intersection.disconnect();
      unsubscribe();
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl.deleteTexture(texture);
      gl.deleteTexture(words);
      gl.deleteTexture(cells);
      gl.deleteFramebuffer(framebuffer);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(cellProgram);
      gl.deleteProgram(drawProgram);
      gl.deleteShader(vs);
      gl.deleteShader(cellFs);
      gl.deleteShader(drawFs);
    };
  }

  if (failed) return <Fallback surface={surface} className={className} style={style} />;
  return (
    <canvas
      ref={canvasRef}
      className={`block opacity-0 transition-opacity duration-700 data-ready:opacity-100 ${className}`}
      style={style}
    />
  );
}

/** No WebGL: a plain field in the same palette. */
function Fallback({ surface, className, style }: Omit<Props, "cell">) {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    setTheme(getTheme());
    return subscribeTheme(() => setTheme(getTheme()));
  }, []);
  const p = paletteFor(theme, surface ?? "base");
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{ ...style, backgroundColor: p.inkMix ? css(INK) : css(p.paper) }}
    />
  );
}
