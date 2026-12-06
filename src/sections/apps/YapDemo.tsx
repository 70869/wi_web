import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { WinButton, WindowButtons } from "./winUi";

/*
 * A working miniature of yap: switch effects on and off, edit each one, drag the EQ bands.
 * The meters run on a simulated voice (no microphone access): the output reflects the gate,
 * gain, limiter, mute and bypass settings.
 */

type Key = "hp" | "gate" | "eq" | "comp" | "gain" | "lim";
type Band = { f: number; g: number };
type Params = { hp: number; gate: number; comp: number; gain: number; lim: number; eq: Band[] };

const EFFECTS: { key: Key; name: string; icon: string }[] = [
  { key: "hp", name: "High-pass", icon: "M2 12h3l3-6h6" },
  { key: "gate", name: "Gate", icon: "M2 4h12L9 9v4H7V9z" },
  { key: "eq", name: "Parametric EQ", icon: "M2 5h12M2 11h12M5 3v4M11 9v4" },
  { key: "comp", name: "Compressor", icon: "M2 13l4-4 3 2 5-7M2 13h12" },
  { key: "gain", name: "Gain", icon: "M3 6v4h2l3 3V3L5 6zM11 5.5a3.5 3.5 0 0 1 0 5" },
  { key: "lim", name: "Limiter", icon: "M2 12c3 0 3-7 6-7h6M2 5h12" },
];

const START: Params = {
  hp: 80,
  gate: -50,
  comp: 3,
  gain: 4,
  lim: -1,
  eq: [
    { f: 120, g: -2 },
    { f: 3200, g: 4 },
    { f: 10000, g: 1 },
  ],
};

const summary = (key: Key, p: Params) =>
  ({
    hp: `${p.hp} Hz`,
    gate: `Threshold ${p.gate} dB`,
    eq: `${p.eq.length} bands`,
    comp: `${p.comp}:1 · −20 dB`,
    gain: `${p.gain > 0 ? "+" : ""}${p.gain} dB`,
    lim: `Ceiling ${p.lim} dB`,
  })[key];

// Graph space: 300×150. Frequency axis 20 Hz–20 kHz (log), level axis ±24 dB.
const GW = 300;
const GH = 150;
const fx = (f: number) => (Math.log10(f / 20) / 3) * GW;
const xf = (x: number) => 20 * 10 ** ((x / GW) * 3);
const gy = (g: number) => GH / 2 - (g / 24) * (GH / 2);
const yg = (y: number) => ((GH / 2 - y) / (GH / 2)) * 24;

function curve(key: Key, p: Params): string {
  const pts: string[] = [];
  for (let i = 0; i <= 120; i++) {
    const x = (i / 120) * GW;
    const f = xf(x);
    let g = 0;
    let y = 0;
    if (key === "hp") g = f < p.hp ? -24 * Math.log2(p.hp / f) * 0.5 : 0;
    else if (key === "eq")
      g = p.eq.reduce((sum, b) => sum + b.g * Math.exp(-((Math.log2(f / b.f) / 0.9) ** 2)), 0);
    else if (key === "gain") g = p.gain;
    if (key === "gate" || key === "comp" || key === "lim") {
      // Transfer curves: input level (x, −60…0 dB) to output level.
      const input = -60 + (i / 120) * 60;
      let out = input;
      if (key === "gate") out = input < p.gate ? -60 : input;
      if (key === "comp") out = input > -20 ? -20 + (input + 20) / p.comp : input;
      if (key === "lim") out = Math.min(input, p.lim);
      y = GH - ((out + 60) / 60) * GH;
    } else y = gy(Math.max(-24, Math.min(24, g)));
    pts.push(`${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

export function YapDemo({ active = true }: { active?: boolean }) {
  const [on, setOn] = useState<Record<Key, boolean>>({
    hp: true,
    gate: true,
    eq: true,
    comp: true,
    gain: true,
    lim: true,
  });
  const [params, setParams] = useState<Params>(START);
  const [selected, setSelected] = useState<Key>("eq");
  const [running, setRunning] = useState(true);
  const [muted, setMuted] = useState(false);
  const settings = useRef({ on, params, running, muted });
  settings.current = { on, params, running, muted };

  const inRef = useRef<HTMLSpanElement>(null);
  const outRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Simulated voice → meters. Runs only while this slide is active, visible, and the tab is live.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !active) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    let raf = 0;
    let t = 0;
    let last = 0;
    let level = 0;
    let visible = false;
    let shown = { in: 0, out: 0 };
    const frame = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      last = now;
      t += dt;
      const s = settings.current;
      // Syllables: bursts on a slow phrase envelope, with breaths in between.
      const phrase = Math.max(0, Math.sin(t * 0.9) * 0.6 + Math.sin(t * 0.37 + 1) * 0.5);
      const syllable = 0.55 + 0.45 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1 + 0.4));
      const target = s.running ? phrase * syllable : 0;
      level += (target - level) * (1 - Math.exp(-dt * 18));
      const inDb = level > 0.001 ? -60 + level * 58 : -60;
      let outDb = inDb;
      if (s.on.gate && inDb < s.params.gate) outDb = -60;
      if (s.on.comp && outDb > -20) outDb = -20 + (outDb + 20) / s.params.comp;
      if (s.on.gain && outDb > -60) outDb += s.params.gain;
      if (s.on.lim) outDb = Math.min(outDb, s.params.lim);
      if (s.muted || !s.running) outDb = -60;
      const norm = (db: number) => Math.max(0, Math.min(1, (db + 60) / 60));
      shown = {
        in: shown.in + (norm(inDb) - shown.in) * 0.35,
        out: shown.out + (norm(outDb) - shown.out) * 0.35,
      };
      if (inRef.current) inRef.current.style.transform = `scaleX(${shown.in})`;
      if (outRef.current) outRef.current.style.transform = `scaleX(${shown.out})`;
      raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      sync();
    });
    io.observe(root);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      cancelAnimationFrame(raf);
    };
  }, [active]);

  const set = <K extends keyof Params>(key: K, value: Params[K]) =>
    setParams((p) => ({ ...p, [key]: value }));
  const effect = EFFECTS.find((e) => e.key === selected) ?? EFFECTS[0];

  return (
    <div
      ref={rootRef}
      className="win relative flex h-full min-h-[520px] flex-col overflow-hidden rounded-[10px] text-(--w-text) shadow-[0_40px_90px_-40px_rgb(0_0_0/0.55)] ring-1 ring-(--w-stroke) [font-family:var(--win-font)]"
    >
      {/* Title bar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 pl-3 text-[12.5px]">
        <span className="flex min-w-0 items-center gap-2">
          <img
            loading="lazy"
            decoding="async"
            src="/assets/brand/yap.svg"
            alt=""
            width={18}
            height={18}
            className="size-[18px]"
          />
          <span className="font-semibold">yap</span>
          <span
            aria-hidden="true"
            className={`size-1.5 rounded-full ${running ? "bg-(--w-volt)" : "bg-(--w-text2)/50"}`}
          />
          <span className="ml-2 hidden truncate rounded-[4px] border border-(--w-stroke) bg-(--w-field) px-2.5 py-1 text-(--w-text2) md:inline">
            Microphone (USB)
          </span>
          <span className="hidden truncate rounded-[4px] border border-(--w-stroke) bg-(--w-field) px-2.5 py-1 text-(--w-text2) lg:inline">
            Virtual cable
          </span>
        </span>
        <WindowButtons />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 pb-3 md:flex-row">
        {/* Effects list */}
        <div className="flex shrink-0 flex-col md:w-[230px]">
          <div className="flex items-center justify-between px-1 pb-2">
            <h4 className="text-[17px] font-semibold">
              Effects{" "}
              <span className="ml-1 text-[12px] font-normal text-(--w-text2)">
                {EFFECTS.length}
              </span>
            </h4>
          </div>
          <ul className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-col md:overflow-visible">
            {EFFECTS.map((e) => (
              <li key={e.key} className="shrink-0">
                <div
                  className={`flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 transition-colors ${selected === e.key ? "bg-(--w-selected)" : "hover:bg-(--w-hover)"}`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(e.key)}
                    aria-current={selected === e.key ? "true" : undefined}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                  >
                    <Icon d={e.icon} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[13px] font-semibold">{e.name}</span>
                      <span className="hidden truncate text-[11px] text-(--w-text2) md:block">
                        {on[e.key] ? summary(e.key, params) : "Bypassed"}
                      </span>
                    </span>
                  </button>
                  <Toggle
                    on={on[e.key]}
                    label={`${e.name} on`}
                    onChange={() => setOn((s) => ({ ...s, [e.key]: !s[e.key] }))}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Editor */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-[8px] border border-(--w-stroke) bg-(--w-card) p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Icon d={effect.icon} large />
              <div>
                <h4 className="text-[16px] font-semibold leading-tight">{effect.name}</h4>
                <p className="text-[11px] text-(--w-text2)">Built-in effect</p>
              </div>
            </div>
            <span className="flex items-center gap-2 text-[12.5px]">
              <Toggle
                on={on[selected]}
                label={`${effect.name} on`}
                onChange={() => setOn((s) => ({ ...s, [selected]: !s[selected] }))}
              />
              {on[selected] ? "On" : "Off"}
            </span>
          </div>

          <Graph
            effect={selected}
            params={params}
            active={on[selected]}
            onBand={(i, band) =>
              set(
                "eq",
                params.eq.map((b, j) => (j === i ? band : b)),
              )
            }
          />

          <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {selected === "hp" && (
              <Slider
                label="Frequency (Hz)"
                min={20}
                max={300}
                value={params.hp}
                onChange={(v) => set("hp", v)}
              />
            )}
            {selected === "gate" && (
              <Slider
                label="Threshold (dB)"
                min={-80}
                max={-20}
                value={params.gate}
                onChange={(v) => set("gate", v)}
              />
            )}
            {selected === "comp" && (
              <Slider
                label="Ratio"
                min={1}
                max={10}
                value={params.comp}
                onChange={(v) => set("comp", v)}
                suffix=":1"
              />
            )}
            {selected === "gain" && (
              <Slider
                label="Gain (dB)"
                min={-12}
                max={12}
                value={params.gain}
                onChange={(v) => set("gain", v)}
              />
            )}
            {selected === "lim" && (
              <Slider
                label="Ceiling (dB)"
                min={-12}
                max={0}
                value={params.lim}
                onChange={(v) => set("lim", v)}
              />
            )}
            {selected === "eq" &&
              params.eq.map((band, i) => (
                <Slider
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed set of three bands
                  key={i}
                  label={`Band ${i + 1} gain (dB)`}
                  min={-12}
                  max={12}
                  value={Math.round(band.g)}
                  onChange={(v) =>
                    set(
                      "eq",
                      params.eq.map((b, j) => (j === i ? { ...b, g: v } : b)),
                    )
                  }
                />
              ))}
          </div>
          {selected === "eq" && (
            <p className="mt-2 text-[11px] text-(--w-text2)">
              Drag a band on the graph to set its frequency and gain.
            </p>
          )}
        </div>
      </div>

      {/* Meters + transport */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3 border-t border-(--w-stroke) px-4 py-3">
        <div className="flex min-w-[180px] flex-1 flex-col gap-1.5 text-[11px] text-(--w-text2)">
          <Meter label="Input" barRef={inRef} />
          <Meter label="Output" barRef={outRef} />
        </div>
        <div className="flex gap-2">
          <WinButton accent={muted} onClick={() => setMuted((v) => !v)}>
            {muted ? "Muted" : "Mute"}
          </WinButton>
          <WinButton accent={!running} onClick={() => setRunning((v) => !v)}>
            {running ? "Stop" : "Start"}
          </WinButton>
        </div>
      </div>
    </div>
  );
}

function Graph({
  effect,
  params,
  active,
  onBand,
}: {
  effect: Key;
  params: Params;
  active: boolean;
  onBand: (index: number, band: Band) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const transfer = effect === "gate" || effect === "comp" || effect === "lim";
  const pathD = useMemo(() => curve(effect, params), [effect, params]);

  const toGraph = (event: ReactPointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.max(0, Math.min(GW, ((event.clientX - rect.left) / rect.width) * GW)),
      y: Math.max(0, Math.min(GH, ((event.clientY - rect.top) / rect.height) * GH)),
    };
  };

  return (
    <div className="relative mt-3 min-h-[120px] flex-1">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${GW} ${GH}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full touch-none overflow-visible"
        role="img"
        aria-label={`${effect === "eq" ? "Frequency response" : transfer ? "Transfer curve" : "Response"} graph`}
        onPointerMove={(event) => {
          if (drag.current === null) return;
          const pt = toGraph(event);
          if (!pt) return;
          onBand(drag.current, {
            f: Math.round(Math.max(25, Math.min(18000, xf(pt.x)))),
            g: Math.max(-12, Math.min(12, Math.round(yg(pt.y) * 2) / 2)),
          });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerLeave={() => {
          drag.current = null;
        }}
      >
        {[0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1="0"
            x2={GW}
            y1={GH * r}
            y2={GH * r}
            stroke="currentColor"
            strokeOpacity={r === 0.5 && !transfer ? 0.22 : 0.08}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {(transfer ? [GW / 4, GW / 2, (GW * 3) / 4] : [100, 1000, 10000].map(fx)).map((x) => (
          <line
            key={x}
            x1={x}
            x2={x}
            y1="0"
            y2={GH}
            stroke="currentColor"
            strokeOpacity="0.08"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          d={pathD}
          fill="none"
          style={{ stroke: "var(--w-curve)" }}
          strokeOpacity={active ? 1 : 0.3}
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {effect === "eq" &&
        params.eq.map((band, i) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed set of three bands
            key={i}
            type="button"
            aria-label={`EQ band ${i + 1}: ${band.f} Hz, ${band.g} dB. Use arrow keys to adjust.`}
            onPointerDown={(event) => {
              event.preventDefault();
              drag.current = i;
              svgRef.current?.setPointerCapture?.(event.pointerId);
            }}
            onKeyDown={(event) => {
              const step = {
                ArrowUp: [0, 0.5],
                ArrowDown: [0, -0.5],
                ArrowRight: [1.06, 0],
                ArrowLeft: [1 / 1.06, 0],
              }[event.key];
              if (!step) return;
              event.preventDefault();
              onBand(i, {
                f: Math.round(Math.max(25, Math.min(18000, band.f * (step[0] || 1)))),
                g: Math.max(-12, Math.min(12, band.g + step[1])),
              });
            }}
            className="absolute flex size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full border-2 border-(--w-card) text-[10px] font-bold text-[#0a0a0a] shadow-md active:cursor-grabbing"
            style={{
              left: `${(fx(band.f) / GW) * 100}%`,
              top: `${(gy(band.g) / GH) * 100}%`,
              background: ["#ff5d73", "#ffb020", "#ffd84a"][i],
            }}
          >
            {i + 1}
          </button>
        ))}
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  value,
  suffix = "",
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-[12px]">
      <span className="flex justify-between">
        {label}
        <span className="tabular-nums text-(--w-text2)">
          {value}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-(--w-curve)"
      />
    </label>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onChange}
      className={`relative h-5 w-10 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 ${on ? "border-transparent bg-(--w-accent)" : "border-(--w-text2)/60 bg-transparent"}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-1/2 size-3 -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ${on ? "left-[23px] bg-(--w-accent-ink)" : "left-[4px] bg-(--w-text2)"}`}
      />
    </button>
  );
}

function Meter({ label, barRef }: { label: string; barRef: RefObject<HTMLSpanElement | null> }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-11">{label}</span>
      <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-(--w-hover)">
        <span
          ref={barRef}
          className="absolute inset-0 origin-left rounded-full bg-(--w-curve)"
          style={{ transform: "scaleX(0)" }}
        />
      </span>
    </div>
  );
}

function Icon({ d, large = false }: { d: string; large?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`${large ? "size-6" : "size-4"} shrink-0 text-(--w-curve)`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={d} />
    </svg>
  );
}
