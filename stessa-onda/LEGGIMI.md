# Stessa Onda!

Party game in italiano per 2 o più squadre (o 3 giocatori), con un solo telefono da passarsi.
Rispondete tutti insieme dopo il 3-2-1, senza mettervi d'accordo: se dite la stessa cosa, fate punti.

## File

| File | Cosa contiene |
|---|---|
| `index.html` | la pagina |
| `stile.css` | grafica |
| `gioco.js` | regole e schermate |
| `domande.js` | **le carte**: testo, categoria, difficoltà (si modifica con un editor di testo) |
| `sw.js`, `manifest.webmanifest`, `icone/` | installazione sulla schermata Home e uso offline |

Nessun server, account, pubblicità o tracciamento. La partita si salva solo sul telefono.

## Provarlo sul computer

Dalla cartella che contiene `stessa-onda/`:

```
python3 -m http.server 8000
```

poi apri http://localhost:8000/stessa-onda/
