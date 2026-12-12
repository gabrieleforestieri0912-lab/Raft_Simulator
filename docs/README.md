# Documentazione di Raft Lab 3D

Benvenuto nella documentazione del simulatore. Le guide sono divise per
pubblico: chi vuole solo installare e usare l'app, chi vuole capire la fisica
e chi vuole modificare il codice.

## Per chi usa il simulatore

| Guida | Quando leggerla |
| --- | --- |
| [Installazione](installazione.md) | Devi installare l'app su Windows, macOS o Linux, usare la versione portabile o browser, o avviarla dai sorgenti. |
| [Guida utente](guida-utente.md) | Vuoi imparare l'interfaccia, i comandi (mouse, touchpad, tastiera), i componenti e come progettare una zattera stabile e robusta. |
| [FAQ](faq.md) | Qualcosa non funziona o hai un dubbio rapido. |

## Per chi studia il modello

| Guida | Contenuto |
| --- | --- |
| [Modello fisico](fisica.md) | Onde di Gerstner, spettro Pierson-Moskowitz, idrostatica, GM, dinamica a corpo rigido, resistenza delle legature e rottura in frammenti, limiti. |
| [Architettura](architettura.md) | Moduli, flusso dei dati, simulazione a frammenti, pipeline di rendering, app Electron e packaging per Windows, macOS e Linux. |

## Per chi sviluppa

| Guida | Contenuto |
| --- | --- |
| [Sviluppo](sviluppo.md) | Setup su ogni sistema, comandi npm, convenzioni, aggiunta di componenti, taratura strutturale, build e release. |
| [README del progetto](../README.md) | Panoramica, comandi rapidi e struttura delle cartelle. |
| [CONTRIBUTING](../CONTRIBUTING.md) | Come segnalare bug e proporre modifiche. |

## Percorso consigliato

1. Installa l'app o avvia `npm run dev`.
2. Premi `P` per caricare la zattera d'esempio e `Spazio` per provarla.
3. Leggi la [guida utente](guida-utente.md) per capire i dati del pannello.
4. Se una zattera si ribalta, leggi [stabilità e consigli](guida-utente.md#progettare-una-zattera-stabile);
   se si rompe, leggi [resistenza strutturale](guida-utente.md#resistenza-strutturale-e-rottura).
5. Per capire il perché dei numeri, passa al [modello fisico](fisica.md).
