/* Stessa Onda! — logica del gioco (JavaScript semplice, nessuna libreria) */
(function () {
  'use strict';

  var $app = document.getElementById('app');
  var $ov = document.getElementById('overlay');
  var $toast = document.getElementById('toast');

  // ─── Costanti ───────────────────────────────────────────
  var CATEGORIE = [
    { id: 'quotidiana', nome: 'Vita quotidiana', emoji: '🏠', col: '#3AB0FF' },
    { id: 'cibo', nome: 'Cibo', emoji: '🍝', col: '#FFB347' },
    { id: 'spettacolo', nome: 'Cinema, musica e TV', emoji: '🎬', col: '#FF8FB1' },
    { id: 'luoghi', nome: 'Viaggi e luoghi', emoji: '✈️', col: '#7FE3C3' },
    { id: 'italia', nome: 'Italia e modi di dire', emoji: '🤌', col: '#9BE15D' },
    { id: 'assurde', nome: 'Assurde', emoji: '🦄', col: '#C9A7FF' },
    { id: 'piccanti', nome: 'Piccanti 18+', emoji: '🌶️', col: '#FF5A5F' }
  ];
  var DIFF = { 1: 'Facile', 2: 'Media', 3: 'Difficile' };
  var NOMI_SQUADRE = ['I Fulmini', 'Le Sardine', 'I Polpi', 'Le Comete', 'I Ricci', 'Le Saette'];
  var SALTI = 2, MAX_STORIA = 40, MAX_SQUADRE = 6;
  var CHIAVE_PARTITA = 'stessaonda.partita.v1', CHIAVE_PREF = 'stessaonda.pref.v1';

  // ─── Domande (da domande.js) ────────────────────────────
  var DOMANDE = (Array.isArray(window.DOMANDE) ? window.DOMANDE : []).filter(function (q) {
    return q && typeof q.testo === 'string' && q.testo.trim() && CATEGORIE.some(function (c) { return c.id === q.categoria; });
  }).map(function (q) {
    var d = Number(q.difficolta);
    return { testo: q.testo.trim(), categoria: q.categoria, difficolta: (d === 1 || d === 2 || d === 3) ? d : 2 };
  });
  var FIRMA = DOMANDE.length + '|' + (DOMANDE[0] ? DOMANDE[0].testo : '') + '|' + (DOMANDE.length ? DOMANDE[DOMANDE.length - 1].testo : '');

  // ─── Salvataggio sul dispositivo (con ripiego in memoria) ──
  var archivio = (function () {
    var mem = {}, ok = false;
    try { localStorage.setItem('so_prova', '1'); localStorage.removeItem('so_prova'); ok = true; } catch (e) { ok = false; }
    return {
      ok: ok,
      leggi: function (k) {
        try { var v = ok ? localStorage.getItem(k) : mem[k]; return v == null ? null : JSON.parse(v); } catch (e) { return null; }
      },
      scrivi: function (k, v) {
        var s = JSON.stringify(v);
        if (ok) { try { localStorage.setItem(k, s); return; } catch (e) { /* pieno o bloccato: uso la memoria */ } }
        mem[k] = s;
      },
      togli: function (k) { try { if (ok) localStorage.removeItem(k); } catch (e) { } delete mem[k]; }
    };
  })();

  // ─── Stato ──────────────────────────────────────────────
  var vista = 'home';       // home | prep | regole | gioco
  var G = null;             // partita in corso
  var H = [];               // storia per "Annulla"
  var errorePrep = '';
  var bloccoGiudizio = 0;
  var contando = false;

  var pref = archivio.leggi(CHIAVE_PREF) || {};
  if (typeof pref.suono !== 'boolean') pref.suono = true;
  if (!pref.bozza) pref.bozza = bozzaVuota();
  sistemaBozza(pref.bozza);

  function bozzaVuota() {
    return {
      modo: 'squadre',
      squadre: [{ nome: NOMI_SQUADRE[0], giocatori: ['', ''] }, { nome: NOMI_SQUADRE[1], giocatori: ['', ''] }],
      trio: ['', '', ''],
      obiettivo: 7,
      categorie: CATEGORIE.filter(function (c) { return c.id !== 'piccanti'; }).map(function (c) { return c.id; })
    };
  }
  function sistemaBozza(b) {
    var v = bozzaVuota();
    if (b.modo !== 'squadre' && b.modo !== 'trio') b.modo = v.modo;
    if (!Array.isArray(b.squadre) || b.squadre.length < 2) b.squadre = v.squadre;
    b.squadre.forEach(function (s, i) {
      if (typeof s.nome !== 'string') s.nome = NOMI_SQUADRE[i % NOMI_SQUADRE.length];
      if (!Array.isArray(s.giocatori) || s.giocatori.length < 2) s.giocatori = ['', ''];
      s.giocatori = s.giocatori.slice(0, 3);
    });
    if (!Array.isArray(b.trio) || b.trio.length !== 3) b.trio = v.trio;
    if ([7, 10, 15].indexOf(b.obiettivo) < 0) b.obiettivo = 7;
    if (!Array.isArray(b.categorie)) b.categorie = v.categorie;
    // Le Piccanti partono sempre disattivate: vanno riattivate con la conferma.
    b.categorie = b.categorie.filter(function (id) { return id !== 'piccanti' && CATEGORIE.some(function (c) { return c.id === id; }); });
    if (!b.categorie.length) b.categorie = v.categorie;
  }
  function salvaPref() { archivio.scrivi(CHIAVE_PREF, pref); }

  function salva() {
    if (G) archivio.scrivi(CHIAVE_PARTITA, { g: G, h: H });
    else archivio.togli(CHIAVE_PARTITA);
  }
  function carica() {
    var d = archivio.leggi(CHIAVE_PARTITA);
    if (!d || !d.g || !d.g.schermo) return;
    G = d.g; H = Array.isArray(d.h) ? d.h : [];
    // Se il file delle domande è cambiato, rifaccio il mazzo.
    if (G.firma !== FIRMA) {
      G.mazzo = []; G.pos = 0; G.firma = FIRMA; H = [];
      if (G.carta != null && !DOMANDE[G.carta]) pesca(G, true);
    }
  }

  // ─── Utilità ────────────────────────────────────────────
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function mescola(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function cat(id) { for (var i = 0; i < CATEGORIE.length; i++) if (CATEGORIE[i].id === id) return CATEGORIE[i]; return CATEGORIE[0]; }
  function punti(n) { return n === 1 ? '1 punto' : n + ' punti'; }
  function iPunti(n) { return n === 1 ? 'l\'unico punto' : 'i ' + n + ' punti'; }
  function elenco(nomi) { return nomi.length < 2 ? nomi.join('') : nomi.slice(0, -1).join(', ') + ' e ' + nomi[nomi.length - 1]; }
  var timerToast;
  function toast(msg) {
    $toast.textContent = msg; $toast.hidden = false;
    clearTimeout(timerToast); timerToast = setTimeout(function () { $toast.hidden = true; }, 2200);
  }
  function vibra(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { } }

  // ─── Suoni (sintetizzati, nessun file) ──────────────────
  var ac = null;
  function audio() {
    if (!pref.suono) return null;
    try {
      if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); }
      if (ac.state === 'suspended') ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function nota(f, dur, tipo, quando, vol) {
    var a = audio(); if (!a) return;
    try {
      var t = a.currentTime + (quando || 0), o = a.createOscillator(), g = a.createGain();
      o.type = tipo || 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { }
  }
  var suono = {
    tic: function () { nota(660, 0.12, 'square', 0, 0.07); },
    via: function () { nota(880, 0.1, 'square', 0, 0.08); nota(1320, 0.3, 'square', 0.1, 0.08); },
    uguale: function () { [523, 659, 784, 1047].forEach(function (f, i) { nota(f, 0.18, 'triangle', i * 0.07, 0.2); }); },
    diversa: function () { nota(330, 0.25, 'sawtooth', 0, 0.07); nota(247, 0.45, 'sawtooth', 0.22, 0.07); },
    incassa: function () { nota(988, 0.09, 'square', 0, 0.07); nota(1319, 0.35, 'square', 0.09, 0.07); },
    rischio: function () { [392, 494, 587].forEach(function (f, i) { nota(f, 0.12, 'triangle', i * 0.06, 0.15); }); },
    vittoria: function () { [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { nota(f, i === 5 ? 0.6 : 0.16, 'triangle', i * 0.13, 0.22); }); },
    annulla: function () { nota(600, 0.08, 'sine', 0, 0.12); nota(420, 0.12, 'sine', 0.07, 0.12); }
  };

  // ─── Schermo sempre acceso durante la partita (se supportato) ──
  var wl = null;
  function tieniAcceso(on) {
    try {
      if (on && !wl && navigator.wakeLock && document.visibilityState === 'visible') {
        navigator.wakeLock.request('screen').then(function (l) { wl = l; l.addEventListener('release', function () { wl = null; }); }).catch(function () { });
      } else if (!on && wl) { wl.release(); wl = null; }
    } catch (e) { }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && vista === 'gioco') tieniAcceso(true);
  });

  // ─── Mascotte: Ondina ───────────────────────────────────
  function ondina(umore) {
    var bocche = {
      felice: '<path d="M54 98 Q66 114 80 98 Q67 103 54 98Z" fill="#1E1240" stroke="#1E1240" stroke-width="4" stroke-linejoin="round"/><path d="M60 105 Q67 110 74 105" fill="#FF6B8A"/>',
      triste: '<path d="M56 108 Q67 96 78 108" fill="none" stroke="#1E1240" stroke-width="5" stroke-linecap="round"/>',
      wow: '<ellipse cx="67" cy="104" rx="7" ry="9" fill="#1E1240"/>'
    };
    var occhi = umore === 'triste'
      ? '<circle cx="54" cy="90" r="5" fill="#1E1240"/><circle cx="82" cy="90" r="5" fill="#1E1240"/><path d="M42 72 L60 76 M92 72 L74 76" stroke="#1E1240" stroke-width="4" stroke-linecap="round"/>'
      : '<circle cx="55" cy="87" r="5" fill="#1E1240"/><circle cx="83" cy="87" r="5" fill="#1E1240"/><circle cx="57" cy="85" r="1.8" fill="#fff"/><circle cx="85" cy="85" r="1.8" fill="#fff"/>';
    return '<svg viewBox="0 0 160 150" aria-hidden="true"><g stroke-linejoin="round">' +
      '<path d="M18 138 C8 104 14 68 38 46 C58 28 90 18 116 26 C140 33 152 54 145 72 C139 87 120 90 112 79 C106 70 112 60 121 63 C115 52 99 52 92 62 C85 74 96 98 116 108 C132 116 144 124 146 138 Z" fill="#3AB0FF" stroke="#1E1240" stroke-width="6"/>' +
      '<path d="M30 70 C42 50 62 38 86 34" fill="none" stroke="#9BE0FF" stroke-width="7" stroke-linecap="round"/>' +
      '<circle cx="126" cy="40" r="5" fill="#fff"/><circle cx="138" cy="52" r="4" fill="#fff"/><circle cx="112" cy="33" r="3.5" fill="#fff"/>' +
      '<ellipse cx="52" cy="84" rx="10" ry="12" fill="#fff" stroke="#1E1240" stroke-width="4"/>' +
      '<ellipse cx="80" cy="84" rx="10" ry="12" fill="#fff" stroke="#1E1240" stroke-width="4"/>' +
      occhi +
      '<ellipse cx="38" cy="102" rx="7" ry="4.5" fill="#FF8FB1" opacity=".85"/><ellipse cx="94" cy="104" rx="7" ry="4.5" fill="#FF8FB1" opacity=".85"/>' +
      bocche[umore || 'felice'] +
      '<path d="M46 46 L58 6 L74 38 Z" fill="#FFD23F" stroke="#1E1240" stroke-width="5"/>' +
      '<path d="M51 31 L66 22 M48 40 L70 32" stroke="#FF5A5F" stroke-width="4"/>' +
      '<circle cx="58" cy="6" r="6" fill="#FF5A5F" stroke="#1E1240" stroke-width="4"/>' +
      '</g></svg>';
  }

  // ─── Regole del gioco ───────────────────────────────────
  function nuovaPartita(cfg, inizio) {
    var g = {
      v: 1, modo: cfg.modo, obiettivo: cfg.obiettivo, categorie: cfg.categorie.slice(),
      squadre: [], giocatori: [], saltiCoppie: [SALTI, SALTI, SALTI],
      turno: 1, cur: inizio || 0, inizio: inizio || 0, lettore: '',
      serie: 0, carteSerie: 0, carta: null, fase: 'pronta', schermo: 'passa',
      esito: null, vincitori: [], mazzo: [], pos: 0, firma: FIRMA
    };
    if (cfg.modo === 'squadre') {
      g.squadre = cfg.squadre.map(function (s) { return { nome: s.nome, giocatori: s.giocatori.slice(), punti: 0, salti: SALTI, lettore: 0 }; });
    } else {
      g.giocatori = cfg.giocatori.map(function (n) { return { nome: n, punti: 0 }; });
    }
    preparaTurno(g);
    return g;
  }
  function configDa(g) {
    return {
      modo: g.modo, obiettivo: g.obiettivo, categorie: g.categorie,
      squadre: g.squadre.map(function (s) { return { nome: s.nome, giocatori: s.giocatori }; }),
      giocatori: g.giocatori.map(function (p) { return p.nome; })
    };
  }
  function quanti(g) { return g.modo === 'squadre' ? g.squadre.length : 3; }

  // Chi risponde in questo turno
  function rispondono(g) {
    if (g.modo === 'squadre') {
      var s = g.squadre[g.cur];
      return { titolo: s.nome, membri: s.giocatori, salti: s.salti };
    }
    var r = g.giocatori.filter(function (_, i) { return i !== g.cur; }).map(function (p) { return p.nome; });
    return { titolo: elenco(r), membri: r, salti: g.saltiCoppie[g.cur] };
  }
  // Indici di chi prende i punti (squadra o i due giocatori)
  function indiciPunti(g) {
    if (g.modo === 'squadre') return [g.cur];
    return [0, 1, 2].filter(function (i) { return i !== g.cur; });
  }
  function entita(g) { return g.modo === 'squadre' ? g.squadre : g.giocatori; }

  function preparaTurno(g) {
    g.serie = 0; g.carteSerie = 0; g.carta = null; g.fase = 'pronta'; g.schermo = 'passa';
    if (g.modo === 'squadre') {
      // Legge un avversario: un giocatore della squadra successiva, a rotazione.
      var t = g.squadre[(g.cur + 1) % g.squadre.length];
      g.lettore = t.giocatori[t.lettore % t.giocatori.length];
      t.lettore++;
    } else {
      g.lettore = g.giocatori[g.cur].nome;
    }
  }
  function idonee(categorie) {
    var out = [];
    DOMANDE.forEach(function (q, i) { if (categorie.indexOf(q.categoria) >= 0) out.push(i); });
    return out;
  }
  function pesca(g, zitto) {
    if (!g.mazzo || !g.mazzo.length || g.pos >= g.mazzo.length) {
      var giro = g.mazzo && g.mazzo.length > 0;
      var ultima = g.carta;
      g.mazzo = mescola(idonee(g.categorie)); g.pos = 0;
      if (g.mazzo.length > 1 && g.mazzo[0] === ultima) { g.mazzo.push(g.mazzo.shift()); }
      if (giro && !zitto) toast('Mazzo finito: si rimescola!');
    }
    g.carta = g.mazzo[g.pos++];
    g.fase = 'pronta';
  }
  function istantanea() {
    var copia = {};
    for (var k in G) if (k !== 'mazzo') copia[k] = G[k];
    H.push(JSON.stringify(copia));
    if (H.length > MAX_STORIA) H.shift();
  }
  function annulla() {
    if (!H.length || contando) return;
    var mazzo = G.mazzo;
    G = JSON.parse(H.pop()); G.mazzo = mazzo;
    salva(); suono.annulla(); toast('↶ Mossa annullata');
    render();
  }

  // ─── Azioni ─────────────────────────────────────────────
  var azioni = {
    // Home
    nuova: function () {
      if (G && G.schermo !== 'vittoria') {
        chiedi({ titolo: 'Nuova partita?', testo: 'La partita in corso verrà cancellata.', si: 'Sì, nuova', pericolo: true }).then(function (ok) {
          if (ok) { vista = 'prep'; errorePrep = ''; render(); }
        });
        return;
      }
      vista = 'prep'; errorePrep = ''; render();
    },
    riprendi: function () { if (G) { vista = 'gioco'; render(); } },
    regole: function () { vista = 'regole'; render(); },
    home: function () { vista = 'home'; render(); },
    suono: function () { pref.suono = !pref.suono; salvaPref(); if (pref.suono) suono.tic(); render(); },

    // Preparazione
    modo: function (b) { pref.bozza.modo = b.dataset.v; salvaPref(); render(); },
    'agg-giocatore': function (b) {
      var s = pref.bozza.squadre[+b.dataset.i]; if (s.giocatori.length < 3) s.giocatori.push(''); salvaPref(); render();
      focusCampo('sq-g-' + b.dataset.i + '-' + (s.giocatori.length - 1));
    },
    'tog-giocatore': function (b) {
      var s = pref.bozza.squadre[+b.dataset.i]; if (s.giocatori.length > 2) s.giocatori.splice(+b.dataset.j, 1); salvaPref(); render();
    },
    'agg-squadra': function () {
      var sq = pref.bozza.squadre; if (sq.length >= MAX_SQUADRE) return;
      var usati = sq.map(function (s) { return s.nome; });
      var nome = NOMI_SQUADRE.filter(function (n) { return usati.indexOf(n) < 0; })[0] || ('Squadra ' + (sq.length + 1));
      sq.push({ nome: nome, giocatori: ['', ''] }); salvaPref(); render();
    },
    'tog-squadra': function (b) {
      if (pref.bozza.squadre.length > 2) pref.bozza.squadre.splice(+b.dataset.i, 1); salvaPref(); render();
    },
    obiettivo: function (b) { pref.bozza.obiettivo = +b.dataset.v; salvaPref(); render(); },
    cat: function (b) {
      var id = b.dataset.v, c = pref.bozza.categorie, i = c.indexOf(id);
      if (i >= 0) { c.splice(i, 1); salvaPref(); render(); return; }
      if (id === 'piccanti') {
        chiedi({ titolo: '🌶️ Solo per adulti', testo: 'Le carte Piccanti sono allusive e pensate per adulti. <b>Tutti i giocatori sono maggiorenni?</b>', si: 'Sì, tutti 18+', no: 'No' }).then(function (ok) {
          if (ok) { c.push(id); render(); } // non salvato: alla prossima partita si richiede la conferma
        });
        return;
      }
      c.push(id); salvaPref(); render();
    },
    avvia: function () { avvia(); },

    // Partita
    menu: function () { vista = 'home'; render(); },
    annulla: function () { annulla(); },
    'inizia-turno': function () {
      istantanea(); pesca(G); G.schermo = 'carta'; salva(); render();
    },
    via: function () {
      contoAllaRovescia(function () { G.fase = 'giudizio'; bloccoGiudizio = Date.now() + 450; salva(); render(); setTimeout(render, 480); });
    },
    'rifai-conto': function () { azioni.via(); },
    salta: function () {
      var r = rispondono(G); if (r.salti <= 0 || G.fase !== 'pronta') return;
      istantanea();
      if (G.modo === 'squadre') G.squadre[G.cur].salti--; else G.saltiCoppie[G.cur]--;
      pesca(G); salva(); render();
      toast(r.salti - 1 === 0 ? 'Carta saltata. Salti finiti!' : 'Carta saltata. Resta 1 salto');
    },
    uguale: function () {
      if (Date.now() < bloccoGiudizio) return;
      istantanea();
      var p = DOMANDE[G.carta].difficolta;
      G.serie += p; G.carteSerie++;
      G.esito = { tipo: 'uguale', punti: p };
      G.schermo = 'scelta'; salva(); suono.uguale(); vibra(40); render();
    },
    diversa: function () {
      if (Date.now() < bloccoGiudizio) return;
      istantanea();
      G.esito = { tipo: 'persi', punti: G.serie, chi: indiciPunti(G) };
      G.serie = 0; G.schermo = 'classifica'; salva(); suono.diversa(); vibra([180, 80, 180]); render();
    },
    fermo: function () {
      istantanea();
      var p = G.serie, idx = indiciPunti(G), ent = entita(G), vinc = [];
      idx.forEach(function (i) { ent[i].punti += p; if (ent[i].punti >= G.obiettivo) vinc.push(i); });
      G.esito = { tipo: 'incassati', punti: p, chi: idx };
      G.serie = 0;
      if (vinc.length) { G.vincitori = vinc; G.schermo = 'vittoria'; suono.vittoria(); vibra([100, 60, 100, 60, 300]); }
      else { G.schermo = 'classifica'; suono.incassa(); vibra(60); }
      salva(); render();
    },
    rischio: function () {
      istantanea(); pesca(G); G.schermo = 'carta'; salva(); suono.rischio(); render();
    },
    prossimo: function () {
      istantanea();
      G.cur = (G.cur + 1) % quanti(G); G.turno++;
      preparaTurno(G); salva(); render();
    },
    rivincita: function () {
      var vecchia = G, inizio = (vecchia.inizio + 1) % quanti(vecchia);
      G = nuovaPartita(configDa(vecchia), inizio);
      G.mazzo = vecchia.mazzo; G.pos = vecchia.pos; // niente domande ripetute nella rivincita
      H = []; salva(); vista = 'gioco'; render();
    },
    'fine-nuova': function () { G = null; H = []; salva(); vista = 'prep'; render(); }
  };

  function avvia() {
    var b = pref.bozza;
    errorePrep = '';
    var cfg = { modo: b.modo, obiettivo: b.obiettivo, categorie: b.categorie.slice(), squadre: [], giocatori: [] };
    var n = 0, tutti = [];
    if (b.modo === 'squadre') {
      cfg.squadre = b.squadre.map(function (s, i) {
        var nome = (s.nome || '').trim() || NOMI_SQUADRE[i % NOMI_SQUADRE.length];
        var gioc = s.giocatori.map(function (x) { n++; return (x || '').trim() || ('Giocatore ' + n); });
        tutti = tutti.concat(gioc);
        return { nome: nome, giocatori: gioc };
      });
      var nomiSq = cfg.squadre.map(function (s) { return s.nome.toLowerCase(); });
      if (nomiSq.some(function (x, i) { return nomiSq.indexOf(x) !== i; })) errorePrep = 'Due squadre hanno lo stesso nome.';
    } else {
      cfg.giocatori = b.trio.map(function (x, i) { return (x || '').trim() || ('Giocatore ' + (i + 1)); });
      tutti = cfg.giocatori;
    }
    var low = tutti.map(function (x) { return x.toLowerCase(); });
    if (!errorePrep && low.some(function (x, i) { return low.indexOf(x) !== i; })) errorePrep = 'Due giocatori hanno lo stesso nome: aggiungi un\'iniziale.';
    if (!errorePrep && !cfg.categorie.length) errorePrep = 'Scegli almeno una categoria.';
    if (!errorePrep && !idonee(cfg.categorie).length) errorePrep = 'Nessuna carta nelle categorie scelte.';
    if (errorePrep) { render(); var e = document.querySelector('.errore'); if (e) e.scrollIntoView({ block: 'center' }); return; }
    G = nuovaPartita(cfg, 0); H = []; salva(); vista = 'gioco'; audio(); render();
  }

  // ─── Conto alla rovescia 3-2-1 ──────────────────────────
  function contoAllaRovescia(fine) {
    if (contando) return;
    contando = true; audio();
    var passi = ['3', '2', '1', 'Ora!'], i = 0;
    $ov.hidden = false; $ov.onclick = null;
    (function passo() {
      if (i < passi.length) {
        var ultimo = i === passi.length - 1;
        $ov.innerHTML = '<div class="numero' + (ultimo ? ' via' : '') + '">' + passi[i] + '</div>';
        if (ultimo) { suono.via(); vibra([70, 40, 70]); } else { suono.tic(); vibra(25); }
        i++; setTimeout(passo, ultimo ? 700 : 800);
      } else {
        $ov.hidden = true; $ov.innerHTML = ''; contando = false; fine();
      }
    })();
  }

  // ─── Finestra di conferma ───────────────────────────────
  function chiedi(o) {
    return new Promise(function (res) {
      $ov.hidden = false;
      $ov.innerHTML = '<div class="modale" role="dialog" aria-modal="true"><h2>' + esc(o.titolo) + '</h2><p>' + o.testo + '</p>' +
        '<div class="coppia"><button class="btn piccolo" data-r="0">' + esc(o.no || 'Annulla') + '</button>' +
        '<button class="btn piccolo ' + (o.pericolo ? 'corallo' : 'menta') + '" data-r="1">' + esc(o.si || 'Sì') + '</button></div></div>';
      $ov.onclick = function (e) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        $ov.hidden = true; $ov.innerHTML = ''; $ov.onclick = null;
        res(b.dataset.r === '1');
      };
    });
  }

  function focusCampo(id) {
    setTimeout(function () { var el = document.querySelector('[data-campo="' + id + '"]'); if (el) el.focus(); }, 30);
  }

  // ─── Disegno delle schermate ────────────────────────────
  function barra(titolo, conAnnulla) {
    return '<div class="barra">' +
      '<button class="tondo" data-a="' + (vista === 'gioco' ? 'menu' : 'home') + '" aria-label="Torna alla home">' + (vista === 'gioco' ? '⌂' : '←') + '</button>' +
      '<div class="titolo">' + titolo + '</div>' +
      '<button class="tondo" data-a="suono" aria-label="' + (pref.suono ? 'Disattiva suoni' : 'Attiva suoni') + '">' + (pref.suono ? '🔊' : '🔇') + '</button>' +
      (conAnnulla ? '<button class="tondo" data-a="annulla" aria-label="Annulla ultima mossa"' + (H.length ? '' : ' disabled') + '>↶<span class="mini">Annulla</span></button>' : '') +
      '</div>';
  }

  function vHome() {
    var r = '';
    if (G && G.schermo !== 'vittoria') {
      var chi = rispondono(G);
      r = '<button class="btn menta col" data-a="riprendi">▶ Riprendi partita<small>Turno ' + G.turno + ' · tocca a ' + esc(chi.titolo) + '</small></button>';
    }
    return '<section class="schermo">' +
      '<div class="barra"><span style="flex:1"></span><button class="tondo" data-a="suono" aria-label="Suoni">' + (pref.suono ? '🔊' : '🔇') + '</button></div>' +
      '<div class="logo">' + ondina('felice') + '<h1 class="nome-gioco">Stessa<br>Onda!</h1>' +
      '<p class="motto">Rispondete insieme.<br>Senza mettervi d\'accordo.</p></div>' +
      '<div class="piede">' +
      '<button class="btn giallo enorme" data-a="nuova">Nuova partita</button>' + r +
      '<button class="btn" data-a="regole">Regole</button>' +
      (archivio.ok ? '' : '<p class="nota bianco centro">Questo browser non permette di salvare: si gioca lo stesso, ma la partita non verrà ricordata se chiudi.</p>') +
      '</div></section>';
  }

  function vRegole() {
    return '<section class="schermo">' + barra('Regole', false) +
      '<div class="riquadro regole">' +
      '<h2>🎯 Lo scopo</h2><p style="margin:0">Dire <b>la stessa risposta</b> dei compagni, nello stesso momento, senza mettersi d\'accordo.</p>' +
      '<h2>👥 Chi gioca</h2><ul><li>2 o più squadre da 2-3 persone. A turno risponde una squadra.</li>' +
      '<li>Un <b>avversario</b> tiene il telefono e legge la carta ad alta voce.</li>' +
      '<li>In 3 giocatori: a rotazione uno legge e gli altri due rispondono. I punti incassati vanno a entrambi.</li></ul>' +
      '<h2>🔁 Il turno</h2><ol><li>Chi legge preme <b>Via!</b>: parte il 3-2-1.</li>' +
      '<li>Allo zero i compagni dicono la risposta <b>tutti insieme</b>.</li>' +
      '<li>Chi legge preme <b>Uguale</b> o <b>Diversa</b>.</li></ol>' +
      '<h2>⭐ I punti</h2><ul><li>Facile 1 punto, Media 2, Difficile 3.</li>' +
      '<li><b>Uguale</b>: i punti vanno nella serie. Scegliete: <b>Mi fermo</b> (incassate e passate il turno) o <b>Rischio</b> (nuova carta).</li>' +
      '<li><b>Diversa</b>: perdete i punti della serie (non quelli già incassati) e il turno passa.</li>' +
      '<li>Ogni squadra può <b>saltare 2 carte</b> a partita. In 3 giocatori: 2 salti per ogni coppia.</li></ul>' +
      '<h2>🏆 Chi vince</h2><p style="margin:0">Chi incassa per primo 7 punti (oppure 10 o 15). In 3 giocatori, se i due che rispondono arrivano insieme all\'obiettivo, vincono insieme.</p>' +
      '<h2>✋ Tocco sbagliato?</h2><p style="margin:0">Premi <b>↶ Annulla</b> in alto: torna indietro di una mossa.</p>' +
      '<h2>📲 Installala</h2><ul><li><b>iPhone (Safari):</b> tasto Condividi → <i>Aggiungi alla schermata Home</i>.</li>' +
      '<li><b>Android (Chrome):</b> menu ⋮ → <i>Installa app</i> o <i>Aggiungi a schermata Home</i>.</li></ul>' +
      '<p class="nota" style="margin-top:8px">Dopo la prima apertura funziona anche senza internet. Nessun account, nessuna pubblicità: la partita resta solo su questo telefono.</p>' +
      '</div>' +
      '<div class="piede"><button class="btn giallo" data-a="home">Ho capito!</button></div></section>';
  }

  function vPrep() {
    var b = pref.bozza, h = '';
    h += '<div class="riquadro"><h2>Come giocate?</h2><div class="seg">' +
      '<button data-a="modo" data-v="squadre" aria-pressed="' + (b.modo === 'squadre') + '">👥 A squadre</button>' +
      '<button data-a="modo" data-v="trio" aria-pressed="' + (b.modo === 'trio') + '">🔺 In 3</button></div></div>';

    if (b.modo === 'squadre') {
      h += '<div class="riquadro"><h2>Squadre e giocatori</h2>';
      b.squadre.forEach(function (s, i) {
        h += '<div class="squadra"><div class="riga" style="margin-top:0">' +
          '<input class="campo nome-squadra" data-campo="sq-nome-' + i + '" value="' + esc(s.nome) + '" maxlength="18" placeholder="Nome squadra" autocomplete="off" aria-label="Nome squadra ' + (i + 1) + '">' +
          (b.squadre.length > 2 ? '<button class="x" data-a="tog-squadra" data-i="' + i + '" aria-label="Togli squadra">🗑</button>' : '') + '</div>';
        s.giocatori.forEach(function (gn, j) {
          h += '<div class="riga"><input class="campo" data-campo="sq-g-' + i + '-' + j + '" value="' + esc(gn) + '" maxlength="16" placeholder="Giocatore ' + (j + 1) + '" autocomplete="off" enterkeyhint="next" aria-label="Giocatore ' + (j + 1) + ' di ' + esc(s.nome) + '">' +
            (s.giocatori.length > 2 ? '<button class="x" data-a="tog-giocatore" data-i="' + i + '" data-j="' + j + '" aria-label="Togli giocatore">✕</button>' : '') + '</div>';
        });
        if (s.giocatori.length < 3) h += '<button class="link" data-a="agg-giocatore" data-i="' + i + '">+ 3° giocatore</button>';
        h += '</div>';
      });
      if (b.squadre.length < MAX_SQUADRE) h += '<button class="btn piccolo" style="margin-top:12px" data-a="agg-squadra">+ Aggiungi squadra</button>';
      h += '</div>';
    } else {
      h += '<div class="riquadro"><h2>I tre giocatori</h2><p class="nota">A turno uno legge e gli altri due rispondono.</p>';
      b.trio.forEach(function (n, i) {
        h += '<div class="riga"><input class="campo" data-campo="trio-' + i + '" value="' + esc(n) + '" maxlength="16" placeholder="Giocatore ' + (i + 1) + '" autocomplete="off" enterkeyhint="next" aria-label="Giocatore ' + (i + 1) + '"></div>';
      });
      h += '</div>';
    }

    h += '<div class="riquadro"><h2>Punti per vincere</h2><div class="seg">' +
      [7, 10, 15].map(function (v) { return '<button data-a="obiettivo" data-v="' + v + '" aria-pressed="' + (b.obiettivo === v) + '">' + v + '</button>'; }).join('') +
      '</div></div>';

    h += '<div class="riquadro"><h2>Categorie</h2><div class="chips">' +
      CATEGORIE.map(function (c) {
        var on = b.categorie.indexOf(c.id) >= 0;
        return '<button class="chip' + (c.id === 'piccanti' ? ' spicy' : '') + '" data-a="cat" data-v="' + c.id + '" aria-pressed="' + on + '">' + c.emoji + ' ' + esc(c.nome) + '</button>';
      }).join('') + '</div>' +
      '<p class="nota" style="margin-top:10px">' + idonee(b.categorie).length + ' carte nel mazzo</p></div>';

    if (errorePrep) h += '<div class="errore">' + esc(errorePrep) + '</div>';

    return '<section class="schermo">' + barra('Preparazione', false) + h +
      '<div class="piede"><button class="btn giallo enorme" data-a="avvia">Si gioca! ▶</button></div></section>';
  }

  function vPassa() {
    var r = rispondono(G);
    var membri = G.modo === 'squadre' ? '<p class="membri">' + esc(elenco(r.membri)) + '</p>' : '';
    return '<section class="schermo">' + barra('Turno ' + G.turno, true) +
      '<div class="passa">' + ondina('wow') +
      '<p class="etichetta">Passa il telefono a</p><p class="grande-nome">' + esc(G.lettore) + '</p>' +
      '<p class="etichetta">che legge per</p><p class="medio-nome">' + esc(r.titolo) + '</p>' + membri +
      '</div>' +
      '<div class="riquadro"><p class="nota" style="opacity:1">📣 Leggi la carta ad alta voce, poi premi <b>Via!</b> Allo zero rispondono tutti insieme. Si vince a <b>' + G.obiettivo + ' punti</b>.</p></div>' +
      '<div class="piede"><button class="btn giallo enorme" data-a="inizia-turno">Sono io: mostra la carta</button></div></section>';
  }

  function dimensioneTesto(t) {
    var n = t.length;
    if (n <= 22) return 'min(3rem, 12.5vw)';
    if (n <= 34) return 'min(2.6rem, 11vw)';
    if (n <= 48) return 'min(2.3rem, 9.6vw)';
    return 'min(2rem, 8.4vw)';
  }

  function vCarta() {
    var q = DOMANDE[G.carta], c = cat(q.categoria), r = rispondono(G);
    var pall = '<span class="pallini">' + [1, 2, 3].map(function (i) { return '<i class="' + (i <= q.difficolta ? 'on' : '') + '"></i>'; }).join('') + '</span>';
    var info = '';
    if (G.serie > 0) info = '<span class="pill">🔥 In ballo: ' + punti(G.serie) + '</span>';
    info += '<span class="pill chiaro">Rispondono: ' + esc(r.titolo) + '</span>';
    var piede;
    if (G.fase === 'pronta') {
      piede = '<button class="btn giallo enorme" data-a="via">Via! 3 · 2 · 1</button>' +
        '<button class="btn piccolo" data-a="salta"' + (r.salti > 0 ? '' : ' disabled') + '>⏭ Salta carta <span style="opacity:.7">(' + (r.salti > 0 ? (r.salti === 1 ? 'resta 1' : 'restano ' + r.salti) : 'finiti') + ')</span></button>';
    } else {
      var bl = Date.now() < bloccoGiudizio ? ' disabled' : '';
      piede = '<p class="bianco centro" style="margin:0;font-size:1.2rem;font-weight:900">Le risposte erano…</p>' +
        '<div class="coppia"><button class="btn menta btn-giudizio" data-a="uguale"' + bl + '><span class="ico">✓</span>Uguale</button>' +
        '<button class="btn corallo btn-giudizio" data-a="diversa"' + bl + '><span class="ico">✗</span>Diversa</button></div>' +
        '<button class="btn fantasma piccolo" data-a="rifai-conto">Non erano pronti? Rifai il 3-2-1</button>';
    }
    return '<section class="schermo">' + barra('Turno ' + G.turno + (G.carteSerie ? ' · carta ' + (G.carteSerie + 1) : ''), true) +
      '<div class="carta" style="--cat:' + c.col + '">' +
      '<div class="carta-testa"><span class="cat">' + c.emoji + ' ' + esc(c.nome) + '</span>' +
      '<span class="diff">' + pall + DIFF[q.difficolta] + ' · ' + punti(q.difficolta) + '</span></div>' +
      '<div class="domanda" style="--fs:' + dimensioneTesto(q.testo) + '">' + esc(q.testo) + '</div>' +
      '<div class="in-ballo">' + info + '</div></div>' +
      '<div class="piede">' + piede + '</div></section>';
  }

  function vScelta() {
    var ent = entita(G), idx = indiciPunti(G), r = rispondono(G);
    var vince = idx.some(function (i) { return ent[i].punti + G.serie >= G.obiettivo; });
    var dove;
    if (G.modo === 'squadre') {
      dove = 'Fermandovi, <b>' + esc(r.titolo) + '</b> arriva a <b>' + (ent[G.cur].punti + G.serie) + '/' + G.obiettivo + '</b>.';
    } else {
      dove = 'Fermandovi: ' + idx.map(function (i) { return '<b>' + esc(ent[i].nome) + '</b> ' + (ent[i].punti + G.serie) + '/' + G.obiettivo; }).join(' · ') + '.';
    }
    var consiglio = vince
      ? '<div class="consiglio vince">🏆 Se vi fermate adesso <b>vincete!</b></div>'
      : '<div class="consiglio">' + dove + '<br>Se rischiate e sbagliate, perdete ' + iPunti(G.serie) + ' in ballo.</div>';
    return '<section class="schermo">' + barra('Turno ' + G.turno, true) +
      '<div class="scelta-centro">' + ondina('felice') +
      '<p class="medio-nome">Uguale! +' + punti(G.esito ? G.esito.punti : 0) + '</p>' +
      '<p class="etichetta" style="margin:0">Punti in ballo</p><p class="grosso-punti">' + G.serie + '</p>' + consiglio + '</div>' +
      '<div class="piede">' +
      '<button class="btn menta enorme col" data-a="fermo">✋ Mi fermo<small>incasso ' + punti(G.serie) + ' e passo il turno</small></button>' +
      '<button class="btn corallo enorme col" data-a="rischio">🎲 Rischio<small>nuova carta</small></button>' +
      '</div></section>';
  }

  function listaClassifica(evidenzia, compatta) {
    var ent = entita(G).map(function (e, i) { return { e: e, i: i }; });
    ent.sort(function (a, b) { return b.e.punti - a.e.punti || a.i - b.i; });
    var salti = function (i) { return G.modo === 'squadre' ? G.squadre[i].salti : null; };
    return '<ol class="classifica' + (compatta ? ' compatta' : '') + '">' + ent.map(function (x, k) {
      var sotto = G.modo === 'squadre' ? esc(elenco(x.e.giocatori)) + ' · salti: ' + salti(x.i) : '';
      var perc = Math.min(100, Math.round(x.e.punti / G.obiettivo * 100));
      return '<li class="' + (evidenzia.indexOf(x.i) >= 0 ? 'attiva' : '') + '"><div class="cl-riga"><span class="pos">' + (k + 1) + '</span>' +
        '<span class="cl-nome">' + esc(x.e.nome) + (sotto ? '<small>' + sotto + '</small>' : '') + '</span>' +
        '<span class="cl-punti">' + x.e.punti + '<small>/' + G.obiettivo + '</small></span></div>' +
        '<div class="barra-prog"><span style="width:' + perc + '%"></span></div></li>';
    }).join('') + '</ol>';
  }

  function vClassifica() {
    var e = G.esito || { tipo: 'persi', punti: 0, chi: [] }, r = rispondono(G), banner;
    if (e.tipo === 'incassati') {
      banner = '<div class="esito bene">' + ondina('felice') + '<div class="txt"><b>+' + punti(e.punti) + (e.punti === 1 ? ' incassato!' : ' incassati!') + '</b>' + esc(r.titolo) + (G.modo === 'trio' ? ' mettono' : ' mette') + ' al sicuro la serie.</div></div>';
    } else {
      banner = '<div class="esito male">' + ondina('triste') + '<div class="txt"><b>Diversa!</b>' +
        (e.punti > 0 ? (e.punti === 1 ? 'Perso l\'unico punto in ballo.' : 'Persi i ' + e.punti + ' punti in ballo.') : 'Niente punti in questo turno.') + '</div></div>';
    }
    var prossimi = (function () {
      var c = (G.cur + 1) % quanti(G);
      if (G.modo === 'squadre') return G.squadre[c].nome;
      return elenco(G.giocatori.filter(function (_, i) { return i !== c; }).map(function (p) { return p.nome; }));
    })();
    return '<section class="schermo">' + barra('Classifica', true) + banner +
      listaClassifica(e.chi || []) +
      '<div class="piede"><p class="bianco centro nota" style="opacity:1">Prossimo turno: <b>' + esc(prossimi) + '</b></p>' +
      '<button class="btn giallo enorme" data-a="prossimo">Prossimo turno ▶</button></div></section>';
  }

  function vVittoria() {
    var ent = entita(G), nomi = G.vincitori.map(function (i) { return ent[i].nome; });
    var titolo = nomi.length > 1 ? 'Vincono insieme' : 'Vince';
    var membri = G.modo === 'squadre' ? '<p class="membri">' + esc(elenco(ent[G.vincitori[0]].giocatori)) + '</p>' : '';
    return '<section class="schermo"><canvas id="coriandoli"></canvas>' + barra('Fine partita', true) +
      '<div class="vittoria"><div class="corona">👑</div>' + ondina('felice') +
      '<p class="etichetta">' + titolo + '</p><p class="grande-nome">' + esc(elenco(nomi)) + '</p>' + membri +
      '<p class="bianco" style="margin:4px 0 0;font-size:1.1rem">Siete proprio sulla stessa onda!</p></div>' +
      listaClassifica(G.vincitori, true) +
      '<div class="piede" style="position:relative;z-index:6">' +
      '<button class="btn giallo enorme" data-a="rivincita">🔁 Rivincita</button>' +
      '<button class="btn" data-a="fine-nuova">Nuova partita</button></div></section>';
  }

  // ─── Coriandoli ─────────────────────────────────────────
  var animCoriandoli = null;
  function coriandoli() {
    var cv = document.getElementById('coriandoli');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = cv.width = innerWidth * dpr, Hh = cv.height = innerHeight * dpr;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    var colori = ['#FFD23F', '#FF5A5F', '#2ED996', '#3AB0FF', '#FF8FB1', '#fff'];
    var pezzi = [];
    for (var i = 0; i < 140; i++) pezzi.push({
      x: Math.random() * W, y: -Math.random() * Hh, w: (6 + Math.random() * 8) * dpr, h: (8 + Math.random() * 10) * dpr,
      vy: (2 + Math.random() * 3) * dpr, vx: (Math.random() - .5) * 2 * dpr, a: Math.random() * 6, va: (Math.random() - .5) * .3,
      c: colori[i % colori.length]
    });
    var inizio = performance.now();
    (function giro(t) {
      if (!document.body.contains(cv)) { animCoriandoli = null; return; }
      ctx.clearRect(0, 0, W, Hh);
      var vivo = t - inizio < 7000;
      pezzi.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.a += p.va;
        if (p.y > Hh + 20 && vivo) { p.y = -20; p.x = Math.random() * W; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a)));
        ctx.restore();
      });
      if (vivo || pezzi.some(function (p) { return p.y < Hh + 20; })) animCoriandoli = requestAnimationFrame(giro);
      else animCoriandoli = null;
    })(inizio);
  }

  function render() {
    if (animCoriandoli) { cancelAnimationFrame(animCoriandoli); animCoriandoli = null; }
    var html;
    if (vista === 'gioco' && G) {
      html = { passa: vPassa, carta: vCarta, scelta: vScelta, classifica: vClassifica, vittoria: vVittoria }[G.schermo]();
    } else {
      if (vista === 'gioco') vista = 'home';
      html = { home: vHome, prep: vPrep, regole: vRegole }[vista]();
    }
    var stessaSchermata = $app.getAttribute('data-s') === (vista + (G ? G.schermo : ''));
    $app.innerHTML = html;
    $app.setAttribute('data-s', vista + (G ? G.schermo : ''));
    if (stessaSchermata) { var s = $app.querySelector('.schermo'); if (s) s.style.animation = 'none'; }
    else window.scrollTo(0, 0);
    tieniAcceso(vista === 'gioco');
    if (vista === 'gioco' && G && G.schermo === 'vittoria') coriandoli();
  }

  // ─── Eventi ─────────────────────────────────────────────
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    if (!b || b.disabled || contando) return;
    var f = azioni[b.dataset.a];
    if (f) f(b);
  });
  $app.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-campo'); if (!k) return;
    var v = e.target.value, p = k.split('-'), b = pref.bozza;
    if (p[0] === 'trio') b.trio[+p[1]] = v;
    else if (p[1] === 'nome') b.squadre[+p[2]].nome = v;
    else if (p[1] === 'g') b.squadre[+p[2]].giocatori[+p[3]] = v;
    salvaPref();
  });
  $app.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.matches('.campo')) return;
    var campi = Array.prototype.slice.call($app.querySelectorAll('.campo')), i = campi.indexOf(e.target);
    e.preventDefault();
    if (campi[i + 1]) campi[i + 1].focus(); else e.target.blur();
  });

  // ─── Avvio ──────────────────────────────────────────────
  carica();
  render();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  }

  // Per i test automatici
  window.__stessaOnda = { stato: function () { return G; }, storia: function () { return H.length; }, domande: DOMANDE };
})();
