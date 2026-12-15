"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Mesure d'audience anonyme, SANS cookie ni stockage dans le navigateur : à chaque page affichée, un simple signal est
 * envoyé à /api/visit (le serveur ne conserve ni l'adresse IP ni aucun identifiant). Rien n'est envoyé si le navigateur
 * demande de ne pas être suivi (« Do Not Track »). Les robots, qui n'exécutent pas de JavaScript, ne sont pas comptés.
 */
export function VisitTracker() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      if (navigator.doNotTrack === "1") return;
      const sent = typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/visit");
      if (!sent) void fetch("/api/visit", { method: "POST", keepalive: true }).catch(() => {});
    } catch {
      /* la mesure d'audience ne doit jamais gêner la navigation */
    }
  }, [pathname]);
  return null;
}
