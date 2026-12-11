# Documentazione di Raft Lab 3D

Benvenuto nella documentazione del simulatore. Le guide sono divise per
pubblico: chi vuole solo installare e usare l'app, chi vuole capire la fisica
e chi vuole modificare il codice.

## Per chi usa il simulatore

| Guida | Quando leggerla |
| --- | --- |
| [Installazione](installazione.md) | Devi installare l'app su Windows, usare la versione portabile o avviarla dai sorgenti. |
| [Guida utente](guida-utente.md) | Vuoi imparare l'interfaccia, i comandi, i componenti e come progettare una zattera stabile. |
| [FAQ](faq.md) | Qualcosa non funziona o hai un dubbio rapido. |

## Per chi studia il modello

| Guida | Contenuto |
| --- | --- |
| [Modello fisico](fisica.md) | Onde di Gerstner, spettro Pierson-Moskowitz, idrostatica, GM, dinamica a corpo rigido e limiti. |
| [Architettura](architettura.md) | Moduli, flusso dei dati, pipeline di rendering, app Electron e scelte tecniche. |

## Per chi sviluppa

| Guida | Contenuto |
| --- | --- |
| [Sviluppo](sviluppo.md) | Setup, comandi npm, convenzioni, aggiunta di componenti, build e release. |
| [README del progetto](../README.md) | Panoramica, comandi rapidi e struttura delle cartelle. |
| [CONTRIBUTING](../CONTRIBUTING.md) | Come segnalare bug e proporre modifiche. |

## Percorso consigliato

1. Installa l'app o avvia `npm run dev`.
2. Premi `P` per caricare la zattera d'esempio e `Spazio` per provarla.
3. Leggi la [guida utente](guida-utente.md) per capire i dati del pannello.
4. Se una zattera si ribalta, leggi [stabilità e consigli](guida-utente.md#progettare-una-zattera-stabile).
5. Per capire il perché dei numeri, passa al [modello fisico](fisica.md).
