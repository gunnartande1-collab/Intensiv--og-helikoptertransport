(() => {

'use strict';

// Initialiseres tidlig: Document PiP kan sende pagehide under opprettelsen.
let clockWindow = window;
let clockInterval;
let clockFrame;


const tool = document.getElementById('clockTool');

const $ = id => tool.querySelector('#' + id) ?? document.getElementById(id);

const CONFIG={

  feedbackUrl:'mailto:b32838@ous-hf.no?subject=Tilbakemelding%20OPSIX%20klokkeverkt%C3%B8y'

};

const fmt2=n=>String(Math.max(0,Math.floor(n))).padStart(2,'0');

const fmtCount=ms=>{let s=Math.ceil(Math.max(0,ms)/1000);return `${fmt2(Math.floor(s/60))}:${fmt2(s%60)}`};

const fmtStop=ms=>{let s=Math.floor(Math.max(0,ms)/1000);return `${fmt2(s/3600)}:${fmt2(Math.floor(s/60)%60)}:${fmt2(s%60)}`};

let audio;

function getAudio(resume = true){try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(resume && audio.state==='suspended')audio.resume().catch(()=>{});return audio}catch{return null}}

function tone(time,frequency=800,duration=.08,volume=.12,type='sine'){

 const a=getAudio();if(!a)return;try{const o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.value=frequency;g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(volume,time+.009);g.gain.exponentialRampToValueAtTime(.0001,time+duration);o.connect(g).connect(a.destination);o.start(time);o.stop(time+duration+.02);return o}catch{}

}

const alertRepeat = 8000;

const countTones = new Set();

const pauseTones = new Set();

const countdownSignal = [[0,840,.17,.23],[.26,840,.17,.23]];

const pauseSignal = [[0,740,.25,.34],[.33,988,.30,.36],[.72,740,.25,.34]];

function playSignal(notes, tones) {

 const context = getAudio(false);

 if (!context || context.state !== 'running') return false;

 stopTones(tones);

 const start = context.currentTime + .02;

 for (const [delay, frequency, duration, gain] of notes) {

   trackTone(tones, tone(start + delay, frequency, duration, gain, 'triangle'));

 }

 return true;

}

const state={metro:{running:false,bpm:110,anchor:0,step:0},count:{running:false,remaining:0,initial:0,end:0,finished:false,paused:false},stop:{running:false,elapsed:0,start:0},breaths:[],pauses:[],heli:{start:null,lastAlarm:null,acknowledged:false}};

// Separate helikopterknapper klargjøres før faner og paneler registreres.
const HELI_LIMIT=10;
const heliTabTemplate=tool.querySelector('[data-tab="helikopter"]');
const heliPaneTemplate=tool.querySelector('#helikopter');
const heliExtraIds=Array.from({length:HELI_LIMIT-1},(_,i)=>`helikopter${i+2}`);
for (let number=2;number<=HELI_LIMIT;number++) {
 const tabClone=heliTabTemplate.cloneNode(true);
 tabClone.dataset.tab=`helikopter${number}`;
 tabClone.dataset.heliNumber=String(number);
 tabClone.querySelector('.tab-label').textContent=`Heli ${number}`;
 for(const n of tabClone.querySelectorAll('[id]'))n.id+=number;
 tabClone.dataset.hiddenByRole='true';
 tool.querySelector(`[data-tab="${number===2?'helikopter':`helikopter${number-1}`}"]`).after(tabClone);
 const panelClone=heliPaneTemplate.cloneNode(true);
 panelClone.id=`helikopter${number}`;
 panelClone.setAttribute('aria-label',`Helikoptervarsling ${number}`);
 panelClone.querySelectorAll('[id]').forEach(el=>el.id+=number);
 panelClone.querySelectorAll('[for]').forEach(el=>el.htmlFor+=number);
 panelClone.querySelectorAll('[aria-describedby]').forEach(el=>el.setAttribute('aria-describedby',el.getAttribute('aria-describedby')+number));
 panelClone.dataset.heliNumber=String(number);
 tool.querySelector(`#${number===2?'helikopter':`helikopter${number-1}`}`).after(panelClone);
}
const tabs = [...tool.querySelectorAll('[data-tab]')];

const panes = $('clockPanes');

const toolPanels = [...panes.querySelectorAll('.pane')];

let floatingWindow = null;

let floatingLayoutObserver = null;

// Høyden er felles for klokke og samtlige knapper. Panelet endrer aldri denne.
const defaultStripHeight = 92;
const minStripHeight = 76;
const maxStripHeight = 140;
let floatingResizeGuard = false;
let floatingResizeSettleTimer = null;
const floatingResizeSettleMs = 500;
let floatingPreviousWidth = null;
let stripRows = 1;
let stripWidthKey = "";
let programmaticResizeUntil = 0;
let clockFitKey = '';

let collapsedFloatingHeight = defaultStripHeight;

const floatingTime = $('floatingTime');

const floatingDate = $('floatingDate');

// Endre bredden på klokken uten å endre hele Picture-in-Picture-vinduet.
const clockWidthHandle = $('clockWidthHandle');
const floatingTabs = tool.querySelector('.tabs');
let customClockWidth = null;
try {
  const stored = Number(localStorage.getItem('opsix-clock-width-v1326'));
  if (Number.isFinite(stored) && stored >= 100) customClockWidth = stored;
} catch {}
function visibleButtonCount(){return tabs.filter(b=>b.dataset.hiddenByRole!=='true').length;}
function preferredStripWidth(){
  const count=Math.max(1,visibleButtonCount());
  return Math.min(Math.max(320,window.screen.availWidth-24),Math.max(320,166+count*100+12));
}
function applyClockWidth() {
  if (!floatingWindow) return;
  const total = floatingTabs.clientWidth || floatingWindow.innerWidth;
  if (!total) return;
  const visible=Math.max(1,visibleButtonCount());
  // Hold klokken rundt samme bredde, uavhengig av antall knapper/vindusbredde.
  const clockWidth=Math.round(Math.max(97,Math.min(customClockWidth||166,total*.48,Math.max(97,total-80))));
  const remaining=Math.max(75,total-clockWidth-12);
  const columns=Math.max(1,Math.min(visible,Math.floor(remaining/78)));
  const rows=Math.ceil(visible/columns);
  const key=[total,clockWidth,columns,rows].join(':');
  if(key===stripWidthKey)return;
  stripWidthKey=key;
  floatingTabs.style.setProperty('--clock-track',clockWidth+'px');
  floatingTabs.style.setProperty('--strip-columns',String(columns));
  floatingTabs.style.setProperty('--strip-rows',String(rows));
  const previous=stripRows;stripRows=rows;
  setStripHeight(defaultStripHeight);
  // Ingen ny breddeberegning i denne løkken. Ved ekstremt smalt vindu brukes flere rader.
  if(previous!==rows && !floatingResizeGuard && tool.ownerDocument===floatingWindow.document){
    clearFloatingResizeSettle();
    floatingResizeSettleTimer=setTimeout(()=>{floatingResizeSettleTimer=null;resizeFloatingToContent();},150);
  }
  fitFloatingClock();
}
function setClockWidth(value, persist=true) {
  customClockWidth = Math.max(100, Math.round(value));
  applyClockWidth();
  if (persist) try {localStorage.setItem('opsix-clock-width-v1326', String(customClockWidth));} catch {}
}
let clockDrag = null;
clockWidthHandle.addEventListener('pointerdown', event => {
  if (!floatingWindow) return;
  event.preventDefault();
  clockDrag={x:event.clientX, width:$('floatingClock').getBoundingClientRect().width};
  clockWidthHandle.setPointerCapture(event.pointerId);
  floatingTabs.classList.add('is-resizing-clock');
});
clockWidthHandle.addEventListener('pointermove', event => {
  if (!clockDrag) return;
  setClockWidth(clockDrag.width + event.clientX - clockDrag.x, false);
});
function finishClockDrag() {
  if (!clockDrag) return;
  clockDrag=null;
  floatingTabs.classList.remove('is-resizing-clock');
  if(customClockWidth) try {localStorage.setItem('opsix-clock-width-v1326',String(customClockWidth));} catch {}
}
clockWidthHandle.addEventListener('pointerup', finishClockDrag);
clockWidthHandle.addEventListener('pointercancel', finishClockDrag);
clockWidthHandle.addEventListener('lostpointercapture', finishClockDrag);
clockWidthHandle.addEventListener('keydown', event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const width=$('floatingClock').getBoundingClientRect().width;
  setClockWidth(width+(event.key==='ArrowRight'?16:-16));
});
clockWidthHandle.addEventListener('dblclick',()=>{
  customClockWidth=null;
  stripWidthKey='';
  try {localStorage.removeItem('opsix-clock-width-v1326');}catch{}
  applyClockWidth();
});


const osloTime = new Intl.DateTimeFormat('nb-NO', {

 timeZone:'Europe/Oslo', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'

});

const osloDate = new Intl.DateTimeFormat('nb-NO', {

 timeZone:'Europe/Oslo', day:'numeric', month:'numeric', year:'numeric'

});

let displayedSecond;

function fitFloatingClock() {

 if (!floatingWindow || floatingTime.ownerDocument !== floatingWindow.document) return;

 const clock = $('floatingClock');

 if (clock.hidden) return;

 const width = Math.max(0, clock.clientWidth - 9);

 const height = Math.max(0, Math.min(defaultStripHeight,clock.clientHeight) - 12);

 if (width <= 0 || height <= 0) return;

 const fitKey = `${Math.round(width)}:${Math.round(height)}`;
 if (clockFitKey === fitKey) return;
 clockFitKey = fitKey;



 const dateFont = Math.min(16, Math.max(9, Math.min(width / 12, height * .19)));

 floatingDate.style.fontSize = `${dateFont.toFixed(1)}px`;

 const availableHeight = Math.max(10, (height - dateFont - 7) * .88);

 const context = floatingWindow.document.createElement('canvas').getContext('2d');

 if (!context) return;

 const style = floatingWindow.getComputedStyle(floatingTime);

 context.font = `${style.fontWeight} 100px ${style.fontFamily}`;

 const timeText = '88:88:88';

 // Ta høyde for bokstavmellomrom i tillegg til målt skriftbredde.

 const relativeWidth = context.measureText(timeText).width / 100 - (timeText.length - 1) * .02;

 const fontSize = Math.min(44, availableHeight, width / relativeWidth * .98);

 floatingTime.style.fontSize = `${Math.max(9, fontSize).toFixed(1)}px`;

}

function renderFloatingClock(now) {

 if (!floatingWindow || Math.floor(now / 1000) === displayedSecond) return;

 displayedSecond = Math.floor(now / 1000);

 floatingTime.textContent = osloTime.format(now).replace(/\./g, ':');

 floatingDate.textContent = osloDate.format(now);

 fitFloatingClock();

}

let lastTool = tabs.find(button => button.classList.contains('active')).dataset.tab;

let activeTool = lastTool;

function tab(id) {
 if(id==='metronom')id=null;

 if(id==='veiviseren' && activeTool!=='veiviseren') $('veiviseren').dispatchEvent(new Event('opsix-veiviser-reset'));
 activeTool = id;

 if (id) lastTool = id;

 for (const button of tabs) {

   const selected = button.dataset.tab === id;

   button.classList.toggle('active', selected);

   button.setAttribute('aria-selected', String(selected));

   button.setAttribute('aria-expanded', String(selected));

 }

 for (const pane of toolPanels) {

   pane.hidden = pane.id !== id;

   pane.inert = pane.hidden;

 }

 if (floatingWindow) {

   panes.hidden = !id;

   tool.classList.toggle('floating-expanded', !!id);

 }

}

function panelOpensAbove(popup) {

 const {screenY, outerHeight, screen} = popup;

 const {availTop, availHeight} = screen;

 if (![screenY, availTop, availHeight].every(Number.isFinite) || availHeight <= 0) return false;

 const railCenter = screenY + (outerHeight || popup.innerHeight) / 2;

 return railCenter > availTop + availHeight / 2;

}

// Picture-in-Picture kan endres i størrelse av operatøren. Alle knapper får
// identisk høyde; åpne paneler legger seg utenfor selve knapperekken.
function setStripHeight(height, save = false) {
 const perRow = Math.round(Math.min(maxStripHeight, Math.max(minStripHeight, height)));
 const next=perRow*stripRows;
 collapsedFloatingHeight = next;
 floatingTabs.style.setProperty('--opsix-strip-height', `${next}px`);
 clockFitKey = '';
 fitFloatingClock();
 if (save) {
   try {localStorage.setItem('opsix-strip-height-v124', String(perRow));} catch {}
 }
}
function clearFloatingResizeSettle() {
 if (floatingResizeSettleTimer !== null) {
   clearTimeout(floatingResizeSettleTimer);
   floatingResizeSettleTimer = null;
 }
}
function settleFloatingStripHeight(popup) {
 floatingResizeSettleTimer = null;
 if (!floatingWindow || floatingWindow !== popup || popup.closed || activeTool) return;
 if (floatingResizeGuard || Date.now() < programmaticResizeUntil) return;
 // Sjekk den reelle innvendige vindushøyden. Edge kan avvise resizeBy.
 const difference = Math.round(collapsedFloatingHeight - popup.innerHeight);
 if (Math.abs(difference) <= 4) return;
 try {
   floatingResizeGuard = true;
   programmaticResizeUntil = Date.now() + 700;
   popup.resizeBy(0, difference);
 } catch (error) {
   console.warn('OPSIX: Edge tillot ikke automatisk korrigering av knapperekkens høyde.', error);
 } finally {
   floatingResizeGuard = false;
 }
}
function onFloatingWindowResize() {
 if (!floatingWindow) return;
 if(floatingResizeGuard || Date.now() < programmaticResizeUntil){applyClockWidth();return;}
 const popup = floatingWindow;
 const width = Math.round(popup.innerWidth);
 // Bredde og høyde er uavhengige. Kun antall nødvendige rader påvirker høyden.
 floatingPreviousWidth = width;
 applyClockWidth();
 fitFloatingClock();
 clearFloatingResizeSettle();
 if (activeTool) { floatingResizeSettleTimer=setTimeout(resizeFloatingToContent, floatingResizeSettleMs);return; }
 floatingResizeSettleTimer = setTimeout(() => settleFloatingStripHeight(popup), floatingResizeSettleMs);
}

// V1.3.5: Tilpass høyden til faktisk panelinnhold, ikke fast tomrom.
// Kjør måling kun etter brukerens panelvalg. ResizeObserver endrer aldri
// PiP-vinduets høyde, for å hindre at åpne paneler lager en resize-sløyfe.
const panelMinHeight = 170;
const panelBottomSpace = 8;
function desiredFloatingHeight() {
 if (!floatingWindow || !activeTool) return collapsedFloatingHeight;
 const pane = $(activeTool);
 if (!pane || pane.hidden) return collapsedFloatingHeight;
 const screenHeight = floatingWindow.screen?.availHeight || 900;
 const limit = Math.max(panelMinHeight, screenHeight - collapsedFloatingHeight - 50);
 // pane.scrollHeight fungerer selv når panelcontaineren er mindre enn innholdet.
 const content = Math.max(pane.scrollHeight, pane.getBoundingClientRect().height);
 const panelHeight = Math.min(limit, Math.max(panelMinHeight, Math.ceil(content + panelBottomSpace)));
 return Math.round(collapsedFloatingHeight + panelHeight);
}
function resizeFloatingToContent() {
 if (!floatingWindow) return;
 clearFloatingResizeSettle();
 const target = desiredFloatingHeight();
 const difference = Math.round(target - floatingWindow.innerHeight);
 if (Math.abs(difference) < 3) return;
 try {
   programmaticResizeUntil = Date.now() + 700;
   floatingWindow.resizeBy(0, difference);
 } catch (error) {
   console.warn('OPSIX: Edge begrenset høydejustering av Picture-in-Picture.', error);
 }
}
function toggleTool(id) {
 if (floatingWindow && !activeTool && id) {
   setStripHeight(defaultStripHeight);
   tool.classList.toggle('floating-panel-above', panelOpensAbove(floatingWindow));
 }
 tab(id);
 // Mål først etter at det valgte panelet er synlig i DOM.
 // Bruk direkte måling, ingen kontinuerlig automatisk resizing.
 resizeFloatingToContent();
}

for (const button of tabs) {

 button.addEventListener('click', () => {

   const id = button.dataset.tab;

   // Pausevarsler kvitteres eksplisitt i panelet, ikke ved å åpne knappen.

   if (id==='metronom') {
     // Metronom kan bare spilles med den flytende knapperekken åpen.
     if (!floatingWindow) return;
     if (state.metro.running) {state.metro.running=false;stopTones(metroTones);}
     else if(getAudio()) {state.metro.bpm=110;state.metro.running=true;restartMetroCycle();}
     render(); saveSession(true);
     return;
   }
  toggleTool(activeTool === id ? null : id);

 });

}

const floatingNotice = $('floatingNotice');

const floatingError = $('floatingError');

const floatingLaunch = $('openFloating');

const clockStylesheet = document.querySelector('link[rel="stylesheet"]').href;

const toolHome = tool.parentNode;

const toolNext = tool.nextSibling;

// V1.2.0 – profil og synlige knapper. Ingen av disse valgene stopper en aktiv klokke.
const startOpsix = document.getElementById('startOpsix');
const startupError = document.getElementById('startupError');
// Fritekst erstatter maskinliste. Navnet tilhører hver klokke og lagres lokalt.
function heliName(number){
 const suffix=number===1?'':String(number);
 return $(`heliCustomName${suffix}`).value.trim()||`Heli ${number}`;
}
function updateHeliNames(){
 for(let number=1;number<=HELI_LIMIT;number++){
  const tab=tool.querySelector(`[data-tab="${number===1?'helikopter':`helikopter${number}`}"]`);
  const title=heliName(number);
  tab.querySelector('.tab-label').textContent=title;
  tab.title=`Helikoptervarsling: ${title}`;
 }
}
for(let number=1;number<=HELI_LIMIT;number++){
 const suffix=number===1?'':String(number);
 const resourceInput=$(`heliCustomName${suffix}`);
 resourceInput.addEventListener('input',()=>{
  const matched=/(?:rygge|\b330\b)/i.test(resourceInput.value);
  const inst=typeof heliInstances==='undefined'?null:heliInstances[number-1];
  if(inst && matched && !resourceInput.dataset.ryggePreset && inst.model.start===null){
   inst.duration.write('00:03:00');editEtaFromEte(inst);inst.setWarningOpen(true);
  }
  resourceInput.dataset.ryggePreset=matched?'yes':'';
  updateHeliNames();saveSession(true);
 });
}
const heliCountSelect=document.getElementById('heliCount');
let heliCount=1;
function applyHeliCount(next){
 const n=Math.max(1,Math.min(HELI_LIMIT,Number(next)||1));
 if(n<heliCount){
  const running=extraHelis.some(h=>h.number>n&&h.start!==null);
  if(running&&!window.confirm('Du har aktive helikopterklokker som vil bli skjult. Stopp og nullstill disse først, eller behold antallet.')){
   heliCountSelect.value=String(heliCount);return;
  }
  // Aktive varsler skjules aldri selv ved et redusert oppsett.
 }
 heliCount=n;heliCountSelect.value=String(n);
 applyVisibleTools();saveStartupPreferences();
}
heliCountSelect.addEventListener('change',()=>applyHeliCount(heliCountSelect.value));
function showHeliCountChooser(){
 const enabled=toolChoices.find(i=>i.dataset.toolChoice==='helikopter')?.checked;
 document.getElementById('heliCountWrap').hidden=!enabled;
}
const selectedTools = new Set();
const toolNames = ['helikopter','metronom','pause','stoppeklokke','pusteteller','nedtelling','veiviseren'];
const defaults = {
  lak:['helikopter','veiviseren'],
  operator:['metronom','pause','stoppeklokke','pusteteller','veiviseren']
};
const toolChoices = [...document.querySelectorAll('[data-tool-choice]')];
const selectedRole = () => document.querySelector('input[name="opsixRole"]:checked')?.value || 'lak';
function readSelectedTools() {
  const checked=new Set(toolChoices.filter(input=>input.checked).map(input=>input.dataset.toolChoice));
  for(const id of selectedTools)if(!checked.has(id))selectedTools.delete(id);
  for(const id of checked)selectedTools.add(id);
  applyVisibleTools();
  if (!selectedTools.size) { startupError.hidden=false; startupError.textContent='Velg minst ett verktøy.'; return false; }
  startupError.hidden=true;
  return true;
}
function applyVisibleTools() {
  // Behold synligheten på aktive varsler, selv om profil endres.
  let layoutChanged=false;
  for (const button of tabs) {
    const id=button.dataset.tab;
    const isExtraHeli=/^helikopter(?:[2-9]|10)$/.test(id);
    const extraNumber=isExtraHeli?Number(id.slice(10)):0;
    const extra=extraNumber?extraHelis.find(x=>x.number===extraNumber):null;
    const urgent = (id==='helikopter' && state.heli.start!==null)
      || (isExtraHeli && extra && extra.start!==null)
      || (id==='metronom' && state.metro.running)
      || (id==='pause' && (pendingPauseAlarms.size>0 || state.pauses.some(p=>!p.triggered && p.time>Date.now())))
      || (id==='nedtelling' && (state.count.running || state.count.paused || state.count.finished))
      || (id==='stoppeklokke' && (state.stop.running || eventState.start!==null));
    const selected=id==='helikopter'?selectedTools.has(id) : isExtraHeli ? selectedTools.has('helikopter') && extraNumber<=heliCount : selectedTools.has(id);
    const nextHidden=String(!selected && !urgent);
    if(button.dataset.hiddenByRole!==nextHidden) { button.dataset.hiddenByRole=nextHidden; layoutChanged=true; }
  }
  // DOM-rekkefølgen følger valgsekvensen, inkludert tastaturnavigasjon.
  const ordered=[...selectedTools].flatMap(id=>id==='helikopter'?['helikopter',...heliExtraIds]:[id]);
  const order=[...ordered,...tabs.map(b=>b.dataset.tab).filter(id=>!ordered.includes(id))];
  const current=[...floatingTabs.querySelectorAll('[data-tab]')].map(b=>b.dataset.tab);
  if(order.some((id,i)=>id!==current[i])){
    for(const id of order){const btn=tabs.find(b=>b.dataset.tab===id);if(btn)floatingTabs.append(btn);}
    layoutChanged=true;
  }
  const count = visibleButtonCount();
  floatingTabs.style.setProperty('--visible-tools',Math.max(1,count));
  if (floatingWindow && activeTool && !selectedTools.has(activeTool)) {
    const tabButton=tabs.find(b=>b.dataset.tab===activeTool);
    if(tabButton?.dataset.hiddenByRole==='true') tab(null);
  }
  if(floatingWindow && layoutChanged) { stripWidthKey='';applyClockWidth();fitFloatingClock(); }
}
function useRoleDefaults(role) {
  selectedTools.clear();defaults[role].forEach(id=>selectedTools.add(id));
  toolChoices.forEach(input=> {input.checked=defaults[role].includes(input.dataset.toolChoice);});
  readSelectedTools();
}
document.querySelectorAll('input[name="opsixRole"]').forEach(input=>input.addEventListener('change',()=>{
  if(input.checked) { useRoleDefaults(input.value); showHeliCountChooser(); saveStartupPreferences(); }
}));
toolChoices.forEach(input=>input.addEventListener('change',()=>{readSelectedTools();showHeliCountChooser();saveStartupPreferences();}));
function saveStartupPreferences(){
  try { localStorage.setItem('opsix-startup-v12',JSON.stringify({role:selectedRole(),tools:[...selectedTools],heliCount,veiviserOptionInitialized:true})); } catch { /* Valgene fungerer fremdeles i denne økten. */ }
}
try {
  const pref=JSON.parse(localStorage.getItem('opsix-startup-v12')||'null');
  if(pref && ['lak','operator'].includes(pref.role) && Array.isArray(pref.tools)) {
    document.querySelector(`input[name="opsixRole"][value="${pref.role}"]`).checked=true;
    toolChoices.forEach(input=>input.checked=pref.tools.includes(input.dataset.toolChoice)||(input.dataset.toolChoice==='veiviseren'&&!pref.veiviserOptionInitialized));
    pref.tools.filter(id=>toolNames.includes(id)).forEach(id=>selectedTools.add(id));
    if(Number.isInteger(pref.heliCount)&&pref.heliCount>=1&&pref.heliCount<=HELI_LIMIT)heliCount=Number(pref.heliCount);
    heliCountSelect.value=String(heliCount);
  }
} catch{}
// Profilen aktiveres når alle klokke- og alarmvariabler er initialisert.
const startupTheme=document.getElementById('startupTheme');
const startupTextSize=document.getElementById('startupTextSize');
startOpsix.addEventListener('click',()=>{
  if(!readSelectedTools()) return;
  saveStartupPreferences();
  theme.value=startupTheme.value;
  textSize.value=startupTextSize.value;
  applyTheme();
  document.body.dataset.textSize=textSize.value;
  syncFloatingAppearance();
  // Direkte klikk – nødvendig for Document Picture-in-Picture.
  if(floatingWindow) {
    // Be om ny ønsket bredde når operatøren endrer oppsettet. Browseren kan begrense forespørselen.
    try{floatingWindow.resizeBy(preferredStripWidth()-floatingWindow.innerWidth,0);}catch{}
    stripWidthKey='';applyClockWidth();resizeFloatingToContent();
    // Endringer i knappevalgene brukes umiddelbart uten å starte en ny PiP.
    document.getElementById('startupShell').classList.add('startup-running');
    startOpsix.textContent='▶ Start operatørverktøy';
    return;
  }
  floatingLaunch.click();
});

floatingLaunch.addEventListener('click', async () => {

 floatingError.hidden = true;

 if (!window.documentPictureInPicture || window.top !== window) {

   floatingError.textContent = window.top !== window

     ? 'Åpne Klokkeverktøy i en egen fane for å bruke det flytende vinduet.'

     : 'Nettleseren støtter ikke flytende verktøy. Du kan fortsette å bruke denne fanen.';

   floatingError.hidden = false;
   startupError.textContent=floatingError.textContent; startupError.hidden=false;
   if(selectedTools.has('veiviseren')) {
     document.body.classList.add('veiviser-fallback');
     panes.hidden=false;
     tab('veiviseren');
     startupError.textContent='Flytende visning er ikke tilgjengelig. Du kan teste Veiviseren i dette vinduet.';
     tool.scrollIntoView({block:'start',behavior:'smooth'});
   }

   return;

 }

 if (floatingWindow) return;

 floatingLaunch.disabled = true;

 getAudio();

 try {

   const popup = await window.documentPictureInPicture.requestWindow({

     width: preferredStripWidth(),

     height: defaultStripHeight

   });

   floatingWindow = popup;
   floatingPreviousWidth=popup.innerWidth;
   // 100 % standardhøyde på hver knapperekke. Ingen gammel zoom/høyde gjenbrukes.
   stripRows=1;stripWidthKey='';
   setStripHeight(defaultStripHeight);
   popup.addEventListener('resize', onFloatingWindowResize);

   const popupDocument = popup.document;

   popupDocument.documentElement.lang = document.documentElement.lang;

   popupDocument.title = 'OPSIX Operatørverktøy';

   const stylesheet = popupDocument.createElement('link');

   stylesheet.rel = 'stylesheet';

   stylesheet.href = clockStylesheet;

   const stylesheetReady = new Promise((resolve, reject) => {

     stylesheet.addEventListener('load', () => resolve(true), {once:true});

     stylesheet.addEventListener('error', () => reject(new Error('Kunne ikke laste vindusstilen.')), {once:true});

     popup.addEventListener('pagehide', () => resolve(false), {once:true});

   });

   popup.addEventListener('pagehide', () => {

     if (floatingWindow !== popup) return;
     clearFloatingResizeSettle();

     floatingLayoutObserver?.disconnect();

     floatingLayoutObserver = null;

     if(state.metro.running){state.metro.running=false;stopTones(metroTones);}
     floatingWindow = null;
     floatingPreviousWidth=null;stripRows=1;stripWidthKey='';
     floatingTabs.style.removeProperty('--strip-columns');floatingTabs.style.removeProperty('--strip-rows');

     displayedSecond = undefined;

     clockFitKey = '';
     floatingTabs.style.removeProperty('--opsix-strip-height');
     floatingTime.style.removeProperty('font-size');

     floatingDate.style.removeProperty('font-size');

     if (tool.ownerDocument !== popupDocument) return;

     tool.classList.remove('floating-expanded', 'floating-panel-above');
     floatingTabs.style.removeProperty('--clock-track');

     toolHome.insertBefore(tool, toolNext);

     panes.hidden = false;

     $('floatingClock').hidden = true;

     floatingNotice.hidden = true;
     document.getElementById('startupShell').classList.remove('startup-running');
     startOpsix.textContent='▶ Start operatørverktøy';

     tab(lastTool);

     try { runClockUpdates(window); } catch (error) { console.error("OPSIX: gjenoppretting av klokkeoppdatering feilet", error); }

     floatingLaunch.focus();

   }, {once:true});

   popupDocument.head.append(stylesheet);

   if (!(await stylesheetReady) || popup.closed || floatingWindow !== popup) return;

   popupDocument.body.classList.add('floating-clocks');
   setStripHeight(defaultStripHeight);

   syncFloatingAppearance();

   tab(null);

   $('floatingClock').hidden = false;

   popupDocument.body.append(tool);

   applyClockWidth();
   resizeFloatingToContent();

   displayedSecond = undefined;

   renderFloatingClock(Date.now());

   floatingNotice.hidden = false;
   // Edge tillater ikke at en nettside minimerer et vanlig PWA-vindu.
   // Vis derfor en enkel bakgrunnsstatus og gi PiP-vinduet fokus når mulig.
   document.getElementById('startupShell').classList.add('startup-running');
   try { popup.focus(); } catch {}

   if (popup.ResizeObserver) {

     floatingLayoutObserver = new popup.ResizeObserver(() => {

       applyClockWidth();

       fitFloatingClock();

       // Panelet får egen rulling; ikke endre vindustørrelse i ResizeObserver.

     });

     floatingLayoutObserver.observe($('floatingClock'));
     floatingLayoutObserver.observe(floatingTabs);

     // Ikke observer panelenes høyde: det ga gjentatt resizing ved verktøybytte.

   }

   runClockUpdates(popup);

 } catch (error) {

   console.error('OPSIX: Kunne ikke opprette flytende verktøy', error);
   // Viktig: La ikke en sekundær pagehide-feil skjule den opprinnelige årsaken.
   try { floatingWindow?.close(); } catch (closeError) {
     console.warn('OPSIX: Kunne ikke lukke ufullstendig PiP-vindu', closeError);
   }
   const errorType = error instanceof Error ? error.name : 'Ukjent feil';
   const errorDescription = error instanceof Error ? error.message : String(error);
   floatingError.textContent = `Kunne ikke åpne flytende verktøy (${errorType}: ${errorDescription}). Du kan fortsette å bruke denne fanen.`;
   floatingError.hidden = false;
   startupError.textContent = floatingError.textContent;
   startupError.hidden = false;

 } finally {

   floatingLaunch.disabled = false;

 }

});

$('editFloatingSetup').addEventListener('click', () => {
  const shell=document.getElementById('startupShell');
  const showingSettings=shell.classList.contains('startup-running');
  shell.classList.toggle('startup-running', !showingSettings);
  startOpsix.textContent=showingSettings ? '✓ Bruk valgte verktøy' : '▶ Start operatørverktøy';
});
$('returnFloating').addEventListener('click' , () => floatingWindow?.close());

function syncFloatingAppearance() {

 if (!floatingWindow) return;

 floatingWindow.document.body.dataset.theme = document.body.dataset.theme;

 floatingWindow.document.body.dataset.textSize = document.body.dataset.textSize;

}

$('openWindow').addEventListener('click',()=>window.open(location.href,'_blank','width=460,height=820,resizable=yes,scrollbars=yes'));

const settings = $('clockSettings');

const settingsToggle = $('settingsToggle');

function showSettings(open) {

 settings.hidden = !open;

 settingsToggle.setAttribute('aria-expanded', String(open));

}

settingsToggle.addEventListener('click', () => showSettings(settings.hidden));

settings.addEventListener('keydown', event => {

 if (event.key !== 'Escape') return;

 event.stopPropagation();

 showSettings(false);

 settingsToggle.focus();

});

const theme = $('theme');

const darkMode = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {

 document.body.dataset.theme = theme.value === 'system'

   ? (darkMode.matches ? 'natt' : 'dag')

   : theme.value;

 syncFloatingAppearance();

}

theme.value=startupTheme.value;
applyTheme();

theme.addEventListener('change', applyTheme);

darkMode.addEventListener('change', applyTheme);

const textSize = $('textSize');

try {

 const preference = localStorage.getItem('opsix-clocks-text');

 if (['normal','large','extra'].includes(preference)) textSize.value = preference;

} catch {}

document.body.dataset.textSize = textSize.value;
startupTextSize.value='normal';
startupTheme.addEventListener('change',()=>{theme.value=startupTheme.value;applyTheme();});

textSize.addEventListener('change', () => {

 document.body.dataset.textSize = textSize.value;

 syncFloatingAppearance();

 try { localStorage.setItem('opsix-clocks-text', textSize.value); } catch {}

});

function updateBpmView() {

 const bpm = state.metro.bpm;

 $('bpmLabel').innerHTML = `${bpm} <span>BPM</span>`;

 $('bpmInput').value = bpm;

 $('bpmDirect').value = bpm;

}

function setBpm(value) {

 const bpm = Number(value);

 if (Number.isSafeInteger(bpm) && bpm > 0) {

  state.metro.bpm = bpm;

  restartMetroCycle();

 }

 updateBpmView();

}

$('bpmDown').addEventListener('click',()=>setBpm(state.metro.bpm-1));

$('bpmUp').addEventListener('click',()=>setBpm(state.metro.bpm+1));

$('bpmInput').addEventListener('change',e=>setBpm(e.target.value));

$('bpmLabel').addEventListener('click',()=>{

 $('bpmLabel').hidden=true;

 $('bpmDirect').hidden=false;

 $('bpmDirect').focus();

 $('bpmDirect').select();

});

function closeBpm(){setBpm($('bpmDirect').value);$('bpmDirect').hidden=true;$('bpmLabel').hidden=false}

$('bpmDirect').addEventListener('keydown',e=>{if(e.key==='Enter')closeBpm();if(e.key==='Escape'){$('bpmDirect').hidden=true;$('bpmLabel').hidden=false}});$('bpmDirect').addEventListener('blur',()=>{if(!$('bpmDirect').hidden)closeBpm()});

const metroTones = new Set();

const metroInterval = () => 60 / state.metro.bpm;
let lastPulseIndex = -1;
function renderMetroPulse() {
 const button=tabs.find(tab=>tab.dataset.tab==='metronom');
 if(!button)return;
 button.classList.toggle('metro-running',state.metro.running);
 button.setAttribute('aria-pressed',String(state.metro.running));
 if(!state.metro.running||!floatingWindow||!audio||audio.state!=='running'){
   lastPulseIndex=-1;button.classList.remove('metro-beat');return;
 }
 // Bruk samme lydklokke som Web Audio-planleggingen. Ta hensyn til
 // utgangsforsinkelsen slik at pendel og blink følger det hørbare slaget.
 const latency=Math.max(0,Math.min(.15,(Number(audio.baseLatency)||0)+(Number(audio.outputLatency)||0)));
 const beat=(audio.currentTime-state.metro.anchor-latency)/metroInterval();
 const pendulum=button.querySelector('.metro-pendulum');
 // Pendelen treffer annenhver ytterposisjon på selve lydslaget.
 if(pendulum) pendulum.style.transform=`rotate(${Math.cos(beat*Math.PI)*24}deg)`;
 const step=Math.floor(beat);
 if(step<0||step===lastPulseIndex)return;
 lastPulseIndex=step;
 button.classList.remove('metro-beat');void button.offsetWidth;button.classList.add('metro-beat');
}

function stopTones(tones) {

 for (const oscillator of tones) {

   // Oscillatoren kan være avsluttet før ended-hendelsen leveres.

   try { oscillator.stop(); } catch {}

 }

 tones.clear();

}

function trackTone(tones, oscillator) {

 if (!oscillator) return;

 tones.add(oscillator);

 oscillator.addEventListener('ended', () => tones.delete(oscillator), {once:true});

}

function restartMetroCycle() {

 const metro = state.metro;

 stopTones(metroTones);

 if (!metro.running) return;

 metro.anchor = audio.currentTime + .04;

 metro.step = 0;

}

$('metroStart').addEventListener('click', () => {

 if (state.metro.running) {

   state.metro.running = false;

   stopTones(metroTones);

   render();

   return;

 }

 if (!getAudio()) { alert('Lyd støttes ikke av denne nettleseren.'); return; }

 state.metro.running = true;

 restartMetroCycle();

 render();

});

$('metroReset').addEventListener('click', () => {

 state.metro.running = false;

 stopTones(metroTones);

 setBpm(110);

 render();

});

function scheduleMetro() {

 const metro = state.metro;

 if (!metro.running || audio.state !== 'running') return;

 const interval = metroInterval();

 const now = audio.currentTime;

 // Hopp over slag nettleseren ikke rakk å planlegge.

 metro.step = Math.max(metro.step, Math.ceil((now - metro.anchor) / interval));

 for (let scheduled = 0; scheduled < 8; scheduled++) {

   const when = metro.anchor + metro.step * interval;

   if (when >= now + .12) break;

   const duration = Math.min(.065, Math.max(.012, interval * .7));

   trackTone(metroTones, tone(when, 880, duration, .442));

   metro.step++;

 }

}

function drawBeatCursor() {

 const cursor = $('beatCursor');

 const metro = state.metro;

 cursor.toggleAttribute('hidden', !metro.running);

 if (metro.running) {

   const beats = (audio.currentTime - metro.anchor) / metroInterval();

   const x = ((beats * 60 + 30) % 240 + 240) % 240;

   cursor.setAttribute('x1', x);

   cursor.setAttribute('x2', x);

 }

 renderMetroPulse();
 clockFrame = clockWindow.requestAnimationFrame(drawBeatCursor);

}

function timeParts(id) {

 const group = $(id);

 const inputs = [...group.querySelectorAll('input')];

 const stepButtons = group.querySelectorAll('[data-step]');

 const clearError = () => inputs.forEach(input => input.removeAttribute('aria-invalid'));

 inputs.forEach((input, index) => {

   // Feltet tømmes ved fokus når brukeren skal taste nytt klokkeslett.
   // Gjelder helikopter, og timefeltet på matpause. Automatisert to-sifferflyt
   // fortsetter å fungere fordi hvert neste felt først tømmes ved fokus.
   const clearForTyping = /^heli(?:Duration|Warning|ETAEdit)\d*$/.test(group.id)
     || (group.id === 'mealTime' && index === 0);
   input.addEventListener('focus', () => {
     if (!input.readOnly && clearForTyping) input.value = '';
     input.select();
   });
   input.addEventListener('click', () => input.select());

   input.addEventListener('input', () => {

     input.value = input.value.replace(/\D/g, '').slice(0, 2);

     clearError();

     if (input.value.length === 2 && Number(input.value) <= Number(input.dataset.max)) {

       inputs[index + 1]?.focus();

     }

   });

   input.addEventListener('blur', () => {
     if (clearForTyping && !input.value) input.value = '00';
     else if (input.value) input.value = input.value.padStart(2, '0');
   });

   input.addEventListener('paste', event => {

     if (input.readOnly) return;

     const value = event.clipboardData?.getData('text').trim();

     if (!value || !new RegExp('^\\d{2}(?::?\\d{2}){' + (inputs.length - 1) + '}$').test(value)) return;

     event.preventDefault();

     write(value.replace(/:/g, '').match(/\d{2}/g).join(':'));

     group.dispatchEvent(new Event('input', {bubbles:true}));

   });

 });

 function write(value) {

   const parts = value.split(':');

   inputs.forEach((input, index) => {

     if (input.value !== (parts[index] || '')) input.value = parts[index] || '';

   });

   clearError();

 }

 return {

   group,

   write,

   value: () => inputs.map(input => input.value).join(':'),

   read({requireAll = false, silent = false} = {}) {

     const invalid = inputs.find(input =>

       (requireAll && !input.value) || (input.value && (!/^\d{1,2}$/.test(input.value) || Number(input.value) > Number(input.dataset.max)))

     );

     if (invalid) {

       if (!silent) {

         invalid.setAttribute('aria-invalid','true');

         invalid.focus();

       }

       return null;

     }

     return inputs.map(input => Number(input.value));

   },

   readOnly(value) {

     for (const input of inputs) input.readOnly = value;

     for (const button of stepButtons) button.disabled = value;

   }

 };

}

const durationMs = ([hours, minutes, seconds]) => (hours * 3600 + minutes * 60 + seconds) * 1000;

const countInput = timeParts('countDisplay');

const baseTitle = document.title;

const countTab = document.querySelector('[data-tab="nedtelling"]');

const countBox = $('countBox');

for (const group of document.querySelectorAll('.adjustable-time')) {

 group.addEventListener('click', event => {

   const button = event.target.closest('[data-step]');

   if (!button || button.disabled) return;

   const input = button.closest('.time-segment').querySelector('input');

   if (input.readOnly) return;

   const limit = Number(input.dataset.max);

   const next = Math.max(0, Math.min(limit, Number(input.value) + Number(button.dataset.step)));

   input.value = fmt2(next);

   group.dispatchEvent(new Event('input', {bubbles:true}));

 });

}

function remaining() {

 const countdown = state.count;

 return countdown.running ? Math.max(0, countdown.end - Date.now()) : countdown.remaining;

}

function formatCountdown(ms) {

 const seconds = Math.ceil(ms / 1000);

 return [fmt2(seconds / 3600), fmt2(seconds / 60 % 60), fmt2(seconds % 60)].join(':');

}

function clearCountAlert() {

 state.count.finished = false;

 state.count.lastAlarm = null;

 countBox.classList.remove('count-flash');

 stopTones(countTones);

}

countInput.group.addEventListener('input', () => {

 if (state.count.running || state.count.finished) return;

 clearCountAlert();

 state.count.edited = true;

 $('countError').hidden = true;

 render();

});

countInput.group.addEventListener('keydown', event => {

 if (event.key === 'Enter' && event.target.matches('input') && !state.count.running) $('countStart').click();

});

$('countStart').addEventListener('click', () => {

 const countdown = state.count;

 if (countdown.running) {

   pauseCountdown(countdown);

   return;

 }

 if (countdown.finished) return;

 if (countdown.edited) {

   const parts = countInput.read();

   $('countError').hidden = !!parts;

   if (!parts) return;

   countdown.initial = countdown.remaining = durationMs(parts);

   countdown.edited = false;

 }

 if (!countdown.remaining) return;

 clearCountAlert();

 getAudio();

 countdown.end = Date.now() + countdown.remaining;

 countdown.running = true;

 countdown.paused = false;

 render();

});

function finishCountdown() {

 const countdown = state.count;

 countdown.running = false;

 countdown.remaining = 0;

 countdown.finished = true;

 countdown.lastAlarm = null;

 if (!$('nedtelling').hidden) countBox.classList.add('count-flash');

}

function pauseCountdown(countdown) {

 countdown.remaining = remaining();

 if (!countdown.remaining) finishCountdown();

 else {

   countdown.running = false;

   countdown.paused = true;

 }

 render();

}

$('countReset').addEventListener('click', () => {

 clearCountAlert();

 Object.assign(state.count, {running:false, remaining:0, initial:0, edited:false, paused:false});

 $('countError').hidden = true;

 render();

});

// Total observasjonstid og uavhengige intervaller (slutt/oppstart registreres separat).
const eventState={start:null,events:[]};
function eventTimestamp(ms){return new Date(ms).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});}
function formatEventDuration(ms){
 const s=Math.max(0,Math.floor(ms/1000));
 if(s>=3600)return `${Math.floor(s/3600)}t ${Math.floor(s/60)%60}m ${s%60}s`;
 return s>=60?`${Math.floor(s/60)}m ${s%60}s`:`${s}s`;
}
function drawEvents(){
 const body=$('eventRows');body.replaceChildren();
 const events=eventState.events.map(e=>({...e}));
 if(eventState.start!==null)events.push({from:eventState.start,to:null});
 if(!events.length){const td=body.insertRow().insertCell();td.colSpan=5;td.textContent='Ingen intervaller registrert';}
 for(let i=events.length-1;i>=0;i--){
  const e=events[i],tr=body.insertRow();
  if(e.to===null)tr.classList.add('event-active');
  const gap=i===0?'–':formatEventDuration(Math.max(0,e.from-events[i-1].to));
  const vals=[String(i+1),formatEventDuration((e.to??Date.now())-e.from),gap,eventTimestamp(e.from),e.to===null?'Pågår':eventTimestamp(e.to)];
  vals.forEach((v,n)=>{const cell=tr.insertCell();cell.textContent=v;if(n>0)cell.classList.add('numeric');});
 }
 $('eventStatus').textContent=eventState.start!==null?'Intervall pågår':'Ingen intervall pågår';
 $('stopStart').textContent=eventState.start!==null?'Stopp intervall':'Start intervall';
}
$('stopStart').addEventListener('click',()=>{
 const now=Date.now();
 if(!state.stop.running){state.stop.running=true;state.stop.start=now;}
 if(eventState.start===null)eventState.start=now;
 else {eventState.events.push({from:eventState.start,to:now});eventState.start=null;}
 drawEvents();render();saveSession(true);
});
$('stopReset').addEventListener('click',()=>{
 Object.assign(state.stop,{running:false,elapsed:0,start:0});
 eventState.start=null;eventState.events=[];
 drawEvents();render();saveSession(true);
});
drawEvents();

$('breathTap').addEventListener('click',()=>{state.breaths.push(Date.now());const btn=$('breathTap');btn.classList.remove('breath-flash');void btn.offsetWidth;btn.classList.add('breath-flash');render();saveSession(true)});$('breathUndo').addEventListener('click',()=>{state.breaths.pop();render()});$('breathReset').addEventListener('click',()=>{state.breaths=[];render()});

const pauseFields = [['Matpause', timeParts('mealTime')], ['Skjermpause', timeParts('screenTime')]];
// Oppslag etter den innsendte pauseoversikten. Begge feltene kan overstyres manuelt.
const pauseLookup={
 '10:00':'11:35',
 '10:30':'13:30',
 '11:00':'13:10',
 '11:30':'09:55',
 '12:00':'08:55',
 '12:30':'09:35',
 '10:15':'12:15',
 '10:45':'12:35',
 '11:15':'09:15',
 '11:45':'10:15',
 '12:15':'10:35',
 '12:45':'08:35',
 '13:00':'10:55',
 '13:30':'12:15',
 '15:00':'11:55',
 '15:30':'14:00',
 '16:00':'14:45',
 '16:30':'18:50',
 '17:00':'20:10',
 '17:30':'20:30',
 '18:00':'15:30',
 '18:30':'15:50',
 '19:00':'16:10',
 '19:30':'17:30',
 '16:45':'20:40',
 '17:15':'19:30',
 '17:45':'19:50',
 '18:15':'16:50',
 '18:45':'17:10',
 '19:15':'17:20',
 '19:45':'16:30',
 '01:00':'03:30',
 '01:30':'04:10',
 '02:00':'05:10',
 '02:30':'05:30',
 '03:00':'01:00',
 '03:30':'01:20',
 '01:15':'04:30',
 '01:45':'03:50',
 '02:15':'04:50',
 '02:45':'05:50',
 '03:15':'00:40',
 '00:30':'02:00',
 '00:15':'02:20'
};
const mealField=pauseFields[0][1],screenField=pauseFields[1][1];
function suggestScreenPause(){
 const p=mealField.read({silent:true});
 if(!p || [...mealField.group.querySelectorAll('input')].some(input=>!input.value))return;
 const value=p.map(fmt2).join(':');
 const proposal=pauseLookup[value];
 if(proposal){screenField.write(proposal);$('pauseLookupMessage').textContent='Skjermpause foreslått fra pauseplanen. Begge tider kan endres.';}
 else if(mealField.group.querySelectorAll('input')[0].value&&mealField.group.querySelectorAll('input')[1].value){
  $('pauseLookupMessage').textContent='Ingen tilsvarende skjermpause i pauseplanen. Angi den manuelt.';
 }
 renderPauseSaveStatus();
}
mealField.group.addEventListener('change',suggestScreenPause);
mealField.group.addEventListener('focusout',e=>{if(e.relatedTarget && mealField.group.contains(e.relatedTarget))return;suggestScreenPause();});


const pendingPauseAlarms = new Set();
let pauseSnoozeUntil=0;
let pauseSnoozePending=false;
$('pauseAcknowledge').addEventListener('click',()=>{acknowledgePause();pauseSnoozePending=false;pauseSnoozeUntil=0;saveSession(true);});
$('pauseSnooze').addEventListener('click',()=>{$('pauseSnoozeForm').hidden=false;});
$('pauseSnoozeCancel').addEventListener('click',()=>{$('pauseSnoozeForm').hidden=true;});
$('pauseSnoozeConfirm').addEventListener('click',()=>{
 const minutes=Number($('pauseSnoozeMinutes').value);
 if(!Number.isInteger(minutes)||minutes<1||minutes>180){$('pauseError').textContent='Velg 1–180 minutter.';$('pauseError').hidden=false;return;}
 pauseSnoozeUntil=Date.now()+minutes*60000;pauseSnoozePending=true;
 pauseAlarmStarted=null;pauseSoundSlot=-1;stopTones(pauseTones);
 $('pauseSnoozeForm').hidden=true;saveSession(true);render();
});


const pauseSignalLimit = 3;

let pauseAlarmStarted = null;

let pauseSoundSlot = -1;

async function unlockPauseAudio() {

 const context = getAudio(false);

 try {

   if (context && context.state !== 'running') await context.resume();

 } catch {}

 $('pauseSoundError').hidden = context?.state === 'running';

}

function savePause(type, field, parts, now) {

 const [hours, minutes] = parts;

 const date = new Date(now);

 date.setHours(hours, minutes, 0, 0);

 if (date.getTime() + 60000 <= now) date.setDate(date.getDate() + 1);

 const time = date.getTime();

 const previous = state.pauses.find(pause => pause.field === field);

 if (previous?.time === time) return;

 const label = fmt2(hours) + ':' + fmt2(minutes);

 state.pauses = state.pauses.filter(pause => pause.field !== field);

 state.pauses.push({type, field, time, label, triggered:false});

}

// Pauser aktiveres bare ved eksplisitt lagring. Statusen følger av hva som

// er skrevet i feltene sammenlignet med aktive varsler i minnet.

function renderPauseSaveStatus(due = pendingPauseAlarms.size > 0) {

 const unsaved = pauseFields.some(([, field]) => {

   const value = field.value() === ':' ? '' : field.value();

   const saved = state.pauses.find(pause => pause.field === field)?.label ?? '';

   return value !== saved;

 });

 const status = $('pauseSaveStatus');

 let kind = 'empty';

 let message = 'Ingen pauser lagret';

 if (unsaved) {

   kind = 'pending';

   message = state.pauses.length

     ? 'Endringer ikke lagret – tidligere varsler gjelder.'

     : 'Ikke lagret – trykk «Lagre pauser».';

 } else if (state.pauses.length) {

   kind = 'saved';

   message = '✓ Lagret: ' + pauseFields

     .map(([type, field]) => {

       const pause = state.pauses.find(entry => entry.field === field);

       return pause ? `${type === 'Matpause' ? 'Mat' : 'Skjerm'} ${pause.label}` : null;

     }).filter(Boolean).join(' · ');

 }

 if (status.dataset.state !== kind) status.dataset.state = kind;

 if (status.textContent !== message) status.textContent = message;

 const badge = $('pauseBadge');

 const nextPause = state.pauses.filter(pause => !pause.triggered && pause.time > Date.now()).sort((a,b)=>a.time-b.time)[0];
 const badgeText = due ? 'NÅ' : (nextPause?.label || '');

 if (badge.textContent !== badgeText) badge.textContent = badgeText;

 badge.hidden = !badgeText;

}

for (const [, field] of pauseFields) {

 field.group.addEventListener('input', () => {

   $('pauseError').hidden = true;

   renderPauseSaveStatus();

 });

}

$('pauseSave').addEventListener('click', () => {

 const now = Date.now();

 const entries = [];

 for (const [type, field] of pauseFields) {

   const parts = field.value() === ':' ? [] : field.read();

   if (!parts) {

     $('pauseError').textContent = 'Skriv gyldig klokkeslett mellom 00:00 og 23:59.';

     $('pauseError').hidden = false;

     renderPauseSaveStatus();

     return;

   }

   entries.push([type, field, parts]);

 }

 if (!entries.some(([, , parts]) => parts.length)) {

   $('pauseError').textContent = 'Skriv inn minst ett klokkeslett før du lagrer.';

   $('pauseError').hidden = false;

   renderPauseSaveStatus();

   return;

 }

 for (const [type, field, parts] of entries) {

   if (parts.length) {

     field.write(parts.map(fmt2).join(':'));

     savePause(type, field, parts, now);

   } else {

     state.pauses = state.pauses.filter(pause => pause.field !== field);

   }

 }

 // Tidligere aktive alarmer som ble erstattet, skal ikke fortsette å varsle.

 for (const pause of pendingPauseAlarms) {

   if (!state.pauses.includes(pause)) pendingPauseAlarms.delete(pause);

 }

 if (!pendingPauseAlarms.size) {

   pauseAlarmStarted = null;

   pauseSoundSlot = -1;

   stopTones(pauseTones);

 }

 $('pauseError').hidden = true;

 unlockPauseAudio();

 render();

});

function acknowledgePause() {

 pendingPauseAlarms.clear();
 pauseSnoozePending=false;pauseSnoozeUntil=0;
 $('pauseSnoozeForm').hidden=true;

 pauseAlarmStarted = null;

 pauseSoundSlot = -1;

 stopTones(pauseTones);

 render();

}

$('pauseReset').addEventListener('click', () => {

 $('pauseError').hidden = true;

 $('pauseSoundError').hidden = true;

 state.pauses = [];

 for (const [, field] of pauseFields) field.write('');

 acknowledgePause();

});

function renderPauses(now){
 for(const pause of state.pauses){
  if(pause.triggered||now<pause.time)continue;
  pause.triggered=true;pendingPauseAlarms.add(pause);
  if(pauseAlarmStarted===null){pauseAlarmStarted=now;pauseSoundSlot=-1;}
 }
 if(pendingPauseAlarms.size && pauseAlarmStarted===null && !pauseSnoozePending){pauseAlarmStarted=now;pauseSoundSlot=-1;}
 if(pauseSnoozePending && now>=pauseSnoozeUntil){
  pauseSnoozePending=false;pauseSnoozeUntil=0;pauseAlarmStarted=now;pauseSoundSlot=-1;
 }
 if(pauseAlarmStarted!==null && !pauseSnoozePending){
  const slot=Math.floor((now-pauseAlarmStarted)/alertRepeat);
  if(slot>=pauseSignalLimit){pauseAlarmStarted=null;stopTones(pauseTones);}
  else if(slot>pauseSoundSlot&&playSignal(pauseSignal,pauseTones))pauseSoundSlot=slot;
 }
 const due=pendingPauseAlarms.size>0;
 $('pauseAlarmActions').hidden=!due;
 $('pauseBox').classList.toggle('pause-due',due);
 tool.querySelector('[data-tab="pause"]').classList.toggle('pause-due',due);
 renderPauseSaveStatus(due);
 $('pauseState').textContent=due?(pauseSnoozePending?'Utsatt til '+eventTimestamp(pauseSnoozeUntil).slice(0,5):'Pausevarsel – kvitter eller utsett'):'';
}

const defaultLandingDuration=0;
const defaultLandingWarning=90000;
// ETA er klokkeslettet for forventet landing, ETE er tiden som gjenstår.
// Ved ETA brukes lokal Oslo-tid, og et passert klokkeslett tolkes som neste dag.
const osloClockParts=new Intl.DateTimeFormat('en-GB',{
 timeZone:'Europe/Oslo',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
function osloSecondsNow(){
 const data=Object.fromEntries(osloClockParts.formatToParts(new Date()).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
 return data.hour*3600+data.minute*60+data.second;
}
function etaDuration(parts){
 const target=parts[0]*3600+parts[1]*60+parts[2];
 const now=osloSecondsNow();
 let diff=(target-now+86400)%86400;
 // Like klokkeslett nå betyr landing nå, ikke automatisk om 24 timer.
 if(diff===0)diff=0;
 return diff*1000;
}
function etaFromRemaining(ms){
 const target=(osloSecondsNow()+Math.ceil(ms/1000))%86400;
 return [Math.floor(target/3600),Math.floor(target/60)%60,target%60].map(fmt2).join(':');
}
function timeModeValue(inst,parts){return durationMs(parts);}
function formatOsloETA(timestamp){return osloClockParts.format(new Date(timestamp)).replace(/\./g,':');}
function editEtaFromEte(inst){
 if(inst.model.start!==null)return;
 const parts=inst.duration.read({silent:true});if(!parts)return;
 if(inst.eta.group.contains(document.activeElement))return;
 inst.eta.write(durationMs(parts)===0?'00:00:00':formatOsloETA(Date.now()+durationMs(parts)));
}
function setHeliMode(inst){inst.mode='ETE';}
// To-trinns bekreftelse direkte i vinduet – browser confirm() fungerer ikke pålitelig i PiP.
const resetConfirmations=new WeakMap();
function confirmedReset(button,needsConfirm,doReset){
 const old=resetConfirmations.get(button);
 const now=Date.now();
 if(!needsConfirm || (old && old.until>now)){
  resetConfirmations.delete(button);
  button.textContent='↻ Nullstill';
  button.classList.remove('reset-confirm');
  doReset();
  return;
 }
 const token={until:now+6500};
 resetConfirmations.set(button,token);
 button.textContent='Bekreft nullstilling';
 button.classList.add('reset-confirm');
 button.setAttribute('title','Trykk én gang til innen 6 sekunder for å nullstille');
 setTimeout(()=>{
  if(resetConfirmations.get(button)!==token)return;
  resetConfirmations.delete(button);
  button.textContent='↻ Nullstill';
  button.classList.remove('reset-confirm');
  button.removeAttribute('title');
 },6500);
}
const extraHelis=[];
const heliInstances=[];
for(let number=1;number<=HELI_LIMIT;number++){
 const suffix=number===1?'':String(number);
 const model=number===1?state.heli:{start:null,lastAlarm:null,acknowledged:false};
 const instance={number,suffix,model,mode:'ETE',tones:new Set(),playback:null,
  duration:timeParts(`heliDuration${suffix}`),warning:timeParts(`heliWarning${suffix}`),eta:timeParts(`heliETAEdit${suffix}`),warningOpen:false,durationDirty:false,
  tab:tool.querySelector(`[data-tab="${number===1?'helikopter':`helikopter${number}`}"]`)};
 if(number>1)extraHelis.push({number,get start(){return model.start;},model});
 heliInstances.push(instance);
}
function stopHeliSound(inst){inst.playback=null;stopTones(inst.tones);}
async function playHeliSound(inst){
 const context=getAudio();if(!context)return;
 const token={};inst.playback=token;
 if(context.state==='suspended'){try{await context.resume();}catch{return;}}
 if(inst.playback!==token||context.state!=='running')return;
 stopTones(inst.tones);
 for(const offset of [0,1.9]){
  const start=context.currentTime+offset+.02;
  for(const [delay,frequency,duration,volume] of [[0,880,.9,.27],[0,1320,.7,.10],[.55,659.25,1.3,.30],[.55,987.77,1,.09]])
   trackTone(inst.tones,tone(start+delay,frequency,duration,volume));
 }
}
function heliError(inst,message){
 const error=$(`heliError${inst.suffix}`);error.textContent=message;error.hidden=!message;
}
for(const inst of heliInstances){
 const {suffix,model,duration,warning,eta}=inst;
 const toggle=$(`heliWarningToggle${suffix}`);
 const area=$(`heliWarningArea${suffix}`);
 function updateWarning(open,persist=true){
   inst.warningOpen=open;area.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
   toggle.textContent=(open?'▾ ':'▸ ')+'Varslingsmargin – '+(open?'FØR LANDING':'ved landing');
   // Aktivt alarmtidspunkt følger visningen – varsle straks hvis tidspunktet er passert.
   if(model.start!==null){model.lastAlarm=null;model.acknowledged=false;}
   if(persist)saveSession(true);
 }
 toggle.addEventListener('click',()=>updateWarning(!inst.warningOpen));
 inst.setWarningOpen=updateWarning;
 eta.group.addEventListener('change',()=>{
  if(model.start!==null)return;
  const p=eta.read();if(!p)return;
  duration.write(formatCountdown(etaDuration(p)));heliError(inst,'');render();saveSession(true);
 });
 eta.group.addEventListener('focusout',e=>{
  if(e.relatedTarget && eta.group.contains(e.relatedTarget))return;
  if(model.start===null){const p=eta.read({silent:true});if(p){duration.write(formatCountdown(etaDuration(p)));render();saveSession(true);}}
 });
 for(const field of [duration,warning])field.group.addEventListener('input',()=>{
  heliError(inst,'');
  if(field===duration)editEtaFromEte(inst);
  render();saveSession(true);
 });
 // Samme startkode brukes ved manuell Start og ved ETE-feltets focusout.
 function startHeliClock(){
  if(model.start!==null)return;
  const parts=duration.read({requireAll:true}),warn=warning.read({requireAll:true,silent:true});
  if(!parts||!warn){heliError(inst,'Kontroller timer, minutter og sekunder.');return;}
  const total=durationMs(parts),margin=durationMs(warn);
  if(total<=0){heliError(inst,'Angi ETE før start.');return;}
  getAudio();heliError(inst,'');
  Object.assign(model,{start:performance.now(),landAt:Date.now()+total,duration:total,warning:margin,acknowledged:false,lastAlarm:null});
  inst.durationDirty=false;
  saveSession(true);render();
 }
 function resetHeliClock(){
  stopHeliSound(inst);
  Object.assign(model,{start:null,landAt:null,lastAlarm:null,acknowledged:false,duration:0,warning:defaultLandingWarning});
  const name=$(`heliCustomName${suffix}`).value;
  const isRygge=/(?:rygge|\b330\b)/i.test(name);
  duration.write(isRygge?'00:03:00':'00:00:00');
  warning.write('00:01:30');eta.write('00:00:00');
  if(isRygge)editEtaFromEte(inst);
  inst.durationDirty=false;
  heliError(inst,'');saveSession(true);render();
 }
 duration.group.addEventListener('input',()=>{if(model.start===null)inst.durationDirty=true;});
 duration.group.addEventListener('focusout',event=>{
  // Ikke start ved tabbing fra timer til minutter eller videre til sekunder.
  if(event.relatedTarget && duration.group.contains(event.relatedTarget))return;
  if(model.start!==null||!inst.durationDirty)return;
  inst.durationDirty=false;
  const parts=duration.read({requireAll:true,silent:true});
  if(parts&&durationMs(parts)>0){
   // Hvis brukeren forlater ETE ved å klikke Start, skal samme klikk ikke nullstille den nettopp startede klokken.
   inst.suppressNextStartClick=(event.relatedTarget===$(`heliStart${suffix}`));
   startHeliClock();
  }
 });
 $(`heliStart${suffix}`).addEventListener('click',()=>{
   // Klikk på Start ved focusout skal ikke starte og umiddelbart nullstille.
   if(inst.suppressNextStartClick){inst.suppressNextStartClick=false;return;}
   if(model.start!==null) resetHeliClock();
   else startHeliClock();
 });
 editEtaFromEte(inst);
 $(`heliAck${suffix}`).addEventListener('click',()=>{model.acknowledged=true;stopHeliSound(inst);saveSession(true);render();});
}
function renderHeliDigits(el,text){
 if(el.dataset.timeValue===text)return;
 el.dataset.timeValue=text;
 const sign=text.startsWith('−')?'−':'';
 const parts=(sign?text.slice(1):text).split(':');
 const doc=el.ownerDocument;
 const make=(cls,value)=>{const span=doc.createElement('span');span.className=cls;span.textContent=value;return span;};
 el.replaceChildren(make('heli-digit-sign',sign),make('heli-digit',parts[0]),make('heli-digit-colon',':'),make('heli-digit',parts[1]),make('heli-digit-colon',':'),make('heli-digit',parts[2]));
 el.setAttribute('aria-label',text);
}
function renderHeliInstance(inst){
 const {model,suffix,duration,warning,eta,tab}=inst;
 const active=model.start!==null;
 const ms=active?model.duration-(performance.now()-model.start):durationMs(duration.read({silent:true})||[0,0,0]);
 const margin=inst.warningOpen?model.warning??durationMs(warning.read({silent:true})||[0,1,30]):0;
 const alert=active&&ms<=margin&&!model.acknowledged;
 if(alert&&(model.lastAlarm===null||performance.now()-model.lastAlarm>=alertRepeat)){
  model.lastAlarm=performance.now();playHeliSound(inst);
 }
 const text=ms<0?'−'+formatCountdown(-ms):formatCountdown(ms);
 renderHeliDigits($(`heliTime${suffix}`),text);
 $(`heliTime${suffix}`).hidden=!active;duration.group.hidden=active;
 $(`heliETAValue${suffix}`).hidden=!active;eta.group.hidden=active;
 if(active)renderHeliDigits($(`heliETAValue${suffix}`),formatOsloETA(model.landAt||Date.now()+ms));
 warning.readOnly(active);
 // Kun knappen i topprekken markeres rødt ved helikopteralarm.
 $(`heliBox${suffix}`).classList.remove('heli-alert');
 $(`heliAlarm${suffix}`).hidden=$(`heliAck${suffix}`).hidden=!alert;
 const main=$(`heliStart${suffix}`);main.textContent=active?'Tilbakestill':'Start';
 main.classList.toggle('danger',active);main.classList.toggle('primary',!active);
 tab.classList.toggle('heli-alert',alert);
 const badge=$(`heliBadge${suffix}`);badge.hidden=!active;badge.textContent=active?'ETE '+text:'';
 return active?text:'';
}
function renderLanding(){
 let first='';
 for(const inst of heliInstances){
  const time=renderHeliInstance(inst);
  if(time&&!first)first=time;
 }
 return first;
}
$('feedbackButton').addEventListener('click',()=>{window.open(CONFIG.feedbackUrl,'_blank','noopener')});

$('versionButton').addEventListener('click',()=>$('versionDialog').showModal());$('closeVersion').addEventListener('click',()=>$('versionDialog').close());

function confirmBeforeLeaving(event) {
 if(!hasLiveActivity()) return;
 saveSession();
 event.preventDefault();
 event.returnValue = '';
}
window.addEventListener('beforeunload',confirmBeforeLeaving);

function updateActiveClockIndicator(now) {

 const {metro, count, stop, heli, pauses} = state;

 const pausedCountdown = count.paused && count.remaining > 0;

 const hasPendingPause = pauses.some(pause => pause.time > now);

 const hasActiveClock = heliInstances.some(inst=>inst.model.start!==null) || metro.running || count.running ||

   pausedCountdown || count.finished || stop.running || stop.elapsed > 0 || hasPendingPause || pendingPauseAlarms.size > 0;

 document.documentElement.toggleAttribute('data-opsix-active-clock', hasActiveClock);

}

function updateClockButton(id, label) {

 const button = $(id);

 if (button.textContent !== label) button.textContent = label;

}

function render(){const now=Date.now(),m=state.metro,c=state.count,s=state.stop;

 if (c.running && remaining() <= 0) finishCountdown();

 const displayedTime = formatCountdown(remaining());

 if (!c.edited && countInput.value() !== displayedTime) countInput.write(displayedTime);

 countInput.readOnly(c.running || c.finished);

 if (c.finished && (c.lastAlarm === null || now - c.lastAlarm >= alertRepeat)) {

   if (playSignal(countdownSignal, countTones)) c.lastAlarm = now;

 }

 const countMessage = c.running ? 'Nedtelling pågår' : c.paused ? 'Pauset' : '';

 $('countState').textContent = countMessage;

 $('countState').hidden = !countMessage;

 const countAlert = c.finished;

 $('countBox').classList.toggle('finished', countAlert);

 countTab.classList.toggle('count-finished', countAlert);

 const elapsed=s.elapsed+(s.running?now-s.start:0);$('stopDisplay').textContent=fmtStop(elapsed);

 const showCountdown = c.running || c.paused || c.finished;

 $('countBadge').hidden = !showCountdown;

 $('countBadge').textContent = showCountdown ? displayedTime : '';

  const showStopwatch = s.running || elapsed > 0;
  if(eventState.start!==null) { const tr=$('eventRows').querySelector('.event-active'); if(tr)tr.cells[1].textContent=formatEventDuration(now-eventState.start); }
  applyVisibleTools();

 $('stopBadge').hidden = true;
 $('stopBadge').textContent = ''; // Totaltiden vises kun inne i stoppeklokkepanelet.

 $('breathUndo').disabled = !state.breaths.length;

 let b=state.breaths,age=b.length?now-b[0]:0;$('breathCount').textContent=b.length;$('breathTime').textContent=`Observasjon ${fmtCount(age)}`;

 // Et intervallbasert anslag, ikke antall pust x 60/sekunder siden første pust.

 const hasBreathEstimate = b.length >= 2 && age >= 10000 && b[b.length - 1] > b[0];

 const resultText = hasBreathEstimate

   ? `${Math.round(60000 * (b.length - 1) / (b[b.length - 1] - b[0]))} pust/min`

   : (b.length?'Beregner RF …':'–');

 const breathResult = $('breathResult');

 if (breathResult.textContent.trim() !== resultText) breathResult.textContent = resultText;

 $('breathBox').classList.remove('observed');

 renderPauses(now);

 updateActiveClockIndicator(now);

 updateClockButton('metroStart', m.running ? '■ Stopp' : '▶ Start');

 updateClockButton('countStart', c.running ? 'Ⅱ Pause' : c.paused ? '▶ Fortsett' : '▶ Start');

 // Tekst på intervalknappen oppdateres av drawEvents().

 $('countStart').disabled = c.finished;

 renderFloatingClock(now);

 const landingTime = renderLanding();

 const title = c.running ? formatCountdown(remaining()) + ' | Nedtelling'

   : c.finished ? 'Ferdig | Nedtelling'

   : landingTime ? landingTime + ' | Landingsvarsel RH' : baseTitle;

 if (document.title !== title) document.title = title;

}

function runClockUpdates(target) {

 if (clockInterval !== undefined) {
   try { clockWindow.clearInterval(clockInterval); } catch (error) { console.warn("OPSIX: clearInterval", error); }
 }

 if (clockFrame !== undefined) {
   try { clockWindow.cancelAnimationFrame(clockFrame); } catch (error) { console.warn("OPSIX: cancelAnimationFrame", error); }
 }

 clockWindow = target;

 clockInterval = target.setInterval(() => { scheduleMetro(); render(); }, 60);

 clockFrame = target.requestAnimationFrame(drawBeatCursor);

 render();

}


// OPSIX lokal sesjonslagring. Kun tidsstempler, verktøystatus og knappevalg.
// Ingen pasientidentifikatorer. Lagres per nettleserprofil/arbeidsstasjon.
const SESSION_KEY='opsix-operatortools-session-v122';
let restoredSession=false;
let lastSessionSave=0;
function hasLiveActivity(){
 return state.metro.running || state.count.running || state.count.paused || state.count.finished ||
  state.stop.running || state.stop.elapsed>0 || eventState.start!==null || eventState.events.length>0 ||
  state.breaths.length>0 || heliInstances.some(inst=>inst.model.start!==null) || state.pauses.some(p=>!p.triggered || p.time>Date.now()) || pendingPauseAlarms.size>0;
}
function saveSession(force=false){
 const now=Date.now();
 if(!force && now-lastSessionSave<2000) return;
 lastSessionSave=now;
 try {
  const c=state.count, s=state.stop, h=state.heli;
  const snapshot={version:2,savedAt:now,
   metro:{bpm:state.metro.bpm,wasRunning:state.metro.running},
   count:{running:c.running,paused:c.paused,finished:c.finished,edited:c.edited,initial:c.initial,remaining:remaining(),end:c.running?c.end:null},
   stop:{running:s.running,elapsed:s.elapsed+(s.running?now-s.start:0)},
   breaths:state.breaths.slice(-500),
   pauses:state.pauses.map(p=>({type:p.type,label:p.label,time:p.time,triggered:!!p.triggered})),
   heli:{active:h.start!==null, duration:h.duration,warning:h.warning, elapsed:h.start!==null?Math.max(0,performance.now()-h.start):0, acknowledged:h.acknowledged},
   helis:heliInstances.map(inst=>({number:inst.number,active:inst.model.start!==null,duration:inst.model.duration,warning:inst.model.warning,elapsed:inst.model.start!==null?Math.max(0,performance.now()-inst.model.start):0,acknowledged:!!inst.model.acknowledged,resource:$(`heliCustomName${inst.suffix}`).value,custom:$(`heliCustomName${inst.suffix}`).value,mode:inst.mode,entry:inst.duration.value(),warningEntry:inst.warning.value(),warningOpen:inst.warningOpen})),
   events:{start:eventState.start,items:eventState.events.slice(-250)},pauseSnooze:{until:pauseSnoozeUntil,pending:pauseSnoozePending,pendingTypes:[...pendingPauseAlarms].map(x=>x.type)}
  };
  localStorage.setItem(SESSION_KEY,JSON.stringify(snapshot));
 }catch{}
}
function restoreSession(){
 let data;
 try{data=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch{return;}
 if(!data || ![1,2].includes(data.version) || !Number.isFinite(data.savedAt))return;
 const now=Date.now();
 if(data.savedAt>now+60000 || now-data.savedAt>24*3600000)return;
 const delta=now-data.savedAt;
 let important=false;
 try {
  const m=data.metro||{};
  state.metro.bpm=110;
  // WebAudio kan ikke gjenopptas lydløst ved sidelasting.
  state.metro.running=false;
  if(m.wasRunning)important=true;
  const c=data.count||{};
  if(c.running && Number.isFinite(c.end)){
    const left=c.end-now;
    state.count.running=left>0;
    state.count.finished=left<=0;
    state.count.remaining=Math.max(0,left);
    state.count.end=c.end;
    state.count.initial=Number(c.initial)||0;
    state.count.edited=false;
    state.count.paused=false;
    important=true;
  }else{
    state.count.running=false;
    state.count.paused=!!c.paused;
    state.count.finished=!!c.finished;
    state.count.remaining=Math.max(0,Number(c.remaining)||0);
    state.count.initial=Math.max(0,Number(c.initial)||0);
    state.count.edited=false;
    if(c.paused||c.finished)important=true;
  }
  const s=data.stop||{};
  if(Number.isFinite(s.elapsed) && s.elapsed>=0){
    state.stop.running=!!s.running;
    state.stop.elapsed=s.elapsed;
    state.stop.start=state.stop.running?now:0;
    if(s.running)state.stop.elapsed+=delta;
    if(s.running || s.elapsed>0)important=true;
  }
  if(Array.isArray(data.breaths))state.breaths=data.breaths.filter(v=>Number.isFinite(v)&&v<=now).slice(-500);
  if(Array.isArray(data.pauses)){
    state.pauses=data.pauses.filter(p=>p&&['Matpause','Skjermpause'].includes(p.type)&&Number.isFinite(p.time)).map(p=>{
     const field=pauseFields.find(([type])=>type===p.type)?.[1];
     return {type:p.type,field,time:p.time,label:p.label,triggered:!!p.triggered};
    }).filter(p=>p.field);
    for(const p of state.pauses){p.field.write(p.label);if(!p.triggered)important=true;}
    const z=data.pauseSnooze;
    if(z?.pending && Number.isFinite(z.until) && z.until>0){
      pauseSnoozePending=true;pauseSnoozeUntil=z.until;
      for(const p of state.pauses){if(z.pendingTypes?.includes(p.type))pendingPauseAlarms.add(p);}
      important=true;
    }
  }
  const savedHelis=Array.isArray(data.helis)?data.helis:[{number:1,...(data.heli||{})}];
  for(const saved of savedHelis){
   const inst=heliInstances.find(x=>x.number===saved.number);
   if(!inst)continue;
   const custom=$(`heliCustomName${inst.suffix}`);
   const name= typeof saved.custom==='string' && saved.custom.trim()?saved.custom
    : (typeof saved.resource==='string' && saved.resource!=='__custom__'?saved.resource:'');
   custom.value=name.slice(0,24);
   setHeliMode(inst,'ETE',{convert:false});
   if(!saved.active && typeof saved.entry==='string' && /^\d{2}:\d{2}:\d{2}$/.test(saved.entry))inst.duration.write(saved.entry);
   if(!saved.active && typeof saved.warningEntry==='string' && /^\d{2}:\d{2}:\d{2}$/.test(saved.warningEntry))inst.warning.write(saved.warningEntry);
   editEtaFromEte(inst);
   if(typeof saved.warningOpen==='boolean')inst.setWarningOpen(saved.warningOpen,false);
   if(saved.active&&Number.isFinite(saved.duration)&&saved.duration>0&&Number.isFinite(saved.elapsed)){
    inst.model.start=performance.now()-saved.elapsed-delta;
    inst.model.duration=saved.duration;
    inst.model.landAt=Date.now()+saved.duration-saved.elapsed-delta;
    inst.model.warning=Math.max(0,Number(saved.warning)||0);
    inst.model.acknowledged=!!saved.acknowledged;
    inst.model.lastAlarm=null;
    inst.warning.write(formatCountdown(inst.model.warning));
    important=true;
   }
  }
  updateHeliNames();
  const e=data.events||{};
  if(Array.isArray(e.items))eventState.events=e.items.filter(x=>x&&Number.isFinite(x.from)&&Number.isFinite(x.to)&&x.to>=x.from&&x.to<=now).slice(-250);
  if(Number.isFinite(e.start)&&e.start>0&&e.start<=now){eventState.start=e.start;important=true;
    if(!state.stop.running){state.stop.running=true;state.stop.start=now;}
  }
  if(eventState.events.length)important=true;
  restoredSession=true;
  updateBpmView();drawEvents();
  const notice=document.getElementById('recoveryNotice');
  if(important){
   notice.hidden=false;
   document.getElementById('recoveryDetail').textContent='Tider og hendelser er hentet fra denne PC-en. Kontroller dem før videre bruk. Metronomlyd må startes på nytt; varsler som forfalt mens appen var lukket, kan ha vært uhørt.';
  }
 }catch(err){console.warn('Kunne ikke gjenopprette hele OPSIX-sesjonen',err);}
}
document.getElementById('recoveryDismiss').addEventListener('click',()=>{
 document.getElementById('recoveryNotice').hidden=true;
 getAudio();
});
window.addEventListener('pagehide',()=>saveSession(true));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveSession(true);});

document.addEventListener('visibilitychange', render);

window.addEventListener('focus', render);

window.OPSIXVeiviser?.mount($('veiviseren'),()=>{ if(activeTool==='veiviseren')resizeFloatingToContent(); });

restoreSession();
showHeliCountChooser();
updateHeliNames();
updateBpmView();
readSelectedTools();
runClockUpdates(window);
if(new URLSearchParams(window.location.search).get('veiviser')==='test'){
  document.body.classList.add('veiviser-fallback');
  selectedTools.add('veiviseren');applyVisibleTools();panes.hidden=false;tab('veiviseren');
}
window.setInterval(()=>saveSession(),2000);

})();