// Klassentool → Apple Erinnerungen (Scriptable, iPad / iPhone)
//
// Wird vom Klassentool über den Button "Zu Erinnerungen" aufgerufen und gleicht die
// noch nicht komplett abgehakten Checklisten mit der Erinnerungsliste ZIELLISTE ab:
//   - je offener Checkliste genau eine Erinnerung, Anzahl wird aktualisiert
//   - Erinnerungen zu fertigen, ausgeblendeten oder gelöschten Checklisten werden entfernt
// Angefasst werden nur Erinnerungen mit der Kennung "klassentool:…" im Notizfeld.
// Eigene Einträge in derselben Liste bleiben unverändert.
// Das Klassentool ist maßgeblich: Eine in der Erinnerungen-App abgehakte Erinnerung
// wird wieder geöffnet, solange die Checkliste im Klassentool noch offen ist.
//
// Einrichtung: neues Skript in Scriptable anlegen, Name "KT-Sync", diesen Inhalt einfügen.

// Liste im Konto "IServ CalDav". Scriptable kennt nur den Listennamen, nicht das Konto,
// deshalb darf es nur EINE Liste mit diesem Namen geben.
const ZIELLISTE = "Im Unterricht";

const KENNUNG = /^klassentool:(.+)$/m;

// Prüft die gesendeten Daten, bevor irgendetwas verändert wird.
function datenLesen(roh) {
  const d = JSON.parse(roh);
  if (!d || d.format !== "klassentool-checklisten" || !Array.isArray(d.listen)) {
    throw new Error("Unbekanntes Datenformat.");
  }
  if (d.listen.some(l => !l || !l.id)) {
    throw new Error("Das Klassentool ist noch auf einem alten Stand. Bitte die App neu laden und erneut senden.");
  }
  return d.listen;
}

function titelFuer(l) {
  return l.klasse + " · " + l.name + " (" + l.offen + " von " + l.gesamt + " offen)";
}

async function zielliste() {
  const treffer = (await Calendar.forReminders()).filter(c => c.title === ZIELLISTE);
  if (!treffer.length) {
    throw new Error("Die Erinnerungsliste „" + ZIELLISTE + "“ wurde nicht gefunden.");
  }
  if (treffer.length > 1) {
    throw new Error("Es gibt " + treffer.length + " Listen namens „" + ZIELLISTE +
      "“. Bitte die anderen umbenennen, damit eindeutig ist, welche gemeint ist.");
  }
  if (!treffer[0].allowsContentModifications) {
    throw new Error("Die Liste „" + ZIELLISTE + "“ ist schreibgeschützt.");
  }
  return treffer[0];
}

async function abgleichen(listen) {
  const liste = await zielliste();
  const soll = new Map(listen.map(l => [String(l.id), titelFuer(l)]));
  const zaehler = { neu: 0, geaendert: 0, entfernt: 0 };

  for (const r of await Reminder.all([liste])) {
    const m = KENNUNG.exec(r.notes || "");
    if (!m) continue; // eigene Erinnerung, nicht vom Klassentool
    const id = m[1].trim();
    if (!soll.has(id)) { // fertig, ausgeblendet, gelöscht oder doppelt
      r.remove();
      zaehler.entfernt++;
      continue;
    }
    const titel = soll.get(id);
    soll.delete(id);
    if (r.title !== titel || r.isCompleted) {
      r.title = titel;
      r.isCompleted = false;
      r.save();
      zaehler.geaendert++;
    }
  }

  for (const [id, titel] of soll) {
    const r = new Reminder();
    r.calendar = liste;
    r.title = titel;
    r.notes = "klassentool:" + id;
    r.save();
    zaehler.neu++;
  }
  return zaehler;
}

// ---------- Start ----------

const gesendet = args.queryParameters && args.queryParameters.klassentool;
const hinweis = new Alert();
if (!gesendet) {
  hinweis.title = "Keine Daten";
  hinweis.message = "Dieses Skript wird aus dem Klassentool über „Zu Erinnerungen“ gestartet.";
} else {
  try {
    const z = await abgleichen(datenLesen(gesendet));
    hinweis.title = "Erinnerungen abgeglichen";
    hinweis.message = z.neu + " neu, " + z.geaendert + " aktualisiert, " + z.entfernt + " entfernt.";
  } catch (e) {
    hinweis.title = "Abgleich nicht möglich";
    hinweis.message = String((e && e.message) || e);
  }
}
hinweis.addAction("OK");
await hinweis.present();
Script.complete();
