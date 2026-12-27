(() => {

'use strict';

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
  const stored = Number(localStorage.getItem('opsix-clock-width-v121'));
  if (Number.isFinite(stored) && stored >= 100) customClockWidth = stored;
} catch {}
function applyClockWidth() {
  if (!floatingWindow || !customClockWidth) return;
  const total = floatingTabs.clientWidth;
  if (!total) return;
  const upper = Math.max(100, Math.floor(total * .42));
  const width = Math.min(Math.max(100, customClockWidth), upper);
  floatingTabs.style.setProperty('--clock-track', `minmax(0,${width}px)`);
  fitFloatingClock();
}
function setClockWidth(value, persist=true) {
  customClockWidth = Math.max(100, Math.round(value));
  applyClockWidth();
  if (persist) try {localStorage.setItem('opsix-clock-width-v121', String(customClockWidth));} catch {}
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
  if(customClockWidth) try {localStorage.setItem('opsix-clock-width-v121',String(customClockWidth));} catch {}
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
  floatingTabs.style.removeProperty('--clock-track');
  try {localStorage.removeItem('opsix-clock-width-v121');}catch{}
  fitFloatingClock();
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

 const width = Math.max(0, clock.clientWidth - 15);

 const height = Math.max(0, clock.clientHeight - 8);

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

 const fontSize = Math.min(76, availableHeight, width / relativeWidth * .96);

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
 const next = Math.round(Math.min(maxStripHeight, Math.max(minStripHeight, height)));
 collapsedFloatingHeight = next;
 floatingTabs.style.setProperty('--opsix-strip-height', `${next}px`);
 clockFitKey = '';
 fitFloatingClock();
 if (save) {
   try {localStorage.setItem('opsix-strip-height-v124', String(next));} catch {}
 }
}
function onFloatingWindowResize() {
 if (!floatingWindow || floatingResizeGuard || Date.now() < programmaticResizeUntil) return;
 if (activeTool) {
   fitFloatingClock();
   return;
 }
 const observed = Math.round(floatingWindow.innerHeight);
 const bounded = Math.min(maxStripHeight, Math.max(minStripHeight, observed));
 setStripHeight(bounded, true);
 // Behold den faktiske stripen kompakt. Nettleseren kan begrense resizeTo.
 if (observed > maxStripHeight + 5 || observed < minStripHeight - 5) {
   try {
     floatingResizeGuard = true;
     programmaticResizeUntil = Date.now() + 450;
     floatingWindow.resizeBy(0, bounded - observed);
   } catch {}
   finally {floatingResizeGuard = false;}
 }
}

// Én panelhøyde i en åpen økt hindrer at vinduet hopper for hvert verktøy.
// Edge bestemmer endelig størrelse og plassering av Document Picture-in-Picture.
const fixedPanelHeight = 310;
function resizeFloatingToContent() {
 if (!floatingWindow) return;
 const maxUsableHeight = Math.max(collapsedFloatingHeight, (floatingWindow.screen.availHeight || 900) - 24);
 const desiredHeight = activeTool
   ? Math.min(maxUsableHeight, collapsedFloatingHeight + fixedPanelHeight)
   : collapsedFloatingHeight;
 const delta = Math.round(desiredHeight - floatingWindow.innerHeight);
 if (Math.abs(delta) < 4) return;
 try {
   programmaticResizeUntil = Date.now() + 600;
   floatingWindow.resizeBy(0, delta);
 } catch {
   // Nettleseren kan begrense resizing. Panelinnholdet blir da rullbart.
 }
}

function toggleTool(id) {
 const wasExpanded = !!activeTool;
 if (floatingWindow && !activeTool && id) {

   setStripHeight(collapsedFloatingHeight);

   tool.classList.toggle('floating-panel-above', panelOpensAbove(floatingWindow));

 }

 tab(id);
 // Kun endre ytre vindushøyde når vi går mellom lukket og åpent panel.
 // Bytte fra ett åpent verktøy til et annet skal ikke flytte vinduet.
 if (wasExpanded !== !!id) resizeFloatingToContent();

}

for (const button of tabs) {

 button.addEventListener('click', () => {

   const id = button.dataset.tab;

   if (id === 'pause' && pendingPauseAlarms.size > 0) {

     acknowledgePause();

     toggleTool(id);

     return;

   }

   if (floatingWindow && id==='metronom') {
    if (!state.metro.running) {
      if (getAudio()) { state.metro.running=true; restartMetroCycle(); toggleTool(id); }
      else { toggleTool(id); }
    } else if (activeTool===id) {
      state.metro.running=false; stopTones(metroTones); toggleTool(null);
    } else toggleTool(id);
    render();
    return;
  }
  toggleTool(floatingWindow && activeTool === id ? null : id);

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
// Operative ressursbetegnelser etter LA-oversikten som ble oppgitt for OPSIX.
// Brukeren må vedlikeholde listen ved eventuelle ressursendringer.
const HELI_RESOURCES=[
 {group:'LA Oslo',items:[
  ['LA 1-1','LA 1-1'],['LA 1-2','LA 1-2'],['LA 1-3','LA 1-3'],
  ['LA 1-4','LA 1-4'],['LA 1-5','LA 1-5'],['RH Rygge','RH Rygge'],
  ['HEP-01','HEP-01'],['HEP-02','HEP-02'],['HEP-03','HEP-03']
 ]},
 {group:'LA Vest',items:[
  ['LA 3-1','LA 3-1'],['LA 3-3','LA 3-3'],['LA 3-5','LA 3-5'],
  ['RH Florø','RH Florø'],['RH Sola','RH Sola']
 ]},
 {group:'LA Midt',items:[
  ['LA 4-1','LA 4-1'],['LA 4-2','LA 4-2'],['RH Ørland','RH Ørland']
 ]},
 {group:'LA Nord',items:[
  ['LA 5-1','LA 5-1'],['LA 5-2','LA 5-2'],['LA 5-3','LA 5-3'],['LA 5-4','LA 5-4'],
  ['RH Banak','RH Banak'],['RH Bodø','RH Bodø'],['RH Brønnøysund','RH Brønnøysund'],
  ['RH Svalbard','RH Svalbard'],['RH Tromsø','RH Tromsø']
 ]},
 {group:'Annet',items:[['__custom__','Skriv eget maskinnavn …']]}
];
function installHeliMachineSelect(number){
 const suffix=number===1?'':String(number);
 const select=$(`heliMachine${suffix}`),custom=$(`heliCustomName${suffix}`);
 const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Velg ressurs …';select.append(placeholder);
 for(const group of HELI_RESOURCES){
  const optgroup=document.createElement('optgroup');optgroup.label=group.group;
  for(const [value,label] of group.items){const option=document.createElement('option');option.value=value;option.textContent=label;optgroup.append(option);}
  select.append(optgroup);
 }
 select.value='';
 // Custom compact searchable menu; the native select remains the persistence source.
 const search=$(`heliMachineSearch${suffix}`), results=$(`heliPickerResults${suffix}`),toggle=$(`heliPickerToggle${suffix}`);
 const options=HELI_RESOURCES.flatMap(group=>group.items.map(([value,label])=>({value,label,group:group.group})));
 let open=false;
 function setOpen(value){open=!!value;results.hidden=!open;search.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-expanded',String(open));if(open)showChoices(search.value);}
 function showChoices(query=''){
   const needle=query.trim().toLocaleLowerCase('nb-NO');results.replaceChildren();
   const matches=options.filter(x=>x.value==='__custom__'||x.label.toLocaleLowerCase('nb-NO').includes(needle)||x.group.toLocaleLowerCase('nb-NO').includes(needle));
   if(!matches.length){const p=document.createElement('p');p.textContent='Ingen treff';p.className='heli-picker-empty';results.append(p);}
   let lastGroup='';
   for(const item of matches){
     if(item.group!==lastGroup){const heading=document.createElement('div');heading.className='heli-picker-heading';heading.textContent=item.group;results.append(heading);lastGroup=item.group;}
     const b=document.createElement('button');b.type='button';b.className='heli-picker-option';b.textContent=item.label;b.dataset.value=item.value;
     b.addEventListener('click',()=>{select.value=item.value;select.dispatchEvent(new Event('change',{bubbles:true}));setOpen(false);if(item.value==='__custom__')custom.focus();});results.append(b);
   }
 }
 function syncPicker(){search.value=select.value==='__custom__'?(custom.value||'Egendefinert'):select.value;}
 select.addEventListener('change',()=>{custom.hidden=select.value!=='__custom__';syncPicker();updateHeliNames();saveSession(true);});
 custom.addEventListener('input',()=>{if(select.value==='__custom__')syncPicker();updateHeliNames();saveSession(true);});
 search.addEventListener('focus',()=>{search.select();setOpen(true);});
 search.addEventListener('input',()=>setOpen(true));
 search.addEventListener('keydown',event=>{if(event.key==='Escape')setOpen(false);if(event.key==='Enter'&&open){event.preventDefault();results.querySelector('.heli-picker-option')?.click();}});
 toggle.addEventListener('click',()=>{setOpen(!open);if(open){search.value='';showChoices('');search.focus();}});
 // When focus moves outside the picker, close it; don't prevent pointer selection.
 const picker=search.closest('.heli-picker');
 picker.addEventListener('focusout',()=>{setTimeout(()=>{if(!picker.contains(picker.ownerDocument.activeElement))setOpen(false);},100);});
 select._syncPicker=syncPicker;
 syncPicker();
}
function heliName(number){
 const suffix=number===1?'':String(number);const selected=$(`heliMachine${suffix}`);
 const raw=selected.value==='__custom__'? $(`heliCustomName${suffix}`).value.trim():selected.value;
 return raw||`Heli ${number}`;
}
function updateHeliNames(){
 for(let number=1;number<=HELI_LIMIT;number++){
  const tab=tool.querySelector(`[data-tab="${number===1?'helikopter':`helikopter${number}`}"]`);
  const title=heliName(number);
  tab.querySelector('.tab-label').textContent=title;
  tab.title=`Helikoptervarsling: ${title}`;
  const icon=tab.querySelector('.heli-type-icon');
  if(icon){
   const name=title.trim().toUpperCase();
   const kind=/^LA(?:\s|\d|-)/.test(name)?'h145':/^RH(?:\s|-)/.test(name)?'aw101':/^HEP(?:\s|-|\d)/.test(name)?'aw169':'heli-neutral';
   const path=new URL(`heli-icons/${kind}.svg`, window.location.href).href;
   if(icon.getAttribute('src')!==path)icon.setAttribute('src',path);
  }
 }
}
for(let number=1;number<=HELI_LIMIT;number++)installHeliMachineSelect(number);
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
const toolNames = ['helikopter','metronom','pause','stoppeklokke','pusteteller','nedtelling'];
const defaults = {
  lak:['helikopter'],
  operator:['metronom','pause','stoppeklokke','pusteteller']
};
const toolChoices = [...document.querySelectorAll('[data-tool-choice]')];
const selectedRole = () => document.querySelector('input[name="opsixRole"]:checked')?.value || 'lak';
function readSelectedTools() {
  selectedTools.clear();
  toolChoices.forEach(input => { if(input.checked) selectedTools.add(input.dataset.toolChoice); });
  if (!selectedTools.size) { startupError.hidden=false; startupError.textContent='Velg minst ett verktøy.'; return false; }
  startupError.hidden=true;
  applyVisibleTools();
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
      || (isExtraHeli && extra?.start!==null)
      || (id==='metronom' && state.metro.running)
      || (id==='pause' && (pendingPauseAlarms.size>0 || state.pauses.some(p=>!p.triggered && p.time>Date.now())))
      || (id==='nedtelling' && (state.count.running || state.count.paused || state.count.finished))
      || (id==='stoppeklokke' && (state.stop.running || eventState.start!==null));
    const selected=id==='helikopter'?selectedTools.has(id) : isExtraHeli ? selectedTools.has('helikopter') && extraNumber<=heliCount : selectedTools.has(id);
    const nextHidden=String(!selected && !urgent);
    if(button.dataset.hiddenByRole!==nextHidden) { button.dataset.hiddenByRole=nextHidden; layoutChanged=true; }
  }
  const count = tabs.filter(b=>b.dataset.hiddenByRole!=='true').length;
  if(layoutChanged) [tool.querySelector('.tabs')].forEach(el=>el?.style.setProperty('--visible-tools',Math.max(1,count)));
  if (floatingWindow && activeTool && !selectedTools.has(activeTool)) {
    const tabButton=tabs.find(b=>b.dataset.tab===activeTool);
    if(tabButton?.dataset.hiddenByRole==='true') tab(null);
  }
  if(floatingWindow && layoutChanged) { fitFloatingClock(); }
}
function useRoleDefaults(role) {
  toolChoices.forEach(input=> {input.checked=defaults[role].includes(input.dataset.toolChoice);});
  readSelectedTools();
}
document.querySelectorAll('input[name="opsixRole"]').forEach(input=>input.addEventListener('change',()=>{
  if(input.checked) { useRoleDefaults(input.value); showHeliCountChooser(); saveStartupPreferences(); }
}));
toolChoices.forEach(input=>input.addEventListener('change',()=>{readSelectedTools();showHeliCountChooser();saveStartupPreferences();}));
function saveStartupPreferences(){
  try { localStorage.setItem('opsix-startup-v12',JSON.stringify({role:selectedRole(),tools:toolChoices.filter(x=>x.checked).map(x=>x.dataset.toolChoice),heliCount})); } catch { /* Valgene fungerer fremdeles i denne økten. */ }
}
try {
  const pref=JSON.parse(localStorage.getItem('opsix-startup-v12')||'null');
  if(pref && ['lak','operator'].includes(pref.role) && Array.isArray(pref.tools)) {
    document.querySelector(`input[name="opsixRole"][value="${pref.role}"]`).checked=true;
    toolChoices.forEach(input=>input.checked=pref.tools.includes(input.dataset.toolChoice));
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

   return;

 }

 if (floatingWindow) return;

 floatingLaunch.disabled = true;

 getAudio();

 try {

   const popup = await window.documentPictureInPicture.requestWindow({

     width: Math.min(840, Math.max(320, Math.round(window.screen.availWidth - 24))),

     height: defaultStripHeight

   });

   floatingWindow = popup;
   // Bruk sist valgte høyde når Edge støtter programmatisk endring.
   let savedStripHeight = defaultStripHeight;
   try { const saved = Number(localStorage.getItem('opsix-strip-height-v124'));
     if (Number.isFinite(saved) && saved >= minStripHeight && saved <= maxStripHeight) savedStripHeight = saved;
   } catch {}
   setStripHeight(savedStripHeight);
   if (savedStripHeight !== defaultStripHeight) {
     try {
       programmaticResizeUntil = Date.now() + 450;
       popup.resizeBy(0, savedStripHeight - popup.innerHeight);
     } catch {}
   }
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

     floatingLayoutObserver?.disconnect();

     floatingLayoutObserver = null;

     floatingWindow = null;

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

     runClockUpdates(window);

     floatingLaunch.focus();

   }, {once:true});

   popupDocument.head.append(stylesheet);

   if (!(await stylesheetReady) || popup.closed || floatingWindow !== popup) return;

   popupDocument.body.classList.add('floating-clocks');
   setStripHeight(collapsedFloatingHeight);

   syncFloatingAppearance();

   tab(null);

   $('floatingClock').hidden = false;

   popupDocument.body.append(tool);

   applyClockWidth();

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

 } catch {

   floatingWindow?.close();

   floatingError.textContent = 'Kunne ikke åpne flytende verktøy. Du kan fortsette å bruke denne fanen.';

   floatingError.hidden = false;
   startupError.textContent=floatingError.textContent; startupError.hidden=false;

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

applyTheme();

theme.addEventListener('change', applyTheme);

darkMode.addEventListener('change', applyTheme);

const textSize = $('textSize');

try {

 const preference = localStorage.getItem('opsix-clocks-text');

 if (['normal','large','extra'].includes(preference)) textSize.value = preference;

} catch {}

document.body.dataset.textSize = textSize.value;
startupTextSize.value=textSize.value;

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
  if(!button || !state.metro.running || !audio || audio.state!=='running') {
    lastPulseIndex=-1;
    $('beatDisplay').classList.remove('metro-pulse');
    button?.classList.toggle('metro-running',!!state.metro.running); return;
  }
  const step=Math.floor((audio.currentTime-state.metro.anchor)/metroInterval());
  if(step<0 || step===lastPulseIndex) return;
  lastPulseIndex=step;
  button.classList.add('metro-running');
  const panel=$('beatDisplay');
  panel.classList.remove('metro-pulse');
  void panel.offsetWidth;
  panel.classList.add('metro-pulse');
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

   input.addEventListener('focus', () => input.select());

   input.addEventListener('click', () => input.select());

   input.addEventListener('input', () => {

     input.value = input.value.replace(/\D/g, '').slice(0, 2);

     clearError();

     if (input.value.length === 2 && Number(input.value) <= Number(input.dataset.max)) {

       inputs[index + 1]?.focus();

     }

   });

   input.addEventListener('blur', () => {

     if (input.value) input.value = input.value.padStart(2, '0');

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

// Hendelser (rier/kramper) lagres lokalt og gjenopprettes ved neste oppstart.
const eventState={start:null,events:[]};
const eventToggle=$('eventToggle');
function eventTimestamp(ms){ return new Date(ms).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}); }
function formatEventDuration(ms){return fmtStop(ms);}
function drawEvents(){
  const rows=$('eventRows');
  rows.replaceChildren();
  const items=eventState.events;
  if(!items.length){const tr=rows.insertRow();const td=tr.insertCell();td.colSpan=5;td.textContent=eventState.start!==null?'En hendelse pågår':'Ingen registrerte hendelser';}
  items.forEach((e,i)=>{
    const tr=rows.insertRow();
    const gap=i===0?'–':formatEventDuration(Math.max(0,e.from-items[i-1].to));
    [String(i+1),eventTimestamp(e.from),eventTimestamp(e.to),formatEventDuration(e.to-e.from),gap].forEach(v=>{const td=tr.insertCell();td.textContent=v;});
  });
  eventToggle.textContent=eventState.start===null?'▶ Start hendelse':'■ Avslutt hendelse';
  $('eventStatus').textContent=eventState.start===null?`${items.length} fullførte hendelser`: `Hendelse pågår fra ${eventTimestamp(eventState.start)}`;
  $('eventClear').disabled=!items.length && eventState.start===null;
}
eventToggle.addEventListener('click',()=>{
  const now=Date.now();
  if(eventState.start===null){
    if(!state.stop.running){state.stop.start=now;state.stop.running=true;}
    eventState.start=now;
  }else{
    eventState.events.push({from:eventState.start,to:now});
    eventState.start=null;
  }
  drawEvents();render();saveSession();
});
$('eventClear').addEventListener('click',()=>{
  if(!confirm('Slette alle registrerte hendelser?'))return;
  eventState.start=null; eventState.events=[];drawEvents();saveSession();
});
drawEvents();

$('stopStart').addEventListener('click', () => {

 const stopwatch = state.stop;

 const now = Date.now();

 if (stopwatch.running) {
   if(eventState.start !== null) {
     // Avslutt en pågående hendelse ved pause, slik at loggen samsvarer.
     eventState.events.push({from:eventState.start,to:now});
     eventState.start=null;
     drawEvents();
   }
   stopwatch.elapsed += now - stopwatch.start;
 } else {
   stopwatch.start = now;
 }
 stopwatch.running = !stopwatch.running;
 render();saveSession();

});

$('stopReset').addEventListener('click', () => {

 if(eventState.start!==null || eventState.events.length){
   if(!confirm('Nullstille stoppeklokken og slette tilhørende hendelser?')) return;
 }
 Object.assign(state.stop, {running:false, elapsed:0, start:0});
 eventState.start=null;eventState.events=[];drawEvents();
 render();saveSession();

});

$('breathTap').addEventListener('click',()=>{state.breaths.push(Date.now());render()});$('breathUndo').addEventListener('click',()=>{state.breaths.pop();render()});$('breathReset').addEventListener('click',()=>{state.breaths=[];render()});

const pauseFields = [['Matpause', timeParts('mealTime')], ['Skjermpause', timeParts('screenTime')]];

const pendingPauseAlarms = new Set();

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

function renderPauses(now) {

 for (const pause of state.pauses) {

   if (pause.triggered || now < pause.time) continue;

   pause.triggered = true;

   pendingPauseAlarms.add(pause);

   if (pauseAlarmStarted === null || now - pauseAlarmStarted >= alertRepeat * pauseSignalLimit) {

     pauseAlarmStarted = now;

     pauseSoundSlot = -1;

   }

 }

 if (pauseAlarmStarted !== null) {

   const slot = Math.floor((now - pauseAlarmStarted) / alertRepeat);

   if (slot >= pauseSignalLimit) {

     pendingPauseAlarms.clear();

     pauseAlarmStarted = null;

     stopTones(pauseTones);

   } else if (slot > pauseSoundSlot && playSignal(pauseSignal, pauseTones)) {

     pauseSoundSlot = slot;

   }

 }

 const due = pendingPauseAlarms.size > 0;

 $('pauseBox').classList.toggle('pause-due', due);

 tool.querySelector('[data-tab="pause"]').classList.toggle('pause-due', due);

 renderPauseSaveStatus(due);

 const message = due ? [...new Set([...pendingPauseAlarms].map(pause => pause.type))].join(' + ') + ' nå' : '';

 if ($('pauseState').textContent !== message) $('pauseState').textContent = message;

}

const defaultLandingDuration=180000;
const defaultLandingWarning=90000;
const extraHelis=[];
const heliInstances=[];
for(let number=1;number<=HELI_LIMIT;number++){
 const suffix=number===1?'':String(number);
 const model=number===1?state.heli:{start:null,lastAlarm:null,acknowledged:false};
 const instance={number,suffix,model,tones:new Set(),playback:null,
  mode:'ete', duration:timeParts(`heliDuration${suffix}`),warning:timeParts(`heliWarning${suffix}`),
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
// Hver instans har én tidsmodell. ETA er absolutt klokkeslett, ETE er tid igjen.
const heliClockTime = timestamp => {
 const d=new Date(timestamp);
 return `${fmt2(d.getHours())}:${fmt2(d.getMinutes())}:${fmt2(d.getSeconds())}`;
};
function heliEtaToDuration(value,now=Date.now()){
 const match=/^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value||'');
 if(!match)return null;
 const hours=Number(match[1]),minutes=Number(match[2]),seconds=Number(match[3]||0);
 if(hours>23||minutes>59||seconds>59)return null;
 const arrival=new Date(now);arrival.setHours(hours,minutes,seconds,0);
 if(arrival.getTime()<=now)arrival.setDate(arrival.getDate()+1);
 return arrival.getTime()-now;
}
function heliRemainingMs(inst){
 if(inst.model.start===null)return null;
 return inst.model.duration-(performance.now()-inst.model.start);
}
function setHeliMode(inst,mode,persist=true){
 const {suffix,model,duration}=inst;
 if(mode!=='ete'&&mode!=='eta')return;
 if(model.start===null){
  if(mode==='eta'&&inst.mode!=='eta'){
   const entered=duration.read({silent:true});
   if(entered){
    const arrival=Date.now()+durationMs(entered);
    $(`heliEtaInput${suffix}`).value=heliClockTime(arrival);
   }
  }else if(mode==='ete'&&inst.mode==='eta'){
   const remaining=heliEtaToDuration($(`heliEtaInput${suffix}`).value);
   if(remaining!==null)duration.write(formatCountdown(remaining));
  }
 }
 inst.mode=mode;
 $(`heliModeEte${suffix}`).classList.toggle('active',mode==='ete');
 $(`heliModeEta${suffix}`).classList.toggle('active',mode==='eta');
 $(`heliModeEte${suffix}`).setAttribute('aria-pressed',String(mode==='ete'));
 $(`heliModeEta${suffix}`).setAttribute('aria-pressed',String(mode==='eta'));
 $(`heliEteRow${suffix}`).hidden=mode!=='ete';
 $(`heliEtaRow${suffix}`).hidden=mode!=='eta';
 if(model.start!==null){
  $(`heliEtaInput${suffix}`).hidden=true;
  $(`heliEtaLive${suffix}`).hidden=false;
 }else{
  $(`heliEtaInput${suffix}`).hidden=false;
  $(`heliEtaLive${suffix}`).hidden=true;
 }
 if(persist && typeof saveSession==='function')saveSession(true);
}
for(const inst of heliInstances){
 const {suffix,model,duration,warning}=inst;
 const etaInput=$(`heliEtaInput${suffix}`);
 $(`heliModeEte${suffix}`).addEventListener('click',()=>{setHeliMode(inst,'ete');render();});
 $(`heliModeEta${suffix}`).addEventListener('click',()=>{setHeliMode(inst,'eta');render();});
 etaInput.addEventListener('change',()=>{
  if(model.start!==null)return;
  const remaining=heliEtaToDuration(etaInput.value);
  if(remaining===null){heliError(inst,'Velg et gyldig ETA-klokkeslett.');return;}
  duration.write(formatCountdown(remaining));
  heliError(inst,'');saveSession(true);render();
 });
 for(const field of [duration,warning]){
  field.group.addEventListener('input',()=>{heliError(inst,'');render();});
  field.group.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input'))$(`heliStart${suffix}`).click();});
 }
 $(`heliStart${suffix}`).addEventListener('click',()=>{
  if(model.start!==null)return;
  const parts=duration.read(),warn=warning.read();
  if(!parts||!warn){heliError(inst,'Kontroller timer, minutter og sekunder.');return;}
  const total=inst.mode==='eta'?heliEtaToDuration(etaInput.value):durationMs(parts);
  const margin=durationMs(warn);
  if(total===null){heliError(inst,'Angi et gyldig ETA-klokkeslett.');return;}
  if(total<=0){heliError(inst,'Angi tid igjen til landing.');return;}
  getAudio();heliError(inst,'');
  Object.assign(model,{start:performance.now(),duration:total,warning:margin,acknowledged:false,lastAlarm:null});
  warning.write(formatCountdown(margin));saveSession(true);render();
 });
 $(`heliReset${suffix}`).addEventListener('click',()=>{
  // Ikke bruk window.confirm fra hovedvinduet når panelet ligger i Document PiP.
  // Det kan blokkere/nullstille-trykket i enkelte Edge-oppsett.
  stopHeliSound(inst);
  Object.assign(model,{start:null,lastAlarm:null,acknowledged:false,duration:defaultLandingDuration,warning:defaultLandingWarning});
  duration.write(formatCountdown(defaultLandingDuration));
  warning.write(formatCountdown(defaultLandingWarning));
  etaInput.value=heliClockTime(Date.now()+defaultLandingDuration);
  heliError(inst,'');
  setHeliMode(inst,inst.mode);
  saveSession(true);render();
 });
 $(`heliAck${suffix}`).addEventListener('click',()=>{
  model.acknowledged=true;stopHeliSound(inst);saveSession(true);render();
 });
}
function renderHeliInstance(inst){
 const {model,number,suffix,duration,warning,tab}=inst;
 const active=model.start!==null;
 const now=performance.now(),elapsed=active?now-model.start:0;
 const ms=(active?model.duration:defaultLandingDuration)-elapsed;
 const alert=active&&ms<=model.warning&&!model.acknowledged;
 if(alert&&(model.lastAlarm===null||now-model.lastAlarm>=alertRepeat)){
  model.lastAlarm=now;playHeliSound(inst);
 }
 const time=ms<=-1000?'−'+formatCountdown(Math.floor(-ms/1000)*1000):formatCountdown(Math.max(0,ms));
 $(`heliTime${suffix}`).textContent=time;
 $(`heliTime${suffix}`).hidden=!active || inst.mode!=='ete';
 duration.group.hidden=active;
 const expectedArrival=Date.now()+ms;
 const etaLive=$(`heliEtaLive${suffix}`);
 etaLive.textContent=heliClockTime(expectedArrival);
 etaLive.hidden=!active || inst.mode!=='eta';
 $(`heliEtaInput${suffix}`).hidden=active;
 warning.readOnly(active);
 const durationParts=duration.read({silent:true}), warningParts=warning.read({silent:true});
 const timelineDuration=active?model.duration:durationParts?durationMs(durationParts):defaultLandingDuration;
 const warningLead=active?model.warning:warningParts?durationMs(warningParts):defaultLandingWarning;
 const marker=(timelineDuration>0?100*Math.max(0,timelineDuration-warningLead)/timelineDuration:0)+'%';
 const timeline=$(`heliTimeline${suffix}`);
 if(timeline.style.getPropertyValue('--warning-position')!==marker)timeline.style.setProperty('--warning-position',marker);
 const progress=$(`heliProgress${suffix}`);progress.max=Math.max(1,timelineDuration/1000);progress.value=Math.min(progress.max,elapsed/1000);
 $(`heliBox${suffix}`).classList.toggle('heli-alert',alert);
 $(`heliBox${suffix}`).classList.toggle('heli-overtime',ms<=-1000&&!alert);
 $(`heliAlarm${suffix}`).hidden=$(`heliAck${suffix}`).hidden=!alert;
 $(`heliStart${suffix}`).disabled=active;
 $(`heliStart${suffix}`).hidden=alert;
 tab.classList.toggle('heli-alert',alert);
 const badge=$(`heliBadge${suffix}`);badge.hidden=!active;badge.textContent=active?time:'';
 tab.classList.toggle('heli-acknowledged',active&&model.acknowledged);
 $(`heliAck${suffix}`).setAttribute('aria-label',model.acknowledged?'Landingsvarsel kvittert':'Kvitter landingsvarsel');
 return active?time:'';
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
  if(eventState.start!==null) $('eventStatus').textContent = 'Hendelse pågår – '+fmtStop(now-eventState.start);
  applyVisibleTools();

 $('stopBadge').hidden = !showStopwatch;

 $('stopBadge').textContent = showStopwatch ? fmtStop(elapsed) : '';

 $('breathUndo').disabled = !state.breaths.length;

 let b=state.breaths,age=b.length?now-b[0]:0;$('breathCount').textContent=b.length;$('breathTime').textContent=`Observasjon ${fmtCount(age)} / 01:00`;

 // Et intervallbasert anslag, ikke antall pust x 60/sekunder siden første pust.

 const hasBreathEstimate = b.length >= 2 && age >= 10000 && b[b.length - 1] > b[0];

 const resultText = hasBreathEstimate

   ? `Anslått RF ${Math.round(60000 * (b.length - 1) / (b[b.length - 1] - b[0]))}/min`

   : 'Registrer minst 2 pust og 10 sekunder for beregning';

 const breathResult = $('breathResult');

 if (breathResult.textContent.trim() !== resultText) breathResult.textContent = resultText;

 $('breathBox').classList.toggle('observed', age >= 60000);

 renderPauses(now);

 updateActiveClockIndicator(now);

 updateClockButton('metroStart', m.running ? '■ Stopp' : '▶ Start');

 updateClockButton('countStart', c.running ? 'Ⅱ Pause' : c.paused ? '▶ Fortsett' : '▶ Start');

 updateClockButton('stopStart', s.running ? 'Ⅱ Pause' : s.elapsed > 0 ? '▶ Fortsett' : '▶ Start');

 $('countStart').disabled = c.finished;

 renderFloatingClock(now);

 const landingTime = renderLanding();

 const title = c.running ? formatCountdown(remaining()) + ' | Nedtelling'

   : c.finished ? 'Ferdig | Nedtelling'

   : landingTime ? landingTime + ' | Landingsvarsel RH' : baseTitle;

 if (document.title !== title) document.title = title;

}

let clockWindow = window;

let clockInterval;

let clockFrame;

function runClockUpdates(target) {

 clockWindow.clearInterval(clockInterval);

 if (clockFrame !== undefined) clockWindow.cancelAnimationFrame(clockFrame);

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
   helis:heliInstances.map(inst=>({number:inst.number,active:inst.model.start!==null,duration:inst.model.duration,warning:inst.model.warning,elapsed:inst.model.start!==null?Math.max(0,performance.now()-inst.model.start):0,acknowledged:!!inst.model.acknowledged,mode:inst.mode,resource:$(`heliMachine${inst.suffix}`).value,custom:$(`heliCustomName${inst.suffix}`).value})),
   events:{start:eventState.start,items:eventState.events.slice(-250)}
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
  if(Number.isFinite(m.bpm) && m.bpm>0 && m.bpm<1000) state.metro.bpm=m.bpm;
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
  }
  const savedHelis=Array.isArray(data.helis)?data.helis:[{number:1,...(data.heli||{})}];
  for(const saved of savedHelis){
   const inst=heliInstances.find(x=>x.number===saved.number);
   if(!inst)continue;
   inst.mode=saved.mode==='eta'?'eta':'ete';
   const machine=$(`heliMachine${inst.suffix}`),custom=$(`heliCustomName${inst.suffix}`);
   if(saved.resource && Array.from(machine.options).some(x=>x.value===saved.resource))machine.value=saved.resource;
   if(typeof saved.custom==='string')custom.value=saved.custom.slice(0,36);
   custom.hidden=machine.value!=='__custom__';
   machine._syncPicker?.();
   if(saved.active&&Number.isFinite(saved.duration)&&saved.duration>0&&Number.isFinite(saved.elapsed)){
    inst.model.start=performance.now()-saved.elapsed-delta;
    inst.model.duration=saved.duration;
    inst.model.warning=Math.max(0,Number(saved.warning)||0);
    inst.model.acknowledged=!!saved.acknowledged;
    inst.model.lastAlarm=null;
    inst.warning.write(formatCountdown(inst.model.warning));
    important=true;
   }
  }
  for(const inst of heliInstances){
   if(inst.model.start===null){
    const raw=inst.duration.read({silent:true});
    $(`heliEtaInput${inst.suffix}`).value=heliClockTime(Date.now()+(raw?durationMs(raw):defaultLandingDuration));
   }
   setHeliMode(inst,inst.mode,false);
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

restoreSession();
for(const inst of heliInstances){
 if(!restoredSession)setHeliMode(inst,'ete',false);
 $(`heliEtaInput${inst.suffix}`).value ||= heliClockTime(Date.now()+defaultLandingDuration);
}
showHeliCountChooser();
updateHeliNames();
updateBpmView();
readSelectedTools();
runClockUpdates(window);
window.setInterval(()=>saveSession(),2000);

})();