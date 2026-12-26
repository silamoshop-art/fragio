/**
 * Löscht Einträge eines In-Memory-Zählers, sobald ihr letzter Treffer älter als das
 * Zeitfenster ist. Ohne das blieben IP-Adressen bzw. deren Hashes bis zum Neustart im
 * Speicher, obwohl sie nicht mehr gebraucht werden. Die Datenschutzerklärung nennt
 * feste Fristen; dieser Takt (jede Minute) hält sie ein.
 */
export function expireHits(hits: Map<string, number[]>, windowMs: number): void {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= windowMs)) hits.delete(key);
    }
  }, 60 * 1000);
  timer.unref(); // hält weder Server noch Testskripte am Leben
}
