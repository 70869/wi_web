import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { useNearViewport } from "@/lib/media";
import { getTheme, subscribeTheme, type Theme } from "@/lib/theme";

/*
 * AsciiField: wired-in's backdrop, drawn in characters. A slow flowing field picks a glyph
 * per cell from a density ramp built on the mark's own pieces (the dot · and the wire - ~),
 * the brightest cells turn wi green, and the pointer warms the characters around it. Now and
 * then a stretch of a row types out an easter egg (movement tech, our apps, our roots) in
 * green, holds, and lets go. Behind the mark it can hold back until the mark has drawn, then
 * run out from its green dot like a signal, and keep a quiet patch of paper around it.
 */

/** Density ramp, light to heavy, by how much ink each glyph lays down. Index 0 is blank. */
const RAMP = " .·:-~=+*";
const CHARSET = "abcdefghijklmnopqrstuvwxyz0123456789_@";
const GLYPHS = [...(RAMP + CHARSET)];
const MESSAGE_SECONDS = 7;
/** Most names on screen at once (the shader loops over this many slots). */
const MAX_SLOTS = 6;
/** The photo shows while its message is typed out: this stretch of the message's cycle. */
const AVATAR_SHOWN: readonly [number, number] = [0.04, 0.84];
/** How long the reveal front takes to cross the whole field. */
const REVEAL_SECONDS = 1.7;
/** Once revealed, the mark's dot sends a faint ring out this often, starting after a beat. */
const PULSE_PERIOD = 7;
const PULSE_DELAY = 1.2;
/** Easter eggs: who we are, what we make, and the CS scene that raised us. 16 cells at most. */
const WORDS = [
  // us
  "wired-in",
  "for the scene",
  "lovetaps",
  "since 2017",
  "cleanup",
  "yap",
  // movement
  "bhop",
  "edgebug",
  "jumpbug",
  "longjump",
  "ladderjump",
  "flashboost",
  "runboost",
  "pixelwalk",
  "prestrafe",
  "strafe sync",
  "crouchjump",
  "minibhop",
  "surf",
  "kz",
  "hns",
  "climb",
  "128tick",
  "64tick",
  // the game
  "dust2",
  "mirage",
  "inferno",
  "nuke",
  "overpass",
  "ancient",
  "anubis",
  "train",
  "cache",
  "vertigo",
  "awp",
  "ak47",
  "deagle",
  "one tap",
  "ace",
  "clutch",
  "eco round",
  "force buy",
  "rush b",
  "jumpthrow",
  "prefire",
  "jiggle peek",
  // the console
  "sv_cheats 1",
  "cl_showpos 1",
  "+jump",
  "mwheeldown",
  "fps_max 0",
  "noclip",
  // the chat
  "gg",
  "glhf",
  "nt",
  "wp",
  "ez",
  "1v1 me",
  "connect",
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
uniform float uCustomWord; uniform vec4 uSlots[${MAX_SLOTS}];
uniform vec2 uPulseAt; uniform float uPulseAge;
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
  float f=fbm(c*1.9+vec2(t*0.18,-t*0.12));
  f=0.6*f+0.4*fbm(c*3.2-vec2(t*0.11,t*0.15)+f*1.6);
  float wave=0.5+0.5*sin(c.x*2.6+c.y*1.3-t*1.25+f*4.0);
  float v=f*0.8+wave*0.28-0.16;

  vec2 dp=c-ptr;
  float near=exp(-dot(dp,dp)*6.0);
  v+=near*(0.3+uLevel*0.25);

  // Signal: a faint ring runs out from the mark's green dot, thinning as it travels.
  if(uPulseAge>=0.0){
    float r=length(c-uPulseAt);
    float x=(r-uPulseAge*0.42)/0.05;
    v+=exp(-x*x)*0.2*exp(-r*0.9)*(1.0-smoothstep(3.0,6.0,uPulseAge));
  }
  v=clamp(v,0.0,0.999);

  // Easter eggs: rows split into 18-cell slots; now and then a slot types out a word,
  // holds it, and lets it go. Each slot keeps its own clock so words come and go apart.
  float slot=floor(cell.x/18.0);
  vec2 sid=vec2(slot,cell.y);
  float phase=t/6.0+hash(sid+3.1)*17.0;
  float epoch=floor(phase);
  float life=fract(phase);
  float shown=step(hash(sid+epoch*1.73),0.045);
  float word=floor(hash(sid*1.31+epoch*0.7)*uWordCount);
  float k=cell.x-slot*18.0-2.0;
  if(uCustomWord>0.5){
    // Names, each in a slot of its own: x = first cell, y = row, z = which name, w = life (-1 off).
    shown=0.0;
    for(int i=0;i<${MAX_SLOTS};i++){
      vec4 s=uSlots[i];
      if(s.w>=0.0 && abs(cell.y-s.y)<0.5 && cell.x>=s.x && cell.x<s.x+uWordLen){
        shown=1.0; word=s.z; k=cell.x-s.x; life=s.w;
      }
    }
  }
  float raw=floor(texture2D(uWords, vec2((k+0.5)/uWordLen,(word+0.5)/uWordCount)).r*255.0+0.5);
  float inWord=shown*step(0.0,k)*step(k,uWordLen-1.0)*step(0.5,raw);
  float typed=step(k*0.012,life-0.02)*(1.0-step(0.86+k*0.004,life));

  // g: 0.6 for an easter egg, 1 for a name (pass 2 keeps names legible through the fade).
  gl_FragColor=vec4(v, inWord*typed*(uCustomWord>0.5 ? 1.0 : 0.6), raw/255.0, 1.0);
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
uniform vec2 uClearAt; uniform vec2 uClearSize;
uniform vec2 uRevealAt; uniform float uRevealR; uniform float uRevealBand; uniform float uFlicker;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
// Smooth elliptical Gaussian softening behind the mark so it floats in the field without
// a rectangular cutout edge or abrupt halo.
float clearing(vec2 px){
  if(uClearSize.x<=0.0) return 1.0;
  vec2 r=(px-uClearAt)/uClearSize;
  return 1.0-0.88*exp(-dot(r,r)*0.55);
}
void main(){
  vec2 frag=gl_FragCoord.xy;
  vec2 cell=floor(frag/uCell);
  vec2 local=fract(frag/uCell);
  vec2 center=(cell+0.5)*uCell;
  vec4 d=texture2D(uCells,(cell+0.5)/uGrid);
  float v=d.r;
  float raw=floor(d.b*255.0+0.5);
  float quiet=clearing(center);
  // No easter eggs over the mark.
  float letter=step(0.5,d.g)*step(0.75,quiet);
  // A fixed per-cell jitter before quantising breaks the density bands into grain, not contours.
  float ramp=clamp(floor(v*uRampCount+(hash(cell)-0.5)*0.9),0.0,uRampCount-1.0);

  // The reveal: a front runs out from uRevealAt. Behind it the field shows; on it, cells
  // flicker through letters in green as if decoding; ahead of it, bare paper.
  float edge=(uRevealR-length(center-uRevealAt))/uRevealBand;
  float shown=step(0.0,edge);
  float front=shown*(1.0-smoothstep(0.0,1.0,edge));
  float decoding=step(0.35,front)*step(0.45,hash(cell*1.7+uFlicker));
  float scramble=uRampCount+floor(hash(cell+uFlicker)*(uCount-uRampCount));

  float glyphIdx=mix(mix(ramp, raw-1.0, letter), scramble, decoding);
  float g=texture2D(uAtlas, vec2((glyphIdx+local.x)/uCount, 1.0-local.y)).a;

  vec3 bg=mix(uPaper,uInkCol,uInk);
  vec3 ink=mix(uInkCol,uPaper,uInk);
  vec3 sig=mix(uAccentDeep,uAccent,uInk);
  float hot=smoothstep(0.6,0.88,v);
  vec3 glyph=mix(mix(mix(ink,sig,hot), sig, letter), sig, front);
  // Kept quiet: a texture behind the page, not a feature competing with the copy.
  float alpha=mix(mix(0.13,0.17,uInk)+hot*0.32, 0.6, letter);
  alpha=max(alpha*shown, front*0.4)*quiet;
  // Names stay legible wherever they land: the fade shapes the texture, not the content.
  float f=fade(frag);
  f=mix(f, max(f,0.85), letter*step(0.8,d.g));
  gl_FragColor=vec4(mix(bg,glyph,g*alpha*f),1.0);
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
    phone: { size: [0.74, 0.27], at: [0.5, 0.35], stops: SOFT },
    wide: { size: [0.48, 0.35], at: [0.5, 0.41], stops: SOFT },
  },
  cta: {
    phone: { size: [1, 0.38], at: [0.5, 0.16], stops: WIDE },
    wide: { size: [0.95, 0.95], at: [0.6, 0.45], stops: WIDE },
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
  /** Centres the fade on this element instead of the preset point, and follows it as layout shifts. */
  fadeAnchor?: RefObject<HTMLElement | null>;
  /** Keeps a quiet patch of paper the size of this element (the mark) at the fade's centre. */
  clearOf?: RefObject<HTMLElement | null>;
  /** Element whose untransformed box `revealFrom` fractions are measured against (defaults to `clearOf`). */
  revealBox?: RefObject<HTMLElement | null>;
  /**
   * Leave out to show the field as soon as it is ready. `null` holds it back as bare paper; a
   * point then reveals it outward from there, and a faint pulse leaves it now and then. The
   * point is in fractions of `clearOf`'s box (the mark's green dot), placed from layout so
   * the mark's own scaling (intro, scroll) and replays don't move it.
   */
  revealFrom?: readonly [number, number] | null;
  /** Character cell height in CSS pixels; width follows a monospace ratio. */
  cell?: number;
  /** Cycles through these messages. Pass an empty list to draw only the background. */
  messages?: readonly string[];
  /** Image URL per message (same order), shown as a round photo beside it while it types. */
  avatars?: readonly (string | null)[];
  /** Messages land clear of these elements' text (headings, labels, buttons). */
  avoid?: readonly RefObject<HTMLElement | null>[];
  className?: string;
  style?: CSSProperties;
};

export function AsciiField({
  surface = "base",
  cell = 16,
  fade,
  fadeAnchor,
  clearOf,
  revealBox,
  revealFrom,
  messages,
  avatars,
  avoid,
  className = "",
  style,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoRefs = useRef<(HTMLImageElement | null)[]>([]);
  const avoidRef = useRef(avoid);
  avoidRef.current = avoid;
  const near = useNearViewport(canvasRef, "600px 0px");
  /** The latest `revealFrom`, for a setup that runs later, and the running setup's trigger. */
  const revealRef = useRef(revealFrom);
  const startRevealRef = useRef<((from: readonly [number, number]) => void) | undefined>(undefined);
  /** The latest `messages`, applied in-place without tearing down the WebGL context. */
  const messagesRef = useRef(messages);
  const avatarsRef = useRef(avatars);
  const updateMessagesRef = useRef<(() => void) | undefined>(undefined);
  /** Set once the reveal has run, so a rebuild (lost WebGL context) doesn't replay it. */
  const revealedRef = useRef(false);
  useEffect(() => {
    revealRef.current = revealFrom;
    if (revealFrom) startRevealRef.current?.(revealFrom);
  }, [revealFrom]);
  useEffect(() => {
    messagesRef.current = messages;
    avatarsRef.current = avatars;
    updateMessagesRef.current?.();
  }, [messages, avatars]);
  const [failed, setFailed] = useState(false);
  /** Bumped when the browser hands back a lost WebGL context, to rebuild everything on it. */
  const [generation, setGeneration] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `generation` only forces a rebuild; setup reads the rest
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !near) return;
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
  }, [near, cell, surface, fade, fadeAnchor, clearOf, revealBox, generation]);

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
    let customWords: readonly string[] | undefined;
    let avatarUrls: readonly (string | null)[] = [];
    /** A name on screen: its group's first cell (photo, then "@name"), row, which name, cycle. */
    type Slot = { col: number; row: number; word: number; cycle: number; life: number };
    const slots: Slot[] = Array.from({ length: MAX_SLOTS }, () => ({
      col: 0,
      row: 0,
      word: -1,
      cycle: Number.NaN,
      life: -1,
    }));
    const slotData = new Float32Array(MAX_SLOTS * 4);
    let slotCount = 0;
    /** Free places for a name, in cells, scored by how visible the field is there. */
    let spots: { col: number; row: number; score: number }[] = [];
    /** Sizes for the current layout, in device px; `size` is the photo (0: no photos). */
    const place = { photoCols: 0, group: 1, size: 0, cellW: 1, cellH: 1, dpr: 1 };
    let phrases: readonly string[] = WORDS;
    let wordLength = 1;
    let glyphs: readonly string[] = GLYPHS;
    const words = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, words);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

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
    const grid = { cols: 0, rows: 0, cellW: 0, cellH: 0 };

    const cu = (name: string) => gl.getUniformLocation(cellProgram, name);
    const du = (name: string) => gl.getUniformLocation(drawProgram, name);
    const cRes = cu("uRes");
    const cCell = cu("uCell");
    const uTime = cu("uTime");
    const uPointer = cu("uPointer");
    const uLevel = cu("uLevel");
    const uSlots = cu("uSlots");
    const uPulseAt = cu("uPulseAt");
    const uPulseAge = cu("uPulseAge");
    const uClearAt = du("uClearAt");
    const uClearSize = du("uClearSize");
    const uRevealAt = du("uRevealAt");
    const uRevealR = du("uRevealR");
    const uRevealBand = du("uRevealBand");
    const uFlicker = du("uFlicker");
    const dCell = du("uCell");
    const dRes = du("uRes");
    const uMaskAt = du("uMaskAt");
    const uMaskSize = du("uMaskSize");
    const uStops = du("uStops");
    const uMasked = du("uMasked");
    const wideQuery = matchMedia("(min-width: 768px)");
    /** The fade's centre as fractions of the canvas: the anchor's centre, else `preset`. */
    const fadeAt = (preset: readonly [number, number]): readonly [number, number] => {
      const anchor = fadeAnchor?.current;
      const box = canvas.getBoundingClientRect();
      if (!anchor || !box.width || !box.height) return preset;
      const a = anchor.getBoundingClientRect();
      return [
        (a.left + a.width / 2 - box.left) / box.width,
        (a.top + a.height / 2 - box.top) / box.height,
      ];
    };
    const setFade = () => {
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform1f(uMasked, fade ? 1 : 0);
      if (!fade) return;
      const f = FADES[fade][wideQuery.matches ? "wide" : "phone"];
      // Pad to the shader's 10 stops by repeating the last one.
      const stops = Array.from({ length: 10 }, (_, i) => f.stops[Math.min(i, f.stops.length - 1)]);
      const [x, y] = fadeAt(f.at);
      gl.uniform2f(uMaskAt, x, y);
      gl.uniform2f(uMaskSize, f.size[0], f.size[1]);
      gl.uniform2fv(uStops, stops.flat() as number[]);
      // Soft Gaussian elliptical clearing around the mark's untransformed box.
      const mark = (revealBox ?? clearOf)?.current;
      if (mark?.offsetWidth) {
        const scale = canvas.width / Math.max(1, canvas.clientWidth);
        gl.uniform2f(uClearAt, x * canvas.width, (1 - y) * canvas.height);
        gl.uniform2f(uClearSize, mark.offsetWidth * scale * 0.62, mark.offsetHeight * scale * 0.95);
      } else gl.uniform2f(uClearSize, 0, 0);
    };
    const uGrid = du("uGrid");
    const uInk = du("uInk");
    const uPaper = du("uPaper");
    const uInkCol = du("uInkCol");
    const uWordCount = cu("uWordCount");
    const uWordLen = cu("uWordLen");
    const uCustomWord = cu("uCustomWord");
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
    gl.useProgram(cellProgram);
    gl.uniform1i(cu("uWords"), 1);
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
    let last = 0;
    let raf = 0;
    let visible = false;
    let atlasKey = "";
    let disposed = false;
    /** none: always shown. held: bare paper until told. running: the front is out (or done). */
    const reveal = {
      state: (revealRef.current === undefined ? "none" : "held") as "none" | "held" | "running",
      from: null as readonly [number, number] | null,
      start: 0,
      reach: 0,
      band: 0,
    };

    /** Where the reveal starts, in drawing-buffer pixels, and how far it has to go. */
    const placeReveal = () => {
      const from = reveal.from;
      const box = canvas.getBoundingClientRect();
      if (!from || !box.width || !box.height) return;
      // From layout, like the quiet patch: the fade's centre plus the point's offset within the
      // mark's untransformed box.
      const [cx, cy] = fadeAt(
        fade ? FADES[fade][wideQuery.matches ? "wide" : "phone"].at : [0.5, 0.5],
      );
      const mark = (revealBox ?? clearOf)?.current;
      const dx = mark ? (from[0] - 0.5) * mark.offsetWidth : 0;
      const dy = mark ? (from[1] - 0.5) * mark.offsetHeight : 0;
      const scale = canvas.width / box.width;
      const x = (cx * box.width + dx) * scale;
      const y = canvas.height - (cy * box.height + dy) * scale;
      reveal.reach = Math.max(
        Math.hypot(x, y),
        Math.hypot(canvas.width - x, y),
        Math.hypot(x, canvas.height - y),
        Math.hypot(canvas.width - x, canvas.height - y),
      );
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform2f(uRevealAt, x, y);
      // The cell pass works in units of the shorter side, centred.
      const m = Math.min(canvas.width, canvas.height);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(cellProgram);
      gl.uniform2f(uPulseAt, (x - canvas.width / 2) / m, (y - canvas.height / 2) / m);
    };

    /** Seconds since the reveal began, or -1 while there is none. */
    const revealAge = () =>
      reveal.state === "running" ? (performance.now() - reveal.start) / 1000 : -1;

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
      const age = reduced ? -1 : revealAge();
      const sincePulse = age - REVEAL_SECONDS - PULSE_DELAY;
      gl.uniform1f(uPulseAge, sincePulse >= 0 ? sincePulse % PULSE_PERIOD : -1);
      if (customWords) updateSlots();
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Pass 2: glyphs, per pixel.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform1f(uGlyphCount, glyphs.length);
      let radius = 1e6;
      if (reveal.state === "held") radius = -1;
      else if (age >= 0 && age < REVEAL_SECONDS) {
        // Fast off the dot, easing as it reaches the edges.
        const p = 1 - (1 - age / REVEAL_SECONDS) ** 3;
        radius = (reveal.reach + reveal.band) * p;
      }
      gl.uniform1f(uRevealR, radius);
      gl.uniform1f(uFlicker, Math.floor(t * 16) % 64);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const startReveal = (from: readonly [number, number]) => {
      if (reveal.state !== "held") return;
      reveal.from = from;
      reveal.state = "running";
      reveal.start = performance.now();
      placeReveal();
      // Reduced motion, or a rebuild after it already ran: no front, the field is just there.
      if (reduced || revealedRef.current) reveal.start -= REVEAL_SECONDS * 1000;
      revealedRef.current = true;
      draw(time);
      start();
    };

    const uploadAtlas = (w: number, h: number) => {
      const key = `${w}x${h}:${glyphs.join("")}`;
      if (key === atlasKey) return;
      atlasKey = key;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas(w, h, glyphs));
    };

    /** Alpha of the drawn fade at a point, in fractions of the canvas (the shader's maths). */
    const fadeAlpha = (x: number, y: number) => {
      if (!fade) return 1;
      const f = FADES[fade][wideQuery.matches ? "wide" : "phone"];
      const [ax, ay] = fadeAt(f.at);
      const d = Math.hypot((x - ax) / f.size[0], (y - ay) / f.size[1]);
      if (d <= f.stops[0][0]) return f.stops[0][1];
      for (let i = 1; i < f.stops.length; i++) {
        const [o0, a0] = f.stops[i - 1];
        const [o1, a1] = f.stops[i];
        if (d <= o1) return a0 + ((a1 - a0) * (d - o0)) / Math.max(o1 - o0, 1e-4);
      }
      return 0;
    };

    /** Every place a name fits: inside the visible field, clear of the page's text. */
    const findSpots = () => {
      const { cellW, cellH, dpr, group } = place;
      const w = canvas.width;
      const h = canvas.height;
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return [];
      const padX = (2 * cellW) / dpr;
      const padY = (0.9 * cellH) / dpr;
      const blocked = (avoidRef.current ?? []).flatMap((ref) => {
        const el = ref.current;
        if (!el) return [];
        // The text's own boxes, not the element's: a heading block is wider than its words.
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        if (!r.width) return [];
        return [
          {
            l: r.left - box.left - padX,
            r: r.right - box.left + padX,
            t: r.top - box.top - padY,
            b: r.bottom - box.top + padY,
          },
        ];
      });
      const columns = Math.floor(w / cellW);
      const rows = Math.floor(h / cellH);
      const found: typeof spots = [];
      // A few rows off the section's top and bottom edges.
      for (let row = 3; row < rows - 3; row++) {
        const t = (h - (row + 1) * cellH) / dpr;
        const b = (h - row * cellH) / dpr;
        for (let col = 1; col + group < columns; col++) {
          const l = (col * cellW) / dpr;
          const r = ((col + group) * cellW) / dpr;
          if (blocked.some((z) => l < z.r && r > z.l && t < z.b && b > z.t)) continue;
          const y = (t + b) / 2 / box.height;
          // The whole name sits where the field shows, both ends.
          const score = Math.min(fadeAlpha(l / box.width, y), fadeAlpha(r / box.width, y));
          if (score >= 0.35) found.push({ col, row, score });
        }
      }
      return found;
    };

    /** A free spot for slot `i`, away from the other names, varied from cycle to cycle. */
    const pickSpot = (i: number) => {
      const { group, cellW, cellH } = place;
      const others = slots.filter((s, j) => j !== i && j < slotCount && s.word >= 0);
      const scored: { spot: (typeof spots)[number]; value: number }[] = [];
      for (const spot of spots) {
        let nearest = Number.POSITIVE_INFINITY;
        let clear = true;
        for (const o of others) {
          if (
            Math.abs(o.row - spot.row) < 3 &&
            spot.col < o.col + group + 3 &&
            o.col < spot.col + group + 3
          ) {
            clear = false;
            break;
          }
          nearest = Math.min(
            nearest,
            Math.hypot((spot.col - o.col) * cellW, (spot.row - o.row) * cellH * 1.5),
          );
        }
        if (!clear) continue;
        const room = Number.isFinite(nearest) ? nearest : 1e4;
        scored.push({ spot, value: Math.min(room, 600) * (0.4 + 0.6 * spot.score) });
      }
      if (!scored.length) return null;
      scored.sort((a, b) => b.value - a.value);
      // One of the roomiest few, so names don't keep landing in the same place.
      return scored[Math.floor(Math.random() * Math.min(8, scored.length))].spot;
    };

    /**
     * Names are dealt from a shuffled deck: everyone gets a turn, in a random order, before
     * anyone comes round again. Never a name that's already on screen, nor the slot's last one.
     */
    let deck: number[] = [];
    const shuffled = (n: number) => {
      const cards = Array.from({ length: n }, (_, k) => k);
      for (let k = n - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [cards[k], cards[r]] = [cards[r], cards[k]];
      }
      return cards;
    };
    const chooseWord = (i: number, previous: number) => {
      const n = customWords?.length ?? 0;
      if (!n) return -1;
      const busy = new Set(
        slots.flatMap((s, j) => (j !== i && j < slotCount && s.word >= 0 ? [s.word] : [])),
      );
      // Skip a repeat of this slot's own last name whenever anyone else is free.
      if (previous >= 0 && n - busy.size > 1) busy.add(previous);
      for (let round = 0; round < 2; round++) {
        if (!deck.length) deck = shuffled(n);
        const at = deck.findIndex((word) => !busy.has(word));
        if (at >= 0) return deck.splice(at, 1)[0];
        deck = [];
      }
      return -1;
    };

    let photoShown: (string | null)[] = [];
    /** Shows slot `i`'s photo while its name is typed out. */
    const showPhoto = (i: number) => {
      const photo = photoRefs.current[i];
      if (!photo) return;
      const s = slots[i];
      const url = place.size && i < slotCount && s.word >= 0 ? avatarUrls[s.word] : null;
      const shown = url && s.life >= AVATAR_SHOWN[0] && s.life < AVATAR_SHOWN[1] ? url : null;
      if (shown === photoShown[i]) return;
      photoShown[i] = shown;
      if (shown && photo.getAttribute("src") !== shown) photo.src = shown;
      photo.dataset.shown = shown ? "true" : "false";
    };

    /** Sets slot `i`'s photo just left of its "@", centred on its row (GL rows count from the bottom). */
    const placePhoto = (i: number) => {
      const photo = photoRefs.current[i];
      if (!photo || !place.size) return;
      const { cellW, cellH, dpr, size, photoCols } = place;
      const s = slots[i];
      const right = (s.col + photoCols) * cellW - cellW * 0.2;
      const middle = canvas.height - (s.row + 0.5) * cellH;
      Object.assign(photo.style, {
        left: `${canvas.offsetLeft + (right - size) / dpr}px`,
        top: `${canvas.offsetTop + (middle - size / 2) / dpr}px`,
        width: `${size / dpr}px`,
        height: `${size / dpr}px`,
      });
    };

    /** Each slot runs its own staggered cycle; a new cycle brings a new name to a new spot. */
    const updateSlots = () => {
      for (let i = 0; i < MAX_SLOTS; i++) {
        const s = slots[i];
        if (i >= slotCount) {
          s.word = -1;
          slotData.set([0, 0, 0, -1], i * 4);
          showPhoto(i);
          continue;
        }
        const t = messageTime / MESSAGE_SECONDS + i / slotCount;
        const cycle = Math.floor(t);
        if (cycle !== s.cycle) {
          s.cycle = cycle;
          const previous = s.word;
          s.word = -1;
          const word = chooseWord(i, previous);
          const spot = word >= 0 ? pickSpot(i) : null;
          if (spot) {
            Object.assign(s, { word, col: spot.col, row: spot.row });
            placePhoto(i);
          }
        }
        s.life = reduced ? 0.5 : t - cycle;
        slotData.set(
          [s.col + place.photoCols, s.row, Math.max(s.word, 0), s.word >= 0 ? s.life : -1],
          i * 4,
        );
        showPhoto(i);
      }
      gl.uniform4fv(uSlots, slotData);
    };

    /** Uploads phrase data and precomputes all unique glyphs once, avoiding shader rebuilds or per-word atlas uploads. */
    const applyMessages = (shouldResize = false) => {
      const next = messagesRef.current;
      avatarUrls = avatarsRef.current ?? [];
      // Warm the cache so each photo is ready the moment its name starts typing.
      for (const url of avatarUrls) if (url) new Image().src = url;
      customWords = next?.length ? next : undefined;
      phrases = next === undefined ? WORDS : next.length ? next : [""];
      wordLength = (customWords ?? WORDS).reduce(
        (length, word) => Math.max(length, [...word].length),
        1,
      );
      glyphs = customWords
        ? [...new Set([...GLYPHS, ...customWords.flatMap((w) => [...w])])]
        : GLYPHS;
      messageTime = MESSAGE_SECONDS * 0.5;
      deck = [];
      for (const slot of slots) Object.assign(slot, { cycle: Number.NaN, word: -1 });
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, words);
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
      gl.activeTexture(gl.TEXTURE0);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(cellProgram);
      gl.uniform1f(uWordCount, phrases.length);
      gl.uniform1f(uWordLen, wordLength);
      gl.uniform1f(uCustomWord, customWords ? 1 : 0);
      photoShown = [];
      if (shouldResize) resize();
    };
    applyMessages();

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
        // The photo sits against the "@", as tall as the name's letters (the atlas font).
        const size = avatarUrls.length ? Math.min(cellH, cellW / 0.62) : 0;
        const photoCols = size ? Math.ceil(size / cellW + 0.2) : 0;
        Object.assign(place, { photoCols, group: photoCols + wordLength, size, cellW, cellH, dpr });
        spots = findSpots();
        // Hold one name back so there's always someone new to deal in.
        slotCount = Math.min(MAX_SLOTS, Math.max(1, customWords.length - 1));
        // Re-place everyone for the new layout.
        for (const slot of slots) Object.assign(slot, { cycle: Number.NaN, word: -1 });
      }
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook
      gl.useProgram(drawProgram);
      gl.uniform2f(dCell, cellW, cellH);
      gl.uniform2f(uGrid, cols, rows);
      gl.uniform2f(dRes, w, h);
      // Set even with no reveal: the shader divides by it.
      reveal.band = cellH * 6;
      gl.uniform1f(uRevealBand, reveal.band);
      setFade();
      placeReveal();
      // Resizing the backing store clears it; paint now rather than show a blank frame.
      draw(time);
      canvas.dataset.ready = "";
    };

    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;
      time = (time + dt) % 900;
      if (customWords) messageTime = (messageTime + dt) % 1e5;
      const ease = 1 - Math.exp(-dt * 2.2);
      pointer.x += (target.x - pointer.x) * ease;
      pointer.y += (target.y - pointer.y) * ease;
      kick *= Math.exp(-dt * 1.5);
      level += (kick * 0.5 - level) * (1 - Math.exp(-dt * 3));
      draw(time);
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      // Skip spinning a 60fps loop while held as bare paper waiting for the mark intro.
      if (reduced || raf || !visible || document.hidden || reveal.state === "held") return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const onPointer = (event: PointerEvent) => {
      if (!visible || event.pointerType === "touch") return;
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
    if (fadeAnchor?.current) resizeObserver.observe(fadeAnchor.current);
    if (clearOf?.current) resizeObserver.observe(clearOf.current);
    if (revealBox?.current && revealBox.current !== clearOf?.current) {
      resizeObserver.observe(revealBox.current);
    }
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
    // Redraw the glyphs once the mono font has loaded, if it wasn't already ready at setup time.
    const monoLoaded = document.fonts?.check('500 16px "JetBrains Mono Variable"') ?? false;
    if (!monoLoaded) {
      document.fonts?.ready.then(() => {
        if (disposed) return;
        atlasKey = "";
        resize();
      });
    }

    if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    resize();
    startRevealRef.current = startReveal;
    updateMessagesRef.current = () => applyMessages(true);
    if (revealRef.current) startReveal(revealRef.current);

    return () => {
      disposed = true;
      startRevealRef.current = undefined;
      updateMessagesRef.current = undefined;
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
    <>
      <canvas
        ref={canvasRef}
        className={`block opacity-0 transition-opacity duration-700 data-ready:opacity-100 ${className}`}
        style={style}
      />
      {avatars?.length
        ? // One per slot, placed and swapped by the field as names type; hidden until then.
          Array.from({ length: MAX_SLOTS }, (_, i) => (
            <img
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed slots, never reordered
              key={i}
              ref={(el) => {
                photoRefs.current[i] = el;
              }}
              alt=""
              aria-hidden="true"
              decoding="async"
              referrerPolicy="no-referrer"
              data-shown="false"
              className="pointer-events-none absolute z-[1] rounded-full object-cover ring-1 ring-ink/10 transition-[opacity,scale] duration-500 ease-out data-[shown=false]:scale-90 data-[shown=false]:opacity-0"
              style={{ width: 0, height: 0 }}
            />
          ))
        : null}
    </>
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
