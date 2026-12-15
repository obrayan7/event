/**
 * Moteur de dessin des plans de salle : fonctions pures (aucun accès à la base, aucune dépendance), utilisables côté
 * serveur comme côté navigateur. Un plan est un ensemble de ZONES (carré or, fosse, tribunes…) ; chaque zone contient
 * des PLACES positionnées par calcul (rangées droites ou en arc), jamais enregistrées en base : la base ne garde que
 * (zone, rang, numéro) et la position est retrouvée à partir de la géométrie du plan.
 */
import { rowLabel } from "../seats";

export type Box = { x: number; y: number; w: number; h: number };

/** Type de zone : sert de suggestion de couleur et de légende (la catégorie réelle et son prix sont choisis par l'admin). */
export type ZoneKind = "carre-or" | "fosse" | "cat1" | "cat2" | "cat3" | "vip";

export const ZONE_KINDS: Record<ZoneKind, { label: string; hint?: string; color: string }> = {
  "carre-or": { label: "Carré or / pelouse or", color: "#e3be6c" },
  fosse: { label: "Fosse / parterre", hint: "debout", color: "#f3d49f" },
  cat1: { label: "Catégorie 1", hint: "tribunes basses / orchestre", color: "#c44c51" },
  cat2: { label: "Catégorie 2", hint: "tribunes intermédiaires", color: "#ed7d67" },
  cat3: { label: "Catégorie 3", hint: "tribunes hautes / balcons", color: "#569bc4" },
  vip: { label: "Loges & espaces VIP", color: "#406ba1" },
};

export type PlanSeat = { row: string; number: number; x: number; y: number };

export type PlanZone = {
  /** Identifiant stable, enregistré avec chaque place (Seat.zone). */
  id: string;
  /** Code court, inséré dans le libellé de chaque place (ex. « TB2 A12 »). Unique dans un plan. */
  code: string;
  name: string;
  /** Texte court affiché sur le plan (par défaut : le nom). */
  short: string;
  kind: ZoneKind;
  /** Contour de la zone (attribut `d` d'un chemin SVG). */
  path: string;
  label: { x: number; y: number };
  bbox: Box;
  seats: PlanSeat[];
};

export type DecorTone = "stage" | "backstage" | "equip" | "outline";

export type PlanDecor =
  | { t: "rect"; x: number; y: number; w: number; h: number; tone: DecorTone; rx?: number; text?: string; size?: number }
  | { t: "path"; d: string; tone: DecorTone; dashed?: boolean }
  | { t: "text"; x: number; y: number; text: string; size?: number; anchor?: "start" | "middle" | "end"; rot?: number }
  | { t: "arrow"; x: number; y: number; rot: number };

export type PlanLayout = { key: string; width: number; height: number; decor: PlanDecor[]; zones: PlanZone[] };

/** Rayon d'une place sur le plan (unités du plan, comme le reste de la géométrie). */
export const SEAT_R = 3.6;

/** Distance entre deux places voisines. */
export const PITCH = 11;

const D2R = Math.PI / 180;
const r1 = (n: number) => Math.round(n * 10) / 10;
const fit = (length: number, pitch: number) => Math.max(1, Math.floor(length / pitch));

/** Place la plus proche de la scène = rang A. `from: "end"` inverse l'ordre (A à l'autre extrémité). */
type From = "start" | "end";
const rowOf = (i: number, rows: number, from: From = "start") => rowLabel(from === "end" ? rows - 1 - i : i);

/* ------------------------------------------------------------------ */
/* Places                                                              */
/* ------------------------------------------------------------------ */

/**
 * Bloc rectangulaire. `orient: "h"` = rangs horizontaux (numéros de gauche à droite) ; `"v"` = rangs verticaux
 * (numéros de haut en bas), pour les tribunes latérales.
 */
export function rectSeats(o: { box: Box; rows: number; perRow: number; orient?: "h" | "v"; rowFrom?: From }): PlanSeat[] {
  const { x, y, w, h } = o.box;
  const seats: PlanSeat[] = [];
  for (let i = 0; i < o.rows; i++) {
    for (let j = 0; j < o.perRow; j++) {
      const row = rowOf(i, o.rows, o.rowFrom);
      if ((o.orient ?? "h") === "h") seats.push({ row, number: j + 1, x: r1(x + ((j + 0.5) * w) / o.perRow), y: r1(y + ((i + 0.5) * h) / o.rows) });
      else seats.push({ row, number: j + 1, x: r1(x + ((i + 0.5) * w) / o.rows), y: r1(y + ((j + 0.5) * h) / o.perRow) });
    }
  }
  return seats;
}

/** Bande de rangs horizontaux dont la largeur dépend de la hauteur (fosse en demi-disque), avec un rectangle à éviter. */
export function bandSeats(o: { y0: number; y1: number; rows: number; span: (y: number) => [number, number]; pitch?: number; avoid?: Box }): PlanSeat[] {
  const pitch = o.pitch ?? PITCH;
  const seats: PlanSeat[] = [];
  for (let i = 0; i < o.rows; i++) {
    const y = o.y0 + ((i + 0.5) * (o.y1 - o.y0)) / o.rows;
    const [x0, x1] = o.span(y);
    const n = fit(x1 - x0, pitch);
    let number = 0;
    for (let j = 0; j < n; j++) {
      const x = x0 + ((j + 0.5) * (x1 - x0)) / n;
      if (o.avoid && x > o.avoid.x && x < o.avoid.x + o.avoid.w && y > o.avoid.y && y < o.avoid.y + o.avoid.h) continue;
      seats.push({ row: rowLabel(i), number: ++number, x: r1(x), y: r1(y) });
    }
  }
  return seats;
}

export type Arc = {
  cx: number; cy: number;
  /** Rayons du premier rang (centre des places) et écart entre deux rangs. Une ellipse si rx ≠ ry. */
  rx: number; ry: number; stepX: number; stepY: number;
  rows: number;
  /** Angles en degrés : 0 = droite, 90 = bas, 180 = gauche, 270 (ou -90) = haut. On tourne dans le sens des aiguilles d'une montre. */
  a0: number; a1: number;
};

const arcPoint = (cx: number, cy: number, rx: number, ry: number, a: number) => ({ x: cx + rx * Math.cos(a * D2R), y: cy + ry * Math.sin(a * D2R) });

function arcLength(rx: number, ry: number, a0: number, a1: number): number {
  const steps = 48;
  let len = 0;
  let prev = arcPoint(0, 0, rx, ry, a0);
  for (let i = 1; i <= steps; i++) {
    const p = arcPoint(0, 0, rx, ry, a0 + ((a1 - a0) * i) / steps);
    len += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  return len;
}

/** Rangs en arc de cercle ou d'ellipse. Le rang A est le plus proche du centre, sauf `rowFrom: "end"`. */
export function arcSeats(o: Arc & { pitch?: number; rowFrom?: From }): PlanSeat[] {
  const pitch = o.pitch ?? PITCH;
  const seats: PlanSeat[] = [];
  for (let k = 0; k < o.rows; k++) {
    const rx = o.rx + k * o.stepX;
    const ry = o.ry + k * o.stepY;
    const n = fit(arcLength(rx, ry, o.a0, o.a1), pitch);
    for (let j = 0; j < n; j++) {
      const p = arcPoint(o.cx, o.cy, rx, ry, o.a0 + ((j + 0.5) * (o.a1 - o.a0)) / n);
      seats.push({ row: rowOf(k, o.rows, o.rowFrom), number: j + 1, x: r1(p.x), y: r1(p.y) });
    }
  }
  return seats;
}

/* ------------------------------------------------------------------ */
/* Contours                                                            */
/* ------------------------------------------------------------------ */

type Shape = { path: string; bbox: Box; label: { x: number; y: number } };

const f = (n: number) => String(r1(n));

export function rectShape(box: Box, radius = 6): Shape {
  const { x, y, w, h } = box;
  const r = Math.min(radius, w / 2, h / 2);
  const path = `M${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;
  return { path, bbox: box, label: { x: x + w / 2, y: y + h / 2 } };
}

/** Contour d'un secteur d'anneau (marge `pad` autour des rangs). */
export function arcShape(a: Arc, pad = 6): Shape {
  const rxi = a.rx - pad;
  const ryi = a.ry - pad * (a.stepY / a.stepX || 1);
  const rxo = a.rx + (a.rows - 1) * a.stepX + pad;
  const ryo = a.ry + (a.rows - 1) * a.stepY + pad * (a.stepY / a.stepX || 1);
  const p = (rx: number, ry: number, ang: number) => arcPoint(a.cx, a.cy, rx, ry, ang);
  const large = Math.abs(a.a1 - a.a0) > 180 ? 1 : 0;
  const i0 = p(rxi, ryi, a.a0), i1 = p(rxi, ryi, a.a1), o0 = p(rxo, ryo, a.a0), o1 = p(rxo, ryo, a.a1);
  const path = `M${f(i0.x)} ${f(i0.y)}A${f(rxi)} ${f(ryi)} 0 ${large} 1 ${f(i1.x)} ${f(i1.y)}L${f(o1.x)} ${f(o1.y)}A${f(rxo)} ${f(ryo)} 0 ${large} 0 ${f(o0.x)} ${f(o0.y)}Z`;
  const xs: number[] = [], ys: number[] = [];
  const n = Math.max(2, Math.ceil(Math.abs(a.a1 - a.a0) / 6));
  for (let i = 0; i <= n; i++) {
    const ang = a.a0 + ((a.a1 - a.a0) * i) / n;
    for (const q of [p(rxi, ryi, ang), p(rxo, ryo, ang)]) { xs.push(q.x); ys.push(q.y); }
  }
  const x = Math.min(...xs), y = Math.min(...ys);
  const mid = (a.a0 + a.a1) / 2;
  const lab = p(a.rx + ((a.rows - 1) / 2) * a.stepX, a.ry + ((a.rows - 1) / 2) * a.stepY, mid);
  return { path, bbox: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, label: lab };
}

/** Contour libre : l'appelant donne le chemin et son cadre. */
export function customShape(path: string, bbox: Box, label?: { x: number; y: number }): Shape {
  return { path, bbox, label: label ?? { x: bbox.x + bbox.w / 2, y: bbox.y + bbox.h / 2 } };
}

/* ------------------------------------------------------------------ */
/* Assemblage                                                          */
/* ------------------------------------------------------------------ */

export function makeZone(z: { id: string; code: string; name: string; short?: string; kind: ZoneKind; shape: Shape; seats: PlanSeat[] }): PlanZone {
  return { id: z.id, code: z.code, name: z.name, short: z.short ?? z.name, kind: z.kind, path: z.shape.path, label: z.shape.label, bbox: z.shape.bbox, seats: z.seats };
}

/** Libellé d'une place, unique dans l'événement : « TB2 A12 ». */
export const planSeatLabel = (zone: Pick<PlanZone, "code">, seat: Pick<PlanSeat, "row" | "number">) => `${zone.code} ${seat.row}${seat.number}`;

export const planSeatCount = (layout: PlanLayout) => layout.zones.reduce((n, z) => n + z.seats.length, 0);
