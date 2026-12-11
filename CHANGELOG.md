# Changelog

Tutte le modifiche importanti sono annotate qui. Il formato segue
[Keep a Changelog](https://keepachangelog.com/it/1.1.0/) e il progetto usa
[Semantic Versioning](https://semver.org/lang/it/).

## [2.1.0] — 2026-12-11

### Aggiunto

- App desktop Windows con Electron: finestra nativa, protocollo interno
  `raft://`, sicurezza del renderer e download OBJ/STL con finestra di
  salvataggio.
- Installer NSIS per utente e versione portabile, con icona dedicata.
- Script `desktop`, `desktop:dev`, `pack`, `dist`, `dist:win`,
  `dist:portable`, `release` e `icon`.
- Workflow GitHub Actions per CI e per pubblicare l'installer a ogni tag.
- Documentazione completa: installazione, guida utente, modello fisico,
  architettura, sviluppo, FAQ e linee guida per contribuire.
- Licenza MIT.

### Modificato

- Build Vite con `base: './'`, compatibile con hosting in sottocartella,
  protocollo Electron e apertura da percorsi diversi.
- README rinnovato con download, comandi, documentazione e struttura.
- Versione del progetto a 2.1.0.

### Corretto

- La build non dipende più dal percorso assoluto della cartella di lavoro.

## [2.0.0]

### Aggiunto

- Oceano a 36 onde di Gerstner con spettro Pierson-Moskowitz, riflessione
  planare, rifrazione, schiuma e subsurface scattering.
- Cielo atmosferico con nuvole procedurali, ora del giorno e PMREM.
- Fisica a corpo rigido a 120 Hz con campioni di volume, resistenza e vento.
- Analisi idrostatica in cantiere: pescaggio, riserva, GM, sbandamento e
  periodi.
- Sei componenti con texture procedurali, effetto bagnato e miniature.
- Vela deformabile, vento con raffiche, spruzzi e audio procedurale.
- Export OBJ e STL.
