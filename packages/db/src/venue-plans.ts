/**
 * Lieux pré-enregistrés et leur plan de salle interactif. Fonctions et données pures : aucun accès à la base.
 *
 * Chaque lieu pré-enregistré a une clé stable (`key`), stockée dans `Venue.planKey` : quand l'admin choisit un lieu pour un
 * événement, le plan correspondant s'affiche automatiquement. La géométrie du plan (zones, places) est dans `plan/layouts.ts`.
 */
import { ZONE_KINDS } from "./plan/geometry";

export type VenuePlan = {
  /** Identifiant stable (valeur de Venue.planKey). */
  key: string;
  /** Nom pré-enregistré du lieu (modifiable ensuite dans Admin → Lieux). */
  name: string;
  address: string;
  city: string;
  country: string;
  /** Texte affiché sous le plan. */
  capacity: string;
};

/** Valeur provisoire d'une adresse ou d'une ville à renseigner avant de publier un événement. */
export const VENUE_TODO = "À compléter";

export const VENUE_PLANS: readonly VenuePlan[] = [
  {
    key: "zenith",
    name: "Le Zénith",
    address: VENUE_TODO,
    city: VENUE_TODO,
    country: "FR",
    capacity: "Salle modulable en demi-cercle, 3 000 à 12 000 places",
  },
  {
    key: "comet",
    name: "Co'Met - Arena d'Orléans",
    address: VENUE_TODO,
    city: "Orléans",
    country: "FR",
    capacity: "Salle multifonction moderne, environ 10 000 places",
  },
  {
    key: "italienne",
    name: "Le Théâtre à l'Italienne",
    address: VENUE_TODO,
    city: VENUE_TODO,
    country: "FR",
    capacity: "Lieu historique et spectacle vivant, 500 à 2 000 places",
  },
  {
    key: "festival",
    name: "Festival en plein air",
    address: VENUE_TODO,
    city: VENUE_TODO,
    country: "FR",
    capacity: "Grande scène extérieure, 20 000 à 60 000 places et plus",
  },
  {
    key: "defense-arena",
    name: "Paris La Défense Arena - Nanterre",
    address: "99 Jardins de l'Arche",
    city: "Nanterre",
    country: "FR",
    capacity: "Grande salle indoor en U, environ 40 000 places",
  },
  {
    key: "stade-de-france",
    name: "Le Stade de France - Saint-Denis",
    address: "Rue Francis de Pressensé",
    city: "Saint-Denis",
    country: "FR",
    capacity: "Méga-concert monumental, plus de 80 000 places",
  },
] as const;

export const VENUE_PLAN_KEYS: readonly string[] = VENUE_PLANS.map((p) => p.key);

export function venuePlanByKey(key?: string | null): VenuePlan | null {
  if (!key) return null;
  return VENUE_PLANS.find((p) => p.key === key) ?? null;
}

/** Vrai si l'adresse ou la ville est encore la valeur provisoire d'un lieu pré-enregistré. */
export function venueNeedsDetails(v: { address: string; city: string }): boolean {
  return v.address.trim() === VENUE_TODO || v.city.trim() === VENUE_TODO;
}

export type PlanLegendItem = { label: string; hint?: string; color: string };

/** Légende commune aux 6 plans : couleurs des types de zones (une suggestion : l'admin choisit les vraies catégories et prix). */
export const PLAN_LEGEND: readonly PlanLegendItem[] = [
  { label: "Scène & coulisses", color: "#404d58" },
  ...Object.values(ZONE_KINDS),
  { label: "Régie technique (FOH)", color: "#95a0a7" },
];
