<p align="center">
  <img src="public/icon.svg" alt="Icona Pronto" width="96" height="96" />
</p>

<h1 align="center">Pronto — Promemoria e Lista della Spesa</h1>

<p align="center">
  Webapp italiana installabile su iPhone e Android (PWA) per promemoria vocali, attività urgenti e liste della spesa condivise tramite codice alfanumerico, senza account.
</p>

## Cosa puoi fare

- **Dettatura vocale intelligente**: pronuncia un’attività e l’app rileva data, ora, ricorrenza e urgenza mostrandole nel **riquadro giallo**, pronte da salvare con un tocco.
- **Tutto su una schermata**: **In ritardo** (in rosso e sempre in cima), **Oggi**, **In programma** e **Completate**.
- **Riquadro «Urgentissimo»** sempre visibile sullo schermo.
- **Lista della spesa a voce**: detta tutti i prodotti insieme e vengono suddivisi automaticamente per reparto (frutta e verdura, latticini, carne e pesce, forno, dispensa, bevande, casa).
- **Attività ricorrenti**: ogni giorno, giorni feriali, ogni settimana, ogni 2 settimane, ogni mese, ogni anno o intervallo personalizzato.
- **Condivisione tramite codice senza account**: i dati personali restano sul dispositivo (`localStorage`); condividendo una lista viene generato un codice alfanumerico (`XXXX-XXXX`) per modificarla insieme in tempo reale tra iPhone, Android e computer.
- **PWA e temi**: icona per la schermata Home, supporto offline, modalità chiara e scura.

## Avvio locale

```bash
npm install
cp .env.example .env
# Imposta GEMINI_API_KEY nel file .env
npm run dev
```

L’app sarà disponibile su `http://localhost:3000`.

## Build di produzione

```bash
npm run build
NODE_ENV=production npm start
```
