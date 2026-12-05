/* ======================================================
   DOM ELEMENTER
====================================================== */
const $ = id => document.getElementById(id);
const pageTitle = $("pageTitle"),
  mainContent = $("mainContent"),
  acuteTop = $("acuteTop"),
  fullTop = $("fullTop"),
  sharedBottom = $("sharedBottom"),
  sharedEquipmentBlock = $("sharedEquipmentBlock"),
  safetyBlock = $("safetyBlock"),
  acuteDoctorBlock = $("acuteDoctorBlock"),
  transportWrap = $("transportWrap"),
  spedbarnExtraWrap = $("spedbarnExtraWrap"),
  rapport = $("rapport"),
  copyMsg = $("copyMsg");
const biPAPWrap = $("biPAPWrap"), acuteBiPAPWrap = $("acuteBiPAPWrap");
const spontO2Wrap = $("spontO2Wrap"),
  highFlowWrap = $("highFlowWrap"),
  nivWrap = $("nivWrap"),
  intubWrap = $("intubWrap"),
  trachWrap = $("trachWrap"),
  trO2 = $("tr_o2"),
  trVent = $("tr_vent"),
  trachO2Wrap = $("trachO2Wrap"),
  trachVentWrap = $("trachVentWrap");
const acuteSpontO2Wrap = $("acuteSpontO2Wrap"),
  acuteHighFlowWrap = $("acuteHighFlowWrap"),
  acuteNivWrap = $("acuteNivWrap"),
  acuteIntubWrap = $("acuteIntubWrap"),
  acuteTrachWrap = $("acuteTrachWrap"),
  acuteTrachO2Wrap = $("acuteTrachO2Wrap"),
  acuteTrachVentWrap = $("acuteTrachVentWrap");
const caveTextWrap = $("caveTextWrap"),
  caveText = $("caveText");
const sedDynamicBody = $("sedDynamicBody"),
  pressorDynamicBody = $("pressorDynamicBody"),
  andreInfBody = $("andreInfBody"),
  tilgangerDynamicBody = $("tilgangerDynamicBody"),
  drenAnnetContainer = $("utstyrDynamicBody");
const pvkChk = $("til_pvk"),
  pvkAntall = $("pvkAntall"),
  utstPumperChk = $("utst_pumper"),
  utstPumperAntall = $("utstPumpeAntall");
let valgtHastegrad = "",
  forrigeHastegrad = "",
  copyTimer = null;
let copyVersion = 0;

/* Hver seksjon huskes separat, ikke som én stor hastegradgruppe. */
const beholdteFeltgrupper = new Set();
const beholdteSeksjoner = new Set();
const hasteFeltgrupper = ["acuteDoctorBlock"];
const seksjoner = {};
function lagSeksjon(id, noder) {
  if (!noder.length) return;
  const parent = noder[0].parentElement;
  const wrap = document.createElement("div");
  wrap.id = "bevar-" + id;
  parent.insertBefore(wrap, noder[0]);
  noder.forEach(node => wrap.appendChild(node));
  seksjoner[id] = wrap;
}

function mellom(start, slutt) {
  const nodes = [];
  for (let node = start; node && node !== slutt; node = node.nextElementSibling) nodes.push(node);
  return nodes;
}

function lagFeltseksjoner() {
  const full = $("fullTop");
  const form = full.querySelector(".formGroup");
  const felter = Array.from(form.children);
  lagSeksjon("full-aktuelt", felter.slice(0, 2));
  lagSeksjon("full-tidligere", felter.slice(2, 4));
  const airway = full.querySelector(".airwaySection");
  const vitals = full.querySelector(".vpTitle");
  lagSeksjon("full-luftveier", mellom(airway, vitals));
  lagSeksjon("full-vitalparametre", [vitals, full.querySelector(".inlineVitals")]);
  const acute = $("acuteTop");
  const acuteAktuelt = acute.querySelector(".bigSection");
  const acuteAirway = acute.querySelector(".airwaySection");
  lagSeksjon("acute-aktuelt", [acuteAktuelt, $("acuteHovedproblem")]);
  lagSeksjon("acute-luftveier", mellom(acuteAirway, null));
  const groups = $("sharedEquipmentBlock").querySelectorAll(":scope > .accessGroup");
  lagSeksjon("full-tilganger", [groups[0]]);
  lagSeksjon("full-utstyr", [groups[1]]);
  const doctors = $("sharedBottom").querySelector(".accessGroup");
  const doctorChildren = Array.from(doctors.children);
  lagSeksjon("full-rekvirerende", doctorChildren.slice(0, 2));
  lagSeksjon("full-mottakende", doctorChildren.slice(2, 4));
}

function seksjonHarInnhold(el) {
  return !!el && Array.from(el.querySelectorAll("input, textarea, select")).some(felt => {
    if (felt.type === "checkbox" || felt.type === "radio") return felt.checked;
    return clean(felt.value) !== "";
  });
}

function huskUtfylteFeltgrupper() {
  Object.entries(seksjoner).forEach(([id, el]) => {
    // Registrer bare seksjoner som faktisk har vært synlige for brukeren.
    if (el.getClientRects().length && seksjonHarInnhold(el)) beholdteSeksjoner.add(id);
  });
  hasteFeltgrupper.forEach(id => {
    const el = $(id);
    if (el && el.getClientRects().length && seksjonHarInnhold(el)) beholdteFeltgrupper.add(id);
  });
}

function harBeholdteSeksjoner(prefix) {
  return Array.from(beholdteSeksjoner).some(id => id.startsWith(prefix));
}

function plasserTidligereRiktig() {
  const tidligere = seksjoner["full-tidligere"];
  const aktueltAkutt = $("acuteHovedproblem");
  const aktueltFull = seksjoner["full-aktuelt"];
  if (!tidligere || !aktueltAkutt || !aktueltFull) {
    return;
  }
  if (isAcute() && beholdteSeksjoner.has("full-tidligere")) {
    // Flytt Tidligere rett etter Aktuelt i Akutt-visningen.
    aktueltAkutt.insertAdjacentElement("afterend", tidligere);
  } else {
    // Flytt Tidligere tilbake til sin vanlige plass.
    aktueltFull.insertAdjacentElement("afterend", tidligere);
  }
}

function oppdaterSeksjonsvisning() {
  // Plasser Tidligere under riktig Aktuelt-felt.
  plasserTidligereRiktig();
  const acute = isAcute();

  // Oppdater hver seksjon separat.
  Object.entries(seksjoner).forEach(([id, el]) => {
    const tilhorerAkutt = id.startsWith("acute-");
    const standardSynlig = tilhorerAkutt ? acute : !acute;
    let skalVises = standardSynlig || beholdteSeksjoner.has(id);

    // Aktuelt skal aldri vises dobbelt.
    // Den aktive hastegraden bestemmer hvilket
    // Aktuelt-felt brukeren skal se.
    if (id === "acute-aktuelt" || id === "acute-luftveier") {
      skalVises = acute;
    }
    if (id === "full-aktuelt" || id === "full-luftveier") {
      skalVises = !acute;
    }
    setHidden(el, !skalVises);
  });

  // Kontroller om Akutt-gruppen har synlige seksjoner.
  const akuttHarSynligeSeksjoner = ["acute-aktuelt", "acute-luftveier"].some(id => {
    const el = seksjoner[id];
    return el && !el.classList.contains("hidden");
  });

  // Kontroller om Haster-gruppen har synlige seksjoner.
  const fullHarSynligeSeksjoner = ["full-aktuelt", "full-tidligere", "full-luftveier", "full-vitalparametre"].some(id => {
    const el = seksjoner[id];
    return el && el.parentElement?.closest("#fullTop") && !el.classList.contains("hidden");
  });

  // Skjul hele den inaktive gruppen dersom
  // ingen av dens seksjoner trenger å vises.
  setHidden(acuteTop, !acute && !akuttHarSynligeSeksjoner);
  setHidden(fullTop, acute && !fullHarSynligeSeksjoner);

  /* ======================================================
     EN REKVIRERENDE LEGE PER HASTEGRAD
  ====================================================== */

  const rekFull = seksjoner["full-rekvirerende"];
  const mottFull = seksjoner["full-mottakende"];
  if (acute) {
    // Akutt: vis bare Akutt sitt rekvirerende legefelt.
    setHidden(acuteDoctorBlock, false);
    setHidden(rekFull, true);

    // Mottakende lege er alltid synlig, også ved Akutt.
    setHidden(mottFull, false);
    setHidden(sharedBottom, false);
  } else {
    // Øvrige hastegrader: vis ordinært legefelt.
    setHidden(acuteDoctorBlock, true);
    setHidden(sharedBottom, false);
    setHidden(rekFull, false);
    setHidden(mottFull, false);
  }
}

function visFeltgruppe(id, normaltSynlig) {
  let brukt = beholdteFeltgrupper.has(id);
  if (id === "acuteTop") {
    brukt = harBeholdteSeksjoner("acute-");
  } else if (id === "fullTop") {
    brukt = ["full-aktuelt", "full-luftveier", "full-vitalparametre"].some(seksjon => beholdteSeksjoner.has(seksjon));
  } else if (id === "sharedBottom") {
    brukt = ["full-rekvirerende", "full-mottakende"].some(seksjon => beholdteSeksjoner.has(seksjon));
  }
  setHidden($(id), !normaltSynlig && !brukt);
}

/* ======================================================
   GENERELLE HJELPEFUNKSJONER
====================================================== */
const clean = v => (v ?? "").toString().trim();
function setHidden(el, hide) {
  if (el) el.classList.toggle("hidden", !!hide);
}

/* ======================================================
   TELEFONNUMMER

   Godtar 8 siffer med eller uten mellomrom.
   Rapportformat: XXX XX XXX.
   Ufullstendige nummer beholdes synlig.
====================================================== */

function formatPhone(raw) {
  const original = clean(raw);
  const digits = original.replace(/\D/g, "");
  if (digits.length === 8) {
    return digits.slice(0, 3) + " " + digits.slice(3, 5) + " " + digits.slice(5, 8);
  }
  return original;
}

function getBinaryValue(group) {
  if (group === "hast") return valgtHastegrad;
  const el = document.querySelector('.binOpt[data-group="' + group + '"]:checked');
  return el ? el.dataset.value : "";
}

function setBinaryValue(group, value) {
  document.querySelectorAll('.binOpt[data-group="' + group + '"]').forEach(el => el.checked = el.dataset.value === value);
}

function getSpedbarnValue() {
  const el = document.querySelector(".spedRadio:checked");
  return el ? el.dataset.value : "";
}

function getCaveValue() {
  const el = document.querySelector(".caveRadio:checked");
  return el ? el.dataset.value : "";
}

function isAcute() {
  return valgtHastegrad === "Akutt";
}

function autoGrowTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}

function updateTitle() {
  const kategori = getSpedbarnValue();
  const kanHaTransportform = ["Nyfødt", "Spedbarn", "Barn"].includes(kategori);
  pageTitle.textContent = kanHaTransportform && getBinaryValue("transport") === "Kuvøse" ? "KUVØSETRANSPORT" : "Intensiv- og helikoptertransport";
}

function syncSpecChoices() {
  const state = {};
  document.querySelectorAll(".specChoice").forEach(cb => {
    const rowVisible = !!cb.offsetParent;
    if (rowVisible) state[cb.dataset.spec] = cb.checked;
  });
  document.querySelectorAll(".specChoice").forEach(cb => {
    if (Object.prototype.hasOwnProperty.call(state, cb.dataset.spec)) {
      cb.checked = !!state[cb.dataset.spec];
    }
  });
}

function setSpecChoice(specName, checked) {
  document.querySelectorAll('.specChoice[data-spec="' + specName + '"]').forEach(cb => {
    cb.checked = checked;
  });
  lagRapport();
}

function syncSpecMirrors() {
  syncSpecChoices();
}
/* ======================================================
   RAPPORTBYGGING
====================================================== */
function buildVitalsLine() {
  const p = [];
  const vals = {
    RF: clean($("rf").value),
    SpO2: clean($("spo2").value),
    Puls: clean($("puls").value),
    Tmp: clean($("temp").value),
    GCS: clean($("gcs").value)
  };
  if (vals.RF) {
    p.push("RF: " + vals.RF);
  }
  if (vals.SpO2) {
    p.push("SpO2: " + vals.SpO2 + "%");
  }
  if (vals.Puls) {
    p.push("Puls: " + vals.Puls);
  }
  const sys = clean($("btSys").value);
  const dia = clean($("btDia").value);
  const map = clean($("map").value);
  if (sys || dia) {
    p.push("BT: " + (sys || "?") + "/" + (dia || "?"));
  }
  if (map) {
    p.push("MAP: " + map);
  }
  if (vals.Tmp) {
    p.push("Tmp: " + vals.Tmp);
  }
  const gcsLine = formatGcsValue(vals.GCS);
  if (gcsLine) {
    p.push(gcsLine);
  }
  return p.join(", ");
}

function linesTilganger() {
  const out = [];
  if ($("til_ingen")?.checked) {
    return ["Ingen tilganger"];
  }
  const cvkLumen = clean($("cvkLumen")?.value);
  if ($("til_cvk")?.checked) {
    out.push(cvkLumen ? "CVK " + cvkLumen : "CVK");
  }
  const n = clean(pvkAntall.value);
  if (pvkChk.checked) {
    out.push(n ? "PVK " + n + " stk" : "PVK");
  }
  out.push(...collectDynamicTexts(".tilgangText", ".tilgangDynChk"));
  return out;
}

function buildFullAirwayLine() {
  const main = getBinaryValue("airwayMain");
  if (!main) return "";
  if (["Spontan uten O2", "Spontan u/O2"].includes(main)) {
    return "Luftveier: Spontan uten O2";
  }
  if (["Spontan med O2", "Spontan m/O2"].includes(main)) {
    const l = clean($("spontO2Liter").value);
    return l ? "Luftveier: Spontan med " + l + " l/min O2" : "Luftveier: Spontan med O2";
  }
  if (["Spontant med high flow", "Spontant m/high flow"].includes(main)) {
    const f = clean($("highFlowFio2").value);
    const fl = clean($("highFlowFlow").value);
    let tekst = "Luftveier: Spontant med high flow";
    if (f) {
      tekst += ", FiO2 " + f + " %";
    }
    if (fl) {
      tekst += ", Flow " + fl + " L/min";
    }
    return tekst;
  }
  if (main === "CPAP") {
    const p = clean($("cpapPressure").value), f = clean($("nivFio2").value);
    return "Luftveier: CPAP" + (p ? ", trykk " + p + " cmH2O" : "") + (f ? ", FiO2 " + f + " %" : "");
  }
  if (main === "BiPAP") {
    const ip = clean($("biPAPIPAP").value), ep = clean($("biPAPEPAP").value), f = clean($("biPAPFio2").value);
    return "Luftveier: BiPAP" + (ip ? ", IPAP " + ip + " cmH2O" : "") + (ep ? ", EPAP " + ep + " cmH2O" : "") + (f ? ", FiO2 " + f + " %" : "");
  }
  if (main === "Intubert") {
    const deler = [];
    const f = clean($("intubFio2").value);
    const pe = clean($("intubPeep").value);
    const t = clean($("intubTopp").value);
    if (f) deler.push("FiO2 " + f + " %");
    if (pe) deler.push("PEEP " + pe);
    if (t) deler.push("topptrykk " + t);
    return deler.length ? "Luftveier: Intubert, " + deler.join(", ") : "Luftveier: Intubert";
  }
  if (main === "Trakeostomi") {
    const sel = [];
    document.querySelectorAll(".trachOpt").forEach(cb => {
      if (cb.checked) {
        sel.push(cb.dataset.name);
      }
    });
    const l = clean($("trachO2Liter").value);
    const f = clean($("trachVentFio2").value);
    const pe = clean($("trachVentPeep").value);
    const t = clean($("trachVentTopp").value);
    let tekst = "Luftveier: Trakeostomi";
    if (sel.includes("Spontan pust via trakeostomi")) {
      tekst += "; spontan";
    }
    if (sel.includes("O2 via trakeostomi")) {
      tekst += l ? "; O2 " + l + " l/min" : "; O2";
    }
    if (sel.includes("Koblet til respirator") || sel.includes("Trykkstøtte (NIV via trakeostomi)")) {
      const vent = [];
      if (f) vent.push("FiO2 " + f + " %");
      if (pe) vent.push("PEEP " + pe);
      if (t) vent.push("topptrykk " + t);
      tekst += vent.length ? "; respiratorbehandlet med " + vent.join(", ").replace(/,([^,]*)$/, " og$1") : "; respiratorbehandlet";
    }
    return tekst;
  }
  return "";
}

function buildAcuteAirwayLines() {
  const airway = getBinaryValue("acuteAirway");
  if (!airway) {
    return [];
  }
  if (["Spontan uten O2", "Spontan u/O2"].includes(airway)) {
    return ["Luftveier: Spontan uten O2"];
  }
  if (["Spontan med O2", "Spontan m/O2"].includes(airway)) {
    const l = clean($("acuteSpontO2Liter").value) || clean($("spontO2Liter").value);
    return [l ? "Luftveier: Spontan med " + l + " l/min O2" : "Luftveier: Spontan med O2"];
  }
  if (airway === "Spontant med high flow") {
    const f = clean($("acuteHighFlowFio2").value) || clean($("highFlowFio2").value);
    const fl = clean($("acuteHighFlowFlow").value) || clean($("highFlowFlow").value);
    let tekst = "Luftveier: Spontant med high flow";
    if (f) {
      tekst += ", FiO2 " + f + " %";
    }
    if (fl) {
      tekst += ", Flow " + fl + " L/min";
    }
    return [tekst];
  }
  if (airway === "CPAP") {
    const p = clean($("acuteCpapPressure").value) || clean($("cpapPressure").value);
    const f = clean($("acuteNivFio2").value) || clean($("nivFio2").value);
    return ["Luftveier: CPAP" + (p ? ", trykk " + p + " cmH2O" : "") + (f ? ", FiO2 " + f + " %" : "")];
  }
  if (airway === "BiPAP") {
    const ip = clean($("acuteBiPAPIPAP").value) || clean($("biPAPIPAP").value);
    const ep = clean($("acuteBiPAPEPAP").value) || clean($("biPAPEPAP").value);
    const f = clean($("acuteBiPAPFio2").value) || clean($("biPAPFio2").value);
    return ["Luftveier: BiPAP" + (ip ? ", IPAP " + ip + " cmH2O" : "") + (ep ? ", EPAP " + ep + " cmH2O" : "") + (f ? ", FiO2 " + f + " %" : "")];
  }
  if (airway === "Intubert") {
    const deler = [];
    const f = clean($("acuteIntubFio2").value) || clean($("intubFio2").value);
    const pe = clean($("acuteIntubPeep").value) || clean($("intubPeep").value);
    const t = clean($("acuteIntubTopp").value) || clean($("intubTopp").value);
    if (f) deler.push("FiO2 " + f + " %");
    if (pe) deler.push("PEEP " + pe);
    if (t) deler.push("topptrykk " + t);
    return [deler.length ? "Luftveier: Intubert, " + deler.join(", ") : "Luftveier: Intubert"];
  }
  if (airway === "Trakeostomi") {
    const sel = [];
    const valgtTrach = document.querySelector(".acuteTrachOpt:checked");
    if (valgtTrach) {
      sel.push(valgtTrach.dataset.name);
    }
    const l = clean($("acuteTrachO2Liter").value);
    const f = clean($("acuteTrachVentFio2").value);
    const pe = clean($("acuteTrachVentPeep").value);
    const t = clean($("acuteTrachVentTopp").value);
    let tekst = "Luftveier: Trakeostomi";
    if (sel.includes("Spontan pust via trakeostomi")) {
      tekst += "; spontan";
    }
    if (sel.includes("O2 via trakeostomi")) {
      tekst += l ? "; O2 " + l + " l/min" : "; O2";
    }
    if (sel.includes("Koblet til respirator") || sel.includes("Trykkstøtte (NIV via trakeostomi)")) {
      const vent = [];
      if (f) vent.push("FiO2 " + f + " %");
      if (pe) vent.push("PEEP " + pe);
      if (t) vent.push("topptrykk " + t);
      tekst += vent.length ? "; respiratorbehandlet med " + vent.join(", ").replace(/,([^,]*)$/, " og$1") : "; respiratorbehandlet";
    }
    return [tekst];
  }
  return ["Luftveier: " + airway];
}

function buildSpedbarnLine() {
  const kategori = getSpedbarnValue();
  if (!kategori || kategori === "Nei") {
    return "";
  }
  const u = clean($("gestasjonsUker").value);
  const d = clean($("gestasjonsDager").value);
  const vekt = weightReportText();
  const brukerGram = kategori === "Nyfødt" || kategori === "Spedbarn";
  const p = [kategori];
  if (brukerGram && (u || d)) {
    p.push("GA " + (u || "?") + "+" + (d || "0"));
  }
  if (brukerGram && vekt) p.push(vekt);
  return p.join(", ");
}

function buildUtstyrList() {
  const out = [];
  if ($("utst_ingen")?.checked) {
    return ["Ingen utstyr"];
  }
  // Sprøytepumper – felles for alle hastegrader
  const n = clean(utstPumperAntall.value);
  if (utstPumperChk.checked) {
    out.push(n ? "Sprøytepumper: " + n + " stk" : "Sprøytepumper");
  }

  // Arteriekran – tas med dersom allerede registrert
  if ($("utst_arterie").checked) {
    out.push("Arteriekran");
  }

  // Thoraxdren – tas med dersom allerede registrert
  if ($("dren_thorax").checked) {
    out.push("Thoraxdren");
  }
  if ($("utst_ventrikkelsonde")?.checked) out.push("Ventrikkelsonde");
  if ($("utst_urinkateter")?.checked) out.push("Urinkateter");

  // Annet utstyr – tas med dersom allerede registrert
  document.querySelectorAll(".drenAnnetText").forEach(txt => {
    const row = txt.closest(".dynamicRow");
    const cb = row ? row.querySelector(".drenAnnetChk") : null;
    const val = clean(txt.value);
    if (cb && cb.checked && val) {
      out.push(val);
    }
  });
  return out;
}

/* ======================================================
   FELLES SMITTE I RAPPORT
====================================================== */

function buildSmitteLines() {
  const base = document.querySelector(".smitteBase:checked");
  const blod = $("sm_blod")?.checked;
  const spes = clean($("smitteSpes")?.value);
  const typer = [];
  if (base && base.id !== "sm_ingen") {
    typer.push(base.dataset.name);
  }
  if (blod) {
    typer.push("Blodsmitte");
  }
  if (typer.length > 0) {
    let tekst = "Smitte: " + typer.join(" og ");
    if (spes) {
      tekst += " (" + spes + ")";
    }
    return [tekst];
  }
  if (base?.id === "sm_ingen") {
    return ["Smitte: Ingen kjente"];
  }
  return [];
}

function buildCaveLines() {
  const val = getCaveValue();
  const txt = clean(caveText.value);
  if (!val) {
    return [];
  }
  if (val === "Nei") {
    return ["CAVE: Nei"];
  }
  return ["CAVE: Ja" + (txt ? " (" + txt + ")" : "")];
}

function buildHlrRespLines() {
  const hlrVal = document.querySelector(".hlrRadio:checked")?.value || "";
  const respVal = document.querySelector(".respRadio:checked")?.value || "";
  const out = [];
  if (hlrVal === "Ja") {
    out.push("HLR pluss");
  }
  if (hlrVal === "Nei") {
    const lege = clean($("hlrMinusLege")?.value);
    const dato = clean($("hlrMinusDato")?.value);
    const dok = lege || dato ? " satt av " + (lege || "lege ikke oppgitt") + (dato ? " den " + dato : "") : "";
    out.push("HLR minus" + dok);
  }
  if (respVal === "Ja" && document.body.dataset.opsixRespRecheck !== "true") {
    out.push("Respirator pluss");
  }
  if (respVal === "Nei" && document.body.dataset.opsixRespRecheck !== "true") {
    const lege = clean($("respMinusLege")?.value);
    const dato = clean($("respMinusDato")?.value);
    const dok = lege || dato ? " satt av " + (lege || "lege ikke oppgitt") + (dato ? " den " + dato : "") : "";
    out.push("Respirator minus" + dok);
  }
  return out;
}

/* ======================================================
   UI OPPDATERING
====================================================== */
// Bevar transportform per pasientkategori uten å endre «Kuvøse» til «Båre».
const opsixTransportPerKategori = new Map();
let opsixForrigeTransportKategori = "";
function setWeightUnit(unit) {
  const input = $("vekt");
  // Bytte av enhet endrer bare enhetsmerking, aldri innskrevet vekt.
  input.dataset.unit = unit;
  input.inputMode = unit === "g" ? "numeric" : "decimal";
  input.setAttribute("aria-label", unit === "g" ? "Vekt i gram" : "Vekt i kilogram");
  document.querySelectorAll("[data-weight-unit]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.weightUnit === unit));
  });
}

function weightReportText() {
  const input = $("vekt");
  const value = clean(input.value);
  if (!value) return "";
  return Number(value) === 0 ? "Vekt: Ikke oppgitt" : "Vekt: " + value + " " + input.dataset.unit;
}

function updateSpedbarnUI() {
  const val = getSpedbarnValue();
  if (opsixForrigeTransportKategori !== val) {
    const eksisterende = getBinaryValue("transport");
    if (opsixForrigeTransportKategori && eksisterende) {
      opsixTransportPerKategori.set(opsixForrigeTransportKategori, eksisterende);
    }
    const forrigeErLiten = ["Nyfødt", "Spedbarn"].includes(opsixForrigeTransportKategori);
    const nyErLiten = ["Nyfødt", "Spedbarn"].includes(val);
    const neste = opsixTransportPerKategori.get(val) || (forrigeErLiten && nyErLiten ? eksisterende : "");
    document.querySelectorAll('.binOpt[data-group="transport"]').forEach(el => {
      el.checked = !!neste && el.dataset.value === neste;
    });
    opsixForrigeTransportKategori = val;
  }
  setHidden($("transport_bare_label"), val !== "Barn");
  setHidden($("transport_kuvose")?.closest("label"), val === "Barn");
  const brukerGram = val === "Nyfødt" || val === "Spedbarn";
  const viserGA = brukerGram;
  const viserTransportform = val === "Nyfødt" || val === "Spedbarn" || val === "Barn";
  const weightWrap = $("weightWrap");

  // Vektfeltet skal alltid være synlig
  setHidden(weightWrap, false);

  // GA skal kun vises ved nyfødt og spedbarn
  setHidden(spedbarnExtraWrap, !viserGA);

  // Transportform vises kun for barn
  setHidden(transportWrap, !viserTransportform);
  // Ingen transportform får endret betydning ved bytte av pasientkategori.

  // Velg standardenhet for pasientkategori kun når vektfeltet er tomt.
  // Registrert vekt og manuelt valgt enhet skal ikke endres ved kategoribytte.
  if (!clean($("vekt").value) && $("vekt").dataset.unitManual !== "true") {
    setWeightUnit(brukerGram ? "g" : "kg");
  }

  /* ==========================================
     FJERN UAKTUELL TRANSPORTFORM
  ========================================== */

  // Transportvalg bevares når transportseksjonen er skjult.

  /* ==========================================
     GESTASJONSALDER
  ========================================== */

  // GA-data beholdes ved kategoriskifte og rapporteres bare når relevant.
  updateTitle();
  // Samme endringsvei ved musevalg, tastaturvalg og nullstilling.
  if (typeof window.opsixGcsCategoryChanged === "function") {
    window.opsixGcsCategoryChanged();
  }
}

function updateCaveUI() {
  const valgt = document.querySelector(".caveRadio:checked");
  const skalVises = valgt && valgt.dataset.value === "Ja";
  setHidden(caveTextWrap, !skalVises);
  // Ikke slett spesifikasjon ved midlertidig endring av CAVE.
}

function calcMapFromSysDia(sysRaw, diaRaw) {
  const sys = Number(clean(sysRaw)),
    dia = Number(clean(diaRaw));
  return !sys || !dia ? "" : String(Math.round((sys + 2 * dia) / 3));
}

function updateMapField() {
  const mapEl = $("map");

  // Manuell MAP skal ikke overskrives
  if (mapEl.dataset.auto === "manual" && clean(mapEl.value)) {
    return;
  }
  const auto = calcMapFromSysDia($("btSys").value, $("btDia").value);
  if (auto) {
    mapEl.value = auto;
    mapEl.dataset.auto = "1";
  } else if (mapEl.dataset.auto === "1") {
    mapEl.value = "";
    mapEl.dataset.auto = "";
  }
}

function normalizeNumericField(el, maxDigits, maxValue) {
  let raw = (el.value || "").replace(/\D/g, "");
  if (maxValue != null && raw) {
    const numeric = Number(raw);
    if (numeric > maxValue) raw = String(maxValue);
  }
  if (raw.length > maxDigits) raw = raw.slice(0, maxDigits);
  if (el.value !== raw) el.value = raw;
  return raw;
}

function normalizeDecimalField(el, maxIntegerDigits, maxDecimals, decimalSep = ',') {
  let v = el.value || '';
  const sep = decimalSep || ','; // allow digits and one separator
  // replace dot with chosen separator to be forgiving
  v = v.replace('.', sep);
  // remove everything except digits and separator
  v = v.split('').filter((c, i, arr) => /\d/.test(c) || c === sep && arr.indexOf(sep) === i).join('');
  const parts = v.split(sep);
  let intPart = parts[0] || '';
  let decPart = parts[1] || '';
  if (intPart.length > maxIntegerDigits) intPart = intPart.slice(0, maxIntegerDigits);
  if (decPart.length > maxDecimals) decPart = decPart.slice(0, maxDecimals);
  // keep the separator in the output if the user has entered it (parts.length>1),
  // even when the decimal part is still empty — this lets the user type '36,' then '5'
  const out = parts.length > 1 ? intPart + sep + decPart : intPart;
  if (el.value !== out) el.value = out;
  return {
    raw: out,
    int: intPart,
    dec: decPart
  };
}

function focusNextField(currentId) {
  const next = {
    rf: "spo2",
    spo2: "puls",
    puls: "btSys",
    btSys: "btDia",
    btDia: "map",
    map: "temp",
    temp: "gcs"
  }[currentId];
  const nextEl = next ? $(next) : null;
  if (nextEl) {
    nextEl.focus();
    if (typeof nextEl.select === "function") nextEl.select();
  }
}

function handleVitalInput(evt) {
  const id = evt.target.id;
  if (id === "rf") {
    normalizeNumericField(evt.target, 3);
  } else if (id === "spo2") {
    normalizeNumericField(evt.target, 3);
  } else if (id === "puls") {
    normalizeNumericField(evt.target, 3);
  } else if (id === "btSys") {
    normalizeNumericField(evt.target, 3);
  } else if (id === "btDia") {
    normalizeNumericField(evt.target, 3);
  } else if (id === "map") {
    normalizeNumericField(evt.target, 3);
  } else if (id === "temp") {
    normalizeDecimalField(evt.target, 2, 1, ',');
  }
}

function handleVitalSpace(evt) {
  if (evt.key !== " ") return;
  const id = evt.target.id;
  let digits = (evt.target.value || "").replace(/\D/g, "");
  if (id === "temp") {
    const r = (evt.target.value || "").replace('.', ',').split(',');
    digits = r[0] || '';
  }
  const mins = {
    rf: 1,
    spo2: 1,
    puls: 1,
    btSys: 1,
    btDia: 1,
    map: 1,
    temp: 1
  }[id];
  if (mins == null || digits.length < mins) return;
  evt.preventDefault();
  focusNextField(id);
}

/* ======================================================
   FELLES SMITTEFELT
====================================================== */

function updateSmitteSpes() {
  const valgt = document.querySelector(".smitteBase:checked");
  const blodsmitte = $("sm_blod")?.checked;
  const vanligSmitte = !!valgt && valgt.id !== "sm_ingen";
  const skalVises = vanligSmitte || !!blodsmitte;
  setHidden($("smitteSpesWrap"), !skalVises);
  // Behold spesifikasjon for eventuell gjenoppretting.
}

function refreshTrachDeps() {
  setHidden(trachO2Wrap, !trO2?.checked);
  setHidden(trachVentWrap, !trVent?.checked);
  // Trakeostomidetaljer beholdes selv når operatøren bytter modus.
}

function handleAirwayChange() {
  const v = getBinaryValue("airwayMain");
  [spontO2Wrap, highFlowWrap, nivWrap, biPAPWrap, intubWrap, trachWrap].forEach(el => setHidden(el, true));
  if (["Spontan med O2", "Spontan m/O2"].includes(v)) setHidden(spontO2Wrap, false);else if (["Spontant med high flow", "Spontant m/high flow"].includes(v)) setHidden(highFlowWrap, false);else if (v === "CPAP") setHidden(nivWrap, false);else if (v === "BiPAP") setHidden(biPAPWrap, false);else if (v === "Intubert") setHidden(intubWrap, false);else if (v === "Trakeostomi") setHidden(trachWrap, false);
  refreshTrachDeps();
}

function updateAcuteAirwayDetails() {
  const a = getBinaryValue("acuteAirway");
  [
    acuteSpontO2Wrap,
    acuteHighFlowWrap,
    acuteNivWrap,
    acuteBiPAPWrap,
    acuteIntubWrap,
    acuteTrachWrap,
    acuteTrachO2Wrap,
    acuteTrachVentWrap
  ].forEach(el => setHidden(el, true));
  if (["Spontan med O2", "Spontan m/O2"].includes(a)) {
    setHidden(acuteSpontO2Wrap, false);
  }
  if (["Spontant med high flow", "Spontant m/high flow"].includes(a)) {
    setHidden(acuteHighFlowWrap, false);
  }
  if (a === "CPAP") setHidden(acuteNivWrap, false);
  if (a === "BiPAP") setHidden(acuteBiPAPWrap, false);
  if (a === "Intubert") {
    setHidden(acuteIntubWrap, false);
  }
  if (a === "Trakeostomi") {
    setHidden(acuteTrachWrap, false);
    const trachO2 = $("acute_tr_o2")?.checked;
    const trachVent = $("acute_tr_vent")?.checked;
    setHidden(acuteTrachO2Wrap, !trachO2);
    setHidden(acuteTrachVentWrap, !trachVent);
  }
}

function copyVal(from, to) {
  const kilde = $(from),
    mottaker = $(to);
  if (!kilde || !mottaker) {
    console.warn("Manglende felt-ID ved synkronisering:", from, to);
    return;
  }
  if (clean(kilde.value) && !clean(mottaker.value)) mottaker.value = kilde.value;
}
/* ======================================================
   FELLES AKTUELT-TEKST

   Aktuelt er én opplysning som kan redigeres
   fra begge hastegradvisningene.

   Siste registrerte tekst skal alltid gjelde.
====================================================== */

function bindAktueltSynkronisering() {
  [["hovedproblem", "acuteHovedproblem"], ["acuteHovedproblem", "hovedproblem"]].forEach(([fraId, tilId]) => {
    $(fraId).addEventListener("input", () => {
      const fra = $(fraId);
      const til = $(tilId);
      til.value = fra.value;
      autoGrowTextarea(til);
    });
  });
}

/* ======================================================
   FELLES REKVIRERENDE LEGE

   Siste registrerte navn og telefonnummer
   gjelder ved alle hastegrader.
====================================================== */

function bindRekvirerendeLegeSynkronisering() {
  const feltpar = [["rekNavn", "acuteRekNavn"], ["rekTlf", "acuteRekTlf"]];
  feltpar.forEach(([fullId, acuteId]) => {
    const full = $(fullId);
    const acute = $(acuteId);
    if (!full || !acute) return;
    full.addEventListener("input", () => {
      acute.value = full.value;
    });
    acute.addEventListener("input", () => {
      full.value = acute.value;
    });
  });
}

function syncAcuteToFull() {
  copyVal("acuteHovedproblem", "hovedproblem");
  const a = getBinaryValue("acuteAirway");
  if (a && !getBinaryValue("airwayMain")) setBinaryValue("airwayMain", a);
  [
    ["acuteSpontO2Liter", "spontO2Liter"],
    ["acuteHighFlowFio2", "highFlowFio2"],
    ["acuteHighFlowFlow", "highFlowFlow"],
    ["acuteNivFio2", "nivFio2"],
    ["acuteCpapPressure", "cpapPressure"],
    ["acuteBiPAPIPAP", "biPAPIPAP"],
    ["acuteBiPAPEPAP", "biPAPEPAP"],
    ["acuteBiPAPFio2", "biPAPFio2"],
    ["acuteIntubFio2", "intubFio2"],
    ["acuteIntubPeep", "intubPeep"],
    ["acuteIntubTopp", "intubTopp"],
    ["acuteTrachO2Liter", "trachO2Liter"],
    ["acuteTrachVentFio2", "trachVentFio2"],
    ["acuteTrachVentPeep", "trachVentPeep"],
    ["acuteTrachVentTopp", "trachVentTopp"],
    ["acuteRekNavn", "rekNavn"],
    ["acuteRekTlf", "rekTlf"]
  ].forEach(x => copyVal(...x));
  if ($("acute_tr_spont").checked) $("tr_spont").checked = true;
  if ($("acute_tr_o2").checked) $("tr_o2").checked = true;
  if ($("acute_tr_vent").checked) $("tr_vent").checked = true;
}

function syncFullToAcute() {
  copyVal("hovedproblem", "acuteHovedproblem");
  const a = getBinaryValue("airwayMain");
  if (a && !getBinaryValue("acuteAirway")) setBinaryValue("acuteAirway", a);
  [
    ["spontO2Liter", "acuteSpontO2Liter"],
    ["highFlowFio2", "acuteHighFlowFio2"],
    ["highFlowFlow", "acuteHighFlowFlow"],
    ["nivFio2", "acuteNivFio2"],
  ["cpapPressure", "acuteCpapPressure"],
  ["biPAPIPAP", "acuteBiPAPIPAP"],
  ["biPAPEPAP", "acuteBiPAPEPAP"],
  ["biPAPFio2", "acuteBiPAPFio2"],
    ["cpapPressure", "acuteCpapPressure"],
    ["biPAPIPAP", "acuteBiPAPIPAP"],
    ["biPAPEPAP", "acuteBiPAPEPAP"],
    ["biPAPFio2", "acuteBiPAPFio2"],
    ["intubFio2", "acuteIntubFio2"],
    ["intubPeep", "acuteIntubPeep"],
    ["intubTopp", "acuteIntubTopp"],
    ["trachO2Liter", "acuteTrachO2Liter"],
    ["trachVentFio2", "acuteTrachVentFio2"],
    ["trachVentPeep", "acuteTrachVentPeep"],
    ["trachVentTopp", "acuteTrachVentTopp"],
    ["rekNavn", "acuteRekNavn"],
    ["rekTlf", "acuteRekTlf"]
  ].forEach(x => copyVal(...x));
  if ($("tr_spont").checked) $("acute_tr_spont").checked = true;
  if ($("tr_o2").checked) $("acute_tr_o2").checked = true;
  if ($("tr_vent").checked) $("acute_tr_vent").checked = true;
  updateAcuteAirwayDetails();
}
/* ======================================================
   FELLES LUFTVEISSTATUS

   Sist registrerte luftveisstatus skal alltid være
   gjeldende, uavhengig av hastegrad.

   Den andre luftveisstatusen erstattes automatisk.
====================================================== */

const LUFTVEI_DETALJFELTER = [
  ["spontO2Liter", "acuteSpontO2Liter"],
  ["highFlowFio2", "acuteHighFlowFio2"],
  ["highFlowFlow", "acuteHighFlowFlow"],
  ["nivFio2", "acuteNivFio2"],
  ["cpapPressure", "acuteCpapPressure"],
  ["biPAPIPAP", "acuteBiPAPIPAP"],
  ["biPAPEPAP", "acuteBiPAPEPAP"],
  ["biPAPFio2", "acuteBiPAPFio2"],
  ["intubFio2", "acuteIntubFio2"],
  ["intubPeep", "acuteIntubPeep"],
  ["intubTopp", "acuteIntubTopp"],
  ["trachO2Liter", "acuteTrachO2Liter"],
  ["trachVentFio2", "acuteTrachVentFio2"],
  ["trachVentPeep", "acuteTrachVentPeep"],
  ["trachVentTopp", "acuteTrachVentTopp"]
];
const LUFTVEI_TRACHVALG = [["tr_spont", "acute_tr_spont"], ["tr_o2", "acute_tr_o2"], ["tr_vent", "acute_tr_vent"]];

/* ======================================================
   SYNKRONISERING AV LUFTVEIER
====================================================== */

let opsixForrigeLuftveisvalg = "";
function markerRespForRecheckOnAirway(newAirway) {
  if (newAirway === opsixForrigeLuftveisvalg) return;
  if (document.querySelector(".respRadio:checked")) {
    document.body.dataset.opsixRespRecheck = "true";
  }
  opsixForrigeLuftveisvalg = newAirway;
  oppdaterRespBekreftelsesVisning();
}
function oppdaterRespBekreftelsesVisning() {
  setHidden($("opsixRespRecheck"), document.body.dataset.opsixRespRecheck !== "true" || !document.querySelector(".respRadio:checked"));
}
function synkroniserLuftveiFra(kilde) {
  const fraAkutt = kilde === "acute";
  const fraGruppe = fraAkutt ? "acuteAirway" : "airwayMain";
  const tilGruppe = fraAkutt ? "airwayMain" : "acuteAirway";
  markerRespForRecheckOnAirway(getBinaryValue(fraGruppe));

  // Erstatt tidligere luftveisvalg med gjeldende valg.

  setBinaryValue(tilGruppe, getBinaryValue(fraGruppe));

  // Synkroniser tilhørende luftveisverdier.

  const relevant = {
    "Spontan m/O2": ["spontO2Liter"],
    "Spontant m/high flow": ["highFlowFio2", "highFlowFlow"],
    "Spontant med high flow": ["highFlowFio2", "highFlowFlow"],
    "CPAP": ["nivFio2", "cpapPressure"],
    "BiPAP": ["biPAPIPAP", "biPAPEPAP", "biPAPFio2"],
    "NIV (CPAP/BiPAP)": ["nivFio2", "cpapPressure"],
    "Intubert": ["intubFio2", "intubPeep", "intubTopp"],
    "Trakeostomi": ["trachO2Liter", "trachVentFio2", "trachVentPeep", "trachVentTopp"]
  };
  const activeFields = relevant[getBinaryValue(fraGruppe)] || [];
  LUFTVEI_DETALJFELTER.filter(([fullId]) => activeFields.includes(fullId)).forEach(([fullId, akuttId]) => {
    const fra = $(fraAkutt ? akuttId : fullId);
    const til = $(fraAkutt ? fullId : akuttId);
    if (fra && til) {
      til.value = fra.value;
    }
  });

  // Synkroniser trakeostomivalg.

  LUFTVEI_TRACHVALG.forEach(([fullId, akuttId]) => {
    const fra = $(fraAkutt ? akuttId : fullId);
    const til = $(fraAkutt ? fullId : akuttId);
    if (fra && til) {
      til.checked = fra.checked;
    }
  });

  // Oppdater begge luftveisvisningene.

  handleAirwayChange();
  updateAcuteAirwayDetails();
}

/* ======================================================
   OPPDATER LUFTVEIER VED ENDRING AV DETALJFELTER
====================================================== */

function bindLuftveiDetaljer() {
  const idTilKilde = new Map();
  LUFTVEI_DETALJFELTER.forEach(([fullId, akuttId]) => {
    idTilKilde.set(fullId, "full");
    idTilKilde.set(akuttId, "acute");
  });
  document.addEventListener("input", event => {
    const kilde = idTilKilde.get(event.target.id);
    if (kilde) {
      synkroniserLuftveiFra(kilde);
    }
  });
}

/* ======================================================
   SYNKRONISERING VED BYTTE AV HASTEGRAD
====================================================== */

function syncVisibleSharedFieldsBeforeSwitch() {
  if (forrigeHastegrad === "Akutt" && valgtHastegrad !== "Akutt") {
    syncAcuteToFull();
    synkroniserLuftveiFra("acute");
  } else if (forrigeHastegrad !== "Akutt" && valgtHastegrad === "Akutt") {
    syncFullToAcute();
    synkroniserLuftveiFra("full");
  }
}

/* ======================================================
   TILGANGER VED AKUTT
   Behold registrerte valg synlige, skjul ubesvarte.
====================================================== */
function oppdaterAkuttTilgangerVisning() {
  const akutt = isAcute();
  const seksjon = seksjoner["full-tilganger"];
  if (!seksjon) return;
  let harRegistrerteTilganger = false;
  ["til_ingen", "til_cvk", "til_pvk"].forEach(id => {
    const input = $(id);
    const chip = input?.closest("label");
    if (!input || !chip) return;
    const erValgt = input.checked;
    if (erValgt) harRegistrerteTilganger = true;
    setHidden(chip, akutt && !erValgt);
  });

  // Behold allerede registrerte friteksttilganger.
  document.querySelectorAll("#tilgangerDynamicBody .opsix-custom-chip-row").forEach(rad => {
    const tekst = rad.querySelector(".tilgangText");
    const avkrysset = rad.querySelector(".tilgangDynChk");
    const registrert = !!avkrysset?.checked || !!clean(tekst?.value);
    if (registrert) harRegistrerteTilganger = true;
    setHidden(rad, akutt && !registrert);
  });

  // Hele seksjonen skjules ved Akutt når ingen
  // tilganger tidligere er registrert.
  setHidden(seksjon, akutt && !harRegistrerteTilganger);
}

function oppdaterAkuttUtstyrVisning() {
  const akutt = isAcute();

  // Vis bare tidligere avkryssede utstyrsvalg ved Akutt.
  document.querySelectorAll(".akuttSkjulUtstyr").forEach(chip => {
    const input = chip.querySelector("input[type='checkbox']");
    const erValgt = !!input?.checked;
    setHidden(chip, akutt && !erValgt);
  });

  // Behold registrert annet utstyr, men skjul tomme felt.
  const container = $("utstyrDynamicBody");
  if (container) {
    let harRegistrertUtstyr = false;
    container.querySelectorAll(".dynamicRow").forEach(row => {
      const input = row.querySelector(".drenAnnetText");
      const checkbox = row.querySelector(".drenAnnetChk");
      const erRegistrert = !!checkbox?.checked || !!clean(input?.value);
      if (erRegistrert) {
        harRegistrertUtstyr = true;
      }
      setHidden(row, akutt && !erRegistrert);
    });
    setHidden(container, akutt && !harRegistrertUtstyr);
  }
}

function updateMainVisibility() {
  const h = getBinaryValue("hast");
  const harHastegrad = !!h;
  const acute = isAcute();
  document.body.classList.toggle("opsix-akutt", acute);
  setHidden(mainContent, !harHastegrad);
  if (!harHastegrad) {
    setHidden(acuteTop, true);
    setHidden(fullTop, true);
    setHidden(sharedEquipmentBlock, true);
    setHidden(safetyBlock, true);
    setHidden(acuteDoctorBlock, true);
    setHidden(sharedBottom, true);
    setHidden($("reportActions"), true);
    setHidden($("rapport"), true);
   setHidden($("feedbackWrap"), false);
    rapport.value = "";
    return;
  }

  // Akutt-del
  visFeltgruppe("acuteTop", acute);

  // Ikke-akutt-del
  visFeltgruppe("fullTop", !acute);

  // Smitte, CAVE og HLR/respirator vises både ved Akutt og Haster
  setHidden(safetyBlock, false);

  // Rekvirerende lege for Akutt vises nederst i Akutt-flyten
  visFeltgruppe("acuteDoctorBlock", acute);

  // Oppdater bevarte seksjoner før tilganger og utstyr vises.

  // Oppdater legefeltene for valgt hastegrad.
  visFeltgruppe("sharedBottom", !acute);

  // Rapport og knapper skal alltid vises når hastegrad er valgt
  setHidden($("reportActions"), false);
  setHidden($("rapport"), false);
  setHidden($("feedbackWrap"), false);
  if (acute) {
    updateAcuteAirwayDetails();
  } else {
    handleAirwayChange();
  }
  oppdaterSeksjonsvisning();

  // T057: Én felles Utstyr-seksjon, ett pumpefelt i alle hastegrader.
  setHidden(sharedEquipmentBlock, false);
  oppdaterAkuttTilgangerVisning();
  setHidden(seksjoner["full-utstyr"], false);
  oppdaterAkuttUtstyrVisning();
  updateTitle();
}

/* ======================================================
   EVENT BINDING
====================================================== */
function bindHastegradEvents() {
  function velgHastegrad(btn) {
    const neste = btn.dataset.haste;
    if (!neste) return;

    // Bevar innhold før feltene skifter visningsmodus.
    huskUtfylteFeltgrupper();
    forrigeHastegrad = valgtHastegrad;
    valgtHastegrad = neste === forrigeHastegrad ? "" : neste;
    syncVisibleSharedFieldsBeforeSwitch();
    document.querySelectorAll(".hasteCard").forEach(b => {
      const active = b.dataset.haste === valgtHastegrad;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    updateMainVisibility();
    lagRapport();
  }
  document.querySelectorAll(".hasteCard").forEach(btn => {
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => velgHastegrad(btn));
  });
}
/* ======================================================
   GCS – HURTIGREGISTRERING
====================================================== */

function bindGcsHurtigregistrering() {
  const felt = $("gcs");
  if (!felt) return;
  felt.addEventListener("input", () => {
    const tekst = felt.value.trim().replace(/\s+/g, "");

    // Tre siffer blir automatisk E+V+M

    if (/^\d{3}$/.test(tekst)) {
      const oye = tekst[0];
      const verbal = tekst[1];
      const motorisk = tekst[2];
      felt.value = oye + "+" + verbal + "+" + motorisk;
    }
  });
}

function bindVitalEvents() {
  ["btSys", "btDia"].forEach(id => {
    const el = $(id);
    if (el) {
      el.addEventListener("input", () => {
        handleVitalInput({
          target: el
        });
        updateMapField();
      });
      el.addEventListener("keydown", handleVitalSpace);
    }
  });

  /* ==========================================
     MANUELL MAP
  ========================================== */

  $("map").addEventListener("input", event => {
    handleVitalInput(event);
    $("map").dataset.auto = clean($("map").value) ? "manual" : "";
  });
  $("map").addEventListener("keydown", handleVitalSpace);

  /* ==========================================
     ØVRIGE VITALPARAMETRE
  ========================================== */

  ["rf", "spo2", "puls", "temp"].forEach(id => {
    const el = $(id);
    if (el) {
      el.addEventListener("input", handleVitalInput);
      el.addEventListener("keydown", handleVitalSpace);
    }
  });
}

function bindAutoGrowEvents() {
  document.querySelectorAll(".autoGrow").forEach(el => el.addEventListener("input", () => autoGrowTextarea(el)));
}

function bindPvkEvents() {
  pvkAntall.addEventListener("input", () => {
    pvkChk.checked = !!pvkAntall.value;
    updateTilgangerUI();
    lagRapport();
  });
  pvkChk.addEventListener("change", () => {
    if (!pvkChk.checked) {
      pvkAntall.value = "";
    }
    updateTilgangerUI();
    lagRapport();
  });
}

function bindCvkEvents() {
  $("cvkLumen")?.addEventListener("input", () => {
    $("til_cvk").checked = !!$("cvkLumen").value;
    updateTilgangerUI();
    lagRapport();
  });
  $("til_cvk")?.addEventListener("change", () => {
    if (!$("til_cvk").checked) {
      $("cvkLumen").value = "";
    }
    updateTilgangerUI();
    lagRapport();
  });
}

function updateUtstyrPumpeUI() {
  setHidden(utstPumperAntall, !utstPumperChk?.checked);
}

function bindUtstyrPumpeEvents() {
  utstPumperAntall.addEventListener("input", () => {
    utstPumperChk.checked = !!utstPumperAntall.value;
    updateUtstyrPumpeUI();
    lagRapport();
  });
  utstPumperChk.addEventListener("change", () => {
    if (!utstPumperChk.checked) {
      utstPumperAntall.value = "";
    }
    updateUtstyrPumpeUI();
    lagRapport();
  });
}

function bindToggleEvents() {
  document.addEventListener("change", e => {
    if (!e.target.classList.contains("specChoice")) return;
    e.stopPropagation();
    const specName = e.target.dataset.spec;
    const checked = e.target.checked;
    document.querySelectorAll('.specChoice[data-spec="' + specName + '"]').forEach(cb => {
      cb.checked = checked;
    });
    lagRapport();
  }, true);
  document.addEventListener("click", e => {
    const cell = e.target.closest(".toggleCell");
    if (!cell) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "select" || tag === "textarea" || e.target.closest(".clickableChoice")) {
      return;
    }
    if (cell.classList.contains("specCell")) {
      if (tag === "input") return;
      const cb = cell.querySelector(".specChoice");
      if (!cb) return;
      setSpecChoice(cb.dataset.spec, !cb.checked);
      return;
    }
    if (tag === "input") return;
    const id = cell.dataset.toggle;
    if (!id) return;
    const master = $(id);
    if (!master) return;
    if (master.classList.contains("binOpt") || master.classList.contains("trachOpt") || master.classList.contains("acuteTrachOpt")) {
      return;
    }
    if (master.type === "radio") {
      master.checked = true;
    } else {
      master.checked = !master.checked;
    }
    lagRapport();
  });
}

function bindSpedbarnEvents() {
  document.querySelectorAll(".spedRadio").forEach(radio => {
    const chip = radio.closest(".spedChip");
    if (!chip) return;
    chip.addEventListener("pointerdown", () => {
      radio.dataset.wasChecked = radio.checked ? "true" : "false";
    });
    chip.addEventListener("click", event => {
      event.preventDefault();
      const wasChecked = radio.dataset.wasChecked === "true";

      // Slå av alle alternativer først
      document.querySelectorAll(".spedRadio").forEach(otherRadio => {
        otherRadio.checked = false;
        otherRadio.dataset.wasChecked = "false";
      });

      // Hvis alternativet ikke allerede var valgt,
      // velges det. Var det valgt, forblir alt avslått.
      if (!wasChecked) {
        radio.checked = true;
      }
      updateSpedbarnUI();
      lagRapport();
    });
  });
}

function bindCaveEvents() {
  document.querySelectorAll(".caveRadio").forEach(radio => {
    const chip = radio.closest(".medChip");
    if (!chip) return;
    chip.addEventListener("pointerdown", () => {
      radio.dataset.wasChecked = radio.checked ? "true" : "false";
    });
    chip.addEventListener("click", e => {
      e.preventDefault();
      const wasChecked = radio.dataset.wasChecked === "true";
      if (wasChecked) {
        radio.checked = false;
      } else {
        document.querySelectorAll(".caveRadio").forEach(r => {
          r.checked = false;
        });
        radio.checked = true;
      }
      updateCaveUI();
      lagRapport();
    });
  });
}

function bindBinaryOptionEvents() {
  document.querySelectorAll(".binOpt").forEach(chk => {
    const label = chk.closest("label");
    if (!label) return;
    label.addEventListener("pointerdown", () => {
      chk.dataset.wasChecked = chk.checked ? "true" : "false";
    });
    label.addEventListener("click", e => {
      e.preventDefault();
      const g = chk.dataset.group;
      const wasChecked = chk.dataset.wasChecked === "true";
      const canToggleOff = g === "airwayMain" || g === "acuteAirway" || g === "transport";
      document.querySelectorAll('.binOpt[data-group="' + g + '"]').forEach(o => {
        o.checked = false;
        o.dataset.wasChecked = "false";
      });
      if (!wasChecked || !canToggleOff) {
        chk.checked = true;
      }
      if (g === "transport") {
        updateTitle();
      }
      if (g === "airwayMain") {
        synkroniserLuftveiFra("full");
        handleAirwayChange();
        updateAcuteAirwayDetails();
      }
      if (g === "acuteAirway") {
        synkroniserLuftveiFra("acute");
        updateAcuteAirwayDetails();
        handleAirwayChange();
      }
      lagRapport();
    });
  });
}

function bindTrachEvents() {
  document.querySelectorAll(".trachOpt").forEach(chk => {
    const cell = chk.closest("label");
    if (!cell) return;
    cell.addEventListener("pointerdown", () => {
      chk.dataset.wasChecked = chk.checked ? "true" : "false";
    });
    cell.addEventListener("click", e => {
      e.preventDefault();
      const wasChecked = chk.dataset.wasChecked === "true";
      document.querySelectorAll(".trachOpt").forEach(o => {
        o.checked = false;
        o.dataset.wasChecked = "false";
      });
      if (!wasChecked) {
        chk.checked = true;
      }
      refreshTrachDeps();
      synkroniserLuftveiFra("full");
      lagRapport();
    });
  });
}

function bindAcuteTrachEvents() {
  document.querySelectorAll(".acuteTrachOpt").forEach(chk => {
    const cell = chk.closest(".toggleCell");
    if (!cell) return;
    cell.addEventListener("pointerdown", () => {
      chk.dataset.wasChecked = chk.checked ? "true" : "false";
    });
    cell.addEventListener("click", e => {
      e.preventDefault();
      const wasChecked = chk.dataset.wasChecked === "true";
      document.querySelectorAll(".acuteTrachOpt").forEach(o => {
        o.checked = false;
        o.dataset.wasChecked = "false";
      });
      if (!wasChecked) {
        chk.checked = true;
      }
      updateAcuteAirwayDetails();
      synkroniserLuftveiFra("acute");
      lagRapport();
    });
  });
}

/* ======================================================
   GJENSIDIG UTELUKKENDE SMITTEVALG

   Ingen kjente kan ikke kombineres med smitte.
   Ordinære smittetyper kan velges bort.
   Blodsmitte kan kombineres med øvrig smitte.
====================================================== */

function bindSmitteEvents() {
  const ingen = $("sm_ingen");
  const blod = $("sm_blod");
  document.querySelectorAll(".smitteBase").forEach(radio => {
    const chip = radio.closest("label");
    if (!chip) return;
    chip.addEventListener("click", event => {
      event.preventDefault();
      const varValgt = radio.checked;
      document.querySelectorAll(".smitteBase").forEach(other => {
        other.checked = false;
      });
      if (!varValgt) {
        radio.checked = true;

        // Ingen kjente utelukker blodsmitte.
        if (radio === ingen) {
          blod.checked = false;
        }
      }
      updateSmitteSpes();
      lagRapport();
    });
  });
  blod?.addEventListener("change", () => {
    // Registrert blodsmitte utelukker
    // samtidig valg av Ingen kjente.
    if (blod.checked && ingen) {
      ingen.checked = false;
    }
    updateSmitteSpes();
    lagRapport();
  });
}

function bindAcuteAirwayInputEvents() {
  [
    "acuteSpontO2Liter",
    "acuteHighFlowFio2",
    "acuteHighFlowFlow",
    "acuteNivFio2",
    "acuteCpapPressure",
    "acuteBiPAPIPAP",
    "acuteBiPAPEPAP",
    "acuteBiPAPFio2",
    "acuteIntubFio2",
    "acuteIntubPeep",
    "acuteIntubTopp",
    "acuteTrachO2Liter",
    "acuteTrachVentFio2",
    "acuteTrachVentPeep",
    "acuteTrachVentTopp"
  ].forEach(id => $(id)?.addEventListener("input", () => {
    updateAcuteAirwayDetails();
    lagRapport();
  }));
}

function updateHlrRespUI() {
  const hlrVal = document.querySelector(".hlrRadio:checked")?.value || "";
  const respVal = document.querySelector(".respRadio:checked")?.value || "";
  setHidden($("hlrMinusTextWrap"), hlrVal !== "Nei");
  setHidden($("respMinusTextWrap"), respVal !== "Nei");
  // Bevar lege og dato også om status midlertidig endres.
  oppdaterRespBekreftelsesVisning();
}

function bindHlrRespEvents() {
  document.querySelectorAll(".hlrRadio, .respRadio").forEach(radio => {
    const chip = radio.closest(".medChip");
    if (!chip) return;
    chip.addEventListener("pointerdown", () => {
      radio.dataset.wasChecked = radio.checked ? "true" : "false";
    });
    chip.addEventListener("click", e => {
      e.preventDefault();
      const wasChecked = radio.dataset.wasChecked === "true";
      if (wasChecked) {
        radio.checked = false;
      } else {
        radio.checked = true;
      }
      if (radio.classList.contains("respRadio")) document.body.dataset.opsixRespRecheck = "false";
      updateHlrRespUI();
      lagRapport();
    });
  });
}

function bindEvents() {
  bindHastegradEvents();
  bindAutoGrowEvents();
  bindVitalEvents();
  bindGcsHurtigregistrering();
  bindAktueltSynkronisering();
  bindRekvirerendeLegeSynkronisering();
  bindPvkEvents();
  bindCvkEvents();
  bindUtstyrPumpeEvents();
  bindHighFlowNumberOnly();
  // Felles bevarende logikk håndterer nå Nei-valg i alle gruppene.
  bindSpedbarnEvents();
  document.querySelectorAll("[data-weight-unit]").forEach(button => {
    button.addEventListener("click", () => {
      setWeightUnit(button.dataset.weightUnit);
      $("vekt").dataset.unitManual = "true";
      lagRapport();
    });
  });
  bindCaveEvents();
  bindSmitteEvents();
  bindHlrRespEvents();
  $("opsixRespConfirm")?.addEventListener("click", () => {
    document.body.dataset.opsixRespRecheck = "false";
    oppdaterRespBekreftelsesVisning();
    lagRapport();
  });
  bindBinaryOptionEvents();
  bindTrachEvents();
  bindAcuteTrachEvents();
  bindSmartChipLogic();
  bindAcuteAirwayInputEvents();
  bindToggleEvents();

  // Synkroniser etter øvrig feltbehandling
  bindLuftveiDetaljer();
  $("copyBtn")?.addEventListener("click", kopierRapport);
  $("resetBtn")?.addEventListener("click", nullstillSkjema);
  function oppdaterRapportFraFelt() {
    huskUtfylteFeltgrupper();
    lagRapport();
  }
  document.addEventListener("input", oppdaterRapportFraFelt);
  document.addEventListener("change", oppdaterRapportFraFelt);
}

/* ======================================================
   DYNAMISKE FELTER
====================================================== */
// OPSIX: redigerbare medikamentchips – én ledig chip per gruppe.
// Samme CSS-klasser/checkboxer som før, slik at rapport og nullstilling
// fortsatt bruker eksisterende medikamentkategorier.
const opsixChipMeasureCanvas = document.createElement("canvas");
const opsixChipMeasureContext = opsixChipMeasureCanvas.getContext("2d");

function resizeMedicationChip(field) {
  if (!field || !field.isConnected) return;
  const container = field.closest(".medDynamic, .accessDynamic");
  const available = Math.max(140, Math.floor(container?.clientWidth || 300));
  const minWidth = Math.min(160, available);
  const style = getComputedStyle(field);
  const text = field.value || "";
  const longestLine = (text.split("\n").sort((a,b) => b.length-a.length)[0] || field.placeholder || "");
  if (opsixChipMeasureContext) opsixChipMeasureContext.font = style.font;
  const measured = opsixChipMeasureContext ? opsixChipMeasureContext.measureText(longestLine).width : longestLine.length * 9;
  const horizontal = parseFloat(style.paddingLeft || 0) + parseFloat(style.paddingRight || 0) + 6;
  field.style.width = Math.min(available, Math.max(minWidth, Math.ceil(measured + horizontal))) + "px";
  field.style.height = "40px";
  field.style.height = Math.max(40, field.scrollHeight) + "px";
}


function addDynamicTextRow(container, placeholder, checkboxClass, textClass) {
  container.dataset.medPlaceholder = placeholder;
  const row = document.createElement("div");
  row.className = "dynamicRow opsix-medication-chip-row";
  const chk = document.createElement("input");
  chk.type = "checkbox";
  chk.className = "chk " + checkboxClass;
  chk.tabIndex = -1;
  chk.setAttribute("aria-hidden", "true");
  const txt = document.createElement("textarea");
  txt.className = textClass + " opsix-medication-chip-input";
  txt.rows = 1;
  txt.placeholder = placeholder;
  txt.setAttribute("aria-label", placeholder);
  txt.setAttribute("autocomplete", "off");
  txt.setAttribute("spellcheck", "false");
  row.append(chk, txt);
  container.appendChild(row);
  txt.addEventListener("keydown", event => {
    // Enter flytter til neste tilgjengelige chip, ikke et linjeskift i rapporten.
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const next = row.nextElementSibling?.querySelector(".opsix-medication-chip-input");
      if (next) next.focus();
    }
  });
  txt.addEventListener("input", () => {
    // Formatering i rapporten forblir én medikamentlinje per chip.
    if (txt.value.includes("\n")) {
      const cursor = txt.selectionStart;
      txt.value = txt.value.replace(/\s*\n\s*/g, " ");
      txt.setSelectionRange(Math.min(cursor,txt.value.length),Math.min(cursor,txt.value.length));
    }
    chk.checked = !!clean(txt.value);
    const noChoice = textClass === "sedText" ? $("sed_nei") : textClass === "pressorText" ? $("pre_nei") : document.querySelector('input[name="medicationOther"][value="Nei"]');
    if (chk.checked && noChoice?.checked) {
      noChoice.checked = false;
      noChoice.opsixRestorePrevious?.();
    }
    if (textClass === "sedText") ensureSedBlankRow();
    if (textClass === "pressorText") ensurePressorBlankRow();
    if (textClass === "andreInfText") ensureAndreInfBlankRow();
    resizeMedicationChip(txt);
    // En tom chip midt i listen fjernes. Brukerens fokus flyttes til den ledige.
    const empty = !clean(txt.value);
    if (empty && row.nextElementSibling) {
      row.remove();
      const last = Array.from(container.querySelectorAll(".opsix-medication-chip-input")).at(-1);
      last?.focus();
    }
    lagRapport();
  });
  txt.addEventListener("change", () => { chk.checked = !!clean(txt.value); lagRapport(); });
  requestAnimationFrame(() => resizeMedicationChip(txt));
}

function ensureBlankByClass(textClass, addFn) {
  const texts = Array.from(document.querySelectorAll("." + textClass));
  if (!texts.length || !texts.some(t => !clean(t.value))) addFn();
}

function addSedRow() {
  addDynamicTextRow(sedDynamicBody, "Annet sedativ", "sedDynChk", "sedText");
}

function ensureSedBlankRow() {
  ensureBlankByClass("sedText", addSedRow);
}

function resetSedRows() {
  sedDynamicBody.innerHTML = "";
  addSedRow();
}

function addPressorRow() {
  addDynamicTextRow(pressorDynamicBody, "Annen pressor", "pressorDynChk", "pressorText");
}

function ensurePressorBlankRow() {
  ensureBlankByClass("pressorText", addPressorRow);
}

function resetPressorRows() {
  pressorDynamicBody.innerHTML = "";
  addPressorRow();
}

function addAndreInfRow() {
  addDynamicTextRow(andreInfBody, "Annet medikament", "andreInfChk", "andreInfText");
}

function ensureAndreInfBlankRow() {
  ensureBlankByClass("andreInfText", addAndreInfRow);
}

function resetAndreInfRows() {
  andreInfBody.innerHTML = "";
  addAndreInfRow();
}

function bindCustomChip(txt, chk, row, container, ensureBlank, noneId) {
  const resize = () => resizeMedicationChip(txt);
  txt.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      row.nextElementSibling?.querySelector(".opsix-custom-chip-input")?.focus();
    }
  });
  txt.addEventListener("input", () => {
    txt.value = txt.value.replace(/\s*\n\s*/g, " ");
    chk.checked = Boolean(clean(txt.value));
    if (chk.checked && $(noneId)?.checked) {
      $(noneId).checked = false;
      $(noneId).opsixRestorePrevious?.();
    }
    ensureBlank();
    resize();
    if (!clean(txt.value) && row.nextElementSibling) {
      row.remove();
      container.querySelector(".opsix-custom-chip-row:last-child textarea")?.focus();
    }
    lagRapport();
  });
  requestAnimationFrame(resize);
}

function addTilgangRow() {
  // Samme kompakte chip-inndata som medikamenter, uten ekstra meny/klikk.
  const row = document.createElement("div");
  row.className = "dynamicRow opsix-custom-chip-row";
  const chk = document.createElement("input");
  chk.type = "checkbox";
  chk.className = "chk tilgangDynChk";
  chk.tabIndex = -1;
  chk.setAttribute("aria-hidden", "true");
  const txt = document.createElement("textarea");
  txt.className = "tilgangText opsix-custom-chip-input";
  txt.placeholder = "Annen tilgang";
  txt.setAttribute("aria-label", "Annen tilgang");
  txt.rows = 1;
  txt.spellcheck = false;
  row.append(chk, txt);
  tilgangerDynamicBody.appendChild(row);
  bindCustomChip(txt, chk, row, tilgangerDynamicBody, ensureTilgangBlankRow, "til_ingen");
}

function ensureTilgangBlankRow() {
  const texts = Array.from(document.querySelectorAll(".tilgangText"));
  if (!texts.length || !texts.some(t => !clean(t.value))) addTilgangRow();
}

function resetTilgangRows() {
  tilgangerDynamicBody.innerHTML = "";
  addTilgangRow();
}

function addDrenAnnetField() {
  const row = document.createElement("div");
  row.className = "dynamicRow opsix-custom-chip-row";
  const chk = document.createElement("input");
  chk.type = "checkbox";
  chk.className = "chk drenAnnetChk";
  chk.tabIndex = -1;
  chk.setAttribute("aria-hidden", "true");
  const txt = document.createElement("textarea");
  txt.className = "drenAnnetText opsix-custom-chip-input";
  txt.placeholder = "Annet utstyr";
  txt.setAttribute("aria-label", "Annet utstyr");
  txt.rows = 1;
  txt.spellcheck = false;
  row.append(chk, txt);
  drenAnnetContainer.appendChild(row);
  bindCustomChip(txt, chk, row, drenAnnetContainer, ensureDrenAnnetBlankField, "utst_ingen");
}

function ensureDrenAnnetBlankField() {
  const texts = Array.from(document.querySelectorAll(".drenAnnetText"));
  if (!texts.length || !texts.some(t => !clean(t.value))) addDrenAnnetField();
}

function resetDrenAnnetFields() {
  drenAnnetContainer.innerHTML = "";
  addDrenAnnetField();
}

function collectDynamicTexts(textSelector, checkSelector) {
  const out = [];
  document.querySelectorAll(textSelector).forEach(txt => {
    const row = txt.closest(".dynamicRow"),
      chk = row ? row.querySelector(checkSelector) : null,
      val = clean(txt.value);
    if (chk && chk.checked && val) out.push(val);
  });
  return out;
}

function linesFixedMeds(selector) {
  const out = [];
  document.querySelectorAll(selector).forEach(chk => {
    if (chk.checked && chk.dataset.name) out.push(chk.dataset.name);
  });
  return out;
}
/* ======================================================
   GCS – KONTROLL AV TOTALSKÅR OG E+V+M
====================================================== */

function kontrollerGcs(raw) {
  const v = clean(raw);
  if (!v) {
    return {
      gyldig: true,
      tekst: ""
    };
  }

  // GCS oppgitt som totalskår, f.eks. 15

  if (/^\d{1,2}$/.test(v)) {
    const sum = Number(v);
    return {
      gyldig: sum >= 3 && sum <= 15,
      tekst: "GCS: " + sum
    };
  }

  // GCS oppgitt som Øye + Verbal + Motorisk

  const it = v.toUpperCase().match(/^(IT|[1-4])\s*\+\s*(IT|[1-5])\s*\+\s*(IT|[1-6])$/);
  if (it && it.slice(1).includes("IT")) return {gyldig:true, tekst: `GCS: E${it[1]} V${it[2]} M${it[3]} (totalskår ikke testbar)`};
  const m = v.match(/^(\d{1,2})\s*\+\s*(\d{1,2})\s*\+\s*(\d{1,2})$/);
  if (m) {
    const [e, verbal, motorisk] = m.slice(1).map(Number);
    const gyldig = e >= 1 && e <= 4 && verbal >= 1 && verbal <= 5 && motorisk >= 1 && motorisk <= 6;
    return {
      gyldig,
      tekst: `GCS: ${e}+${verbal}+${motorisk}` + (gyldig ? `=${e + verbal + motorisk}` : "")
    };
  }
  return {
    gyldig: false,
    tekst: "GCS: " + v
  };
}

/* ======================================================
   GCS – TEKST I RAPPORT
====================================================== */

function formatGcsValue(raw) {
  const vurdering = kontrollerGcs(raw);
  // Vent med å rapportere skåren når vurderingsskalaen har endret seg.
  if (!vurdering.tekst || $("gcs")?.dataset.recheckRequired === "true") {
    return "";
  }
  return vurdering.tekst + ( $("gcs").dataset.gcsMode === "preverbal" ? " (pGCS – under 5 år)" : "");
}

/* ======================================================
   VISUELL KONTROLL AV GCS OG FiO2
====================================================== */

function oppdaterKliniskeFeltvarsler() {
  // GCS – vis feil først når brukeren har forlatt feltet.
  const gcs = $("gcs");
  if (gcs) {
    const redigeres = document.activeElement === gcs;
    const feil = !redigeres && !!clean(gcs.value) && !kontrollerGcs(gcs.value).gyldig;
    gcs.classList.toggle("kliniskUgyldig", feil);
    gcs.setAttribute("aria-invalid", String(feil));
    gcs.title = feil ? "Kontroller GCS: sum 3–15 eller E 1–4 + V 1–5 + M 1–6" : "";
  }

  // SpO2 – behold innskrevet verdi og marker fra 101 %.
  const spo2 = $("spo2");
  if (spo2) {
    const verdi = clean(spo2.value);
    const feil = verdi !== "" && Number(verdi) > 100;
    spo2.classList.toggle("kliniskUgyldig", feil);
    spo2.setAttribute("aria-invalid", String(feil));
    spo2.title = feil ? "Kontroller SpO₂ – over 100 %" : "";
  }

  // OPSIX interne, konfigurerte kontrollgrenser. Dette er ikke
  // aldersjusterte kliniske normalverdier og erstatter ikke faglig vurdering.
  const kategori = getSpedbarnValue() || "Nei";
  const rfGrenser = {
    "Nei": [3, 60], "Nyfødt": [10, 120],
    "Spedbarn": [8, 100], "Barn": [3, 60]
  };
  const pulsGrenser = {
    "Nei": [25, 240], "Nyfødt": [50, 260],
    "Spedbarn": [45, 240], "Barn": [30, 220]
  };
  const sysOvre = {"Nei": 260, "Nyfødt": 130, "Spedbarn": 140, "Barn": 220};
  const vurderFelt = (id, feil, melding) => {
    const el = $(id);
    if (!el) return;
    // Bare etter blur. Mens man redigerer fjernes gammel markering.
    const marker = el.dataset.opsixBlurValidated === "true" && document.activeElement !== el && feil;
    el.classList.toggle("kliniskUgyldig", Boolean(marker));
    el.setAttribute("aria-invalid", String(Boolean(marker)));
    el.title = marker ? melding : "";
  };
  const tall = id => {
    const raw = clean($(id)?.value).replace(",", ".");
    return raw === "" ? null : Number(raw);
  };
  const rf = tall("rf"), puls = tall("puls"), temp = tall("temp");
  const sys = tall("btSys"), dia = tall("btDia");
  const [rfMin, rfMax] = rfGrenser[kategori];
  const [pulsMin, pulsMax] = pulsGrenser[kategori];
  const intFeil = value => value !== null && (!Number.isFinite(value) || value < 0 || !Number.isInteger(value));
  vurderFelt("rf", rf !== null && (intFeil(rf) || rf < rfMin || rf > rfMax), `RF utenfor ${rfMin}–${rfMax}/min`);
  vurderFelt("puls", puls !== null && (intFeil(puls) || puls < pulsMin || puls > pulsMax), `Puls utenfor ${pulsMin}–${pulsMax}/min`);
  vurderFelt("temp", temp !== null && (!Number.isFinite(temp) || temp < 0 || temp > 49.9), "Temperatur utenfor 0–49,9 °C");
  const sysForHoy = sys !== null && (intFeil(sys) || (kategori === "Nei" ? sys > 260 : sys >= sysOvre[kategori]));
  const btRekkefolgeFeil = sys !== null && dia !== null && Number.isFinite(sys) && Number.isFinite(dia) && dia >= sys;
  vurderFelt("btSys", sysForHoy || btRekkefolgeFeil,
    sysForHoy ? "Systolisk blodtrykk over angitt kontrollgrense" : "Diastolisk er lik eller høyere enn systolisk");
  vurderFelt("btDia", (dia !== null && intFeil(dia)) || btRekkefolgeFeil,
    "Diastolisk må være lavere enn systolisk");

  // FiO2 – samtlige relevante felt

  [
    "highFlowFio2",
    "acuteHighFlowFio2",
    "nivFio2",
    "acuteNivFio2",
    "biPAPFio2",
    "acuteBiPAPFio2",
    "intubFio2",
    "acuteIntubFio2",
    "trachVentFio2",
    "acuteTrachVentFio2"
  ].forEach(id => {
    const el = $(id);
    if (!el) return;
    const tekst = clean(el.value).replace(",", ".");
    const tall = Number(tekst);
    const feil = tekst !== "" && (!Number.isFinite(tall) || tall < 0 || tall > 100);
    el.classList.toggle("kliniskUgyldig", feil);
    el.setAttribute("aria-invalid", String(feil));
    el.title = feil ? "Kontroller FiO₂ – må være mellom 0 og 100 %" : "";
  });
}

/* ======================================================
   RAPPORTKOMPATIBILITET – NETTBRETT
   UI kan vise O₂, SpO₂ og FiO₂, men mottakende
   nettbrett støtter ikke nedsenket ₂ i rapportteksten.
   Gjør derfor all slik rapporttekst om til vanlig 2.
   Registrerte felt og verdier endres ikke.
====================================================== */
function formaterRapportForNettbrett(tekst) {
  return String(tekst ?? "").replace(/\u2082/g, "2");
}

// Marker feil først når operatøren forlater feltet.
// Ved nytt fokus oppheves markeringen under redigering.
["rf", "puls", "temp", "btSys", "btDia"].forEach(id => {
  const field = document.getElementById(id);
  if (!field) return;
  field.addEventListener("focus", () => {
    field.classList.remove("kliniskUgyldig");
    field.setAttribute("aria-invalid", "false");
  });
  field.addEventListener("blur", () => {
    field.dataset.opsixBlurValidated = "true";
    oppdaterKliniskeFeltvarsler();
  });
});

let autoAnestesilege = false;
function syncAnestesilege() {
  const doctor = document.querySelector('input[name="followNeed"][value="Anestesilege"]');
  if (!doctor) return;
  const required = [...document.querySelectorAll('.specChoice:checked')].some(el => ['ECMO','IABP','IMPELLA','NO'].includes(el.dataset.spec.toUpperCase()));
  if (required) {
    if (!doctor.checked) { doctor.checked = true; autoAnestesilege = true; }
  } else if (autoAnestesilege) {
    doctor.checked = false;
    autoAnestesilege = false;
  }
  doctor.disabled = required;
  doctor.closest('label').title = required ? 'Automatisk valgt ved spesialtransport' : '';
}
function lagRapport() {
  syncSpecMirrors();
  syncAnestesilege();
  updateTitle();
  oppdaterAkuttTilgangerVisning();
  oppdaterAkuttUtstyrVisning();
  oppdaterKliniskeFeltvarsler();
  for (const id of LUFTVEI_DETALJFELTER.flat()) {
    const field = $(id);
    field?.classList.toggle("opsix-filled-entry", !!clean(field.value) && !field.classList.contains("kliniskUgyldig"));
  }
  for (const id of ["cvkLumen", "pvkAntall", "utstPumpeAntall"]) {
    const select = $(id);
    select.classList.toggle("quantitySelected", !!select.value);
  }
  const h = getBinaryValue("hast");
  // Rapporten kan fylles ut også før operatøren velger hastegrad.
  const lines = [];
  addHeader(lines);
  addSpesialtransport(lines);
  if (h) addHastegrad(lines);

  /* ==========================================
     FØLGEBEHOV OG BARN
  ========================================== */

  const follow = buildFollowNeedLine();
  if (follow) {
    lines.push(follow);
  }
  const sped = buildSpedbarnLine();
  if (sped) {
    lines.push(sped);
  }
  if (getSpedbarnValue() && getSpedbarnValue() !== "Nei") {
    addTransportform(lines);
  }

  /* ==========================================
     BYGG RAPPORT ETTER HASTEGRAD
  ========================================== */

  // Én entydig rapportkilde per hastegrad. Delte opplysninger inngår i begge.
  // Dette hindrer at gamle rapportlinjer flettes inn på nytt ved hastegradskifte.
  if (isAcute()) buildAcuteReport(lines);
  else buildFullReport(lines);

  /* ==========================================
     SISTE LUFTVEISSTATUS
  ========================================== */

  const gjeldendeLuftvei = isAcute() ? buildAcuteAirwayLines()[0] || "" : buildFullAirwayLine();

  /* ==========================================
     SISTE AKTUELT-TEKST
  ========================================== */

  const gjeldendeAktuelt = clean($(isAcute() ? "acuteHovedproblem" : "hovedproblem").value);

  /* ==========================================
     FJERN MOTSTRIDENDE RAPPORTLINJER
  ========================================== */

  let aktueltSattInn = false;
  let luftveiSattInn = false;
  let rekvirerendeLegeSattInn = false;
  const ferdigeLinjer = [];
  lines.forEach(linje => {
    // Kun én gjeldende Aktuelt-tekst
    if (linje.startsWith("Aktuelt:")) {
      if (!aktueltSattInn && gjeldendeAktuelt) {
        ferdigeLinjer.push("Aktuelt: " + gjeldendeAktuelt);
      }
      aktueltSattInn = true;
      return;
    }

    // Kun én gjeldende luftveisstatus
    if (linje.startsWith("Luftveier:")) {
      if (!luftveiSattInn && gjeldendeLuftvei) {
        ferdigeLinjer.push(gjeldendeLuftvei);
      }
      luftveiSattInn = true;
      return;
    }

    // Rekvirerende lege skal bare komme én gang.
    // Gjeldende hastegrad bygges først, slik at
    // den aktive opplysningen får prioritet.

    if (linje.startsWith("Rekvirerende lege:")) {
      if (rekvirerendeLegeSattInn) {
        return;
      }
      rekvirerendeLegeSattInn = true;
    }

    // Alle øvrige opplysninger beholdes.
    ferdigeLinjer.push(linje);
  });

  /* ==========================================
     FERDIG RAPPORT
  ========================================== */

  /* ======================================================
     MARKER FOR HØY FiO2 I RAPPORTTEKSTEN
  ====================================================== */

  const kontrollerteLinjer = ferdigeLinjer.map(linje => {
    if (!linje.startsWith("Luftveier:")) {
      return linje;
    }
    const treff = linje.match(/\bFiO2\s+(-?\d+(?:[.,]\d+)?)\s*%/i);
    if (treff) {
      const value = Number(treff[1].replace(",", "."));
      if (value < 0 || value > 100) return linje + " (KONTROLLER FiO2 – ugyldig prosentverdi)";
    }
    return linje;
  });
  rapport.value = formaterRapportForNettbrett(kontrollerteLinjer.join("\n"));
  autoGrowTextarea(rapport);
}

function addHeader(lines) {
  const transportVal = getBinaryValue("transport");
  const barn = ["Nyfødt", "Spedbarn", "Barn"].includes(getSpedbarnValue());
  lines.push(barn && transportVal === "Kuvøse" ? "KUVØSETRANSPORT" : "INTENSIV");
}

function addSpesialtransport(lines) {
  const specs = [...new Set(Array.from(document.querySelectorAll(".specChoice")).filter(x => x.checked).map(x => x.dataset.spec || x.value).filter(x => x && x !== "Ikke aktuelt"))];
  if (specs.length) {
    lines.push("Spesialtransport: " + specs.join(", "));
  }
}

function addHastegrad(lines) {
  lines.push("Rekvirentens hastegrad: " + getBinaryValue("hast"));
}

function addTransportform(lines) {
  const transportVal = getBinaryValue("transport");
  if (transportVal) {
    lines.push("Transportform: " + transportVal);
  }
}

function getMedicationData() {
  return {
    sedasjon: $("sed_nei")?.checked ? ["Nei"] : [...linesFixedMeds(".sed"), ...collectDynamicTexts(".sedText", ".sedDynChk")],
    pressor: $("pre_nei")?.checked ? ["Nei"] : [...linesFixedMeds(".pre"), ...collectDynamicTexts(".pressorText", ".pressorDynChk")],
    andre: document.querySelector('input[name="medicationOther"][value="Nei"]')?.checked ? ["Nei"] : [
      ...Array.from(document.querySelectorAll('input[name="medicationOther"]:checked')).map(x => x.value),
      ...collectDynamicTexts(".andreInfText", ".andreInfChk")
    ]
  };
}

function addMedicationSections(lines) {
  const meds = getMedicationData();
  if (meds.sedasjon.length) {
    lines.push("Sedasjon: " + meds.sedasjon.join(", "));
  }
  if (meds.pressor.length) {
    lines.push("Pressor: " + meds.pressor.join(", "));
  }
  if (meds.andre.length) {
    lines.push("Andre medikamenter: " + meds.andre.join(", "));
  }
}

function buildAcuteReport(lines) {
  const hp = clean($("acuteHovedproblem").value);
  if (hp) {
    lines.push("Aktuelt: " + hp);
  }
  // Også ved Akutt skal tidligere opplysninger som operatøren har fylt ut rapporteres.
  const tidligere = clean($("tidligere").value);
  if (tidligere) lines.push("T: " + tidligere);
  const vekt = weightReportText();
  if (vekt && !["Nyfødt", "Spedbarn"].includes(getSpedbarnValue())) lines.push(vekt);
  buildAcuteAirwayLines().forEach(l => {
    lines.push(l);
  });
  const vitale = buildVitalsLine();
  if (vitale) lines.push(vitale);
  addMedicationSections(lines);
  const tilganger = linesTilganger();
  if (tilganger.length) lines.push("Tilganger: " + tilganger.join(", "));

  // En felles utstyrskilde også ved Akutt.
  const utstyr = buildUtstyrList();
  if (utstyr.length) lines.push("Utstyr: " + utstyr.join(", "));
  buildSmitteLines().forEach(l => lines.push(l));
  buildCaveLines().forEach(l => lines.push(l));
  buildHlrRespLines().forEach(l => lines.push(l));
  addAcuteDoctor(lines);
  // Mottakende lege er også relevant dersom opplysninger allerede er registrert.
  const mn = clean($("mottNavn").value);
  const mt = clean($("mottTlf").value);
  if (mn || mt) lines.push("Mottakende lege: " + (mn && mt ? mn + " - " + formatPhone(mt) : mn || formatPhone(mt)));
}

function buildFullReport(lines) {
  const hp = clean($("hovedproblem").value);
  if (hp) {
    lines.push("Aktuelt: " + hp);
  }
  const tid = clean($("tidligere").value);
  if (tid) {
    lines.push("T: " + tid);
  }
  const vekt = weightReportText();
  if (vekt && !["Nyfødt", "Spedbarn"].includes(getSpedbarnValue())) lines.push(vekt);
  const airway = buildFullAirwayLine();
  if (airway) {
    lines.push(airway);
  }
  const vit = buildVitalsLine();
  if (vit) {
    lines.push(vit);
  }
  addMedicationSections(lines);
  const til = linesTilganger();
  if (til.length) {
    lines.push("Tilganger: " + til.join(", "));
  }
  const utstyr = buildUtstyrList();
  if (utstyr.length) {
    lines.push("Utstyr: " + utstyr.join(", "));
  }
  buildSmitteLines().forEach(l => lines.push(l));
  buildCaveLines().forEach(l => lines.push(l));
  buildHlrRespLines().forEach(l => lines.push(l));
  addFullDoctors(lines);
}

function addAcuteDoctor(lines) {
  const rn = clean($("acuteRekNavn").value);
  const rt = clean($("acuteRekTlf").value) ? formatPhone(clean($("acuteRekTlf").value)) : "";
  if (rn || rt) {
    lines.push("Rekvirerende lege: " + (rn && rt ? rn + " - " + rt : rn || rt));
  }
}

function addFullDoctors(lines) {
  const rn = clean($("rekNavn").value);
  const rt = clean($("rekTlf").value) ? formatPhone(clean($("rekTlf").value)) : "";
  const mn = clean($("mottNavn").value);
  const mt = clean($("mottTlf").value) ? formatPhone(clean($("mottTlf").value)) : "";
  if (rn || rt) {
    lines.push("Rekvirerende lege: " + (rn && rt ? rn + " - " + rt : rn || rt));
  }
  if (mn || mt) {
    lines.push("Mottakende lege: " + (mn && mt ? mn + " - " + mt : mn || mt));
  }
}
function resetCopyStatus() {
  copyVersion++;
  const button = $("copyBtn");
  button.classList.remove("opsix-copied");
  button.querySelector("span").textContent = "Kopier rapport";
  copyMsg.textContent = "";
  copyMsg.classList.remove("show");
}
for (const event of ["click", "input", "change"]) {
  document.addEventListener(event, e => {
    if (!e.target.closest("#copyBtn")) resetCopyStatus();
  }, true);
}
async function kopierRapport() {
  resetCopyStatus();
  const requestVersion = copyVersion;
  try {
    await navigator.clipboard.writeText(formaterRapportForNettbrett(rapport.value));
    if (requestVersion !== copyVersion) return;
    $("copyBtn").classList.add("opsix-copied");
    $("copyBtn").querySelector("span").textContent = "Rapport kopiert";
    copyMsg.textContent = "Rapport kopiert";
  } catch (error) {
    if (requestVersion !== copyVersion) return;
    copyMsg.textContent = "Kunne ikke kopiere. Marker rapporten og kopier manuelt.";
    copyMsg.classList.add("show");
  }
}

function nullstillSkjema() {
  document.dispatchEvent(new Event("opsix:reset"));
  opsixForrigeLuftveisvalg = "";
  opsixTransportPerKategori.clear();
  opsixForrigeTransportKategori = "";
  document.body.dataset.opsixRespRecheck = "false";
  // Avslutt gammel statusvisning, også ved pågående kopiering.
  resetCopyStatus();
  autoAnestesilege = false;
  beholdteFeltgrupper.clear();
  beholdteSeksjoner.clear();
  document.querySelectorAll("input").forEach(el => {
    el.dataset.active = "false";
    el.dataset.wasChecked = "false";
    el.dataset.opsixBlurValidated = "false";
    el.classList.remove("kliniskUgyldig");
    el.removeAttribute("aria-invalid");
    if (el.type === "checkbox" || el.type === "radio") {
      el.checked = false;
    } else {
      el.value = "";
    }
  });
  document.querySelectorAll("textarea").forEach(el => {
    el.value = "";
    autoGrowTextarea(el);
  });

  // Nullstill manuell MAP-status og manuelt vekt-enhetsvalg.
  $("map").dataset.auto = "";
  delete $("vekt").dataset.unitManual;

  // Nullstill alle nedtrekksmenyer
  document.querySelectorAll('select:not(#opsixThemeSelect, #opsixTextSize)').forEach(el => {
    el.selectedIndex = 0;
  });
  valgtHastegrad = "";
  forrigeHastegrad = "";
  document.querySelectorAll(".hasteCard").forEach(b => {
    b.classList.remove("active");
    b.setAttribute("aria-pressed", "false");
  });
  document.querySelectorAll(".specialGroup .specCell").forEach(cell => {
    cell.classList.remove("active");
  });
  resetSedRows();
  resetPressorRows();
  resetAndreInfRows();
  resetTilgangRows();
  resetDrenAnnetFields();
  updateTilgangerUI();
  updateUtstyrPumpeUI();
  updateMainVisibility();
  updateSpedbarnUI();
  updateCaveUI();
  updateHlrRespUI();
  updateSmitteSpes();
  handleAirwayChange();
  updateAcuteAirwayDetails();
  oppdaterKliniskeFeltvarsler();
  rapport.value = "";
}

function bindExclusiveChipGroup(options) {
  const { noneSelector, otherSelector, extraCheckSelector = "", onChange } = options;
  const none = document.querySelector(noneSelector);
  const allOthers = () => [...document.querySelectorAll(otherSelector), ...document.querySelectorAll(extraCheckSelector || ".opsix-no-extra-checkbox")];
  if (!none) return;
  let suspended = [];
  document.addEventListener("opsix:reset", () => { suspended = []; });
  const restore = () => {
    if (!suspended.length) return;
    suspended.forEach(el => { if (el.isConnected) el.checked = true; });
    suspended = [];
  };
  none.opsixRestorePrevious = restore;
  none.addEventListener("change", () => {
    if (none.checked) {
      suspended = allOthers().filter(el => el.checked);
      suspended.forEach(el => { el.checked = false; });
    } else {
      restore();
    }
    onChange?.();
    lagRapport();
  });
  const registerOthers = () => {
    allOthers().forEach(el => {
      if (el.dataset.opsixExclusiveBound === noneSelector) return;
      el.dataset.opsixExclusiveBound = noneSelector;
      el.addEventListener("change", () => {
        if (el.checked && none.checked) {
          none.checked = false;
          restore();
        }
        onChange?.();
        lagRapport();
      });
    });
  };
  registerOthers();
  // Dynamiske fritekstchips registreres via egne inputhendelser.
}

function bindSmartChipLogic() {
  // Tilganger: Ingen tilganger slår av CVK/PVK/annet
  bindExclusiveChipGroup({
    noneSelector: "#til_ingen",
    otherSelector: '.accessChipRow input[type="checkbox"]:not(#til_ingen)',
    extraCheckSelector: ".tilgangDynChk",
    onChange: () => {
      updateTilgangerUI();
    }
  });

  // Utstyr: Ingen utstyr slår av alt annet
  bindExclusiveChipGroup({
    noneSelector: "#utst_ingen",
    otherSelector: '.utstyrChipRow input[type="checkbox"]:not(#utst_ingen)',
    extraCheckSelector: ".drenAnnetChk",
    onChange: updateUtstyrPumpeUI
  });

  // Sedasjon: Nei slår av andre sedasjonsvalg og fritekst
  bindExclusiveChipGroup({
    noneSelector: "#sed_nei",
    otherSelector: '.sed:not(#sed_nei)',
    extraCheckSelector: ".sedDynChk"
  });

  // Pressor: Nei slår av andre pressorvalg og fritekst
  bindExclusiveChipGroup({
    noneSelector: "#pre_nei",
    otherSelector: '.pre:not(#pre_nei)',
    extraCheckSelector: ".pressorDynChk"
  });

  // Andre medikamenter: Nei slår av Ringer/NaCl/Glukose/Fullblod/SAG/Plasma/Trombocyttkonsentrat/annet
  bindExclusiveChipGroup({
    noneSelector: 'input[name="medicationOther"][value="Nei"]',
    otherSelector: 'input[name="medicationOther"]:not([value="Nei"])',
    extraCheckSelector: ".andreInfChk"
  });

  // Spesialtransport: Ikke aktuelt slår av ECMO/IABP osv.
  bindExclusiveChipGroup({
    noneSelector: "#spec_ingen",
    otherSelector: '.specialGroup .specChoice:not(#spec_ingen)'
  });
}

function init() {
  lagFeltseksjoner();
  bindEvents();
  resetSedRows();
  resetPressorRows();
  resetAndreInfRows();
  resetTilgangRows();
  resetDrenAnnetFields();
  updateSpedbarnUI();
  handleAirwayChange();
  updateAcuteAirwayDetails();
  updateMapField();
  syncSpecMirrors();
  updateMainVisibility();
  updateTitle();
  document.querySelectorAll(".autoGrow").forEach(autoGrowTextarea);
  lagRapport();
}
init();
function bindGestasjonsalderEvents() {
  const uker = document.getElementById("gestasjonsUker");
  const dager = document.getElementById("gestasjonsDager");
  if (!uker || !dager) return;
  uker.addEventListener("input", () => {
    uker.value = uker.value.replace(/\D/g, "").slice(0, 2);
    lagRapport();
  });
  uker.addEventListener("keydown", e => {
    if ((e.key === " " || e.code === "Space") && uker.value.length >= 1) {
      e.preventDefault();
      dager.focus();
      dager.select?.();
    }
  });
  dager.addEventListener("input", () => {
    dager.value = dager.value.replace(/\D/g, "").slice(0, 1);
    lagRapport();
  });
}
bindGestasjonsalderEvents();
document.addEventListener("click", e => {
  const cell = e.target.closest(".specialGroup .specCell");
  if (!cell) return;
  e.preventDefault();
  e.stopPropagation();
  const input = cell.querySelector("input");
  if (!input) return;
  input.checked = !input.checked;
  const ikkeAktuelt = $("spec_ingen");
  const alle = document.querySelectorAll(".specialGroup .specChoice");
  if (input === ikkeAktuelt && input.checked) {
    alle.forEach(chk => {
      if (chk !== ikkeAktuelt) chk.checked = false;
    });
  }
  if (input !== ikkeAktuelt && input.checked && ikkeAktuelt) {
    ikkeAktuelt.checked = false;
  }
  document.querySelectorAll(".specialGroup .specCell").forEach(celle => {
    const chk = celle.querySelector("input");
    celle.classList.toggle("active", !!chk?.checked);
  });
  lagRapport();
}, true);
function bindHighFlowNumberOnly() {
  [$("highFlowFlow"), $("acuteHighFlowFlow")].forEach(el => {
    if (!el) return;
    el.addEventListener("input", () => {
      el.value = el.value.replace(/\D/g, "").slice(0, 3);
      lagRapport();
    });
  });
  // FiO₂ er et fritekst-tallfelt: bevar faktisk inntasting.
  // Feilverdier markeres av oppdaterKliniskeFeltvarsler, men omskrives aldri.
  [$("highFlowFio2"), $("acuteHighFlowFio2")].forEach(el => {
    if (!el) return;
    el.addEventListener("input", lagRapport);
  });
}

function updateTilgangerUI() {
  const cvkValgt = $("til_cvk")?.checked;
  const pvkValgt = $("til_pvk")?.checked;
  setHidden($("cvkWrap"), !cvkValgt);
  setHidden($("pvkWrap"), !pvkValgt);
  $("cvkLumen")?.classList.remove("hidden");
  $("pvkAntall")?.classList.remove("hidden");
}

function buildFollowNeedLine() {
  const valgt = Array.from(document.querySelectorAll('input[name="followNeed"]:checked')).map(x => x.value);
  if (!valgt.length) return "";
  return "Følgebehov ifølge rekvirent: " + valgt.join(", ");
}

/* ======================================================
   VERSJONSHISTORIKK – GITHUB RELEASES
====================================================== */

(() => {
  "use strict";

  /* GitHub-repositoriet som leverer versjonshistorikken. */
  const GITHUB_OWNER = "gunnartande1-collab";
  const GITHUB_REPO = "Intensiv--og-helikoptertransport";
  const MAX_RELEASES = 100;

  // Kopi av publiserte GitHub-releaser, hentet 15. november 2026.
  const SAVED_RELEASES = [
    {
      "tag_name": "v.1.1.0",
      "published_at": "2026-11-15T01:37:51Z",
      "body": "- Skjema har fått nytt visuelt utsende. \r\n- Når man velger akutt kollapser felter man ikke trenger å spørre om sammen, men man har fortsatt tilgang på disse enkelt ved å klikke på overskriften. \r\n- GCS har også fått en knapp EVM, denne gir GCS i rullgardin slik at man kan fylle ut korrekt GCS. Ment som støtte til operatør for å huske hva det spørres om og hva scoren er. "
    },
    {
      "tag_name": "v.1.0.1",
      "published_at": "2026-11-03T11:15:17Z",
      "body": "Lagt inn spørreskjema på tilbakemeldingsknappen. "
    },
    {
      "tag_name": "v.1.0.0",
      "published_at": "2026-10-31T20:56:37Z",
      "body": "Versjon 1.0.0 markerer starten på ordinær bruk."
    }
  ];


  /* ====================================================
     INITIALISERING
  ==================================================== */

  function initVersionHistory() {
    const openBtn = document.getElementById("versionHistoryBtn");
    const dialog = document.getElementById("versionHistoryDialog");
    const closeBtn = document.getElementById("versionHistoryClose");
    const okBtn = document.getElementById("versionHistoryOk");
    const list = document.getElementById("versionHistoryList");
    const currentVersionElement = document.getElementById("currentVersion");
    if (!openBtn || !dialog || !closeBtn || !okBtn || !list || !currentVersionElement) {
      return;
    }
    const currentVersion = currentVersionElement.dataset.version || "";
    let releasesLoaded = false;
    let releasesLoading = false;

    /* ================================================
       HJELPEFUNKSJONER
    ================================================ */


    function normalizeVersion(value) {
      return String(value || "")
        .trim()
        .replace(/^intensiv-/i, "")
        .replace(/^v\.?(?=\d)/i, "")
        .toLowerCase();
    }

    function isIntensivRelease(release) {
      const tag = String(release?.tag_name || "");

      const legacyTags = [
        "v.1.0.0",
        "v.1.0.1",
        "v.1.1.0"
      ];

      return legacyTags.includes(tag) ||
        /^intensiv-v\d+\.\d+\.\d+$/.test(tag);
    }
    function formatDate(dateString) {
      if (!dateString) {
        return "Dato ikke oppgitt";
      }
      const date = new Date(dateString);
      if (Number.isNaN(date.getTime())) {
        return "Dato ikke oppgitt";
      }
      return new Intl.DateTimeFormat("nb-NO", {
        day: "2-digit",
        month: "long",
        year: "numeric"
      }).format(date);
    }
    function setStatus(message) {
      list.replaceChildren();
      const paragraph = document.createElement("p");
      paragraph.className = "versionHistoryStatus";
      paragraph.textContent = message;
      list.appendChild(paragraph);
    }
    function createElement(tag, className, text) {
      const element = document.createElement(tag);
      if (className) {
        element.className = className;
      }
      if (text !== undefined) {
        element.textContent = text;
      }
      return element;
    }

    /* ================================================
       VIS ÉN VERSJON
    ================================================ */

    function createReleaseEntry(release) {
      const entry = createElement("article", "versionHistoryEntry");
      const header = createElement("div", "versionHistoryEntryHeader");
      const versionName = "v" + normalizeVersion(release.tag_name);      
      const title = createElement("h3", "versionHistoryEntryTitle", versionName);
      header.appendChild(title);
      const isCurrent = normalizeVersion(release.tag_name) === normalizeVersion(currentVersion);
      if (isCurrent) {
        const badge = createElement("span", "versionHistoryBadge", "Gjeldende");
        header.appendChild(badge);
      }
      entry.appendChild(header);
      const date = createElement("span", "versionHistoryDate", "Publisert: " + formatDate(release.published_at));
      entry.appendChild(date);
      const description = createElement("p", "versionHistoryDescription", release.body && release.body.trim() ? release.body.trim() : "Ingen endringsbeskrivelse er registrert.");
      entry.appendChild(description);
      return entry;
    }


    /* ================================================
       HENT RELEASES FRA GITHUB
    ================================================ */

    function renderVersionHistory(releases) {
      const publishedReleases = releases.filter(release =>
        release &&
        !release.draft &&
        !release.prerelease &&
        release.published_at &&
        isIntensivRelease(release)
      );

      publishedReleases.sort((a, b) =>
        new Date(b.published_at) - new Date(a.published_at)
      );

      if (publishedReleases.length === 0) {
        setStatus("Ingen publiserte versjoner av intensivskjemaet er registrert i GitHub Releases ennå.");
        return;
      }

      list.replaceChildren(...publishedReleases.map(createReleaseEntry));

      const currentReleaseExists = publishedReleases.some(release =>
        normalizeVersion(release.tag_name) === normalizeVersion(currentVersion)
      );

      if (!currentVersion) {
        const notice = createElement(
          "p",
          "versionHistoryStatus",
          "Gjeldende versjon er ukjent."
        );
        list.prepend(notice);
      } else if (!currentReleaseExists) {
        const notice = createElement(
          "p",
          "versionHistoryStatus",
          "Gjeldende versjon (" + currentVersion + ") finnes ikke i denne versjonslisten."
        );
        list.prepend(notice);
      }
    }

    async function loadVersionHistory() {
      if (releasesLoaded || releasesLoading) return;

      const owner = encodeURIComponent(GITHUB_OWNER);
      const repo = encodeURIComponent(GITHUB_REPO);
      const apiUrl = "https://api.github.com/repos/" + owner + "/" + repo + "/releases?per_page=" + MAX_RELEASES;
      releasesLoading = true;
      setStatus("Henter versjonshistorikk fra GitHub…");

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      try {
        const response = await fetch(apiUrl, {
          headers: { Accept: "application/vnd.github+json" },
          signal: controller.signal
        });
        if (!response.ok) {
          throw new Error("GitHub svarte med status " + response.status);
        }
        const releases = await response.json();
        if (!Array.isArray(releases)) {
          throw new Error("Ugyldig svar fra GitHub");
        }
        renderVersionHistory(releases);
        releasesLoaded = true;
      } catch (error) {
        console.warn("Kunne ikke hente versjonshistorikk fra GitHub:", error);
        renderVersionHistory(SAVED_RELEASES);
        list.prepend(createElement("p", "versionHistoryStatus",
          "Viser lagret versjonshistorikk fra 15. november 2026. GitHub kunne ikke nås."
        ));
      } finally {
        window.clearTimeout(timeout);
        releasesLoading = false;
      }
    }

    /* ================================================
       ÅPNE OG LUKKE POPUP
    ================================================ */

    openBtn.addEventListener("click", () => {
      if (!dialog.open) {
        dialog.showModal();
      }
      loadVersionHistory();
    });
    closeBtn.addEventListener("click", () => {
      dialog.close();
    });
    okBtn.addEventListener("click", () => {
      dialog.close();
    });
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) {
        return;
      }
      const rect = dialog.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) {
        dialog.close();
      }
    });

    // Escape håndteres automatisk av <dialog>.
  }

  /* ====================================================
     START FUNKSJONEN
  ==================================================== */

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initVersionHistory);
  } else {
    initVersionHistory();
  }
})();

/* Visningsinnstillinger. */
(() => {
  const theme = $("opsixThemeSelect");
  const displayButton = $("opsixDisplayButton");
  const displayControls = $("opsixDisplayControls");
  if (!theme || !displayButton || !displayControls) return;

  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

  function applyTheme() {
    const mode = theme.value === "system" ? (systemTheme.matches ? "night" : "day") : theme.value;
    document.body.classList.toggle("theme-light", mode === "day");
    document.body.classList.toggle("theme-dim", mode === "dim");
    document.documentElement.style.colorScheme = mode === "day" ? "light" : "dark";
  }

  function setSettingsOpen(open) {
    displayControls.hidden = !open;
    displayButton.setAttribute("aria-expanded", String(open));
  }

  theme.addEventListener("input", event => event.stopPropagation());
  theme.addEventListener("change", event => {
    event.stopPropagation();
    applyTheme();
  });
  systemTheme.addEventListener("change", applyTheme);
  applyTheme();

  displayButton.addEventListener("click", () => setSettingsOpen(displayControls.hidden));
  displayButton.closest(".pageHeader").addEventListener("keydown", event => {
    if (event.key !== "Escape" || displayControls.hidden) return;
    event.preventDefault();
    setSettingsOpen(false);
    displayButton.focus();
  });
})();

/* OPSIX – tekststørrelse for denne siden */
(() => {
  const select = document.getElementById("opsixTextSize");
  if (!select) return;

  select.addEventListener("input", event => event.stopPropagation());
  select.addEventListener("change", event => {
    event.stopPropagation();
    if (select.value === "normal") {
      delete document.body.dataset.opsixTextSize;
    } else {
      document.body.dataset.opsixTextSize = select.value;
    }

    document.querySelectorAll(".autoGrow, #rapport").forEach(field => {
      if (field.offsetWidth) autoGrowTextarea(field);
    });
    document.querySelectorAll(".opsix-medication-chip-input, .opsix-custom-chip-input").forEach(field => {
      if (field.offsetWidth) resizeMedicationChip(field);
    });
  });
})();

/* Skjemaoppsettet flytter eksisterende felt, slik at verdier og hendelser følger med. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const main = $("mainContent");
  const card = document.querySelector(".wrap > .card");
  if (!main || !card || !$('acuteTop') || !$('fullTop')) {
    console.error("OPSIX V1.1.0: Mangler elementer eller original script.js er ikke lastet.");
    return;
  }
  if ($("opsixTestColumns")) return;

  const title = (text, id) => {
    const node = document.createElement("h2");
    node.className = "opsix-column-title";
    node.id = id;
    node.textContent = text;
    return node;
  };
  const col = (className, heading, id) => {
    const node = document.createElement("section");
    node.className = `opsix-column ${className}`;
    node.setAttribute("aria-labelledby", id);
    node.append(title(heading, id));
    return node;
  };
  const append = (parent, ...nodes) => nodes.forEach(node => { if (node) parent.append(node); });
  const requireElement = selector => {
    const node = document.querySelector(selector);
    if (!node) throw new Error(`OPSIX V1.1.0: Fant ikke ${selector}`);
    return node;
  };

  // Verifiser alle kildeelementer FØR eksisterende DOM endres.
  const refs = {};
  try {
    for (const [key, query] of Object.entries({
      hasteLabel: ".card > .hasteLabel",
      hasteGrid: ".card > .hasteGrid",
      followTitle: "#mainContent > .minorTitle",
      followRow: "#mainContent > .followRow",
      special: "#mainContent > .specialGroup",
      child: "#mainContent > .formGroup:not(.specialGroup)",
      weight: "#weightWrap",
      acute: "#acuteTop",
      full: "#fullTop",
      equipment: "#sharedEquipmentBlock",
      safety: "#safetyBlock",
      acuteDoctor: "#acuteDoctorBlock",
      doctors: "#sharedBottom",
      actions: "#reportActions",
      report: "#rapport"
    })) refs[key] = requireElement(query);
  } catch (error) {
    console.error(error);
    return;
  }

  // Noen nth-of-type-selektorer matcher ikke når andre div-er ligger mellom.
  // Bruk den entydige direkte-rekkefølgen i stedet.
  const medGroups = Array.from(document.querySelectorAll(".medGroup"));
  if (medGroups.length !== 3) {
    console.error("OPSIX V1.1.0: Forventet tre medikamentgrupper, fant", medGroups.length);
    return;
  }
  refs.sed = medGroups[0];
  refs.pressor = medGroups[1];
  refs.otherMeds = medGroups[2];
  refs.medsTitle = medGroups[0].previousElementSibling;

  const columns = document.createElement("div");
  columns.className = "opsix-columns";
  columns.id = "opsixTestColumns";
  const left = col("opsix-operativ", "Operativ informasjon", "opsixOperativTitle");
  const middle = col("opsix-medisinsk", "Medisinske opplysninger", "opsixMedisinskTitle");
  const right = col("opsix-andre", "Andre opplysninger", "opsixAndreTitle");
  columns.append(left, middle, right);

  const reportPanel = document.createElement("section");
  reportPanel.className = "opsix-report-panel";
  reportPanel.setAttribute("aria-label", "Transportrapport");

  // Flytt eksisterende DOM-noder. IKKE klon dem: registreringer,
  // valgte verdier, ID-er og JS-hendelser må følge de samme nodene.
  // Tidlig operativ vurdering: hastegrad, følgebehov, spesialtransport,
  // deretter pasientkategori, vekt og eventuell transportform.
  append(left, refs.hasteLabel, refs.hasteGrid,
    refs.followTitle, refs.followRow, refs.special, refs.child, refs.weight);
  // Transportform er en del av barneseksjonen, men vises under Vekt.
  const transportNode = document.getElementById("transportWrap");
  if (transportNode) refs.weight.insertAdjacentElement("afterend", transportNode);
  append(middle, refs.acute, refs.full, refs.medsTitle,
    refs.sed, refs.pressor, refs.otherMeds);
  // Alle tre medikamentgrupper hører til under Medisinske opplysninger.
  append(right, refs.equipment, refs.safety, refs.acuteDoctor, refs.doctors);
  const reportLayout = document.createElement("div");
  reportLayout.className = "opsix-report-layout";
  const reportTools = document.createElement("aside");
  reportTools.className = "opsix-report-tools";
  reportTools.setAttribute("aria-label", "Rapporthandlinger");
  reportLayout.append(refs.report, reportTools);
  if (refs.actions) reportTools.append(refs.actions);
  const footerTools = $("opsixFooterActions");
  if (footerTools) {
    const feedback = footerTools.querySelector(".feedbackBtn");
    if (feedback) footerTools.prepend(feedback);
    reportTools.append(footerTools);
  }
  reportPanel.append(reportLayout);
  main.append(columns, reportPanel);
  main.classList.add("opsix-v110");
  document.body.classList.add("opsix-test-mode");

  // Kompakte tekstfelt. Eksisterende autoGrow-logikk beholdes.
  // Dette gjelder både normal og akutt Aktuelt, samt Tidligere.
  for (const [id, rows] of [["hovedproblem", 2], ["acuteHovedproblem", 2], ["tidligere", 1]]) {
    const field = $(id);
    if (!field || field.tagName !== "TEXTAREA") continue;
    field.rows = rows;
    field.classList.add(rows === 1 ? "opsix-one-line" : "opsix-four-lines");
    const grow = () => {
      const minimum = parseFloat(getComputedStyle(field).minHeight) || 0;
      field.style.height = "auto";
      field.style.height = `${Math.max(minimum, field.scrollHeight)}px`;
    };
    field.addEventListener("input", grow);
    grow();
  }

  // GCS: valgfri detaljvisning bruker eksisterende #gcs og
  // eksisterende validering/rapportering, ikke en ny totalskårkilde.
  function setupGcs() {
    const field = $("gcs");
    const wrapper = field?.closest(".vpGcsField");
    if (!field || !wrapper) return;

    // Komponentpoengene er alltid E1–4, V1–5, M1–6. Beskrivelsene
    // tilpasses pasientens språklige og motoriske utviklingsnivå.
    // Referanser for formuleringene:
    // Merck Manual: Modified Glasgow Coma Scale for Infants and Children
    // RCH Melbourne: Neurological Observations / Altered Conscious State.
    const definitions = {
  "adult": [
    [
      [
        "4",
        "Spontan"
      ],
      [
        "3",
        "Ved tiltale"
      ],
      [
        "2",
        "Ved smertestimulering"
      ],
      [
        "1",
        "Ingen reaksjon"
      ],
      [
        "IT",
        "Lukket av lokal årsak"
      ]
    ],
    [
      [
        "5",
        "Orientert"
      ],
      [
        "4",
        "Setninger/desorientert"
      ],
      [
        "3",
        "Ord, usammenhengende"
      ],
      [
        "2",
        "Uforståelige lyder"
      ],
      [
        "1",
        "Ingen reaksjon"
      ],
      [
        "IT",
        "Faktorer som forhindrer kommunikasjon"
      ]
    ],
    [
      [
        "6",
        "På oppfordring"
      ],
      [
        "5",
        "Lokalisering av smerte"
      ],
      [
        "4",
        "Adekvat avverge (fleksjon)"
      ],
      [
        "3",
        "Unormal fleksjonsbevegelse"
      ],
      [
        "2",
        "Ekstensjonsbevegelse"
      ],
      [
        "1",
        "Ingen reaksjon"
      ],
      [
        "IT",
        "Paralyse eller faktorer som hindrer bevegelse"
      ]
    ]
  ],
  "preverbal": [
    [
      [
        "4",
        "Spontan"
      ],
      [
        "3",
        "På oppfordring"
      ],
      [
        "2",
        "Ved smertestimulering"
      ],
      [
        "1",
        "Ingen åpning"
      ],
      [
        "IT",
        "Lukket av lokal årsak"
      ]
    ],
    [
      [
        "5",
        "Våken/koselyder/babling"
      ],
      [
        "4",
        "Irritabel/gråt/kan trøstes"
      ],
      [
        "3",
        "Inadekvat gråting"
      ],
      [
        "2",
        "Uforståelige lyder"
      ],
      [
        "1",
        "Ingen respons"
      ],
      [
        "IT",
        "Faktorer som forhindrer kommunikasjon"
      ]
    ],
    [
      [
        "6",
        "Normal spontanmotorikk/adlyder ordre"
      ],
      [
        "5",
        "Lokaliserer smerte/trekker seg unna ved berøring"
      ],
      [
        "4",
        "Fleksjon-avverge (drar til seg)"
      ],
      [
        "3",
        "Fleksorrespons (dekortikasjon)"
      ],
      [
        "2",
        "Ekstensorrespons (decerebrasjon)"
      ],
      [
        "1",
        "Ingen respons"
      ],
      [
        "IT",
        "Paralyse eller faktorer som hindrer bevegelse"
      ]
    ]
  ]
};

    const container = document.createElement("div");
    container.className = "opsix-gcs-controls";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "opsix-gcs-toggle";
    toggle.textContent = "E / V / M";
    toggle.setAttribute("aria-label", "Åpne GCS-komponentberegning (øye, verbal, motorisk)");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "opsixGcsDetails");

    const details = document.createElement("div");
    details.id = "opsixGcsDetails";
    details.className = "opsix-gcs-details hidden";
    details.hidden = true;

    const ageSwitch = document.createElement("div");
    ageSwitch.className = "opsix-gcs-age-switch";
    ageSwitch.setAttribute("role", "group");
    ageSwitch.setAttribute("aria-label", "GCS aldersgruppe");
    const ageButtons = [["preverbal", "Under 5 år"], ["adult", "Fra 5 år"]].map(([value, text]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.dataset.mode = value;
      ageSwitch.append(button);
      return button;
    });
    details.append(ageSwitch);

    const headings = ["Øyeåpning (E)", "Verbal respons (V)", "Motorisk respons (M)"];
    const selects = headings.map((heading, i) => {
      const label = document.createElement("label");
      label.className = "opsix-gcs-label";
      label.textContent = heading;
      const select = document.createElement("select");
      select.className = "opsix-gcs-select";
      select.id = ["opsixGcsE", "opsixGcsV", "opsixGcsM"][i];
      label.append(select);
      details.append(label);
      return select;
    });

    const note = document.createElement("p");
    note.className = "opsix-gcs-note";
    details.append(note);

    const warning = document.createElement("p");
    warning.id = "opsixGcsRecheckWarning";
    warning.className = "opsix-gcs-recheck hidden";
    warning.hidden = true;
    warning.setAttribute("role", "status");
    warning.textContent = "GCS ble registrert før endringen. Kontroller og bekreft skåren på nytt.";

    const currentCategory = () => getSpedbarnValue() || "Nei";
    let previousCategory = currentCategory();
    let selectedMode = ["Nyfødt", "Spedbarn"].includes(previousCategory) ? "preverbal" : "adult";

    function markForRecheck() {
      if (!clean(field.value)) return;
      field.dataset.recheckRequired = "true";
      refreshWarning();
    }
    function refreshWarning() {
      const show = field.dataset.recheckRequired === "true" && !!clean(field.value);
      warning.hidden = !show;
      warning.classList.toggle("hidden", !show);
      if (show) field.setAttribute("aria-describedby", warning.id);
      else if (field.getAttribute("aria-describedby") === warning.id) field.removeAttribute("aria-describedby");
    }
    function confirmRecheck() {
      field.dataset.recheckRequired = "false";
      refreshWarning();
    }

    function fillSelect(select, options) {
      select.replaceChildren();
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = "Velg respons";
      select.append(empty);
      for (const [value, description] of options) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = `${value} – ${description}`;
        select.append(option);
      }
    }
    function refreshDescriptions() {
      field.dataset.gcsMode = selectedMode;
      ageButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === selectedMode)));
      selects.forEach((select, index) => fillSelect(select, definitions[selectedMode][index]));
      note.textContent = "IT = ikke testbar. Ingen numerisk totalskår ved IT.";
      refreshWarning();
    }
    function resetSelections() { selects.forEach(select => { select.value = ""; }); }
    function categoryChanged() {
      const category = currentCategory();
      if (category === previousCategory) return;
      previousCategory = category;
      const next = ["Nyfødt", "Spedbarn"].includes(category) ? "preverbal" : category === "Barn" ? selectedMode : "adult";
      if (next !== selectedMode) { markForRecheck(); selectedMode = next; refreshDescriptions(); }
      lagRapport();
    }
    window.opsixGcsCategoryChanged = categoryChanged;
    ageButtons.forEach(button => button.addEventListener("click", () => {
      if (selectedMode === button.dataset.mode) return;
      markForRecheck();
      selectedMode = button.dataset.mode;
      refreshDescriptions();
      lagRapport();
    }));
    document.addEventListener("opsix:reset", () => {
      selectedMode = "adult";
      previousCategory = "Nei";
      field.dataset.recheckRequired = "false";
      refreshDescriptions();
      refreshWarning();
    });
    selects.forEach(select => select.addEventListener("change", () => {
      const values = selects.map(s => s.value);
      if (!values.every(Boolean)) { markForRecheck(); lagRapport(); return; }
      field.value = values.join("+");
      confirmRecheck();
      field.dispatchEvent(new Event("input", { bubbles: true }));
      // Alle tre komponenter er registrert. Tilbakefør fokus til knappen.
      details.classList.add("hidden");
      details.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "E / V / M";
      toggle.focus();
    }));
    // Manuell endring er en ny registrering, ikke en automatisk bekreftelse.
    // Bare reell brukerinput kan oppheve kontrollmarkeringen.
    field.addEventListener("input", event => {
      if (event.isTrusted) {
        confirmRecheck();
        resetSelections();
      }
    });
    toggle.addEventListener("click", () => {
      categoryChanged();
      const nowOpen = details.classList.toggle("hidden") === false;
      details.hidden = !nowOpen;
      toggle.setAttribute("aria-expanded", String(nowOpen));
      toggle.textContent = nowOpen ? "Lukk" : "E / V / M";
      if (nowOpen) ageButtons.find(button => button.dataset.mode === selectedMode)?.focus();
    });

    const row = wrapper.closest(".opsix-vitals-secondary");
    if (row) {
      const action = document.createElement("div");
      action.className = "opsix-gcs-action";
      action.append(toggle);
      row.append(action);
    } else {
      wrapper.insertAdjacentElement("afterend", toggle);
    }
    container.append(details);
    wrapper.closest(".inlineVitals")?.insertAdjacentElement("afterend", container);
    container.insertAdjacentElement("afterend", warning);
    refreshDescriptions();
  }
  setupGcs();

  // Behold den eksisterende algoritmen, men fjern akuttskjuling
  // av ikke-utfylte tilganger og utstyrsvalg.
  window.oppdaterAkuttTilgangerVisning = function () {
    const section = $("bevar-full-tilganger");
    section?.classList.remove("hidden");
    for (const id of ["til_ingen", "til_cvk", "til_pvk"]) {
      $(id)?.closest("label")?.classList.remove("hidden");
    }
    document.querySelectorAll("#tilgangerDynamicBody tr").forEach(row => row.classList.remove("hidden"));
  };
  window.oppdaterAkuttUtstyrVisning = function () {
    document.querySelectorAll(".akuttSkjulUtstyr, #utstyrDynamicBody .dynamicRow")
      .forEach(node => node.classList.remove("hidden"));
    $("utstyrDynamicBody")?.classList.remove("hidden");
  };

  // Unngå dobbel Aktuelt/Luftveier. Vis derimot Tidligere og
  // vitalparametere også ved Akutt, med diskret bakgrunn.
  function applyVisibility() {
    const acute = typeof window.isAcute === "function" && window.isAcute();
    const hasUrgency = !!document.querySelector(".hasteCard.active");
    main.classList.remove("hidden");
    document.body.classList.remove("opsix-no-haste");
    document.body.classList.toggle("opsix-has-haste", hasUrgency);
    // Før hastegrad velges: vis alle ordinære registreringsfelter.
    // Ingen felt deaktiveres, og ingen registrerte verdier slettes.
    
    if (!hasUrgency) {
      $("acuteTop")?.classList.add("hidden");
      $("acuteDoctorBlock")?.classList.add("hidden");
      $("fullTop")?.classList.remove("hidden");
      $("sharedEquipmentBlock")?.classList.remove("hidden");
      $("safetyBlock")?.classList.remove("hidden");
      $("sharedBottom")?.classList.remove("hidden");
      $("bevar-full-aktuelt")?.classList.remove("hidden");
      const previous = $("bevar-full-tidligere");
      const current = $("bevar-full-aktuelt");
      if (previous && current && current.nextElementSibling !== previous) {
        current.insertAdjacentElement("afterend", previous);
      }
      previous?.classList.remove("hidden");
      $("bevar-full-luftveier")?.classList.remove("hidden");
      $("bevar-full-vitalparametre")?.classList.remove("hidden");
      $("bevar-full-tilganger")?.classList.remove("hidden");
      $("bevar-full-utstyr")?.classList.remove("hidden");
      $("bevar-full-rekvirerende")?.classList.remove("hidden");
      $("bevar-full-mottakende")?.classList.remove("hidden");
      $("rapport")?.classList.remove("hidden");
      $("reportActions")?.classList.remove("hidden");
      window.oppdaterAkuttTilgangerVisning();
      window.oppdaterAkuttUtstyrVisning();
      markOptionalGroups(false);
      return;
    }

    // Viktig: den samme tidligere-wrapperen flyttes; ingen verdier kopieres eller slettes.
    const previous = $("bevar-full-tidligere");
    const current = $("bevar-full-aktuelt");
    if (previous && current) {
      if (acute) $("bevar-acute-aktuelt")?.insertAdjacentElement("afterend", previous);
      else current.insertAdjacentElement("afterend", previous);
    }
    $("fullTop")?.classList.remove("hidden");
    $("bevar-full-tidligere")?.classList.remove("hidden");
    $("bevar-full-vitalparametre")?.classList.remove("hidden");
    $("sharedEquipmentBlock")?.classList.remove("hidden");
    $("bevar-full-tilganger")?.classList.remove("hidden");
    $("bevar-full-utstyr")?.classList.remove("hidden");
    $("sharedBottom")?.classList.remove("hidden");
    $("bevar-full-mottakende")?.classList.remove("hidden");
    // Vis bare ett redigerbart sett for Aktuelt, luftveier og rekvirerende lege.
    $("bevar-full-aktuelt")?.classList.toggle("hidden", acute);
    $("bevar-full-luftveier")?.classList.toggle("hidden", acute);
    $("bevar-acute-aktuelt")?.classList.toggle("hidden", !acute);
    $("bevar-acute-luftveier")?.classList.toggle("hidden", !acute);
    $("acuteTop")?.classList.toggle("hidden", !acute);
    $("acuteDoctorBlock")?.classList.toggle("hidden", !acute);
    $("bevar-full-rekvirerende")?.classList.toggle("hidden", acute);

    window.oppdaterAkuttTilgangerVisning();
    window.oppdaterAkuttUtstyrVisning();
    markOptionalGroups(acute);
  }
  const optionalIds = [
    "bevar-full-tidligere", "bevar-full-vitalparametre",
    "bevar-full-tilganger"
  ];
  function hasValues(root) {
    return root && [...root.querySelectorAll("input,textarea,select")].some(el => {
      if (el.type === "checkbox" || el.type === "radio") return el.checked;
      if (el.tagName === "SELECT" && el.selectedIndex === 0) return false;
      return String(el.value || "").trim().length > 0;
    });
  }
  function markOptionalGroups(acute) {
    optionalIds.forEach(id => {
      const section = $(id);
      if (!section) return;
      section.classList.toggle("opsix-optional", acute);
      section.classList.toggle("opsix-optional-filled", acute && hasValues(section));
    });
  }

  // Bevar original håndtering av hastegrad/rapport, og juster kun visning etterpå.
  const originalSections = window.oppdaterSeksjonsvisning;
  if (typeof originalSections === "function") {
    window.oppdaterSeksjonsvisning = function (...args) {
      const result = originalSections.apply(this, args);
      applyVisibility();
      return result;
    };
  }
  const originalVisibility = window.updateMainVisibility;
  if (typeof originalVisibility === "function") {
    window.updateMainVisibility = function (...args) {
      const result = originalVisibility.apply(this, args);
      applyVisibility();
      return result;
    };
  }
  applyVisibility();

  // Seksjoner som tidligere var merket «Ikke prioritert ved Akutt».
  // Behold de samme input-nodene: bare visningen skjules, aldri verdiene.
  const acuteAccordions = optionalIds.map(id => {
    const section = $(id);
    if (!section) return null;
    section.querySelector(":scope > .opsix-optional-label")?.remove();
    const children = [...section.childNodes];
    const originalHeading = [...section.children].find(el =>
      el.matches(".section, .minorTitle, label, .bigSection") ||
      el.querySelector(":scope > .minorTitle")
    );
    const heading = originalHeading?.matches(".section,.minorTitle,label,.bigSection")
      ? originalHeading.textContent.trim()
      : originalHeading?.querySelector(".minorTitle")?.textContent.trim();
    const names = {
      "bevar-full-tidligere": "Tidligere",
      "bevar-full-vitalparametre": "Vitalparametre",
      "bevar-full-tilganger": "Tilganger",
      "bevar-full-utstyr": "Utstyr",
      "bevar-full-mottakende": "Mottakende lege"
    };
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "opsix-acute-heading";
    toggle.textContent = heading || names[id];
    toggle.setAttribute("aria-controls", id + "-content");
    const note = document.createElement("span");
    note.className = "opsix-acute-note";
    note.textContent = "Ikke prioritert ved Akutt";
    note.hidden = true;
    const indicator = document.createElement("span");
    indicator.className = "opsix-acute-indicator";
    indicator.setAttribute("aria-hidden", "true");
    indicator.textContent = "▾";
    toggle.append(note, indicator);
    const content = document.createElement("div");
    content.id = id + "-content";
    content.className = "opsix-acute-content";
    children.forEach(node => {
      // Behold originaloverskriften for normal visning. CSS skjuler den kun ved Akutt.
      content.append(node);
    });
    section.append(toggle, content);
    section.classList.add("opsix-acute-section");
    toggle.addEventListener("click", () => {
      if (!document.body.classList.contains("opsix-akutt")) return;
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
      content.hidden = expanded;
      section.dataset.userToggled = "true";
    });
    return {section,toggle,content,note};
  }).filter(Boolean);
  let wasAcute = false;
  function refreshAcuteAccordions() {
    const acute = document.body.classList.contains("opsix-akutt");
    for (const {section,toggle,content,note} of acuteAccordions) {
      note.hidden = !acute;
      section.classList.toggle("opsix-acute-collapsible", acute);
      if (!acute) {
        content.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        section.dataset.userToggled = "false";
      } else if (!wasAcute) {
        // Ved overgang til Akutt: behold registrerte seksjoner åpne.
        const filled = hasValues(content);
        content.hidden = !filled;
        toggle.setAttribute("aria-expanded", String(filled));
        section.dataset.userToggled = "false";
      }
      // En sammenlagt seksjon åpnes automatisk hvis den får registrerte verdier.
      if (acute && content.hidden && section.dataset.userToggled !== "true" && hasValues(content)) {
        content.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
      }
    }
    wasAcute = acute;
  }
  document.querySelectorAll(".hasteCard").forEach(card => {
    card.addEventListener("click", () => queueMicrotask(refreshAcuteAccordions));
  });
  refreshAcuteAccordions();
  document.addEventListener("input", refreshAcuteAccordions);
  document.addEventListener("change", refreshAcuteAccordions);
  document.addEventListener("input", () => markOptionalGroups(document.body.classList.contains("opsix-akutt")));
  document.addEventListener("change", () => markOptionalGroups(document.body.classList.contains("opsix-akutt")));

  // Tilgjengelighet: kontrollene har synlige etiketter, og meldinger annonseres.
  $("copyMsg")?.setAttribute("role", "status");
  $("copyMsg")?.setAttribute("aria-live", "polite");
  const copyStatus = $("copyMsg");
  if (copyStatus) {
    const updateCopyStatus = () => {
      copyStatus.classList.toggle("opsix-copy-failed", /^Kunne ikke/i.test(copyStatus.textContent.trim()));
    };
    new MutationObserver(updateCopyStatus).observe(copyStatus, { childList: true, characterData: true, subtree: true });
    updateCopyStatus();
  }
  const inputLabels = {
    rf:"Respirasjonsfrekvens", spo2:"SpO₂ i prosent", puls:"Puls per minutt",
    btSys:"Systolisk blodtrykk", btDia:"Diastolisk blodtrykk", map:"Middelarterietrykk",
    temp:"Temperatur i grader Celsius", vekt:"Pasientens vekt"
  };
  Object.entries(inputLabels).forEach(([id, label]) => {
    const input = $(id);
    if (input && !input.hasAttribute("aria-label")) input.setAttribute("aria-label", label);
  });
  const report = $("rapport");
  if (report) report.setAttribute("aria-label", "Automatisk generert transportrapport");

  // Varsling kun dersom det faktisk finnes registrerte opplysninger.
  function hasPatientData() {
    return [...main.querySelectorAll("input,textarea,select")].some(el => {
      if (el.id === "rapport" || el.classList.contains("opsix-gcs-select")) return false;
      if (el.disabled) return false;
      if (el.type === "checkbox" || el.type === "radio") return el.checked;
      return String(el.value || "").trim().length > 0;
    }) || [...main.querySelectorAll(".opsix-gcs-select")].some(el => !!el.value);
  }
  window.addEventListener("beforeunload", event => {
    if (!hasPatientData()) return;
    event.preventDefault();
    event.returnValue = "";  // Nettleseren velger selv meldingsteksten.
  });

  const dialog = document.createElement("dialog");
  dialog.id = "opsixConfirmReset";
  dialog.className = "opsix-confirm-reset";
  dialog.innerHTML = `
    <div class="opsix-confirm-body">
      <h2>Vil du tømme skjemaet?</h2>
      <p>Alle registrerte opplysninger i dette skjemaet går tapt. De kan ikke hentes tilbake.</p>
      <div class="opsix-confirm-actions">
        <button type="button" class="opsix-cancel" id="opsixCancelReset">Avbryt</button>
        <button type="button" class="opsix-danger" id="opsixReallyReset">Ja, tøm skjema</button>
      </div>
    </div>`;
  document.body.append(dialog);
  $("opsixCancelReset").addEventListener("click", () => dialog.close());
  $("opsixReallyReset").addEventListener("click", () => {
    dialog.close();
    if (typeof window.nullstillSkjema === "function") window.nullstillSkjema();
    // Originalen nullstiller også de nye nedtrekksmenyene.
    $("bevar-full-tidligere")?.classList.remove("hidden");
    applyVisibility();
  });
  // Capture: stopp den opprinnelige klikkhendelsen før den nullstiller direkte.
  $("resetBtn")?.addEventListener("click", event => {
    if (!hasPatientData()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    dialog.showModal();
  }, true);

  console.info("OPSIX – Skjemaet er lastet.");
})();

/* ===========================================================
   OPSIX – samlet revisjon: tastatur, valgfritt, luftveier, rapport
   =========================================================== */
(() => {
  const init = () => {
    // Synlige radio-chips er ekte radioknapper: Tab går til valgt/første
    // alternativ og piltaster flytter valget etter standard nettleseratferd.
    document.querySelectorAll('label.medChip input, label.binaryOpt input, label.followChip input, label.spedChip input, label.smChip input').forEach(input => {
      if (input.type === 'radio' || input.type === 'checkbox') {
        input.removeAttribute('tabindex');
        input.setAttribute('aria-label', input.closest('label')?.querySelector('span')?.textContent?.trim() || input.dataset.value || input.id);
      }
    });
    // Akutt-visning styres av én felles tilgjengelig accordion-komponent
    // (opprettes i hovedmodulen). Ikke legg inn dupliserte etiketter her.
    // Luftveisfelter oppdateres også ved tastaturvalg og ved endring av
    // radioknapp, ikke bare ved museklikk.
    document.addEventListener('change', event => {
      const group = event.target?.dataset?.group;
      if (group === 'airwayMain') window.handleAirwayChange?.();
      if (group === 'acuteAirway') window.updateAcuteAirwayDetails?.();
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* =============================================================
   OPSIX V1.1.0 – TASTATURBETJENING

   Ekte radioknapper/checkboxer beholdes i DOM og tab-rekkefølge.
   Radio: Tab inn i gruppe, piltaster velger, mellomrom velger,
   Enter støttes i tillegg. Multivalg: Tab/mellomrom; piler flytter
   fokus innen samme chiprad uten å endre avkrysning.
   ============================================================= */
(() => {
  const radioSelector = '.binOpt[type="radio"], .spedRadio, .caveRadio, .trachOpt, .acuteTrachOpt, .smitteBase, .hlrRadio, .respRadio';
  const arrows = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  function visible(input) {
    const visual = input.closest('label, .toggleCell, .specCell') || input;
    return visual.getClientRects().length > 0 && !visual.closest('[hidden], .hidden');
  }
  function chosenControl(input) {
    return input.closest('.toggleCell') && input.classList.contains('acuteTrachOpt')
      ? input.closest('.toggleCell')
      : input.closest('label');
  }
  function activateRadio(input, byArrow) {
    const control = chosenControl(input);
    if (!control) return;
    if (input.classList.contains('smitteBase')) {
      // Ingen kjente/øvrige smittetyper har egen eksklusivitetslogikk.
      if (byArrow && input.checked) return;
    } else {
      // Dagens museklikk-logikk leser denne verdien for å kunne velge bort.
      input.dataset.wasChecked = byArrow ? 'false' : String(input.checked);
    }
    control.click();
    // Radiogrupper med custom click sender ellers ikke change-hendelse.
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function sameGroup(input) {
    if (input.classList.contains('binOpt')) {
      return [...document.querySelectorAll('.binOpt[data-group="' + input.dataset.group + '"]')].filter(visible);
    }
    return [...document.querySelectorAll('input[type="radio"][name="' + input.name + '"]')].filter(visible);
  }
  function sameCheckboxRow(input) {
    const row = input.closest('.chipRow, .followRow, .accessChipRow, .smLine, .spesialtransportRow');
    return row ? [...row.querySelectorAll('input[type="checkbox"]')].filter(visible) : [];
  }
  document.addEventListener('keydown', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const isRadio = input.matches(radioSelector);
    const isSpecial = input.matches('.specChoice');
    const isCheckbox = input.type === 'checkbox';
    const isArrow = Object.prototype.hasOwnProperty.call(arrows, event.key);
    if (!isRadio && !isSpecial && !isCheckbox) return;
    // La normale tastaturgenveier og andre inputfelter være i fred.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (isArrow) {
      const options = isRadio ? sameGroup(input) : sameCheckboxRow(input);
      if (options.length < 2) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const index = options.indexOf(input);
      if (index < 0) return;
      const next = options[(index + arrows[event.key] + options.length) % options.length];
      next.focus();
      if (isRadio) activateRadio(next, true);
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
      if (isSpecial) {
        event.preventDefault();
        event.stopImmediatePropagation();
        input.closest('.specCell')?.click();
        return;
      }
      if (isRadio) {
        event.preventDefault();
        event.stopImmediatePropagation();
        activateRadio(input, false);
        return;
      }
      // Enter som ekstra snarvei for checkbox; mellomrom bruker
      // native input-click og dermed eksisterende change-lytter.
      if (event.key === 'Enter' && isCheckbox) {
        event.preventDefault();
        event.stopImmediatePropagation();
        input.click();
      }
    }
  }, true);
  document.querySelectorAll('.specChoice').forEach(input => {
    if (!input.hasAttribute('aria-label')) {
      const label = input.closest('.specCell')?.querySelector('.specLabel')?.textContent?.trim();
      if (label) input.setAttribute('aria-label', label);
    }
  });
  document.querySelectorAll('.acuteTrachOpt').forEach(input => {
    if (!input.hasAttribute('aria-label')) input.setAttribute('aria-label', input.dataset.name || 'Trakeostomivalg');
  });
  document.querySelectorAll('.hasteCard').forEach(input => {
    if (!input.hasAttribute('aria-pressed')) input.setAttribute('aria-pressed', String(input.classList.contains('active')));
  });
})();
/* OPSIX V1.1.0 – feltstatus for ordinære fritekstfelt, vekt og vitalparametre.
   Endrer kun visuell status. Valideringsklassen kliniskUgyldig har prioritet.
   Ingen verdier, rapportdata eller valideringsgrenser endres. */
(() => {
  const fields = document.querySelectorAll([
    "#hovedproblem", "#acuteHovedproblem", "#tidligere", "#caveText",
    "#smitteSpes", "#rekNavn", "#rekTlf", "#acuteRekNavn", "#acuteRekTlf",
    "#mottNavn", "#mottTlf", "#hlrMinusLege", "#hlrMinusDato",
    "#respMinusLege", "#respMinusDato",
    "#vekt", "#rf", "#spo2", "#puls", "#btSys", "#btDia", "#map", "#temp", "#gcs",
    ...LUFTVEI_DETALJFELTER.flat().map(id => "#" + id)
  ].join(","));
  LUFTVEI_DETALJFELTER.flat().forEach(id => $(id)?.classList.add("opsix-airway-entry"));
  const markCompleted = field => {
    field.classList.toggle("opsix-filled-entry",
      Boolean(clean(field.value)) && !field.classList.contains("kliniskUgyldig"));
  };
  fields.forEach(field => {
    field.addEventListener("focus", () => field.classList.remove("opsix-filled-entry"));
    field.addEventListener("blur", () => {
      // GCS blir validert etter at feltet er forlatt; øvrige grenseverdier
      // har sine egne valideringslyttere og rapporteres på samme måte som før.
      if (field.id === "gcs" && typeof oppdaterKliniskeFeltvarsler === "function") {
        oppdaterKliniskeFeltvarsler();
      }
      markCompleted(field);
    });
    field.addEventListener("input", () => {
      if (!clean(field.value)) field.classList.remove("opsix-filled-entry");
    });
  });
  document.addEventListener("opsix:reset", () => {
    fields.forEach(field => field.classList.remove("opsix-filled-entry"));
  });
})();