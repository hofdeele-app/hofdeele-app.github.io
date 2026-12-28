(function () {
  'use strict';
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location.replace(window.self.location.href); } catch (e) { /* fremder Rahmen */ }
    throw new Error('Hofdeele: Anzeige in fremdem Rahmen gesperrt');
  }
  var MERKER = 'hofdeele:startversuch';
  var gemeldet = false;
  var startbild = function () { return document.getElementById('hofdeele-startbild'); };
  function startFehlt(ms) {
    if (gemeldet) return;
    gemeldet = true;
    setTimeout(function () {
      var bild = startbild();
      if (!bild) return;
      var zuletzt = Date.now();
      try { zuletzt = Number(sessionStorage.getItem(MERKER)) || 0; sessionStorage.setItem(MERKER, String(Date.now())); } catch (e) { /* ohne Merker nicht von selbst laden */ }
      if (navigator.onLine !== false && Date.now() - zuletzt > 120000) { location.reload(); return; }
      var satz = bild.querySelector('.laden');
      var spur = bild.querySelector('.spur');
      if (spur) spur.remove();
      var warten = bild.querySelector('.warten');
      if (warten) warten.remove(); // hier folgt der genauere Satz
      if (satz) satz.textContent = navigator.onLine === false
        ? 'Keine Internetverbindung. Sobald Sie wieder Netz haben, geht es hier weiter.'
        : 'Hofdeele ist gerade nicht erreichbar. Ihre Daten sind sicher. Bitte versuchen Sie es in ein paar Minuten noch einmal.';
      var knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.textContent = 'Erneut versuchen';
      knopf.style.cssText = 'min-height:50px;padding:0 24px;border:0;border-radius:999px;font:700 17px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:var(--primaer);color:var(--bg);cursor:pointer;margin-top:8px';
      knopf.onclick = function () { location.reload(); };
      bild.appendChild(knopf);
      addEventListener('online', function () { location.reload(); });
    }, ms);
  }
  addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'SCRIPT') startFehlt(1500);
    else if (e.filename && e.filename.indexOf('/_expo/') >= 0) startFehlt(8000); // Programm bricht beim Start ab
  }, true);
  var jetzt = Date.now.bind(Date); // die Demo stellt die Uhr der Seite um, hier zählt die echte
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  var sw = navigator.serviceWorker;
  var uhr = 0;
  var sparsam = function () {
    var c = navigator.connection;
    return !!c && (!!c.saveData || /2g/.test(c.effectiveType || ''));
  };
  var ruhig = function (f) { if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 5000 }); else setTimeout(f, 200); };
  var spaeter = function (ms) { clearTimeout(uhr); uhr = setTimeout(function () { ruhig(function () { fragen(false); }); }, ms); };
  function fragen(neu) {
    sw.getRegistration('/').then(function (r) {
      var ziel = r && (r.waiting || r.active); // ein wartender neuer füllt seinen Vorrat schon, der bisherige gibt daraus
      if (!ziel) return;
      var kanal = new MessageChannel();
      spaeter(90000); // keine Antwort (alter Service Worker, vom Browser beendet): später noch einmal
      kanal.port1.onmessage = function (e) {
        clearTimeout(uhr);
        var ms = e.data && e.data.weiter;
        if (ms > 0) spaeter(Math.min(ms, 2147483647));
      };
      ziel.postMessage({ typ: 'vorrat', neu: neu, aktiv: !r.waiting, sparsam: sparsam() }, [kanal.port2]);
    }).catch(function () { /* Speicher gesperrt: ohne Vorrat weiter */ });
  }
  var AUS = 'hofdeele:sw-aus';
  function lebt(r, versuche) {
    return new Promise(function (f) {
      var kanal = new MessageChannel();
      var frist = setTimeout(function () { if (versuche > 1) f(lebt(r, versuche - 1)); else f(false); }, 10000);
      kanal.port1.onmessage = function () { clearTimeout(frist); f(true); };
      r.active.postMessage({ typ: 'unterwegs?' }, [kanal.port2]);
    });
  }
  function neueBauart() {
    return caches.keys().then(function (ks) {
      ks = ks.filter(function (k) { return k.indexOf('hofdeele-shell-') === 0; });
      return Promise.all(ks.map(function (k) { return caches.open(k).then(function (c) { return c.match('/__hofdeele-stand'); }); }));
    }).then(function (x) { return x.length > 0 && x.every(Boolean); });
  }
  function pruefen() {
    return sw.getRegistration('/').then(function (r) {
      if (!r || !r.active || r.active.state !== 'activated') return undefined;
      return neueBauart().then(function (neu) { return !neu || lebt(r, 3); }).then(function (ok) {
        if (ok) return undefined;
        try { localStorage.setItem(AUS, String(jetzt())); } catch (e) { /* dann eben ohne Pause */ }
        return r.unregister();
      });
    }).catch(function () { /* Speicher gesperrt */ });
  }
  function gesperrt() { try { return jetzt() - (Number(localStorage.getItem(AUS)) || 0) < 600000; } catch (e) { return false; } }
  var BUILD = (document.querySelector('meta[name="hofdeele-build"]') || { content: '' }).content;
  var versteckt = 0; var felder = []; var angetippt = '';
  var feld = function (e) { if (e.isTrusted && e.target && felder.indexOf(e.target) < 0) felder.push(e.target); };
  addEventListener('input', feld, true); addEventListener('change', feld, true);
  addEventListener('click', function (e) { if (e.isTrusted) setTimeout(function () { angetippt = location.pathname; }, 0); }, true);
  addEventListener('click', function () { var hier = location.pathname; setTimeout(function () { if (location.pathname !== hier) angetippt = ''; }, 1500); }, true);
  function angefangen(lange) {
    for (var i = 0; i < felder.length; i += 1) {
      var x = felder[i];
      if (x.isConnected && (x.type === 'checkbox' || x.type === 'radio' ? x.checked : x.value || x.isContentEditable)) return true;
      if (!x.isConnected && !lange && location.pathname !== '/') return true; // Feld gerade nicht aufgebaut, Inhalt kann in der App noch leben
    }
    if (angetippt && angetippt === location.pathname && location.pathname !== '/' && !lange) return true;
    var frage = new Event('beforeunload', { cancelable: true }); // laufendes Speichern meldet sich hier
    dispatchEvent(frage);
    return frage.defaultPrevented;
  }
  function zurueck(weg) {
    if (!BUILD || navigator.onLine === false) return;
    fetch('/version.json', { cache: 'no-store' }).then(function (a) { return a.ok ? a.json() : {}; }).then(function (v) {
      if (!v.build || v.build === BUILD || document.visibilityState !== 'visible' || angefangen(weg > 12 * 3600000)) return;
      if (sessionStorage.getItem('hofdeele:erneuert') === v.build) return;
      sessionStorage.setItem('hofdeele:erneuert', v.build);
      location.reload();
    }).catch(function () { /* ohne Netz: beim nächsten Mal */ });
  }
  addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { versteckt = jetzt(); return; }
    var weg = versteckt ? jetzt() - versteckt : 0; versteckt = 0;
    if (weg > 600000) zurueck(weg);
  });
  var begonnen = false;
  var beobachten = function (w) { if (w) w.addEventListener('statechange', function () { if (w.state === 'installed') fragen(true); }); };
  var anmelden = function () {
    if (gesperrt()) return;
    sw.register('/sw.js', { scope: '/' }).then(function (r) {
      if (r.active && !sw.controller) r.update().catch(function () { /* nächster Besuch */ });
      beobachten(r.installing);
      r.addEventListener('updatefound', function () { beobachten(r.installing); });
      return sw.ready;
    }).then(function () { fragen(true); pruefen(); }).catch(function () { /* nächster Besuch */ });
  };
  var beginnen = function () { if (!begonnen) { begonnen = true; anmelden(); } };
  addEventListener('load', function () {
    setTimeout(beginnen, 8000);
    addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') beginnen(); });
    sw.addEventListener('controllerchange', function () { if (begonnen) fragen(true); });
  });
})();
