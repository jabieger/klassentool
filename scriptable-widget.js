// Abhak-Liste als Widget für Scriptable (iPad / iPhone)
// Das Widget zeigt die offenen Punkte zuerst, erledigte darunter durchgestrichen.
// Tippen auf das Widget öffnet die Liste: Kästchen antippen zum Abhaken,
// unten neue Punkte eintragen, Eingabetaste fügt den nächsten an.
// Gespeichert wird beim Schließen (wegwischen oder "Schließen").
// Mehrere Listen: im Widget-Feld "Parameter" einen Namen eintragen, z. B. "Einkauf".
//
// NEU: Parameter "Klassentool" zeigt die noch nicht komplett abgehakten Checklisten
// aus dem Klassentool. Die Daten kommen per Button "📌 Ans Widget" aus dem Klassentool
// (öffnet kurz Scriptable, legt die Daten in iCloud ab).

const PAPIER = "#FCE77D";
const TINTE = "#3B3415";

// Optional: Adresse des Klassentools. Wenn eingetragen, öffnet ein Tipp auf das
// Klassentool-Widget die Seite im Browser (z. B. "https://…/index.html").
const KLASSENTOOL_URL = "";

const fm = FileManager.iCloud();
const ordner = fm.joinPath(fm.documentsDirectory(), "Notizen");
if (!fm.fileExists(ordner)) fm.createDirectory(ordner);

const name = (
  (args.queryParameters && args.queryParameters.note) ||
  args.widgetParameter ||
  "Liste"
).trim();
const klassentoolModus = name.toLowerCase() === "klassentool";
const datei = fm.joinPath(ordner, name + ".json");
const alteNotiz = fm.joinPath(ordner, name + ".txt");
const ktDatei = fm.joinPath(ordner, "Klassentool-Daten.json");

function laden(pfad) {
  try { fm.downloadFileFromiCloud(pfad); } catch (e) {}
  return fm.readString(pfad) || "";
}

// ---------- Klassentool-Checklisten ----------

// Nimmt die vom Klassentool gesendeten Daten entgegen, prüft sie und legt sie ab.
function ktSpeichern(roh) {
  const d = JSON.parse(roh);
  if (!d || d.format !== "klassentool-checklisten" || !Array.isArray(d.listen)) {
    throw new Error("Unbekanntes Datenformat");
  }
  const sauber = {
    stand: String(d.stand || new Date().toISOString()),
    listen: d.listen.map(l => ({
      klasse: String(l.klasse || ""),
      name: String(l.name || ""),
      offen: Number(l.offen) || 0,
      gesamt: Number(l.gesamt) || 0
    }))
  };
  fm.writeString(ktDatei, JSON.stringify(sauber, null, 1));
  return sauber;
}

function ktLesen() {
  if (!fm.fileExists(ktDatei)) return null;
  try {
    const d = JSON.parse(laden(ktDatei));
    return d && Array.isArray(d.listen) ? d : null;
  } catch (e) { return null; }
}

function ktWidget() {
  const daten = ktLesen();
  const groesse = config.widgetFamily || "medium";
  const schrift = { small: 13, medium: 15, large: 17, extraLarge: 19 }[groesse] || 15;
  const maxZeilen = { small: 4, medium: 4, large: 11, extraLarge: 11 }[groesse] || 4;
  const klein = groesse === "small";

  const w = new ListWidget();
  w.backgroundColor = new Color(PAPIER);
  w.setPadding(14, 16, 14, 16);
  if (KLASSENTOOL_URL) w.url = KLASSENTOOL_URL;
  // Etwa alle 15 Minuten neu laden lassen (iOS entscheidet den Zeitpunkt selbst).
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  const kopf = w.addStack();
  kopf.centerAlignContent();
  const titel = kopf.addText("Klassentool");
  titel.font = Font.semiboldSystemFont(schrift - 3);
  titel.textColor = new Color(TINTE, 0.55);
  kopf.addSpacer();
  if (daten && daten.listen.length) {
    const z = kopf.addText(daten.listen.length + " offen");
    z.font = Font.mediumSystemFont(schrift - 3);
    z.textColor = new Color(TINTE, 0.55);
  }
  w.addSpacer(8);

  if (!daten) {
    const t = w.addText("Noch keine Daten. Im Klassentool „📌 Ans Widget“ tippen.");
    t.font = Font.mediumSystemFont(schrift);
    t.textColor = new Color(TINTE, 0.55);
  } else if (!daten.listen.length) {
    const t = w.addText("Alles abgehakt ✓");
    t.font = Font.mediumSystemFont(schrift);
    t.textColor = new Color(TINTE, 0.55);
  } else {
    const liste = daten.listen.slice().sort((a, b) =>
      a.klasse.localeCompare(b.klasse, "de") || a.name.localeCompare(b.name, "de"));
    const zeigen = liste.length > maxZeilen ? liste.slice(0, maxZeilen - 1) : liste;
    for (const l of zeigen) {
      const zeile = w.addStack();
      zeile.centerAlignContent();
      const symbol = SFSymbol.named("square");
      symbol.applyFont(Font.mediumSystemFont(schrift));
      const bild = zeile.addImage(symbol.image);
      bild.imageSize = new Size(schrift + 2, schrift + 2);
      bild.tintColor = new Color(TINTE);
      zeile.addSpacer(8);
      const text = zeile.addText(klein ? l.name : l.klasse + " · " + l.name);
      text.font = Font.mediumSystemFont(schrift);
      text.textColor = new Color(TINTE);
      text.lineLimit = 1;
      zeile.addSpacer();
      const rest = zeile.addText(klein ? String(l.offen) : l.offen + " offen");
      rest.font = Font.mediumSystemFont(schrift - 2);
      rest.textColor = new Color(TINTE, 0.55);
      w.addSpacer(4);
    }
    if (liste.length > zeigen.length) {
      const mehr = w.addText("und " + (liste.length - zeigen.length) + " weitere");
      mehr.font = Font.mediumSystemFont(schrift - 3);
      mehr.textColor = new Color(TINTE, 0.55);
    }
  }

  w.addSpacer();
  if (daten && daten.stand) {
    const df = new DateFormatter();
    df.dateFormat = "dd.MM. HH:mm";
    const stand = w.addText("Stand " + df.string(new Date(daten.stand)));
    stand.font = Font.systemFont(schrift - 5);
    stand.textColor = new Color(TINTE, 0.4);
  }
  return w;
}

// ---------- Notiz-Liste (wie bisher) ----------

function lesen() {
  if (fm.fileExists(datei)) {
    try {
      const daten = JSON.parse(laden(datei));
      if (Array.isArray(daten)) return daten;
    } catch (e) {}
    return [];
  }
  // Übernimmt eine bestehende Notiz gleichen Namens: jede Zeile wird ein Punkt.
  if (fm.fileExists(alteNotiz)) {
    return laden(alteNotiz).split("\n").map(s => s.trim()).filter(Boolean)
      .map(text => ({ text, erledigt: false }));
  }
  return [];
}

function speichern(punkte) {
  fm.writeString(datei, JSON.stringify(punkte, null, 1));
}

function listeHTML(punkte) {
  return `<!doctype html><html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>
  html, body { margin: 0; min-height: 100%; background: ${PAPIER}; }
  body { font-family: -apple-system, sans-serif; color: ${TINTE}; padding: 22px 26px 40px; box-sizing: border-box; }
  header { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14px; }
  h1 { margin: 0; font-size: 15px; font-weight: 600; opacity: .55; }
  header button { font: inherit; font-size: 15px; color: ${TINTE}; opacity: .55;
                  background: none; border: 0; padding: 4px 0; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 14px; min-height: 44px; }
  .box { flex: none; width: 24px; height: 24px; border: 2px solid ${TINTE}; border-radius: 4px;
         background: transparent; padding: 0; position: relative; }
  .box[aria-pressed="true"] { background: ${TINTE}; }
  .box[aria-pressed="true"]::after { content: ""; position: absolute; left: 7px; top: 2px;
         width: 6px; height: 12px; border: solid ${PAPIER}; border-width: 0 3px 3px 0;
         transform: rotate(45deg); }
  input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; color: ${TINTE};
          font: 500 21px/1.3 -apple-system, sans-serif; padding: 8px 0; }
  li.erledigt input { text-decoration: line-through; opacity: .5; }
  li.neu .box { opacity: .3; }
  input::placeholder { color: ${TINTE}; opacity: .35; }
</style></head><body>
<header><h1 id="titel"></h1><button id="aufraeumen">Erledigte entfernen</button></header>
<ul id="liste"></ul>
<script>
  let punkte = ${JSON.stringify(punkte)};
  const liste = document.getElementById("liste");
  document.getElementById("titel").textContent = ${JSON.stringify(name)};

  function zeile(p, i) {
    const li = document.createElement("li");
    if (p.erledigt) li.className = "erledigt";
    const box = document.createElement("button");
    box.className = "box";
    box.setAttribute("aria-pressed", p.erledigt ? "true" : "false");
    box.addEventListener("click", () => { p.erledigt = !p.erledigt; zeichnen(); });
    const feld = document.createElement("input");
    feld.value = p.text;
    feld.enterKeyHint = "next";
    feld.addEventListener("input", () => { p.text = feld.value; });
    feld.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        punkte.splice(i + 1, 0, { text: "", erledigt: false });
        zeichnen(i + 1);
      } else if (e.key === "Backspace" && feld.value === "") {
        e.preventDefault();
        punkte.splice(i, 1);
        zeichnen(Math.max(0, i - 1));
      }
    });
    li.append(box, feld);
    return li;
  }

  function zeichnen(fokus) {
    liste.textContent = "";
    punkte.forEach((p, i) => liste.append(zeile(p, i)));
    const li = document.createElement("li");
    li.className = "neu";
    const box = document.createElement("span");
    box.className = "box";
    const neu = document.createElement("input");
    neu.id = "neu";
    neu.placeholder = "Neuer Punkt";
    neu.enterKeyHint = "next";
    neu.addEventListener("keydown", e => {
      if (e.key === "Enter" && neu.value.trim()) {
        e.preventDefault();
        punkte.push({ text: neu.value.trim(), erledigt: false });
        zeichnen("neu");
      }
    });
    li.append(box, neu);
    liste.append(li);
    if (fokus === "neu") neu.focus();
    else if (typeof fokus === "number") {
      const f = liste.querySelectorAll("input")[fokus];
      if (f) f.focus();
    }
  }

  function ergebnis() {
    const neu = document.getElementById("neu");
    const rest = neu && neu.value.trim() ? [{ text: neu.value.trim(), erledigt: false }] : [];
    return JSON.stringify(punkte.concat(rest)
      .map(p => ({ text: String(p.text).trim(), erledigt: !!p.erledigt }))
      .filter(p => p.text));
  }

  document.getElementById("aufraeumen").addEventListener("click", () => {
    punkte = punkte.filter(p => !p.erledigt);
    zeichnen();
  });

  zeichnen();
  setTimeout(() => document.getElementById("neu").focus(), 300);
</script>
</body></html>`;
}

async function bearbeiten() {
  const alt = lesen();
  const wv = new WebView();
  await wv.loadHTML(listeHTML(alt));
  await wv.present(false);
  try {
    const neu = await wv.evaluateJavaScript("ergebnis()");
    if (typeof neu === "string" && neu !== JSON.stringify(alt)) speichern(JSON.parse(neu));
  } catch (e) {
    console.error("Konnte die Liste nicht auslesen: " + e);
  }
}

function widgetBauen() {
  const punkte = lesen();
  const offen = punkte.filter(p => !p.erledigt);
  const fertig = punkte.filter(p => p.erledigt);
  const sortiert = offen.concat(fertig);

  const groesse = config.widgetFamily || "medium";
  const schrift = { small: 13, medium: 15, large: 17, extraLarge: 19 }[groesse] || 15;
  const maxZeilen = { small: 5, medium: 5, large: 12, extraLarge: 12 }[groesse] || 5;

  const w = new ListWidget();
  w.backgroundColor = new Color(PAPIER);
  w.setPadding(14, 16, 14, 16);
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name()) +
          "?note=" + encodeURIComponent(name);

  const kopf = w.addStack();
  kopf.centerAlignContent();
  const titel = kopf.addText(name);
  titel.font = Font.semiboldSystemFont(schrift - 3);
  titel.textColor = new Color(TINTE, 0.55);
  kopf.addSpacer();
  if (punkte.length) {
    const stand = kopf.addText(fertig.length + " von " + punkte.length);
    stand.font = Font.mediumSystemFont(schrift - 3);
    stand.textColor = new Color(TINTE, 0.55);
  }
  w.addSpacer(8);

  if (!punkte.length) {
    const leer = w.addText("Leer. Tippen zum Schreiben.");
    leer.font = Font.mediumSystemFont(schrift);
    leer.textColor = new Color(TINTE, 0.55);
  }

  const zeigen = sortiert.length > maxZeilen ? sortiert.slice(0, maxZeilen - 1) : sortiert;
  for (const p of zeigen) {
    const zeile = w.addStack();
    zeile.centerAlignContent();
    const symbol = SFSymbol.named(p.erledigt ? "checkmark.square.fill" : "square");
    symbol.applyFont(Font.mediumSystemFont(schrift));
    const bild = zeile.addImage(symbol.image);
    bild.imageSize = new Size(schrift + 2, schrift + 2);
    bild.tintColor = new Color(TINTE, p.erledigt ? 0.45 : 1);
    zeile.addSpacer(8);
    const text = zeile.addText(p.text);
    text.font = Font.mediumSystemFont(schrift);
    text.textColor = new Color(TINTE, p.erledigt ? 0.45 : 1);
    text.lineLimit = 1;
    w.addSpacer(4);
  }
  if (sortiert.length > zeigen.length) {
    const mehr = w.addText("und " + (sortiert.length - zeigen.length) + " weitere");
    mehr.font = Font.mediumSystemFont(schrift - 3);
    mehr.textColor = new Color(TINTE, 0.55);
  }

  w.addSpacer();
  return w;
}

// ---------- Start ----------

const gesendet = args.queryParameters && args.queryParameters.klassentool;

if (gesendet) {
  // Aufruf aus dem Klassentool ("📌 Ans Widget"): Daten ablegen, Rückmeldung zeigen.
  const hinweis = new Alert();
  try {
    const d = ktSpeichern(gesendet);
    hinweis.title = "Widget aktualisiert";
    hinweis.message = d.listen.length
      ? d.listen.length + " offene Checkliste" + (d.listen.length > 1 ? "n" : "") + " übernommen."
      : "Alles abgehakt – keine offenen Checklisten.";
  } catch (e) {
    hinweis.title = "Konnte Daten nicht übernehmen";
    hinweis.message = String(e);
  }
  hinweis.addAction("OK");
  await hinweis.present();
} else if (config.runsInWidget) {
  Script.setWidget(klassentoolModus ? ktWidget() : widgetBauen());
} else if (klassentoolModus) {
  // Manuell gestartet: Vorschau des Klassentool-Widgets.
  const w = ktWidget();
  await w.presentMedium();
  Script.setWidget(w);
} else {
  await bearbeiten();
  Script.setWidget(widgetBauen());
}
Script.complete();
