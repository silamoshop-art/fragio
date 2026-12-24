/* Zentrale Stelle für öffentliche Preise.
 *
 * Solange `veroeffentlicht` auf false steht, zeigt die Startseite keine Beträge,
 * sondern nur den kostenlosen Test und den Weg zum Gespräch.
 *
 * Erst nach Freigabe durch den Betreiber ausfüllen. Diese Datei ist öffentlich
 * abrufbar: keine Entwürfe, internen Notizen oder unbestätigten Beträge eintragen.
 *
 * Aufbau eines Tarifs:
 *   { name: "…", preis: "…", einheit: "pro Monat", text: "…", merkmale: ["…", "…"] }
 */
window.FRAGIO_PREISE = {
  veroeffentlicht: false,
  tarife: [],
};
