"use client";

/**
 * Plan de salle interactif (SVG), partagé par le site public (choix des places) et l'admin (catégories et prix par zone).
 * Aucune dépendance CSS : tout le style est en ligne, sur un fond clair type « plan imprimé » (lisible en thème clair comme sombre).
 *
 * - Vue d'ensemble : toutes les zones, colorées par `zoneLook`, cliquables (souris et clavier).
 * - Vue zoomée (`focus`) : la caméra s'approche de la zone ; ses places deviennent cliquables (`onSeatClick`).
 *   On peut déplacer (glisser), zoomer (boutons, pincement, Ctrl + molette) et naviguer aux flèches.
 * Ce composant ne connaît ni la base ni les prix : le parent fournit les couleurs et les places existantes.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { SEAT_R, type PlanDecor, type PlanLayout, type PlanSeat, type PlanZone } from "./geometry";

/** Place existante en base, vue par le plan. */
export type PlanSeatItem = {
  id: string;
  zone: string;
  row: string;
  number: number;
  /** Couleur de la catégorie. */
  color: string;
  state: "free" | "taken" | "blocked";
  /** Place sur laquelle on peut cliquer (par défaut : les places libres). L'admin peut aussi modifier les places bloquées. */
  selectable?: boolean;
  /** Info-bulle et libellé accessible (ex. « Rang B, place 12 · Catégorie 1 · 80,00 € »). */
  tip: string;
};

export type ZoneLook = {
  fill: string;
  fillOpacity?: number;
  stroke: string;
  /** Couleur des places « théoriques » (sans place en base). Aucune si absent. */
  dots?: string;
  label?: string;
  /** Seconde ligne (prix, état…). */
  sub?: string;
  /** Clic et clavier sur la zone en vue d'ensemble. */
  interactive?: boolean;
  /** Mise en évidence (zone choisie). */
  selected?: boolean;
  dim?: boolean;
  tip?: string;
};

type Props = {
  layout: PlanLayout;
  zoneLook: (zone: PlanZone) => ZoneLook;
  /** Places existantes (toutes zones). */
  items?: readonly PlanSeatItem[];
  /** Identifiants des places choisies. */
  selected?: ReadonlySet<string>;
  /** Zone zoomée, ou null pour la vue d'ensemble. */
  focus?: string | null;
  showDots?: boolean;
  onZoneClick?: (zoneId: string) => void;
  onSeatClick?: (seat: PlanSeatItem) => void;
  /** Affiche le bouton « Vue d'ensemble » (vue zoomée). */
  onBack?: () => void;
  label: string;
  maxHeight?: string;
};

type View = { cx: number; cy: number; s: number };
type Size = { w: number; h: number };

const PAPER = "#fbf8f2";
const INK = "#2b2b2b";
const EMPTY: ReadonlySet<string> = new Set();
/** Échelle minimale en vue zoomée : environ 15 px entre deux places. */
const MIN_FOCUS_SCALE = 1.4;
const MAX_SCALE = 8;
const FOCUS_PAD = 18;

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function overviewView(layout: PlanLayout, size: Size): View {
  return { cx: layout.width / 2, cy: layout.height / 2, s: Math.min(size.w / layout.width, size.h / layout.height) * 0.98 };
}

function focusView(zone: PlanZone, size: Size): View {
  const b = zone.bbox;
  const fit = Math.min(size.w / (b.w + FOCUS_PAD * 2), size.h / (b.h + FOCUS_PAD * 2));
  return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, s: clamp(fit, MIN_FOCUS_SCALE, 7) };
}

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
};

/* ------------------------------------------------------------------ */
/* Décor                                                               */
/* ------------------------------------------------------------------ */

const TONES = {
  stage: { fill: "#404d58", text: "#ffffff" },
  backstage: { fill: "#d9dde0", text: "#5b6670" },
  equip: { fill: "#95a0a7", text: "#ffffff" },
  outline: { fill: "none", text: "#5b6670" },
} as const;

function MultilineText({ x, y, text, size, fill, anchor = "middle", rot }: { x: number; y: number; text: string; size: number; fill: string; anchor?: "start" | "middle" | "end"; rot?: number }) {
  const lines = text.split("|");
  return (
    <text x={x} y={y} fontSize={size} textAnchor={anchor} fill={fill} transform={rot ? `rotate(${rot} ${x} ${y})` : undefined} style={{ pointerEvents: "none", fontFamily: "inherit" }}>
      {lines.map((l, i) => (
        <tspan key={i} x={x} dy={i === 0 ? `${0.35 - ((lines.length - 1) / 2) * 1.2}em` : "1.2em"}>
          {l}
        </tspan>
      ))}
    </text>
  );
}

const Decor = memo(function Decor({ items }: { items: PlanDecor[] }) {
  return (
    <g aria-hidden="true">
      {items.map((d, i) => {
        if (d.t === "rect") {
          const tone = TONES[d.tone];
          return (
            <g key={i}>
              <rect x={d.x} y={d.y} width={d.w} height={d.h} rx={d.rx ?? 0} fill={tone.fill} stroke={d.tone === "outline" ? "#aab2b8" : "none"} />
              {d.text ? <MultilineText x={d.x + d.w / 2} y={d.y + d.h / 2} text={d.text} size={d.size ?? 10} fill={tone.text} /> : null}
            </g>
          );
        }
        if (d.t === "path") {
          return <path key={i} d={d.d} fill="none" stroke="#aab2b8" strokeWidth={1.5} strokeDasharray={d.dashed ? "5 4" : undefined} />;
        }
        if (d.t === "text") {
          return <MultilineText key={i} x={d.x} y={d.y} text={d.text} size={d.size ?? 10} fill="#5b6670" anchor={d.anchor} rot={d.rot} />;
        }
        return null;
      })}
    </g>
  );
});

/* ------------------------------------------------------------------ */
/* Places d'une zone                                                   */
/* ------------------------------------------------------------------ */

type ZoneSeatsProps = {
  zone: PlanZone;
  items: ReadonlyMap<string, PlanSeatItem> | undefined;
  selected: ReadonlySet<string>;
  interactive: boolean;
  dim: boolean;
  dots: string | undefined;
  showDots: boolean;
  onSeat: ((seat: PlanSeatItem) => void) | undefined;
};

const seatKey = (s: Pick<PlanSeat, "row" | "number">) => `${s.row}|${s.number}`;

const ZoneSeats = memo(
  function ZoneSeats({ zone, items, selected, interactive, dim, dots, showDots, onSeat }: ZoneSeatsProps) {
    const r = interactive ? SEAT_R : SEAT_R * 0.78;
    let firstFocusable = true;
    const circles = [];
    for (const s of zone.seats) {
      const it = items?.get(seatKey(s));
      if (!it) {
        if (!showDots || !dots) continue;
        circles.push(<circle key={seatKey(s)} cx={s.x} cy={s.y} r={r} fill={dots} fillOpacity={0.55} />);
        continue;
      }
      const isSel = selected.has(it.id);
      const live = it.selectable ?? it.state === "free";
      let fill = it.color;
      let stroke: string | undefined;
      let strokeWidth: number | undefined;
      if (it.state === "taken") fill = "#c9c9c9";
      if (it.state === "blocked") { fill = "#ececec"; stroke = "#a8a8a8"; strokeWidth = 0.7; }
      if (isSel) { fill = "#0f172a"; stroke = "#ffffff"; strokeWidth = 0.9; }
      const focusable = interactive && (live || isSel);
      const tab = focusable ? (firstFocusable ? 0 : -1) : undefined;
      if (focusable) firstFocusable = false;
      circles.push(
        <circle
          key={it.id}
          cx={s.x}
          cy={s.y}
          r={isSel ? r * 1.12 : r}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          data-seat={interactive && (live || isSel) ? it.id : undefined}
          data-key={interactive ? seatKey(s) : undefined}
          className={interactive && (live || isSel) ? "rp-seat" : undefined}
          role={interactive ? "checkbox" : undefined}
          aria-checked={interactive ? isSel : undefined}
          aria-disabled={interactive && !live && !isSel ? true : undefined}
          aria-label={interactive ? it.tip : undefined}
          tabIndex={tab}
        >
          {interactive ? <title>{it.tip}</title> : null}
        </circle>,
      );
    }

    const onClick = interactive && onSeat
      ? (e: React.MouseEvent<SVGGElement>) => {
          const id = (e.target as Element).getAttribute?.("data-seat");
          if (!id) return;
          const key = (e.target as Element).getAttribute("data-key");
          const it = key ? items?.get(key) : undefined;
          if (it) onSeat(it);
        }
      : undefined;

    const onKeyDown = interactive
      ? (e: KeyboardEvent<SVGGElement>) => {
          const el = e.target as SVGElement;
          if (!el.getAttribute || !el.hasAttribute("data-seat")) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            const it = items?.get(el.getAttribute("data-key") ?? "");
            if (it && onSeat) onSeat(it);
            return;
          }
          const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
          if (!dir) return;
          e.preventDefault();
          const cx = Number(el.getAttribute("cx")), cy = Number(el.getAttribute("cy"));
          let best: SVGElement | null = null;
          let bestCost = Infinity;
          e.currentTarget.querySelectorAll<SVGElement>("[data-seat]").forEach((c) => {
            if (c === el) return;
            const dx = Number(c.getAttribute("cx")) - cx, dy = Number(c.getAttribute("cy")) - cy;
            const along = dx * dir[0] + dy * dir[1];
            if (along <= 1) return;
            const cost = along + 2.5 * Math.abs(dx * dir[1] - dy * dir[0]);
            if (cost < bestCost) { bestCost = cost; best = c; }
          });
          if (best) {
            (el as SVGElement).setAttribute("tabindex", "-1");
            (best as SVGElement).setAttribute("tabindex", "0");
            (best as SVGElement).focus();
          }
        }
      : undefined;

    return (
      <g
        style={{ pointerEvents: interactive ? "auto" : "none", opacity: dim ? 0.16 : 1, transition: "opacity .25s" }}
        onClick={onClick}
        onKeyDown={onKeyDown}
        // Pas de cadre de focus après un clic à la souris (le clavier garde le sien)
        onMouseDown={interactive ? (e) => e.preventDefault() : undefined}
        role={interactive ? "group" : undefined}
        aria-label={interactive ? zone.name : undefined}
      >
        {circles}
      </g>
    );
  },
  (a, b) =>
    a.zone === b.zone && a.items === b.items && a.interactive === b.interactive && a.dim === b.dim && a.dots === b.dots &&
    a.showDots === b.showDots && a.onSeat === b.onSeat && sameSet(a.selected, b.selected),
);

/* ------------------------------------------------------------------ */
/* Canvas                                                              */
/* ------------------------------------------------------------------ */

const iconBtn: CSSProperties = {
  width: 34, height: 34, borderRadius: 8, border: "1px solid rgba(0,0,0,.18)", background: "#ffffff", color: INK,
  fontSize: 18, lineHeight: 1, cursor: "pointer", display: "grid", placeItems: "center", padding: 0, fontFamily: "inherit",
};

export function PlanCanvas({ layout, zoneLook, items, selected = EMPTY, focus = null, showDots = true, onZoneClick, onSeatClick, onBack, label, maxHeight = "82vh" }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);
  const anim = useRef(0);
  const lastFocus = useRef<string | null | undefined>(undefined);
  const gesture = useRef({ moved: false, start: null as null | { x: number; y: number; cx: number; cy: number }, pinch: null as null | { d: number; s: number } });
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  const kbdZoom = useRef(false);
  const prevFocusId = useRef<string | null>(null);

  const onSeatRef = useRef(onSeatClick);
  onSeatRef.current = onSeatClick;
  const seatHandler = useCallback((seat: PlanSeatItem) => onSeatRef.current?.(seat), []);

  const zonesById = useMemo(() => new Map(layout.zones.map((z) => [z.id, z])), [layout]);
  const focusZone = focus ? zonesById.get(focus) ?? null : null;

  // Places existantes regroupées par zone, puis par (rang, numéro)
  const itemsByZone = useMemo(() => {
    const m = new Map<string, Map<string, PlanSeatItem>>();
    for (const it of items ?? []) {
      let z = m.get(it.zone);
      if (!z) m.set(it.zone, (z = new Map()));
      z.set(seatKey(it), it);
    }
    return m;
  }, [items]);

  // Places choisies regroupées par zone (même contenu = même ensemble, pour éviter de redessiner la zone)
  const selectedByZone = useMemo(() => {
    const m = new Map<string, Set<string>>();
    if (selected.size === 0) return m;
    for (const it of items ?? []) {
      if (!selected.has(it.id)) continue;
      let z = m.get(it.zone);
      if (!z) m.set(it.zone, (z = new Set()));
      z.add(it.id);
    }
    return m;
  }, [items, selected]);

  // Mesure du cadre
  useIsoLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize((p) => (p && Math.abs(p.w - r.width) < 0.5 && Math.abs(p.h - r.height) < 0.5 ? p : { w: r.width, h: r.height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const goTo = useCallback((to: View, animate: boolean) => {
    cancelAnimationFrame(anim.current);
    const from = viewRef.current;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!animate || !from || reduce) {
      viewRef.current = to;
      setView(to);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 380);
      const e = 1 - Math.pow(1 - k, 3);
      const v = { cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, s: from.s * Math.pow(to.s / from.s, e) };
      viewRef.current = v;
      setView(v);
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  // La caméra suit la zone choisie (animée seulement quand la zone change, pas au redimensionnement)
  useEffect(() => {
    if (!size) return;
    const target = focusZone ? focusView(focusZone, size) : overviewView(layout, size);
    const changed = lastFocus.current !== undefined && lastFocus.current !== (focusZone?.id ?? null);
    lastFocus.current = focusZone?.id ?? null;
    goTo(target, changed);
  }, [size, focusZone, layout, goTo]);

  // Focus clavier : on entre dans la zone (première place) puis, au retour, on revient sur la zone quittée
  useEffect(() => {
    const el = wrapRef.current;
    const id = focusZone?.id ?? null;
    const before = prevFocusId.current;
    prevFocusId.current = id;
    if (!el || id === before) return;
    const t = window.setTimeout(() => {
      if (id) {
        if (!kbdZoom.current) return;
        kbdZoom.current = false;
        el.querySelector<SVGElement>('[data-seat][tabindex="0"]')?.focus({ preventScroll: true });
      } else if (before) {
        el.querySelector<SVGElement>(`[data-zone="${before}"]`)?.focus({ preventScroll: true });
      }
    }, 60);
    return () => window.clearTimeout(t);
  }, [focusZone]);

  const setManual = useCallback((v: View) => {
    cancelAnimationFrame(anim.current);
    const next = { cx: clamp(v.cx, 0, layout.width), cy: clamp(v.cy, 0, layout.height), s: clamp(v.s, 0.2, MAX_SCALE) };
    viewRef.current = next;
    setView(next);
  }, [layout.width, layout.height]);

  const zoomBy = useCallback((factor: number) => {
    const v = viewRef.current;
    if (v) setManual({ ...v, s: v.s * factor });
  }, [setManual]);

  // Ctrl + molette : zoom (écouteur natif, car React enregistre la molette en mode passif)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !focusZone) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [focusZone, zoomBy]);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!focusZone || !viewRef.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    g.moved = false;
    if (pointers.current.size === 1) g.start = { x: e.clientX, y: e.clientY, cx: viewRef.current.cx, cy: viewRef.current.cy };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: viewRef.current.s };
      g.moved = true;
    }
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = pointers.current.get(e.pointerId);
    const v = viewRef.current;
    if (!p || !v) return;
    p.x = e.clientX;
    p.y = e.clientY;
    const g = gesture.current;
    if (pointers.current.size >= 2 && g.pinch) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setManual({ ...v, s: g.pinch.s * (d / g.pinch.d) });
      return;
    }
    if (g.start) {
      const dx = e.clientX - g.start.x, dy = e.clientY - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) > 6) {
        g.moved = true;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignoré */ }
      }
      if (g.moved) setManual({ cx: g.start.cx - dx / v.s, cy: g.start.cy - dy / v.s, s: v.s });
    }
  };
  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size < 2) g.pinch = null;
    if (pointers.current.size === 0) g.start = null;
  };
  // Un glissement ne doit pas être pris pour un clic sur une place ou une zone
  const onClickCapture = (e: React.MouseEvent) => {
    if (gesture.current.moved) {
      e.stopPropagation();
      e.preventDefault();
      gesture.current.moved = false;
    }
  };

  const vb = view && size ? `${view.cx - size.w / (2 * view.s)} ${view.cy - size.h / (2 * view.s)} ${size.w / view.s} ${size.h / view.s}` : `0 0 ${layout.width} ${layout.height}`;
  const labelSize = view ? clamp(11.5 / view.s, 6, 17) : 12;

  const zoneKey = (z: PlanZone, e: KeyboardEvent<SVGPathElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      kbdZoom.current = true;
      onZoneClick?.(z.id);
    }
  };

  return (
    <div
      ref={wrapRef}
      style={{
        position: "relative", width: "100%", aspectRatio: `${layout.width} / ${layout.height}`, minHeight: 380, maxHeight,
        background: PAPER, border: "1px solid rgba(0,0,0,.14)", borderRadius: 12, overflow: "hidden", color: INK,
      }}
    >
      <style>{`
        .rp-zone{cursor:pointer;transition:filter .15s}
        .rp-zone:hover{filter:brightness(.93)}
        .rp-zone:focus-visible,.rp-seat:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
        .rp-seat{cursor:pointer}
        .rp-seat:hover{stroke:#0f172a;stroke-width:1.2}
        .rp-btn:hover{background:#f1ede4!important}
        .rp-btn:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
      `}</style>
      <svg
        viewBox={vb}
        role="group"
        aria-label={label}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: "block", touchAction: focusZone ? "none" : "auto", userSelect: "none", WebkitUserSelect: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        <Decor items={layout.decor} />

        {/* Contours des zones */}
        {layout.zones.map((z) => {
          const look = zoneLook(z);
          const isFocus = focusZone?.id === z.id;
          const clickable = !!look.interactive && !focusZone && !!onZoneClick;
          const dim = !!focusZone && !isFocus;
          return (
            <path
              key={z.id}
              d={z.path}
              fill={look.fill}
              fillOpacity={look.fillOpacity ?? 0.3}
              stroke={look.selected ? INK : look.stroke}
              strokeWidth={look.selected ? 2.4 : 1.2}
              strokeLinejoin="round"
              className={clickable ? "rp-zone" : undefined}
              data-zone={z.id}
              role={clickable ? "button" : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={clickable ? look.tip ?? z.name : undefined}
              aria-pressed={clickable && look.selected !== undefined ? look.selected : undefined}
              onClick={clickable ? () => onZoneClick?.(z.id) : undefined}
              onMouseDown={clickable ? (e) => e.preventDefault() : undefined}
              onKeyDown={clickable ? (e) => zoneKey(z, e) : undefined}
              style={{ pointerEvents: clickable ? "auto" : "none", opacity: dim || look.dim ? 0.3 : 1, transition: "opacity .25s" }}
            >
              {clickable ? <title>{look.tip ?? z.name}</title> : null}
            </path>
          );
        })}

        {/* Places */}
        {layout.zones.map((z) => {
          const look = zoneLook(z);
          const isFocus = focusZone?.id === z.id;
          return (
            <ZoneSeats
              key={z.id}
              zone={z}
              items={itemsByZone.get(z.id)}
              selected={selectedByZone.get(z.id) ?? EMPTY}
              interactive={isFocus}
              dim={(!!focusZone && !isFocus) || !!look.dim}
              dots={look.dots}
              showDots={showDots}
              onSeat={isFocus ? seatHandler : undefined}
            />
          );
        })}

        {/* Noms des zones (en vue d'ensemble seulement) */}
        {!focusZone &&
          layout.zones.map((z) => {
            const look = zoneLook(z);
            if (look.dim) return null;
            const text = look.label ?? z.short;
            return (
              <text
                key={z.id}
                x={z.label.x}
                y={z.label.y}
                textAnchor="middle"
                fontSize={labelSize}
                fontWeight={600}
                fill={INK}
                stroke={PAPER}
                strokeWidth={labelSize * 0.3}
                paintOrder="stroke"
                strokeLinejoin="round"
                style={{ pointerEvents: "none", fontFamily: "inherit" }}
              >
                <tspan x={z.label.x} dy={look.sub ? `${-0.15}em` : "0.35em"}>{text}</tspan>
                {look.sub ? (
                  <tspan x={z.label.x} dy="1.15em" fontSize={labelSize * 0.88} fontWeight={500}>{look.sub}</tspan>
                ) : null}
              </text>
            );
          })}
      </svg>

      {focusZone ? (
        <>
          {onBack ? (
            <button type="button" className="rp-btn" onClick={onBack} style={{ ...iconBtn, width: "auto", padding: "0 12px", position: "absolute", top: 10, left: 10, fontSize: 13, fontWeight: 600, gap: 6, display: "flex", alignItems: "center" }}>
              <span aria-hidden="true">←</span> Vue d’ensemble
            </button>
          ) : null}
          <div style={{ position: "absolute", right: 10, bottom: 10, display: "grid", gap: 6 }}>
            <button type="button" className="rp-btn" style={iconBtn} onClick={() => zoomBy(1.35)} aria-label="Zoomer">+</button>
            <button type="button" className="rp-btn" style={iconBtn} onClick={() => zoomBy(1 / 1.35)} aria-label="Dézoomer">−</button>
          </div>
        </>
      ) : null}
    </div>
  );
}
