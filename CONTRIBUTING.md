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
- errori in console (`F12`; nell'app desktop su macOS `Cmd+Opt+I`) o
  screenshot, se utili.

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
- [ ] Trascinare ruota la visuale senza piazzare o rimuovere pezzi.
- [ ] La prova in mare funziona con vento debole e forte.
- [ ] Se hai toccato fisica o `specs.js`, la zattera d'esempio resta integra a
      7 e 12 m/s ([taratura](docs/sviluppo.md#modificare-la-resistenza-strutturale)).
- [ ] L'export OBJ/STL funziona.
- [ ] Se hai toccato Electron, l'app desktop si avvia (`npm run desktop`);
      se puoi, prova anche su un altro sistema (Windows, macOS, Linux) o
      indica nella PR su quale hai provato.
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
In sintesi: dati fisici in `src/specs.js` (comprese le resistenze `lashing` e
`mount`), geometria in `src/components.js`, stessa `key`.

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
