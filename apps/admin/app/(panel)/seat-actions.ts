"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma, buildSeatGrid, getPlanLayout, planSeatLabel, prisma } from "@rideau/db";
import { requireAdmin } from "@/lib/auth";

const MAX_SEATS_PER_EVENT = 3000;

const back = (eventId: string, error: string): never => redirect(`/evenements/${eventId}?error=${encodeURIComponent(error)}#plan`);
const done = (eventId: string): never => {
  revalidatePath(`/evenements/${eventId}`);
  redirect(`/evenements/${eventId}?saved=1#plan`);
};

/** Place vendue, ou réservée par un panier encore valable : on n'y touche plus. */
const activeOrderSeat = (): Prisma.OrderSeatWhereInput => ({
  order: { OR: [{ status: "PAID" }, { status: "PENDING", expiresAt: { gt: new Date() } }] },
});

/** En places numérotées, la quantité d'une catégorie = nombre de places non bloquées qu'elle contient. */
async function syncQuantities(eventId: string) {
  const types = await prisma.ticketType.findMany({ where: { eventId }, select: { id: true } });
  for (const t of types) {
    const quantity = await prisma.seat.count({ where: { ticketTypeId: t.id, blocked: false } });
    await prisma.ticketType.update({ where: { id: t.id }, data: { quantity } });
  }
}

const generateSchema = z.object({
  ticketTypeId: z.string().min(1),
  rowStart: z.string().trim().toUpperCase().regex(/^[A-Z]{1,2}$/),
  rows: z.coerce.number().int().min(1).max(26),
  perRow: z.coerce.number().int().min(1).max(60),
  gapAfter: z.coerce.number().int().min(0).max(60).optional(),
});

/** Ajoute des rangées de places (ex. rangs A à F, 12 places par rang) à une catégorie. */
export async function generateSeats(eventId: string, formData: FormData) {
  await requireAdmin();
  const parsed = generateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back(eventId, "Rangées invalides : choisissez une catégorie, la lettre du premier rang (A), le nombre de rangs (1 à 26) et de places par rang (1 à 60).");
  const d = parsed.data!;

  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { seatingMode: true, venue: { select: { planKey: true } } } });
  if (event?.seatingMode !== "ASSIGNED") back(eventId, "Passez d'abord l'événement en « Places numérotées » (section Informations), puis enregistrez.");
  if (getPlanLayout(event!.venue.planKey)) back(eventId, "Ce lieu a un plan interactif : mettez ses zones en vente directement sur le plan (catégorie + prix).");
  if ((await prisma.seat.count({ where: { eventId, zone: { not: null } } })) > 0) back(eventId, "Cet événement utilise déjà le plan interactif du lieu : ajoutez des places depuis le plan.");
  const category = await prisma.ticketType.findFirst({ where: { id: d.ticketTypeId, eventId }, select: { id: true } });
  if (!category) back(eventId, "Catégorie introuvable.");

  const grid = buildSeatGrid({ rowStart: d.rowStart, rows: d.rows, perRow: d.perRow, gapAfter: d.gapAfter || null });
  if ((await prisma.seat.count({ where: { eventId } })) + grid.length > MAX_SEATS_PER_EVENT) back(eventId, `Un événement ne peut pas dépasser ${MAX_SEATS_PER_EVENT} places.`);
  const clash = await prisma.seat.findMany({ where: { eventId, label: { in: grid.map((s) => s.label) } }, select: { row: true }, distinct: ["row"] });
  if (clash.length > 0) back(eventId, `Ces rangs existent déjà : ${clash.map((c) => c.row).join(", ")}. Choisissez une autre lettre de départ.`);

  await prisma.seat.createMany({ data: grid.map((s) => ({ ...s, eventId, ticketTypeId: d.ticketTypeId })) });
  await syncQuantities(eventId);
  done(eventId);
}

/** Actions groupées sur les places cochées : changer de catégorie (donc de prix), bloquer / débloquer, supprimer. */
export async function bulkSeats(eventId: string, formData: FormData) {
  await requireAdmin();
  const intent = String(formData.get("intent") ?? "");
  const ids = [...new Set(formData.getAll("seat").map(String))];
  if (ids.length === 0) back(eventId, "Cochez d'abord une ou plusieurs places sur le plan.");

  const seats = await prisma.seat.findMany({ where: { id: { in: ids }, eventId }, select: { id: true } });
  if (seats.length !== ids.length) back(eventId, "Certaines places n'appartiennent pas à cet événement.");

  // Une place vendue ou en cours de réservation ne peut plus être modifiée
  const active = await prisma.orderSeat.findMany({
    where: { seatId: { in: ids }, order: { OR: [{ status: "PAID" }, { status: "PENDING", expiresAt: { gt: new Date() } }] } },
    select: { seatId: true },
    distinct: ["seatId"],
  });
  if (active.length > 0) back(eventId, `${active.length} place${active.length > 1 ? "s sont vendues ou réservées" : " est vendue ou réservée"} et ne peut pas être modifiée : décochez-la.`);

  if (intent === "category") {
    const ticketTypeId = String(formData.get("ticketTypeId") ?? "");
    if (!(await prisma.ticketType.findFirst({ where: { id: ticketTypeId, eventId }, select: { id: true } }))) back(eventId, "Choisissez la catégorie à appliquer.");
    await prisma.seat.updateMany({ where: { id: { in: ids } }, data: { ticketTypeId } });
  } else if (intent === "block" || intent === "unblock") {
    await prisma.seat.updateMany({ where: { id: { in: ids } }, data: { blocked: intent === "block" } });
  } else if (intent === "delete") {
    await prisma.orderSeat.deleteMany({ where: { seatId: { in: ids } } }); // restes de commandes expirées ou annulées
    await prisma.seat.deleteMany({ where: { id: { in: ids } } });
  } else {
    back(eventId, "Action inconnue.");
  }
  await syncQuantities(eventId);
  done(eventId);
}

const newCategorySchema = z.object({
  newName: z.string().trim().min(2).max(80),
  newPrice: z.string().transform((v) => Math.round(parseFloat(v.replace(",", ".")) * 100)).pipe(z.number().int().min(0).max(1_000_000)),
});

/**
 * Plan interactif du lieu : met des zones en vente dans une catégorie (existante, ou créée ici avec son nom et son prix),
 * ou les retire de la vente. Les places sont créées d'après la géométrie du plan ; elles gardent leur zone, leur rang et leur numéro.
 */
export async function applyZones(eventId: string, formData: FormData) {
  await requireAdmin();
  const intent = String(formData.get("intent") ?? "");
  if (intent !== "apply" && intent !== "remove") back(eventId, "Action inconnue.");
  const zoneIds = [...new Set(formData.getAll("zone").map(String))];
  if (zoneIds.length === 0) back(eventId, "Cliquez d'abord sur une ou plusieurs zones du plan.");
  if (zoneIds.length > 40) back(eventId, "Trop de zones sélectionnées.");

  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { seatingMode: true, venue: { select: { planKey: true } } } });
  if (!event) back(eventId, "Événement introuvable.");
  if (event!.seatingMode !== "ASSIGNED") back(eventId, "Passez d'abord l'événement en « Places numérotées » (section Informations), puis enregistrez.");
  const layout = getPlanLayout(event!.venue.planKey);
  if (!layout) back(eventId, "Le lieu de cet événement n'a pas de plan interactif.");
  const zones = zoneIds.map((id) => layout!.zones.find((z) => z.id === id));
  if (zones.some((z) => !z)) back(eventId, "Zone inconnue pour le plan de ce lieu.");
  if ((await prisma.seat.count({ where: { eventId, zone: null } })) > 0) {
    back(eventId, "Cet événement contient déjà des places d'un ancien plan en grille : supprimez-les (cochez-les puis « Supprimer ») avant d'utiliser le plan du lieu.");
  }

  if (intent === "remove") {
    const seats = await prisma.seat.findMany({ where: { eventId, zone: { in: zoneIds } }, select: { id: true } });
    const ids = seats.map((s) => s.id);
    const active = ids.length ? await prisma.orderSeat.findMany({ where: { seatId: { in: ids }, ...activeOrderSeat() }, select: { seatId: true }, distinct: ["seatId"] }) : [];
    if (active.length > 0) back(eventId, `${active.length} place${active.length > 1 ? "s sont vendues ou réservées" : " est vendue ou réservée"} dans ces zones : elles ne peuvent pas être retirées de la vente.`);
    if (ids.length > 0) {
      await prisma.$transaction([
        prisma.orderSeat.deleteMany({ where: { seatId: { in: ids } } }), // restes de commandes expirées ou annulées
        prisma.seat.deleteMany({ where: { id: { in: ids } } }),
      ]);
    }
    await syncQuantities(eventId);
    done(eventId);
  }

  // Mise en vente : catégorie existante, ou nouvelle catégorie (nom + prix)
  let ticketTypeId = String(formData.get("ticketTypeId") ?? "");
  if (ticketTypeId === "new") {
    const parsed = newCategorySchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) back(eventId, "Nouvelle catégorie invalide : indiquez un nom (2 caractères minimum) et un prix (ex. 45 ou 45,50).");
    const name = parsed.data!.newName;
    const twin = await prisma.ticketType.findFirst({ where: { eventId, name: { equals: name, mode: "insensitive" } }, select: { id: true } });
    if (twin) back(eventId, `Une catégorie « ${name} » existe déjà : choisissez-la dans la liste (son prix se modifie dans la section Catégories).`);
    const created = await prisma.ticketType.create({ data: { eventId, name, priceCents: parsed.data!.newPrice, quantity: 0, maxPerOrder: 8 }, select: { id: true } });
    ticketTypeId = created.id;
  } else if (!(await prisma.ticketType.findFirst({ where: { id: ticketTypeId, eventId }, select: { id: true } }))) {
    back(eventId, "Choisissez la catégorie à appliquer (ou créez-en une avec son prix).");
  }

  const existing = await prisma.seat.findMany({ where: { eventId, zone: { in: zoneIds } }, select: { zone: true, row: true, number: true } });
  const have = new Set(existing.map((s) => `${s.zone}|${s.row}|${s.number}`));
  const toCreate: Prisma.SeatCreateManyInput[] = [];
  for (const z of zones) {
    for (const seat of z!.seats) {
      if (have.has(`${z!.id}|${seat.row}|${seat.number}`)) continue;
      toCreate.push({ eventId, ticketTypeId, zone: z!.id, row: seat.row, number: seat.number, col: seat.number - 1, label: planSeatLabel(z!, seat) });
    }
  }
  if ((await prisma.seat.count({ where: { eventId } })) + toCreate.length > MAX_SEATS_PER_EVENT) {
    back(eventId, `Un événement ne peut pas dépasser ${MAX_SEATS_PER_EVENT} places : mettez moins de zones en vente.`);
  }
  await prisma.$transaction([
    // Places déjà créées : on change leur catégorie, sauf celles vendues ou réservées
    prisma.seat.updateMany({ where: { eventId, zone: { in: zoneIds }, orderSeats: { none: activeOrderSeat() } }, data: { ticketTypeId } }),
    prisma.seat.createMany({ data: toCreate }),
  ]);
  await syncQuantities(eventId);
  done(eventId);
}
