import type { VisitStats } from "@rideau/db";

const dayLabel = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Fréquentation du site public : visiteurs (même sans commande), pages vues, et courbe des 14 derniers jours. */
export function VisitsCard({ visits, paidOrders30 }: { visits: VisitStats; paidOrders30: number }) {
  const max = Math.max(1, ...visits.series.map((d) => d.visitors));
  return (
    <section className="card" aria-labelledby="frequentation">
      <h2 id="frequentation" style={{ marginTop: 0 }}>Fréquentation du site</h2>
      <p className="hint" style={{ marginTop: 0 }}>Visiteurs du site public, même s&apos;ils ne commandent pas. Comptage anonyme, sans cookie, robots exclus.</p>
      <div className="stats" style={{ marginBottom: 0 }}>
        <div className="stat"><strong>{visits.today}</strong><span>Visiteurs aujourd&apos;hui <small>(hier : {visits.yesterday})</small></span></div>
        <div className="stat"><strong>{visits.last7}</strong><span>Visites, 7 derniers jours</span></div>
        <div className="stat"><strong>{visits.last30}</strong><span>Visites, 30 derniers jours</span></div>
        <div className="stat"><strong>{visits.pageViews30}</strong><span>Pages vues, 30 jours</span></div>
        <div className="stat"><strong>{paidOrders30}</strong><span>Commandes payées, 30 jours</span></div>
      </div>
      <div
        className="visits"
        role="img"
        aria-label={`Visiteurs par jour sur les 14 derniers jours : ${visits.series.map((d) => `${dayLabel(d.day)} ${d.visitors}`).join(", ")}`}
      >
        {visits.series.map((d, i) => (
          <div
            className={`col${i === visits.series.length - 1 ? " today" : ""}`}
            key={d.day}
            title={`${dayLabel(d.day)} : ${plural(d.visitors, "visiteur", "visiteurs")}, ${plural(d.pageViews, "page vue", "pages vues")}`}
          >
            <b>{d.visitors}</b>
            <div className="track"><i style={{ height: `${Math.round((d.visitors / max) * 100)}%` }} /></div>
            <span>{d.day.slice(8)}</span>
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginBottom: 0 }}>
        Un visiteur est compté une fois par jour ; les chiffres sur 7 et 30 jours additionnent les jours (une personne qui revient 3 jours différents compte 3 visites).
      </p>
    </section>
  );
}
