# Rotta

Pianificatore di viaggi con qualsiasi mezzo, pensato per spendere poco.

- **Cerca**: da qualsiasi luogo a qualsiasi luogo. Trova gli aeroporti vicini a partenza e destinazione (anche quelli meno ovvi, es. Bologna per Bergamo), apre Skyscanner, Google Voli, Kayak e Rome2Rio già impostati, e con Gemini confronta sul web le combinazioni porta a porta (aereo + treno/bus/traghetto) con i prezzi.
- **Itinerario** in 4 passi: trasporti, alloggi, giorni e attività, riepilogo. Le giornate tengono conto di orari dei voli, margini, pasti e ritmo con i bambini, e segnalano sovrapposizioni o notti senza alloggio. «Sistema la giornata» mette in orario le attività da solo.
- **Attività** da GetYourGuide, Viator, Tiqets e siti ufficiali, cercate dall'assistente o aggiunte a mano con il link.
- **Assistente**: chat con Gemini (chiave tua, gratuita) che cerca prezzi, aggiunge tratte, alloggi e attività e riorganizza le giornate. Ogni modifica si può annullare.

## Pubblicazione
È una PWA statica: basta GitHub Pages (Settings → Pages → Deploy from branch → main).

## Da sapere
- I dati restano nel browser. Esporta un backup ogni tanto (Impostazioni).
- La chiave Gemini resta nel browser e viene inviata solo a Google.
- I prezzi trovati dall'assistente vengono dal web e vanno verificati prima di prenotare.
- Dati aeroporti: OurAirports (dominio pubblico). Luoghi: OpenStreetMap Nominatim.
