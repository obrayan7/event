import { VENUE_PLANS, VENUE_TODO, prisma, venueNeedsDetails, venuePlanByKey } from "@rideau/db";
import { requireAdmin } from "@/lib/auth";
import { PlanPreview } from "@rideau/db/src/plan/PlanPreview";
import { createVenue, deleteVenue, registerPresetVenues, updateVenue } from "../actions-settings";

export const dynamic = "force-dynamic";

type V = { name?: string; address?: string; city?: string; country?: string; lat?: number | null; lng?: number | null; planKey?: string | null };

function VenueFields({ v }: { v?: V }) {
  return (
    <>
      <div className="grid2">
        <label>Nom <input name="name" defaultValue={v?.name} required /></label>
        <label>Adresse <input name="address" defaultValue={v?.address} required /></label>
        <label>Ville <input name="city" defaultValue={v?.city} required /></label>
        <label>Pays <span className="hint">(code à 2 lettres)</span><input name="country" defaultValue={v?.country ?? "FR"} maxLength={2} required /></label>
        <label>Latitude <span className="hint">(facultatif)</span><input name="lat" inputMode="decimal" defaultValue={v?.lat ?? ""} /></label>
        <label>Longitude <span className="hint">(facultatif)</span><input name="lng" inputMode="decimal" defaultValue={v?.lng ?? ""} /></label>
        <label>Plan de salle <span className="hint">(s&apos;affiche automatiquement avec les événements de ce lieu)</span>
          <select name="planKey" defaultValue={v?.planKey ?? ""}>
            <option value="">Aucun plan</option>
            {VENUE_PLANS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </label>
      </div>
    </>
  );
}

export default async function VenuesPage({ searchParams }: { searchParams: { error?: string; added?: string } }) {
  await requireAdmin();
  const venues = await prisma.venue.findMany({ orderBy: [{ city: "asc" }, { name: "asc" }], include: { _count: { select: { events: true } } } });
  const missing = VENUE_PLANS.filter((p) => !venues.some((v) => v.planKey === p.key));
  const added = Number(searchParams.added);

  return (
    <>
      <h1>Lieux</h1>
      {searchParams.error && <p className="alert" role="alert">{searchParams.error}</p>}
      {searchParams.added !== undefined && Number.isFinite(added) && (
        <p className="notice" role="status">{added > 0 ? `${added} lieu${added > 1 ? "x" : ""} pré-enregistré${added > 1 ? "s" : ""}.` : "Les lieux pré-enregistrés existent déjà."}</p>
      )}

      {missing.length > 0 && (
        <section className="card" aria-labelledby="presets">
          <h2 id="presets">Lieux pré-enregistrés avec plan</h2>
          <p className="hint">
            {missing.length === VENUE_PLANS.length ? "Aucun n'est encore ajouté." : "Il en manque :"} {missing.map((p) => p.name).join(" · ")}.
            Chaque lieu est livré avec son plan de salle interactif (zones et places), qui s&apos;affiche automatiquement quand vous le choisissez pour un événement.
          </p>
          <form action={registerPresetVenues}><button type="submit">Ajouter {missing.length === VENUE_PLANS.length ? "les 6 lieux" : `les ${missing.length} lieu${missing.length > 1 ? "x" : ""} manquant${missing.length > 1 ? "s" : ""}`}</button></form>
        </section>
      )}

      {venues.map((v) => {
        const plan = venuePlanByKey(v.planKey);
        return (
          <details className="item" key={v.id}>
            <summary>
              <span>{v.name} — {v.city}{venueNeedsDetails(v) && <span className="badge DRAFT" style={{ marginLeft: 8 }}>{VENUE_TODO}</span>}</span>
              <span className="hint">{plan ? "plan · " : ""}{v._count.events} événement{v._count.events > 1 ? "s" : ""}</span>
            </summary>
            <div>
              {venueNeedsDetails(v) && <p className="hint">Renseignez l&apos;adresse et la ville exactes : elles sont imprimées sur les billets, et l&apos;événement ne peut pas être publié tant qu&apos;elles indiquent « {VENUE_TODO} ».</p>}
              <form action={updateVenue.bind(null, v.id)} className="stack" style={{ maxWidth: "none" }}>
                <VenueFields v={v} />
                <div style={{ display: "flex", gap: 8 }}><button type="submit">Enregistrer</button></div>
              </form>
              {plan && <div style={{ marginTop: 16 }}><PlanPreview planKey={plan.key} venueName={v.name} caption={plan.capacity} /></div>}
              <form action={deleteVenue.bind(null, v.id)} style={{ marginTop: 10 }}>
                <button type="submit" className="btn-danger btn-sm">Supprimer ce lieu</button>
              </form>
            </div>
          </details>
        );
      })}
      <section className="card" style={{ marginTop: 24 }}>
        <h2>Ajouter un lieu</h2>
        <form action={createVenue} className="stack" style={{ maxWidth: "none" }}>
          <VenueFields />
          <div><button type="submit">Ajouter le lieu</button></div>
        </form>
      </section>
    </>
  );
}
