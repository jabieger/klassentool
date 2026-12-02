(function () {
  // Klassentool → WebUntis: liest den Export aus dem Klassentool ein und füllt den Dialog
  // "Klassenbucheintrag" der geöffneten Stunde aus. Gespeichert wird nie automatisch.
  var PANEL_ID = "kt-untis-panel";
  var STORE = "kt_webuntis_v1";
  var HA = ["HA nicht erledigt!", "HA nur teilweise erledigt!", "HA wiederholt nicht erledigt!"];
  var MAT = ["Materialien(Fach) nicht dabei", "Materialien(allg.) nicht dabei"];
  var ALLGEMEIN = /stift|planner/i;

  var old = document.getElementById(PANEL_ID);
  if (old) { old.remove(); return; }

  var state = { raw: "", done: {}, map: {} };
  try { Object.assign(state, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) {}
  function persist() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
  var edits = {};

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(label, fn) {
    var b = el("button", "padding:6px 10px;border:1px solid #bbb;border-radius:8px;background:#fff;color:#222;cursor:pointer;font:inherit;", label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function norm(s) { return String(s || "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim(); }
  function deDate(iso) { var p = iso.split("-"); return p[2] + "." + p[1] + "." + p[0]; }

  // ---- Zugriff auf die geöffnete Stunde (liegt in einem iframe derselben Seite) ----
  function context() {
    var frames = document.querySelectorAll("iframe");
    for (var i = 0; i < frames.length; i++) {
      try {
        var d = frames[i].contentDocument;
        if (frames[i].getClientRects().length && d.querySelector(".classreg-entries-section")) {
          return { d: d, w: frames[i].contentWindow };
        }
      } catch (e) {}
    }
    return null;
  }
  function students(ctx) {
    if (!ctx) return [];
    return Array.prototype.map.call(ctx.d.querySelectorAll(".studentCard__container"), function (card) {
      var w = ctx.w.dijit.byId(card.id);
      var s = w && w.params && w.params.student;
      return s ? { id: String(s.id), first: s.foreName, last: s.longName, name: s.displayName } : null;
    }).filter(Boolean);
  }
  function lessonDate() {
    var m = /lessonDetails\/.*?\/(\d{4}-\d{2}-\d{2})T/.exec(location.pathname);
    return m ? m[1] : "";
  }
  function openSelect(ctx) {
    return Array.prototype.filter.call(ctx.d.querySelectorAll("select[name=studentIds]"), function (s) {
      return s.getClientRects().length;
    })[0];
  }

  // ---- Namen zuordnen: nur eindeutige Treffer, sonst muss man selbst wählen ----
  function pupilKey(e) { return [e.klasse, e.vorname, e.nachname].join("|"); }
  function match(e, list) {
    var manual = state.map[pupilKey(e)];
    if (manual === "skip") return "skip";
    if (manual && list.some(function (s) { return s.id === manual; })) return manual;
    var first = norm(e.vorname || e.nachname);
    var last = e.vorname ? norm(e.nachname) : "";
    var hits = list.filter(function (s) {
      var f = norm(s.first);
      var firstOk = f === first || f.indexOf(first + " ") === 0 || f.indexOf(first + "-") === 0;
      return first && firstOk && (!last || norm(s.last).indexOf(last) === 0);
    });
    return hits.length === 1 ? hits[0].id : "";
  }

  // ---- Export gruppieren: ein WebUntis-Eintrag je Datum, Klasse, Art und Material ----
  function parse(raw) {
    var p = JSON.parse(raw);
    if (!p || p.format !== "klassentool-webuntis" || !Array.isArray(p.eintraege)) throw new Error("format");
    return p.eintraege;
  }
  function doneKey(e) { return [e.datum, e.art, e.material, pupilKey(e)].join("|"); }
  function groups() {
    var map = {};
    var list = [];
    try { list = parse(state.raw); } catch (e) { return []; }
    list.forEach(function (e) {
      var k = [e.datum, e.klasse, e.art, e.material].join("|");
      if (!map[k]) map[k] = { key: k, datum: e.datum, klasse: e.klasse, art: e.art, material: e.material, pupils: [] };
      map[k].pupils.push(e);
    });
    return Object.keys(map).sort().map(function (k) { return map[k]; });
  }
  function settings(g) {
    if (!edits[g.key]) {
      edits[g.key] = g.art === "ha"
        ? { reason: HA[0], text: "Hausaufgaben nicht erledigt." }
        : { reason: MAT[ALLGEMEIN.test(g.material) ? 1 : 0], text: "Nicht dabei: " + g.material };
    }
    return edits[g.key];
  }

  // ---- Dialog ausfüllen ----
  async function fill(g) {
    var ctx = context();
    if (!ctx) return say("Bitte zuerst eine Stunde im Reiter „Klassenbuch“ öffnen.");
    if (lessonDate() !== g.datum) return say("Diese Zeile gehört zum " + deDate(g.datum) + ". Bitte die Stunde von diesem Tag öffnen.");
    if (openSelect(ctx)) return say("Es ist schon ein Eintragsdialog offen. Bitte erst speichern oder schließen.");
    var list = students(ctx);
    var open = g.pupils.filter(function (e) { return !state.done[doneKey(e)]; });
    var ids = [];
    for (var i = 0; i < open.length; i++) {
      var id = match(open[i], list);
      if (!id) return say("Bitte zuerst alle Namen mit „?“ zuordnen oder weglassen.");
      if (id !== "skip") ids.push(id);
    }
    if (!ids.length) return say("In dieser Zeile ist niemand mehr offen.");
    var add = ctx.d.querySelector(".classreg-entries-section button.icon-cr-add");
    if (!add) return say("Den Knopf für neue Klassenbucheinträge habe ich nicht gefunden.");
    say("Fülle aus …");
    add.click();
    var select;
    for (var t = 0; t < 40 && !(select = openSelect(ctx)); t++) await wait(200);
    if (!select) return say("Der Eintragsdialog hat sich nicht geöffnet.");
    await wait(500);

    var dj = ctx.w.dijit;
    var date = dj.byId("classregEventForm.iddate").get("displayedValue");
    if (date !== deDate(g.datum)) return say("Achtung: Der Dialog zeigt den " + date + ". Bitte schließen und die richtige Stunde öffnen.");

    var selected = 0;
    Array.prototype.forEach.call(select.options, function (o) {
      o.selected = ids.indexOf(o.value) !== -1;
      if (o.selected) selected++;
    });
    select.dispatchEvent(new ctx.w.Event("change", { bubbles: true }));

    var s = settings(g);
    var reasonSelect = dj.byId("classregEventForm.eventReasonSelect");
    var groupSelect = dj.byId("classregEventForm.categoryTypeSelect");
    var reason = reasonSelect.store.data.filter(function (r) { return norm(r.name) === norm(s.reason); })[0];
    if (reason) {
      groupSelect.set("value", reason.eventReasonGroupId);
      await wait(600);
      reasonSelect.set("value", reason.id);
      await wait(400);
    }
    var text = ctx.d.getElementById("classregEventForm.idtext");
    text.value = s.text;
    ["input", "keyup", "change"].forEach(function (n) { text.dispatchEvent(new ctx.w.Event(n, { bubbles: true })); });

    var problems = [];
    if (selected !== ids.length) problems.push("nur " + selected + " von " + ids.length + " Namen ausgewählt");
    if (!reason || String(reasonSelect.get("value")) !== String(reason.id)) problems.push("Kategorie bitte selbst wählen");
    say(problems.length ? "Achtung: " + problems.join(", ") + "." :
      "Ausgefüllt (" + selected + " Namen). Prüfen, in WebUntis speichern, dann hier abhaken.");
  }

  // ---- Oberfläche ----
  var panel = el("div", "position:fixed;right:8px;bottom:8px;width:340px;max-width:calc(100vw - 16px);max-height:75vh;display:flex;flex-direction:column;z-index:2147483647;background:#f7f7f5;color:#222;border:1px solid #999;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:13px/1.35 -apple-system,sans-serif;pointer-events:auto;");
  panel.id = PANEL_ID;
  var head = el("div", "display:flex;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid #ddd;");
  head.appendChild(el("strong", "flex:1;", "Klassentool → WebUntis"));
  var body = el("div", "overflow:auto;padding:10px;");
  head.appendChild(button("–", function () { body.style.display = body.style.display === "none" ? "" : "none"; }));
  head.appendChild(button("✕", function () { panel.remove(); }));
  var message = el("div", "margin-bottom:8px;font-weight:600;");
  var input = el("textarea", "width:100%;box-sizing:border-box;height:54px;font:11px monospace;background:#fff;color:#222;");
  input.placeholder = "Export aus dem Klassentool hier einfügen";
  var tools = el("div", "display:flex;gap:6px;margin:6px 0 10px;");
  tools.appendChild(button("Einlesen", function () {
    try { parse(input.value.trim()); } catch (e) { return say("Das ist kein Export aus dem Klassentool."); }
    state.raw = input.value.trim();
    input.value = "";
    edits = {};
    persist();
    render();
    say("Eingelesen.");
  }));
  tools.appendChild(button("Aktualisieren", function () { render(); say(""); }));
  tools.appendChild(button("Liste leeren", function () { state.raw = ""; edits = {}; persist(); render(); say(""); }));
  var rows = el("div");
  body.append(message, input, tools, rows);
  panel.append(head, body);
  function say(text) { message.textContent = text; }

  function render() {
    rows.textContent = "";
    var list = students(context());
    var today = lessonDate();
    if (!list.length) rows.appendChild(el("p", "", "Öffne eine Stunde und tippe auf „Aktualisieren“."));
    groups().forEach(function (g) {
      var open = g.pupils.filter(function (e) { return !state.done[doneKey(e)]; });
      var fits = g.datum === today;
      var box = el("div", "border:1px solid #ccc;border-radius:10px;padding:8px;margin-bottom:8px;background:#fff;" + (fits && open.length ? "" : "opacity:.6;"));
      var title = el("label", "display:flex;gap:6px;font-weight:700;");
      var check = el("input");
      check.type = "checkbox";
      check.checked = !open.length;
      check.addEventListener("change", function () {
        g.pupils.forEach(function (e) {
          if (!check.checked) delete state.done[doneKey(e)];
          else if (state.map[pupilKey(e)] !== "skip") state.done[doneKey(e)] = true;
        });
        persist();
        render();
      });
      title.append(check, el("span", "", deDate(g.datum) + " · " + g.klasse + " · " + (g.art === "ha" ? "Hausaufgaben" : "Material: " + g.material)));
      box.appendChild(title);
      if (!open.length) {
        box.appendChild(el("div", "", "In WebUntis eingetragen: " + g.pupils.map(function (e) { return (e.vorname + " " + e.nachname).trim(); }).join(", ")));
        rows.appendChild(box);
        return;
      }
      open.forEach(function (e) {
        var line = el("div", "display:flex;gap:6px;align-items:center;margin-top:4px;");
        var found = fits ? match(e, list) : "";
        line.appendChild(el("span", "flex:1;", (e.vorname + " " + e.nachname).trim() + (fits && !found ? " ?" : "")));
        if (fits) {
          var pick = el("select", "max-width:170px;background:#fff;color:#222;" + (found ? "" : "border:2px solid #c0392b;"));
          pick.appendChild(new Option("bitte wählen", ""));
          list.forEach(function (s) { pick.appendChild(new Option(s.name, s.id)); });
          pick.appendChild(new Option("weglassen", "skip"));
          pick.value = found;
          pick.addEventListener("change", function () {
            if (pick.value) state.map[pupilKey(e)] = pick.value;
            else delete state.map[pupilKey(e)];
            persist();
            render();
          });
          line.appendChild(pick);
        }
        box.appendChild(line);
      });
      if (fits) {
        var s = settings(g);
        var reason = el("select", "width:100%;margin-top:6px;background:#fff;color:#222;");
        (g.art === "ha" ? HA : MAT).forEach(function (r) { reason.appendChild(new Option(r, r)); });
        reason.value = s.reason;
        reason.addEventListener("change", function () { s.reason = reason.value; });
        var text = el("input", "width:100%;box-sizing:border-box;margin:6px 0;background:#fff;color:#222;");
        text.value = s.text;
        text.addEventListener("input", function () { s.text = text.value; });
        box.append(reason, text, button("Dialog ausfüllen", function () {
          fill(g).catch(function (err) { say("Fehler: " + err.message); });
        }));
      } else {
        box.appendChild(el("div", "color:#666;margin-top:4px;", "Zum Eintragen die Stunde vom " + deDate(g.datum) + " öffnen."));
      }
      rows.appendChild(box);
    });
  }

  // Innerhalb des Stunden-Fensters einhängen, damit dessen Fokus-Sperre das Textfeld nicht blockiert.
  (document.querySelector(".ant-modal-wrap") || document.body).appendChild(panel);
  render();
})();
