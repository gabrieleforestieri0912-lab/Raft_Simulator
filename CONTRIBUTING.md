# Contribuire

Grazie per l'interesse! Il progetto è piccolo e le modifiche sono benvenute:
bug, miglioramenti grafici, fisica, documentazione e traduzioni.

## Segnalare un bug

Apri una [issue](https://github.com/gabrieleforestieri0912-lab/Raft_Simulator/issues)
con:

- sistema operativo e versione;
- browser o versione dell'app desktop;
- passi precisi per riprodurre il problema;
- comportamento atteso e comportamento osservato;
- errori in console (`F12`) o screenshot, se utili.

Prima di aprire una issue, controlla la [FAQ](docs/faq.md).

## Proporre una modifica

1. Fai un fork del repository.
2. Crea un branch descrittivo:
   - `feat/nuovo-componente`
   - `fix/rollio-errato`
   - `docs/installazione`
3. Installa le dipendenze con `npm ci` e lavora con `npm run dev`.
4. Verifica la build con `npm run build`.
5. Apri una pull request verso `main` spiegando:
   - cosa cambia e perché;
   - come hai provato la modifica;
   - eventuali screenshot o video.

## Cosa controllare prima di una PR

- [ ] `npm run build` passa senza errori.
- [ ] La scena si carica senza errori in console.
- [ ] Piazzamento e rimozione funzionano per i componenti toccati.
- [ ] La prova in mare funziona con vento debole e forte.
- [ ] L'export OBJ/STL funziona.
- [ ] Se hai toccato Electron, l'app desktop si avvia (`npm run desktop`).
- [ ] La documentazione è aggiornata (README, guide, CHANGELOG).
- [ ] I testi sono in italiano e i commenti spiegano il *perché*.

## Stile

- JavaScript puro, ES modules, nessun framework UI.
- Commenti e testi utente in italiano; identificatori in inglese.
- Costanti di design in `src/config.js` o `src/specs.js`.
- Niente nuove dipendenze senza una ragione forte.
- Mantieni il loop fisico senza allocazioni per frame.
- Rispetta l'accessibilità della UI (`button`, `aria-*`, focus).

## Aggiungere un componente

La procedura completa è in [docs/sviluppo.md](docs/sviluppo.md#aggiungere-un-componente).
In sintesi: dati fisici in `src/specs.js`, geometria in `src/components.js`,
stessa `key`.

## Commit

Messaggi chiari, in italiano o inglese, con prefisso:

```text
feat: aggiunge il barilotto
fix: corregge il GM con i tronchi ruotati
docs: aggiorna la guida di installazione
chore: aggiorna electron-builder
```

## Licenza

Contribuendo accetti che il tuo codice venga distribuito con la licenza
[MIT](LICENSE) del progetto.
