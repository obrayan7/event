/**
 * Les 6 plans de salle pré-enregistrés (reprenant les plans fournis par le client), dessinés par calcul :
 * zones (carré or, fosse, tribunes…) + places positionnées. Fonctions pures, plan calculé à la demande puis gardé en mémoire.
 *
 * Repère : x vers la droite, y vers le bas ; angles en degrés (0 = droite, 90 = bas, 180 = gauche, 270 = haut).
 * La scène est en haut. Le rang A est toujours le plus proche de la scène / du sol.
 */
import {
  PITCH, arcSeats, arcShape, bandSeats, customShape, makeZone, rectSeats, rectShape,
  type Arc, type Box, type PlanDecor, type PlanLayout, type PlanSeat, type PlanZone, type ZoneKind,
} from "./geometry";

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const fit = (len: number, pitch: number) => Math.max(1, Math.floor(len / pitch));

/** Bloc rectangulaire dont le nombre de rangs et de places est calculé d'après la taille et l'écart entre places. */
function block(b: Box, o: { pitch?: number; orient?: "h" | "v"; rowFrom?: "start" | "end" } = {}): PlanSeat[] {
  const pitch = o.pitch ?? PITCH;
  const orient = o.orient ?? "h";
  const rows = fit(orient === "h" ? b.h : b.w, pitch);
  const perRow = fit(orient === "h" ? b.w : b.h, pitch);
  return rectSeats({ box: b, rows, perRow, orient, rowFrom: o.rowFrom });
}

type Z = { id: string; code: string; name: string; short?: string; kind: ZoneKind };

const rectZone = (z: Z, b: Box, o?: Parameters<typeof block>[1]): PlanZone => makeZone({ ...z, shape: rectShape(b), seats: block(b, o) });

const arcZone = (z: Z, a: Arc, pitch = PITCH, pad = 6): PlanZone =>
  makeZone({ ...z, shape: arcShape(a, pad), seats: arcSeats({ ...a, pitch }) });

/* ------------------------------------------------------------------ */
/* 1. Le Zénith                                                        */
/* ------------------------------------------------------------------ */
function zenith(): PlanLayout {
  const cx = 500, cy = 272;
  const foh = box(470, 330, 60, 32);
  const span = (y: number): [number, number] => {
    if (y <= cy) return [338, 662];
    const hw = Math.sqrt(Math.max(0, 170 * 170 - (y - cy) ** 2)) - 8;
    return [cx - hw, cx + hw];
  };
  const ring = (rx: number, rows: number, a0: number, a1: number): Arc => ({ cx, cy, rx, ry: rx, stepX: PITCH, stepY: PITCH, rows, a0, a1 });
  const sectors = [[-32, 47], [49, 131], [133, 212]] as const;
  const names = ["gauche", "centre", "droite"] as const;
  // Les angles vont de droite (-32°) à gauche (212°) en passant par le bas : le premier secteur est donc à droite du plan
  const sideName = (i: number) => names[2 - i];
  const zones: PlanZone[] = [
    rectZone({ id: "carre-or", code: "CO", name: "Carré or", kind: "carre-or" }, box(380, 150, 240, 52)),
    makeZone({
      id: "fosse", code: "FO", name: "Fosse (debout)", kind: "fosse",
      shape: customShape(`M330 208H670V${cy}A170 170 0 0 1 330 ${cy}Z`, box(330, 208, 340, 234), { x: 500, y: 300 }),
      seats: bandSeats({ y0: 216, y1: 432, rows: 19, span, avoid: foh }),
    }),
    ...sectors.map(([a0, a1], i) => arcZone({ id: `basse-${sideName(i)}`, code: `TB${i + 1}`, name: `Tribune basse ${sideName(i)}`, short: `Basse ${sideName(i)}`, kind: "cat1" }, ring(196, 6, a0, a1))),
    ...sectors.map(([a0, a1], i) => arcZone({ id: `haute-${sideName(i)}`, code: `TH${i + 1}`, name: `Tribune haute ${sideName(i)}`, short: `Haute ${sideName(i)}`, kind: "cat3" }, ring(275, 6, a0, a1))),
  ];
  const decor: PlanDecor[] = [
    { t: "rect", x: 290, y: 16, w: 420, h: 130, tone: "backstage", rx: 6 },
    { t: "rect", x: 340, y: 36, w: 320, h: 78, tone: "stage", rx: 4, text: "SCÈNE", size: 20 },
    { t: "text", x: 500, y: 134, text: "BACKSTAGE", size: 10 },
    { t: "rect", x: foh.x, y: foh.y, w: foh.w, h: foh.h, tone: "equip", rx: 3, text: "RÉGIE FOH", size: 9 },
    { t: "text", x: 150, y: 624, text: "↗ Accès public", size: 12, anchor: "start" },
    { t: "text", x: 850, y: 624, text: "Issues de secours ↖", size: 12, anchor: "end" },
  ];
  return { key: "zenith", width: 1000, height: 640, decor, zones };
}

/* ------------------------------------------------------------------ */
/* 2. Co'Met - Arena d'Orléans                                         */
/* ------------------------------------------------------------------ */
function comet(): PlanLayout {
  const foh = box(465, 394, 70, 26);
  const zones: PlanZone[] = [
    rectZone({ id: "carre-or", code: "CO", name: "Carré or", kind: "carre-or" }, box(380, 156, 240, 55)),
    rectZone({ id: "fosse", code: "FO", name: "Fosse (debout)", kind: "fosse" }, box(330, 218, 340, 172)),
    rectZone({ id: "tribune-gauche", code: "TG", name: "Tribune modulable gauche", short: "Tribune G", kind: "cat1" }, box(231, 110, 99, 280), { orient: "v", rowFrom: "end" }),
    rectZone({ id: "tribune-droite", code: "TD", name: "Tribune modulable droite", short: "Tribune D", kind: "cat1" }, box(670, 110, 99, 280), { orient: "v", rowFrom: "start" }),
    rectZone({ id: "tribune-bas", code: "TB", name: "Tribune modulable face scène", short: "Tribune face", kind: "cat1" }, box(330, 430, 340, 66)),
    rectZone({ id: "haute-gauche", code: "HG", name: "Tribune haute gauche", short: "Haute gauche", kind: "cat3" }, box(118, 110, 99, 380), { orient: "v", rowFrom: "end" }),
    rectZone({ id: "haute-droite", code: "HD", name: "Tribune haute droite", short: "Haute droite", kind: "cat3" }, box(783, 110, 99, 380), { orient: "v", rowFrom: "start" }),
    rectZone({ id: "haute-bas", code: "HB", name: "Tribune haute face scène", short: "Haute face scène", kind: "cat3" }, box(231, 506, 538, 66)),
  ];
  const decor: PlanDecor[] = [
    { t: "path", d: "M130 60H870L915 110V520L860 590H140L85 520V110Z", tone: "outline" },
    { t: "rect", x: 400, y: 76, w: 200, h: 52, tone: "stage", rx: 4, text: "SCÈNE", size: 18 },
    { t: "rect", x: foh.x, y: foh.y, w: foh.w, h: foh.h, tone: "equip", rx: 3, text: "RÉGIE FOH", size: 9 },
    { t: "text", x: 280, y: 458, text: "↗ Accès coulisses", size: 11, anchor: "middle" },
    { t: "text", x: 500, y: 622, text: "Entrées public ↑", size: 12 },
  ];
  return { key: "comet", width: 1000, height: 640, decor, zones };
}

/* ------------------------------------------------------------------ */
/* 3. Le Théâtre à l'Italienne                                         */
/* ------------------------------------------------------------------ */
function italienne(): PlanLayout {
  const cx = 500, cy = 104;
  const ring = (rx: number, rows: number, a0: number, a1: number): Arc => ({ cx, cy, rx, ry: rx, stepX: PITCH, stepY: PITCH, rows, a0, a1 });
  const zones: PlanZone[] = [
    rectZone({ id: "fosse-orchestre", code: "FOR", name: "Fosse d'orchestre", short: "Fosse d'orchestre", kind: "fosse" }, box(412, 112, 176, 26)),
    arcZone({ id: "parterre-droite", code: "PA3", name: "Parterre droite", short: "Parterre D", kind: "cat1" }, ring(110, 11, 32, 66)),
    arcZone({ id: "parterre-centre", code: "PA2", name: "Parterre centre", short: "Parterre", kind: "cat1" }, ring(110, 11, 68, 112)),
    arcZone({ id: "parterre-gauche", code: "PA1", name: "Parterre gauche", short: "Parterre G", kind: "cat1" }, ring(110, 11, 114, 148)),
    arcZone({ id: "corbeille", code: "CB", name: "Corbeille", kind: "cat2" }, ring(232, 2, 30, 150)),
    arcZone({ id: "balcon", code: "B1", name: "Premier balcon", short: "Premier balcon", kind: "cat2" }, ring(262, 6, 38, 142)),
    arcZone({ id: "balcon-droite", code: "BLD", name: "Balcon latéral droite", short: "Balcon D", kind: "cat3" }, ring(262, 6, 6, 36)),
    arcZone({ id: "balcon-gauche", code: "BLG", name: "Balcon latéral gauche", short: "Balcon G", kind: "cat3" }, ring(262, 6, 144, 174)),
    rectZone({ id: "loge-gauche", code: "LG", name: "Loges d'avant-scène gauche", short: "Loges", kind: "vip" }, box(266, 112, 44, 76), { orient: "v", rowFrom: "end" }),
    rectZone({ id: "loge-droite", code: "LD", name: "Loges d'avant-scène droite", short: "Loges", kind: "vip" }, box(690, 112, 44, 76), { orient: "v", rowFrom: "start" }),
  ];
  const decor: PlanDecor[] = [
    { t: "path", d: "M170 20V104A330 330 0 0 0 830 104V20", tone: "outline" },
    { t: "rect", x: 300, y: 18, w: 400, h: 88, tone: "stage", rx: 4, text: "CAGE DE SCÈNE", size: 15 },
    { t: "rect", x: 300, y: 18, w: 56, h: 88, tone: "backstage", rx: 4, text: "Cour", size: 11 },
    { t: "rect", x: 644, y: 18, w: 56, h: 88, tone: "backstage", rx: 4, text: "Jardin", size: 11 },
    { t: "text", x: 500, y: 470, text: "↑ Entrée & vestiaire", size: 12 },
  ];
  return { key: "italienne", width: 1000, height: 500, decor, zones };
}

/* ------------------------------------------------------------------ */
/* 4. Festival en plein air                                            */
/* ------------------------------------------------------------------ */
function festival(): PlanLayout {
  const p = 12;
  const zones: PlanZone[] = [
    rectZone({ id: "carre-or", code: "CO", name: "Pelouse or", short: "Pelouse or", kind: "carre-or" }, box(330, 118, 340, 66), { pitch: p }),
    rectZone({ id: "pelouse-gauche", code: "PG", name: "Pelouse générale gauche", short: "Pelouse gauche", kind: "fosse" }, box(150, 196, 240, 380), { pitch: p }),
    rectZone({ id: "pelouse-centre", code: "PC", name: "Pelouse générale centre", short: "Pelouse centre", kind: "fosse" }, box(394, 196, 212, 244), { pitch: p }),
    rectZone({ id: "pelouse-droite", code: "PD", name: "Pelouse générale droite", short: "Pelouse droite", kind: "fosse" }, box(610, 196, 240, 380), { pitch: p }),
    rectZone({ id: "pelouse-arriere", code: "PA", name: "Pelouse générale arrière", short: "Pelouse arrière", kind: "fosse" }, box(394, 498, 212, 78), { pitch: p }),
  ];
  const decor: PlanDecor[] = [
    { t: "rect", x: 330, y: 24, w: 340, h: 70, tone: "stage", rx: 4, text: "SCÈNE MONUMENTALE", size: 15 },
    { t: "rect", x: 290, y: 30, w: 30, h: 64, tone: "equip", rx: 3, text: "LED", size: 9 },
    { t: "rect", x: 680, y: 30, w: 30, h: 64, tone: "equip", rx: 3, text: "LED", size: 9 },
    { t: "rect", x: 724, y: 24, w: 126, h: 70, tone: "backstage", rx: 4, text: "BACKSTAGE|LOGISTIQUE", size: 10 },
    { t: "path", d: "M326 190H674", tone: "outline", dashed: true },
    { t: "text", x: 500, y: 112, text: "Crash-barrières", size: 9 },
    { t: "rect", x: 470, y: 448, w: 60, h: 40, tone: "equip", rx: 3, text: "RÉGIE|FOH", size: 9 },
    { t: "rect", x: 60, y: 330, w: 56, h: 100, tone: "equip", rx: 3, text: "BARS|RESTAU.", size: 9 },
    { t: "rect", x: 884, y: 340, w: 56, h: 56, tone: "equip", rx: 3, text: "+|SECOURS", size: 9 },
    { t: "text", x: 500, y: 616, text: "↑ Entrées / billetterie ↑", size: 12 },
  ];
  return { key: "festival", width: 1000, height: 640, decor, zones };
}

/* ------------------------------------------------------------------ */
/* 5. Paris La Défense Arena - Nanterre (salle en U)                   */
/* ------------------------------------------------------------------ */
function defenseArena(): PlanLayout {
  const L = 334, R = 666, FB = 364; // bords gauche / droit et bas du sol
  const corner = (cxx: number, rx: number, rows: number, a0: number, a1: number): Arc => ({ cx: cxx, cy: FB, rx, ry: rx, stepX: PITCH, stepY: PITCH, rows, a0, a1 });
  const foh = box(468, 340, 64, 22);
  const zones: PlanZone[] = [
    rectZone({ id: "carre-or", code: "CO", name: "Carré or", kind: "carre-or" }, box(350, 104, 300, 55)),
    rectZone({ id: "fosse", code: "FO", name: "Fosse générale (debout)", short: "Fosse générale", kind: "fosse" }, box(340, 166, 320, 170)),
    // Tribunes basses en U : côté gauche, angle, face, angle, côté droit
    rectZone({ id: "basse-gauche", code: "BG", name: "Tribune basse gauche", short: "Basse G", kind: "cat1" }, box(L - 88, 104, 88, FB - 104), { orient: "v", rowFrom: "end" }),
    arcZone({ id: "basse-angle-gauche", code: "BAG", name: "Tribune basse angle gauche", short: "Angle", kind: "cat1" }, corner(L, 5.5, 8, 90, 180), PITCH, 5),
    rectZone({ id: "basse-face", code: "BF", name: "Tribune basse face scène", short: "Basse face", kind: "cat1" }, box(L, FB, R - L, 66)),
    arcZone({ id: "basse-angle-droit", code: "BAD", name: "Tribune basse angle droit", short: "Angle", kind: "cat1" }, corner(R, 5.5, 8, 0, 90), PITCH, 5),
    rectZone({ id: "basse-droite", code: "BD", name: "Tribune basse droite", short: "Basse D", kind: "cat1" }, box(R, 104, 88, FB - 104), { orient: "v", rowFrom: "start" }),
    rectZone({ id: "loges-vip", code: "VIP", name: "Loges VIP", kind: "vip" }, box(L, FB + 66, R - L, 22)),
    // Tribunes hautes
    rectZone({ id: "haute-gauche", code: "HG", name: "Tribune haute gauche", short: "Haute G", kind: "cat3" }, box(L - 164, 104, 66, FB - 104), { orient: "v", rowFrom: "end" }),
    arcZone({ id: "haute-angle-gauche", code: "HAG", name: "Tribune haute angle gauche", short: "Angle", kind: "cat3" }, corner(L, 103.5, 6, 90, 180), PITCH, 5.5),
    rectZone({ id: "haute-face", code: "HF", name: "Tribune haute face scène", short: "Haute face", kind: "cat3" }, box(L, FB + 98, R - L, 66)),
    arcZone({ id: "haute-angle-droit", code: "HAD", name: "Tribune haute angle droit", short: "Angle", kind: "cat3" }, corner(R, 103.5, 6, 0, 90), PITCH, 5.5),
    rectZone({ id: "haute-droite", code: "HD", name: "Tribune haute droite", short: "Haute D", kind: "cat3" }, box(R + 98, 104, 66, FB - 104), { orient: "v", rowFrom: "start" }),
  ];
  const decor: PlanDecor[] = [
    { t: "rect", x: 290, y: 12, w: 420, h: 84, tone: "backstage", rx: 6 },
    { t: "rect", x: 330, y: 22, w: 340, h: 64, tone: "stage", rx: 4, text: "SCÈNE GÉANTE|& MUR D'ÉCRANS", size: 15 },
    { t: "rect", x: foh.x, y: foh.y, w: foh.w, h: foh.h, tone: "equip", rx: 3, text: "RÉGIE FOH", size: 9 },
    { t: "text", x: 810, y: 520, text: "Accès logistique ↖", size: 11, anchor: "middle" },
    { t: "text", x: 500, y: 584, text: "↑ Entrées public", size: 12 },
  ];
  return { key: "defense-arena", width: 1000, height: 600, decor, zones };
}

/* ------------------------------------------------------------------ */
/* 6. Le Stade de France - Saint-Denis (stade ovale)                   */
/* ------------------------------------------------------------------ */
function stadeDeFrance(): PlanLayout {
  const cx = 500, cy = 360, p = 12;
  const rings = [
    { id: "basse", code: "B", label: "basse", kind: "cat1" as const, rx: 206, ry: 202, rows: 4 },
    { id: "mediane", code: "M", label: "médiane", kind: "cat2" as const, rx: 269, ry: 249.8, rows: 4 },
    { id: "haute", code: "H", label: "haute", kind: "cat3" as const, rx: 323, ry: 297.4, rows: 5 },
  ];
  const sectors = [
    { id: "nord", name: "nord", a0: 228, a1: 312 },
    { id: "est", name: "est", a0: -42, a1: 42 },
    { id: "sud", name: "sud", a0: 48, a1: 132 },
    { id: "ouest", name: "ouest", a0: 138, a1: 222 },
  ];
  const foh = box(470, 472, 60, 24);
  const zones: PlanZone[] = [
    rectZone({ id: "carre-or", code: "CO", name: "Pelouse or (carré or)", short: "Pelouse or", kind: "carre-or" }, box(372, 232, 256, 56), { pitch: p }),
    rectZone({ id: "pelouse", code: "PG", name: "Pelouse générale (fosse)", short: "Pelouse générale", kind: "fosse" }, box(362, 294, 276, 172), { pitch: p }),
    rectZone({ id: "loges-vip", code: "VIP", name: "Loges VIP", kind: "vip" }, box(410, 502, 180, 22), { pitch: p }),
    ...rings.flatMap((r, ri) =>
      sectors.map((s) => {
        const z = arcZone(
          { id: `${r.id}-${s.id}`, code: `${r.code}${s.id[0].toUpperCase()}`, name: `Tribune ${r.label} ${s.name}`, short: `${r.label[0].toUpperCase()}${r.label.slice(1)} ${s.name}`, kind: r.kind },
          { cx, cy, rx: r.rx, ry: r.ry, stepX: 13.5, stepY: 10.2, rows: r.rows, a0: s.a0, a1: s.a1 },
          p,
          6,
        );
        // Côtés est et ouest : les trois anneaux sont côte à côte, on décale leurs noms en hauteur pour qu'ils ne se chevauchent pas
        if (s.id === "est" || s.id === "ouest") z.label = { x: z.label.x, y: z.label.y + (ri - 1) * 44 };
        return z;
      }),
    ),
  ];
  const decor: PlanDecor[] = [
    { t: "path", d: `M${cx - 400} ${cy}A400 358 0 1 0 ${cx + 400} ${cy}A400 358 0 1 0 ${cx - 400} ${cy}Z`, tone: "outline" },
    { t: "rect", x: 425, y: 178, w: 150, h: 54, tone: "backstage", rx: 4 },
    { t: "rect", x: 432, y: 184, w: 136, h: 42, tone: "stage", rx: 3, text: "SCÈNE GÉANTE|D'EXTRÉMITÉ", size: 10 },
    { t: "rect", x: foh.x, y: foh.y, w: foh.w, h: foh.h, tone: "equip", rx: 3, text: "RÉGIE FOH", size: 9 },
    { t: "text", x: 840, y: 650, text: "Accès tunnel scène ↖", size: 11, anchor: "middle" },
    { t: "text", x: 500, y: 746, text: "↑ Entrées public", size: 12 },
  ];
  return { key: "stade-de-france", width: 1000, height: 760, decor, zones };
}

const BUILDERS: Record<string, () => PlanLayout> = {
  zenith, comet, italienne, festival, "defense-arena": defenseArena, "stade-de-france": stadeDeFrance,
};
const cache = new Map<string, PlanLayout>();

/** Plan complet (zones, places, décor) d'un lieu pré-enregistré ; null si la clé est vide ou inconnue. */
export function getPlanLayout(key?: string | null): PlanLayout | null {
  if (!key || !BUILDERS[key]) return null;
  let layout = cache.get(key);
  if (!layout) {
    layout = BUILDERS[key]();
    cache.set(key, layout);
  }
  return layout;
}

export const PLAN_LAYOUT_KEYS: readonly string[] = Object.keys(BUILDERS);
