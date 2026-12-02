// Probe-Launcher: Kann das Klassentool in einer Scriptable-WebView laufen?
//
// Einrichtung (einmalig):
//   1. Dieses Skript in Scriptable anlegen (neues Skript, Inhalt einfügen) – Name egal, z. B. "KT-Probe".
//   2. Für Test 2 muss Scriptable an die Projektdateien kommen. Zwei Wege:
//      a) Scriptable → Einstellungen → Datei-Lesezeichen → Ordner "Klassentool" (iCloud Drive/Documents/
//         Coden/Klassentool) hinzufügen und als Namen "Klassentool" vergeben. (Empfohlen: immer aktueller Stand.)
//      b) Oder index.html, karten.html, zufall.html nach iCloud Drive/Scriptable/Klassentool/ kopieren.
//   3. Skript starten, Test im Menü wählen.
//
// Tests:
//   1) Selbsttest-Seite   – prüft localStorage-Dauerhaftigkeit, Dialoge, Download/Teilen, iframe, Brücke Seite → Scriptable
//   2) Klassentool        – lädt die echte index.html per loadFile, meldet beim Start/Schließen den localStorage-Stand
//   3) Erinnerungen-Test  – legt eine Test-Erinnerung an und löscht sie sofort wieder
//
// Wichtig für Test 1: Mindestens ZWEIMAL starten. Erst der zweite Start zeigt, ob localStorage hält.
// Die Ergebnisse stehen am Ende in einem Dialog und in iCloud Drive/Scriptable/Klassentool-Probe/probe-ergebnis.txt.

const fm = FileManager.iCloud();
const probeOrdner = fm.joinPath(fm.documentsDirectory(), "Klassentool-Probe");
if (!fm.fileExists(probeOrdner)) fm.createDirectory(probeOrdner);
const brueckenLog = [];

// ---------- gemeinsame Helfer ----------

function holen(pfad) {
  try { fm.downloadFileFromiCloud(pfad); } catch (e) {}
}

// "ktbridge://…" ist die Brücke Seite → Scriptable (Navigation wird abgefangen, nicht ausgeführt).
function brueckeEinrichten(wv) {
  try {
    wv.shouldAllowRequest = (req) => {
      const u = String(req.url);
      if (u.startsWith("ktbridge://")) {
        brueckenLog.push(u);
        // Rückkanal Scriptable → Seite, während die WebView offen ist.
        try {
          const p = wv.evaluateJavaScript("window.bridgeAck && window.bridgeAck(" + JSON.stringify(u) + ")", false);
          if (p && p.catch) p.catch(() => {});
        } catch (e) {}
        return false;
      }
      return true;
    };
    return true;
  } catch (e) {
    brueckenLog.push("shouldAllowRequest nicht verfügbar: " + e);
    return false;
  }
}

async function zeigen(titel, text) {
  try { fm.writeString(fm.joinPath(probeOrdner, "probe-ergebnis.txt"), titel + "\n\n" + text); } catch (e) {}
  const a = new Alert();
  a.title = titel;
  a.message = text;
  a.addAction("OK");
  await a.present();
}

// ---------- Test 1: Selbsttest-Seite ----------

function seiteHTML() {
  /*SEITE-START*/
  return `<!doctype html><html lang="de"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>WebView-Selbsttest</title>
<style>
  body { font: 16px -apple-system, sans-serif; padding: 18px; background: #fafafa; color: #222; }
  h1 { font-size: 18px; margin: 0 0 12px; }
  h2 { font-size: 14px; margin: 18px 0 6px; opacity: .6; text-transform: uppercase; letter-spacing: .04em; }
  .z { padding: 8px 0; border-bottom: 1px solid #ddd; }
  .ok { color: #0a7d28; } .no { color: #c0262d; } .q { color: #8a6d00; }
  button { font: inherit; padding: 10px 14px; margin: 4px 6px 4px 0; border-radius: 8px; border: 1px solid #888; background: #fff; }
  iframe { width: 100%; height: 48px; border: 1px solid #ccc; background: #fff; }
</style></head><body>
<h1>Scriptable-WebView: Selbsttest</h1>
<h2>Automatisch</h2>
<div id="auto"></div>
<h2>Von Hand antippen</h2>
<div id="hand"></div>
<div>
  <button id="b-alert">alert()</button>
  <button id="b-confirm">confirm()</button>
  <button id="b-prompt">prompt()</button>
  <button id="b-dl">Download (a.download)</button>
  <button id="b-share">Teilen (navigator.share)</button>
  <button id="b-bridge">Brücke → Scriptable</button>
</div>
<h2>iframe (relativ ./probe-frame.html)</h2>
<iframe id="frame" src="./probe-frame.html"></iframe>
<script>
  var erg = {};
  function z(box, id, status, text) {
    erg[id] = { status: status, text: text };
    var el = document.getElementById("z-" + id);
    if (!el) { el = document.createElement("div"); el.id = "z-" + id; el.className = "z"; document.getElementById(box).appendChild(el); }
    el.className = "z " + status;
    el.textContent = (status === "ok" ? "✓ " : status === "no" ? "✗ " : "? ") + id + ": " + text;
  }

  // localStorage / IndexedDB / Service Worker
  try {
    var n = parseInt(localStorage.getItem("probe_zaehler") || "0", 10);
    localStorage.setItem("probe_zaehler", String(n + 1));
    localStorage.setItem("probe_zeit", new Date().toISOString());
    if (n > 0) z("auto", "localStorage", "ok", "hält zwischen Starts (Zähler vorher: " + n + ")");
    else z("auto", "localStorage", "q", "schreibbar, aber erster Start – beim ZWEITEN Start prüfen, ob der Zähler > 0 ist");
  } catch (e) { z("auto", "localStorage", "no", "nicht nutzbar: " + e); }
  try {
    var r = indexedDB.open("probe");
    r.onsuccess = function () { z("auto", "indexedDB", "ok", "öffnet"); };
    r.onerror = function () { z("auto", "indexedDB", "no", "Fehler beim Öffnen"); };
  } catch (e) { z("auto", "indexedDB", "no", "nicht verfügbar: " + e); }
  z("auto", "serviceWorker", "serviceWorker" in navigator ? "ok" : "q",
    "serviceWorker" in navigator ? "API vorhanden" : "API fehlt (erwartet in WebView, App braucht ihn hier nicht)");
  z("auto", "origin", "q", location.href);
  try {
    var f = new File(["x"], "t.json", { type: "application/json" });
    z("auto", "share-API", navigator.canShare && navigator.canShare({ files: [f] }) ? "ok" : "q",
      navigator.canShare ? "canShare(files) = " + navigator.canShare({ files: [f] }) : "navigator.canShare fehlt");
  } catch (e) { z("auto", "share-API", "q", "Prüfung fehlgeschlagen: " + e); }

  // iframe-Test: probe-frame.html meldet sich per postMessage
  var frameOk = false;
  window.addEventListener("message", function (ev) {
    if (ev.data === "frame-ok") { frameOk = true; z("auto", "iframe", "ok", "relative Datei geladen, postMessage kommt an"); }
  });
  setTimeout(function () { if (!frameOk) z("auto", "iframe", "no", "keine Antwort nach 2 s – relative Dateien (zufall.html/karten.html) werden nicht geladen"); }, 2000);

  // Manuelle Tests
  function messen(id, fn) {
    var t0 = Date.now();
    var wert;
    try { wert = fn(); } catch (e) { z("hand", id, "no", "Fehler: " + e); return; }
    var ms = Date.now() - t0;
    var sofort = ms < 40;
    z("hand", id, sofort ? "no" : "ok",
      "Rückgabe " + JSON.stringify(wert) + " nach " + ms + " ms" +
      (sofort ? " – kam sofort zurück, Dialog wurde vermutlich NICHT angezeigt" : " – Dialog war sichtbar"));
  }
  document.getElementById("b-alert").onclick = function () { messen("alert", function () { alert("Test-Alert"); return "undefined"; }); };
  document.getElementById("b-confirm").onclick = function () { messen("confirm", function () { return confirm("Bestätigen?"); }); };
  document.getElementById("b-prompt").onclick = function () { messen("prompt", function () { return prompt("Tippe etwas:", "Vorgabe"); }); };
  document.getElementById("b-dl").onclick = function () {
    try {
      var blob = new Blob(['{"probe":true}'], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = "probe.json";
      document.body.appendChild(a); a.click(); a.remove();
      z("hand", "download", "q", "ausgelöst – ist ein Speichern-/Teilen-Dialog erschienen? Wenn nein: funktioniert nicht");
    } catch (e) { z("hand", "download", "no", "Fehler: " + e); }
  };
  document.getElementById("b-share").onclick = function () {
    try {
      var file = new File(['{"probe":true}'], "probe.json", { type: "application/json" });
      navigator.share({ files: [file], title: "Probe" })
        .then(function () { z("hand", "share", "ok", "Teilen-Dialog abgeschlossen"); })
        .catch(function (e) { z("hand", "share", "no", "Abbruch/Fehler: " + e); });
    } catch (e) { z("hand", "share", "no", "nicht verfügbar: " + e); }
  };
  document.getElementById("b-bridge").onclick = function () {
    z("hand", "brücke", "q", "gesendet, warte auf Antwort von Scriptable …");
    location.href = "ktbridge://ping?zeit=" + Date.now();
    setTimeout(function () {
      if (erg["brücke"].status === "q") z("hand", "brücke", "q", "keine Antwort von Scriptable – Seite → Scriptable evtl. nur in eine Richtung (siehe Endergebnis)");
    }, 1500);
  };
  window.bridgeAck = function (u) { z("hand", "brücke", "ok", "Zweiweg-Brücke funktioniert, Antwort von Scriptable zu " + u); };

  function ergebnis() { return JSON.stringify(erg); }
</script>
</body></html>`;
  /*SEITE-ENDE*/
}

function rahmenHTML() {
  return `<!doctype html><meta charset="utf-8"><body style="font:14px -apple-system,sans-serif;margin:8px">
iframe geladen<script>parent.postMessage("frame-ok","*");</script>`;
}

async function test1() {
  const seite = fm.joinPath(probeOrdner, "probe.html");
  fm.writeString(seite, seiteHTML());
  fm.writeString(fm.joinPath(probeOrdner, "probe-frame.html"), rahmenHTML());
  const wv = new WebView();
  const bruecke = brueckeEinrichten(wv);
  await wv.loadFile(seite);
  await wv.present(true);
  let roh = "{}";
  try { roh = await wv.evaluateJavaScript("ergebnis()"); } catch (e) { roh = JSON.stringify({ auslesen: { status: "no", text: String(e) } }); }
  let erg = {};
  try { erg = JSON.parse(roh); } catch (e) {}
  const zeilen = Object.keys(erg).map(k => (erg[k].status === "ok" ? "✓ " : erg[k].status === "no" ? "✗ " : "? ") + k + ": " + erg[k].text);
  zeilen.push("✓ Rückgabe beim Schließen (evaluateJavaScript): ok");
  zeilen.push((bruecke ? "✓" : "✗") + " shouldAllowRequest vorhanden: " + bruecke);
  zeilen.push("Brücken-Aufrufe bei Scriptable angekommen: " + (brueckenLog.length ? brueckenLog.join(", ") : "keine"));
  await zeigen("Selbsttest", zeilen.join("\n"));
}

// ---------- Test 2: echtes Klassentool ----------

function klassentoolOrdner() {
  try {
    if (fm.bookmarkExists("Klassentool")) return fm.bookmarkedPath("Klassentool");
  } catch (e) {}
  const lokal = fm.joinPath(fm.documentsDirectory(), "Klassentool");
  return fm.fileExists(fm.joinPath(lokal, "index.html")) ? lokal : null;
}

const INSPEKTION = `(function () {
  var r = { titel: document.title, kinder: document.body ? document.body.children.length : -1, href: location.href };
  try {
    r.localStorage = Object.keys(localStorage).map(function (k) { return k + " (" + (localStorage.getItem(k) || "").length + " Zeichen)"; });
  } catch (e) { r.localStorage = "FEHLER: " + e; }
  r.fehler = window.__ktFehler || [];
  return JSON.stringify(r);
})()`;

const FEHLER_SAMMELN = `window.__ktFehler = window.__ktFehler || [];
window.addEventListener("error", function (e) { window.__ktFehler.push(String(e.message) + " @" + e.lineno); });
window.addEventListener("unhandledrejection", function (e) { window.__ktFehler.push("Promise: " + e.reason); });`;

async function test2() {
  const ordner = klassentoolOrdner();
  if (!ordner) {
    await zeigen("Klassentool nicht gefunden",
      "Weder ein Datei-Lesezeichen „Klassentool“ noch iCloud Drive/Scriptable/Klassentool/index.html vorhanden. Siehe Einrichtung oben im Skript.");
    return;
  }
  ["index.html", "karten.html", "zufall.html", "manifest.json"].forEach(d => holen(fm.joinPath(ordner, d)));
  const wv = new WebView();
  const bruecke = brueckeEinrichten(wv);
  await wv.loadFile(fm.joinPath(ordner, "index.html"));
  let start = "?", ende = "?";
  try {
    await wv.evaluateJavaScript(FEHLER_SAMMELN);
    start = await wv.evaluateJavaScript(INSPEKTION);
  } catch (e) { start = "Fehler: " + e; }
  await wv.present(true);
  try { ende = await wv.evaluateJavaScript(INSPEKTION); } catch (e) { ende = "Fehler: " + e; }
  await zeigen("Klassentool in WebView",
    "Ordner: " + ordner + "\n\nBEIM START (zeigt, ob Daten vom letzten Mal da sind):\n" + start +
    "\n\nBEIM SCHLIESSEN:\n" + ende +
    "\n\nSo auswerten: Eintrag in localStorage anlegen (z. B. Schüler), Skript schließen, neu starten. " +
    "Steht beim Start dieselbe Eintragsliste wie beim vorigen Schließen? Dann hält localStorage." +
    "\nshouldAllowRequest: " + bruecke);
}

// ---------- Test 3: Erinnerungen ----------

async function test3() {
  const z = [];
  try {
    const cal = await Calendar.defaultForReminders();
    z.push("✓ Zugriff gewährt, Standardliste: " + cal.title);
    const titel = "Klassentool-Probe (wird gleich gelöscht)";
    const r = new Reminder();
    r.title = titel;
    r.calendar = cal;
    r.save();
    z.push("✓ Erinnerung angelegt");
    const offen = await Reminder.allIncomplete([cal]);
    const gefunden = offen.find(x => x.title === titel);
    z.push((gefunden ? "✓" : "✗") + " wiedergefunden: " + !!gefunden);
    (gefunden || r).remove();
    z.push("✓ gelöscht");
  } catch (e) {
    z.push("✗ Fehler: " + e);
  }
  z.push("\nHinweis: getestet im Vordergrund. Ob das auch aus einem Widget heraus geht, ist damit nicht geklärt.");
  await zeigen("Erinnerungen-Test", z.join("\n"));
}

// ---------- Start ----------

const menue = new Alert();
menue.title = "Klassentool-Probe";
menue.message = "Welchen Test starten?";
menue.addAction("1 · Selbsttest-Seite");
menue.addAction("2 · Klassentool in WebView");
menue.addAction("3 · Erinnerungen-Test");
menue.addCancelAction("Abbrechen");
const wahl = await menue.presentSheet();
if (wahl === 0) await test1();
else if (wahl === 1) await test2();
else if (wahl === 2) await test3();
Script.complete();
