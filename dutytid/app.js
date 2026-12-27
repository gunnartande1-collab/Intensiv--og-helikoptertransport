import {beregn,H} from "./regler.js";
import {buildHistory} from "./historikk.js";
import {VAKTTYPER,typeLabel,isVaktType,ruleSupported,shiftEnd,parts,parseParts,keepExact,formatHuman} from "./tid.js";
const KEY="opsix.dutytid.alpha.v1", VIEW="opsix.dutytid.view.v1";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2);
const format=(n,seconds=false)=>{n=Math.max(0,Math.floor(n/1000));return String(Math.floor(n/3600)).padStart(2,"0")+":"+String(Math.floor(n/60)%60).padStart(2,"0")+(seconds?":"+String(n%60).padStart(2,"0"):"")};
const countdown=n=>format(Math.ceil(Math.max(0,n)/60000)*60000);
const time=t=>new Date(t).toLocaleTimeString("nb-NO",{hour:"2-digit",minute:"2-digit"});
const date=t=>new Date(t).toLocaleDateString("nb-NO",{day:"2-digit",month:"2-digit"});
const when=t=>date(t)+" kl. "+time(t);
const resourceValid=r=>/^\d{4}$/.test(r);
const emptyForm=()=>({nr:"",kind:"Oppdrag",manual:false,aDate:"",aTime:"",bDate:"",bTime:"",edit:null});
const newDraft=(resource="",type="24")=>{const p=parts(Date.now());return {resource,type,startDate:p.date,startTime:p.time,confirm:false}};
let storageOK=true, message="", error="", tab="home";
let form=emptyForm(), draft=newDraft(), deleting=null, alertKey=null, alertMinute=null, activeEdit=null, ending=false;
let historyFilter="all",historyStamp="";
const warningKey=c=>JSON.stringify([c.uncertain,c.incomplete,c.alert?.at,c.alert?.reason,c.stopped]);
let state={revision:0,last:"",records:{}};

function read(){
  try{
    const raw=localStorage.getItem(KEY);if(!raw)return null;
    const data=JSON.parse(raw);
    if(!data||!data.records||typeof data.revision!=="number")throw new Error("Ugyldig lokalt format");
    // Older versions did not record a completeness confirmation.
    for(const r of Object.values(data.records))if(r.historyConfirmed===undefined)r.historyConfirmed=false;
    return data;
  }catch{storageOK=false;return null}
}
function persist(next){
  try{localStorage.setItem(KEY,JSON.stringify(next));storageOK=true;state=next;return true}
  catch{storageOK=false;message="Lokal lagring er utilgjengelig. Endringer er ikke lagret.";return false}
}
const initial=read();if(initial)state=initial;else if(storageOK)persist(state);
let view={resource:state.last||"",shiftId:state.records[state.last]?.id||null};
try{const v=JSON.parse(sessionStorage.getItem(VIEW)||"null");if(v&&v.resource&&v.shiftId)view=v}catch{}
function rememberView(){try{sessionStorage.setItem(VIEW,JSON.stringify(view))}catch{}}
rememberView();
draft=newDraft(view.resource,state.records[view.resource]?.type||"24");
function shift(){const r=state.records[view.resource];return r?.id===view.shiftId&&!r.demo?r:null}
if(!shift())tab="crew";
function select(resource){historyFilter="all";view={resource,shiftId:state.records[resource].id};rememberView();tab="home";clearForm();deleting=null;alertKey=null}
function clearForm(){form=emptyForm();activeEdit=null;error=""}
function latest(){const fresh=read();if(fresh)state=fresh;return storageOK}
function savePatch(patch){
  const expected=state.revision;
  if(!latest()){render();return false}
  const r=shift();
  if(!r){message="Vaktskifte i en annen fane. Velg ressurs på nytt.";tab="crew";render();return false}
  if(state.revision!==expected){message="Registreringene ble endret i en annen fane. Kontroller og prøv igjen.";render();return false}
  const next={...state,revision:state.revision+1,last:view.resource,records:{...state.records,[view.resource]:{...r,...patch}}};
  if(!persist(next)){render();return false}
  return true;
}
function flash(text){message=text;renderNotice()}
function renderNotice(){
  $("notice").innerHTML=(!storageOK?'<div class="notice">Lokal lagring er utilgjengelig. Ikke fortsett registrering.</div>':"")+(message?'<div class="notice">'+esc(message)+' <button class="mini" data-action="dismiss" aria-label="Lukk melding">Lukk</button></div>':"");
}
function resourceCard(r){
  return `<section class="panel resource-panel"><div class="row"><div><small>Ressurs</small><div class="resource">${esc(view.resource)}</div></div><div class="right shift-summary"><strong>${typeLabel(r.type)}</strong><div><small>Start</small> ${when(r.start)}</div><div><small>Planlagt slutt</small> ${when(shiftEnd(r))}</div>${r.endedAt!=null?'<div><small>Avsluttet</small> '+when(r.endedAt)+'</div>':'<div id="planned-status" class="warn" '+(Date.now()<=shiftEnd(r)?"hidden":"")+'>Planlagt vaktslutt passert</div>'}</div></div></section>`;
}
const metric=(label,value,cls="")=>`<div class="metric ${cls}"><div class="metric-label">${label}</div><output>${value}</output></div>`;
function dutyBox(label,value,cls="",description=""){
  return `<div class="duty-cell"${description?' title="'+esc(description)+'"':""}><div class="duty-label">${label}</div><output class="duty-value ${cls}"${description?' aria-label="'+esc(description)+': '+esc(value)+'"':""}>${value}</output></div>`;
}
function duty(r,c){
  const supported=ruleSupported(r.type),ok=supported&&!c.uncertain;
  const remaining=c.dutyRemaining;
  const red=Boolean(c.alert);
  const status=c.uncertain?["neutral","Manuell vurdering"]:!supported?["neutral","Regler ikke konfigurert"]:red?["danger","Hviletidskrav utløst"]:c.stopped?["neutral","Vakt avsluttet"]:c.projection<H?["warn","Nær hviletidsgrense"]:["success","Ingen beregnede krav"];
  const reset=ok?c.resetRemaining:null;
  const resetColor=reset===null?"":reset===0?"success":c.alert?"danger":"warn";
  const remainingColor=ok?(red?"danger":!c.stopped&&remaining<H?"warn":""):"";
  return `<section class="panel duty-panel"><div class="duty-heading"><h2>Dutytid</h2><span class="duty-status ${status[0]}"><span aria-hidden="true" class="status-dot"></span>${status[1]}</span></div><div class="duty-grid">
    ${dutyBox("Resterende dutytid",ok?countdown(remaining):"–",remainingColor,"Beregnet tid til tidligste hviletidsgrense ved fortsatt aktivitet eller hvis oppdragsfri avbrytes nå")}
    ${dutyBox(c.stopped?"Oppdragsfri ved slutt":"Pågående oppdragsfri",c.incomplete||c.uncertain?"–":format(c.currentRest),"blue")}
    ${dutyBox("Tid til nullstilling",reset===null?(ok&&r.active?"--:--":"–"):countdown(reset),resetColor)}
  </div>
  ${!supported?'<p class="muted">Hviletidsregler er ikke konfigurert for denne vakttypen.</p>':""}
  </section>`;
}
function hvile(r,c){
  const supported=ruleSupported(r.type);
  const label=c.uncertain?"Manuell vurdering nødvendig":c.stopped?"Vakt avsluttet":r.active?"Pågående aktivitet":!supported?"Registrert oppdragsfri periode":
    c.alert?countdown(c.restRemaining)+" gjenstår til dutytid er nullet":
    c.currentRest>=2*H?"Dutytid nullstilt · oppdragsfri pågår":countdown(2*H-c.currentRest)+" gjenstår til dutytid er nullet";
  return `<section class="panel rest-panel"><h2>Hviletid</h2><div class="center"><small>${c.stopped?"Oppdragsfri ved slutt":"Pågående oppdragsfri"}</small><div class="timer blue">${c.uncertain?"–":format(c.currentRest)}</div><small>${label}</small></div>
    ${supported&&!c.uncertain?`<hr><div class="rest-detail"><small>Lengste oppdragsfri siste 14 t</small><strong>${format(c.longest)}</strong></div>
    <div class="rest-detail"><small>Siste oppdragsfri på minst 2 t</small><strong>${c.q?format(c.q.b-c.q.a):"Ingen"}</strong></div>${c.q?'<p class="muted">'+when(c.q.a)+" – "+when(c.q.b)+'</p>':""}
    <div class="rest-detail"><small>Siste oppdragsfri på minst 4 t</small><strong>${c.four?format(c.four.b-c.four.a):"Ingen"}</strong></div>${c.four?'<p class="muted">'+when(c.four.a)+" – "+when(c.four.b)+'</p>':""}`:""}
    ${r.type==="48"&&!c.uncertain?`<hr><h3>48-timersregelen</h3><div class="grid">${metric("Sammenhengende aktivitet",format(c.currentBusy))}${metric("Til 8-timersgrensen",c.uncertain||c.eightRemaining===null?"–":format(c.eightRemaining))}</div><p class="muted">${c.four?"Fire timers oppdragsfri registrert.":"Avventer registrert 4-timersperiode."}</p>`:""}
    ${c.uncertain?'<p class="muted">Kontroller de registrerte oppdragsfrie periodene manuelt.</p>':""}</section>`;
}
const tasks=["AMK varslet","Stasjonsleder varslet","Avvik meldt i Synergi"];
function alertCard(r,c,now){
  if(c.incomplete) return '<section class="panel"><h2 class="warn">Bekreft vakthistorikken</h2><p>Registrer alle aktiviteter fra vaktstart før beregningen kan brukes.</p><button class="action green" data-action="confirm-history">Bekreft fullstendig historikk</button><p class="muted">Bekreft kun dersom alle tidligere oppdrag og forflytninger er registrert.</p></section>';
  if(c.uncertain) return '<section class="panel"><h2 class="warn">Manuell vurdering nødvendig</h2><p class="muted">Beredskapsforflytning, tidsavvik eller overlapp gjør at regelberegningen ikke kan brukes. Kontroller registreringene og prosedyren.</p></section>';
  if(!ruleSupported(r.type)||!c.alert)return "";
  const done=r.tasks[String(c.alert.at)]||[];
  const evaluationTime=c.stopped?r.endedAt:now;
  return `<section class="panel alert"><h2 class="danger">⚠ Hviletidskrav utløst</h2><div class="muted">${c.alert.reason} · ${when(c.alert.at)}</div><div class="center"><small>Påkrevd sammenhengende oppdragsfri</small><div class="timer danger">04:00</div><small>${c.stopped?"Kravet var utløst ved vaktslutt":r.active?"Pågående oppdrag fullføres først":"Beregnet gjenstående: "+countdown(c.restRemaining)+" · forventet "+when(evaluationTime+c.restRemaining)}</small></div><hr><strong>Tiltak</strong>${tasks.map((t,i)=>`<label class="check"><input type="checkbox" data-task="${i}" ${done.includes(i)?"checked":""} ${c.stopped?"disabled":""}>${t}</label>`).join("")}<hr><strong>Husk</strong><p>Pågående oppdrag fullføres før hvile. Ressursen skal være tilgjengelig for akuttoppdrag.</p></section>`;
}
function dateTimeFields(label,prefix,timeValue,dateValue){
  return `<fieldset class="time-fields"><legend>${label}</legend><div class="time-grid">
    <label class="field"><span>TT:MM</span><input type="time" step="60" id="${prefix}-time" aria-label="${label} – klokkeslett" value="${esc(timeValue)}"></label>
    <label class="field"><span>Dato</span><input type="date" id="${prefix}-date" aria-label="${label} – dato" value="${esc(dateValue)}"></label></div></fieldset>`;
}
function entryFields(){
  return `<div class="entry-fields"><div class="entry-inputs"><label class="field"><span>Oppdragsnummer</span><input id="nr" value="${esc(form.nr)}" maxlength="32" inputmode="numeric" autocomplete="off" placeholder="Valgfritt"></label>
    <label class="field kind-field"><span>Type</span><select id="kind"><option value="Oppdrag" ${form.kind==="Oppdrag"?"selected":""}>Oppdrag</option><option value="Forflytning" ${form.kind==="Forflytning"?"selected":""}>Forflytning</option></select></label></div>
    ${form.manual?dateTimeFields("Varslet","a",form.aTime,form.aDate)+dateTimeFields("Ledig stasjon","b",form.bTime,form.bDate):""}
    ${form.manual?`<div class="grid button-grid entry-buttons"><button class="action outline" data-action="cancel">Avbryt</button><button class="action green" data-action="save">Lagre ${form.edit?"endringer":"oppdrag"}</button></div>`:`<div class="grid button-grid entry-buttons"><button class="action red" data-action="start">Varslet nå</button><button class="action green" data-action="manual">Registrer manuelt</button></div>`}
    <div id="form-error" class="error" role="alert">${esc(error)}</div></div>`;
}
function registration(r){
  if(r.endedAt!=null)return `<section class="panel"><h2>Vakt avsluttet</h2><p class="muted">Avsluttet ${when(r.endedAt)}. Historikken er bevart frem til en ny vakt opprettes.</p>${form.manual?entryFields():'<button class="action outline" data-action="manual">Etterregistrer oppdrag</button>'}</section>`;
  if(r.active)return `<section class="panel"><h2>Pågående aktivitet</h2><div class="row"><small>Oppdragsnummer</small><strong>${esc(r.active.nr||"Ikke oppgitt")}</strong></div><div class="row"><small>Varslet</small><strong>${when(r.active.a)}</strong></div><div class="center"><div class="timer danger" id="active-time">${format(Date.now()-r.active.a,true)}</div><small>${esc(r.active.kind)}</small></div>
    ${activeEdit?dateTimeFields(activeEdit.mode==="start"?"Korriger varslet":"Ledig stasjon","active-edit",activeEdit.time,activeEdit.date)+`<div class="grid button-grid"><button class="action outline" data-action="cancel-active-edit">Avbryt</button><button class="action green" data-action="save-active-edit">Lagre tidspunkt</button></div><div id="form-error" class="error" role="alert">${esc(error)}</div>`:
    `<div class="grid button-grid entry-buttons"><button class="action green" data-action="finish">Ledig stasjon nå</button><button class="action outline" data-action="edit-active-finish">Registrer manuelt</button></div><button class="mini" data-action="edit-active-start">Korriger varslet</button>`}</section>`;
  return `<section class="panel"><h2>Registrer oppdrag</h2>${entryFields()}</section>`;
}
function intervalLabel(a,b,ongoing=false){
  const same=parts(a).date===parts(b).date;
  return (same?time(a):when(a))+" – "+(ongoing?"nå":same?time(b):when(b));
}
function missionCard(r,e,ongoing=false){
  const title=e.kind==="Forflytning"?"Forflytning":"Oppdrag";
  return `<section class="panel entry-card history-mission" id="entry-${esc(e.id)}"><div class="row"><div><div class="entry-title mission-title">${title}${e.nr?" #"+esc(e.nr):""}</div><small>${intervalLabel(e.a,e.b,ongoing)}</small></div><strong class="entry-title">${formatHuman(e.b-e.a)}</strong></div>
    ${ongoing?'<p class="muted">Pågående aktivitet</p>':form.edit===e.id?`<div class="inline-edit"><hr><h3>Rediger oppdrag</h3>${entryFields()}</div>`:`<div class="row history-actions"><span></span><div><button class="mini" data-action="edit" data-id="${esc(e.id)}" ${r.active?"disabled":""}>Rediger</button><button class="mini delete" data-action="delete" data-id="${esc(e.id)}" ${r.active?"disabled":""}>Slett</button></div></div>
      ${deleting===e.id?`<div class="confirmation"><p>Slette registreringen?</p><div class="grid button-grid"><button class="action outline" data-action="cancel-delete">Avbryt</button><button class="action red" data-action="confirm-delete" data-id="${esc(e.id)}">Slett</button></div></div>`:""}`}</section>`;
}
function restCard(r,c,p){
  const note=p.ongoing?(c.uncertain?"Manuell vurdering nødvendig":!ruleSupported(r.type)?"":c.alert?countdown(c.restRemaining)+" gjenstår til fire timer":p.duration<2*H?countdown(2*H-p.duration)+" gjenstår til nullstilling":""):"";
  return `<section class="panel entry-card history-rest"><div class="row"><div><div class="entry-title rest-title">${c.uncertain?"Ubekreftet mellomrom":p.ongoing?"Pågående oppdragsfri":"Oppdragsfri"}</div><small>${intervalLabel(p.a,p.b,p.ongoing)}</small></div><strong class="entry-title">${formatHuman(p.duration)}</strong></div>${note?'<p class="muted">'+note+'</p>':""}</section>`;
}
function historyEvent(e){
  const title=e.kind==="alert"?"Hviletidskrav utløst":e.kind==="rest-complete"?"Fire timers oppdragsfri oppnådd":"Dutytid nullstilt";
  return `<div class="history-event ${e.kind==="alert"?"danger":"event-ok"}"><div class="event-symbol" aria-hidden="true">${e.kind==="alert"?"!":"✓"}</div><div><strong>${title}</strong><div class="muted">Kl. ${time(e.at)}${e.reason?" · "+esc(e.reason):""}</div></div></div>`;
}
const dayHeading=t=>new Date(t).toLocaleDateString("nb-NO",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
function historyList(r,c,now){
  const rows=buildHistory(r,c,now,historyFilter,ruleSupported(r.type));
  let html=`<section class="panel history-stats"><h2>Vaktsammendrag</h2><div class="stats">${metric("Samlet oppdragstid",format(c.total))}${metric("Registrert oppdragsfri",c.uncertain?"–":format(c.freeTotal))}${metric("Antall oppdrag",String(c.count))}</div></section>`;
  if(historyFilter==="rest")html+=hvile(r,c);
  if(c.uncertain&&historyFilter!=="mission")html+='<p class="notice">Oppdragsfrie mellomrom og regelhendelser krever manuell vurdering.</p>';
  let lastDay="";
  for(const row of rows){
    const day=parts(row.at).date;
    if(day!==lastDay){html+='<h3 class="history-date">'+esc(dayHeading(row.at))+'</h3>';lastDay=day;}
    html+=row.kind==="mission"?missionCard(r,row.entry,row.ongoing):row.kind==="rest"?restCard(r,c,row.period):historyEvent(row.event);
  }
  return html+(rows.length?"":'<p class="empty">Ingen registreringer i dette utvalget.</p>');
}
function historyPage(r,c,now){
  return `<div class="history-filters" role="group" aria-label="Filtrer vakthistorikk">${[["all","Alle"],["mission","Oppdrag"],["rest","Hvile"]].map(([k,label])=>`<button data-action="history-filter" data-filter="${k}" class="${historyFilter===k?"on":""}" aria-pressed="${historyFilter===k}">${label}</button>`).join("")}</div><div id="history-list">${historyList(r,c,now)}</div>`;
}
function crew(){
  const old=state.records[draft.resource],r=shift();
  return `<section class="panel"><label class="field resource-field"><span>Ressursnummer</span><input id="resource-input" value="${esc(draft.resource)}" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0000" pattern="[0-9]{4}"></label>
    <label class="field"><span>Vakttype</span><select id="shift-type">${Object.entries(VAKTTYPER).sort((a,b)=>Number(a[0])-Number(b[0])).map(([v,t])=>`<option value="${v}" ${draft.type===v?"selected":""}>${t}</option>`).join("")}</select></label>
    ${dateTimeFields("Vaktstart","shift",draft.startTime,draft.startDate)}
    <div class="grid button-grid"><button id="continue-button" class="action green" data-action="continue" title="Fortsetter med lagret vakttype og vaktstart" ${resourceValid(draft.resource)&&old&&!old.demo?"":"disabled"}>${old?.endedAt!=null?"Vis avsluttet vakt":"Fortsett vakt"}</button><button id="new-button" class="action red" data-action="new" ${resourceValid(draft.resource)&&(!old?.active||old.demo)?"":"disabled"}>Start ny vakt</button></div>
    <div id="new-confirm">${draft.confirm?`<div class="confirmation"><strong>Bekreft mannskapsbytte</strong><p>Har hele mannskapet blitt byttet? Tidligere registreringer for ressurs ${esc(draft.resource)} erstattes. Dette kan ikke angres.</p><div class="grid button-grid"><button class="action outline" data-action="cancel-new">Avbryt</button><button class="action red" data-action="confirm-new">Bekreft ny vakt</button></div></div>`:""}</div><p class="muted">Under utprøving – bruk kun fiktive data.</p></section>`+(r&&r.endedAt==null?`<section class="panel"><h2>Avslutt vakt</h2><p class="muted">Ressurs ${esc(view.resource)} · ${typeLabel(r.type)}</p>${r.active?'<p class="muted">Avslutt pågående aktivitet først.</p>':ending?'<div class="confirmation"><p>Avslutte vakten nå? Tidsberegningen stopper, og historikken beholdes.</p><div class="grid button-grid"><button class="action outline" data-action="cancel-end">Avbryt</button><button class="action red" data-action="confirm-end">Avslutt vakt</button></div></div>':'<button class="action red" data-action="end">Avslutt vakt</button>'}</section>`:"");
}
function render(){
  const r=shift(), now=Date.now(); if(!r)tab="crew";
  const c=r?beregn(r,now):null;renderNotice();
  $("nav").querySelectorAll("button").forEach(b=>{b.classList.toggle("on",b.dataset.tab===tab);b.setAttribute("aria-current",b.dataset.tab===tab?"page":"false");b.disabled=!r&&b.dataset.tab!=="crew"});
  const headings={home:"Kjøre- og hviletid",history:"Vakthistorikk",crew:"Ressurs og mannskap"};
  $("page-title").textContent=headings[tab];
  $("app").innerHTML=tab==="home"&&r?resourceCard(r)+'<div id="metrics">'+duty(r,c)+'</div><div id="alert-panel">'+alertCard(r,c,now)+'</div>'+registration(r):
    tab==="history"&&r?historyPage(r,c,now):crew();
  alertKey=c?warningKey(c):null;
  alertMinute=c?.alert&&!c.stopped&&!r.active?Math.ceil(c.restRemaining/60000):null;
  historyStamp=c?JSON.stringify([Math.floor(now/60000),c.historyEvents.length,c.alert?.at]):"";
}
function tick(){
  const r=shift();if(!r)return;const now=Date.now(),c=beregn(r,now);
  if($("active-time")&&r.active)$("active-time").textContent=format(now-r.active.a,true);
  if($("metrics"))$("metrics").innerHTML=duty(r,c);
  const shiftStatus=$("planned-status");if(shiftStatus)shiftStatus.hidden=now<=shiftEnd(r);
  const stamp=JSON.stringify([Math.floor(now/60000),c.historyEvents.length,c.alert?.at]);
  if($("history-list")&&!form.edit&&!deleting&&stamp!==historyStamp){
    $("history-list").innerHTML=historyList(r,c,now);historyStamp=stamp;
  }
  if($("alert-panel")){
    const key=warningKey(c);
    const minute=c.alert&&!c.stopped&&!r.active?Math.ceil(c.restRemaining/60000):null;
    if(key!==alertKey||(minute!==alertMinute&&!$("alert-panel").contains(document.activeElement))){
      $("alert-panel").innerHTML=alertCard(r,c,now);alertKey=key;alertMinute=minute;
    }
  }
}
function fail(s){error=s;if($("form-error"))$("form-error").textContent=s;else flash(s)}
function newShift(){
  if(!latest())return render();
  const id=draft.resource,old=state.records[id];
  if(!resourceValid(id)||!isVaktType(draft.type))return;
  if(old?.active&&!old.demo){flash("Avslutt pågående aktivitet før du starter ny vakt.");return}
  const now=Date.now(),beginning=parseParts(draft.startDate,draft.startTime);
  if(!Number.isFinite(beginning)||beginning>now){flash("Vaktstart må være et gyldig tidspunkt som ikke er frem i tid.");return}
  const r={id:uid(),type:draft.type,start:beginning,demo:false,active:null,tasks:{},log:[],historyConfirmed:now-beginning<60000,endedAt:null};
  if(persist({...state,revision:state.revision+1,last:id,records:{...state.records,[id]:r}})){
    select(id);draft.confirm=false;message="";
  }
  render();window.scrollTo(0,0);
}
function go(t){
  if(!shift()&&t!=="crew")return;
  if(tab!==t){clearForm();deleting=null;ending=false;if(t==="history")historyFilter="all";}
  tab=t;
  if(t==="crew")draft=newDraft(view.resource,shift()?.type||state.records[view.resource]?.type||"24");
  render();window.scrollTo({top:0,behavior:"instant"});
}
function refreshCrew(){
  const old=state.records[draft.resource],valid=resourceValid(draft.resource);
  $("continue-button").disabled=!valid||!old||!!old.demo;
  $("continue-button").textContent=old?.endedAt!=null?"Vis avsluttet vakt":"Fortsett vakt";
  $("new-button").disabled=!valid||!!(old?.active&&!old.demo);
  if($("new-confirm"))$("new-confirm").innerHTML="";
}
function handleInput(t){
  if(t.id==="active-edit-time"&&activeEdit)activeEdit.time=t.value;
  if(t.id==="active-edit-date"&&activeEdit)activeEdit.date=t.value;
  if(t.id==="nr")form.nr=t.value;
  if(t.id==="kind")form.kind=t.value;
  if(t.id==="a-time")form.aTime=t.value;
  if(t.id==="a-date")form.aDate=t.value;
  if(t.id==="b-time")form.bTime=t.value;
  if(t.id==="b-date")form.bDate=t.value;
  if(t.id==="resource-input"){draft.resource=t.value.replace(/\D/g,"").slice(0,4);t.value=draft.resource;draft.confirm=false;refreshCrew()}
  if(t.id==="shift-type")draft.type=t.value;
  if(t.id==="shift-time")draft.startTime=t.value;
  if(t.id==="shift-date")draft.startDate=t.value;
}
document.addEventListener("input",e=>handleInput(e.target));
document.addEventListener("change",e=>{
  const t=e.target;
  if(t.matches("input:not([type=checkbox]),select"))handleInput(t);
  if(!t.matches("[data-task]"))return;
  if(!latest())return render();const r=shift();if(!r||r.endedAt!=null||!ruleSupported(r.type))return render();
  const c=beregn(r);if(!c.alert||c.uncertain)return render();
  const key=String(c.alert.at), done=r.tasks[key]||[], i=Number(t.dataset.task);
  if(savePatch({tasks:{...r.tasks,[key]:t.checked?[...new Set([...done,i])]:done.filter(x=>x!==i)}}))render();
});
document.addEventListener("click",e=>{
  const button=e.target.closest("button");if(!button||button.disabled)return;
    if(button.dataset.tab)return go(button.dataset.tab);
  const act=button.dataset.action;if(!act)return;
  if(act==="dismiss"){message="";return renderNotice()}
  if(act==="history-filter"){historyFilter=button.dataset.filter;clearForm();deleting=null;return render()}
  if(!latest())return render();
  const r=shift();
  if(act==="continue"){if(state.records[draft.resource]&&!state.records[draft.resource].demo){if(state.last!==draft.resource&&!persist({...state,revision:state.revision+1,last:draft.resource}))return render();select(draft.resource);message="";render();window.scrollTo(0,0)}return}
  if(act==="new"){if(!resourceValid(draft.resource))return;const old=state.records[draft.resource];if(old?.active&&!old.demo)return flash("Pågående aktivitet må avsluttes.");if(old){draft.confirm=true;render()}else newShift();return}
  if(act==="confirm-new"){if(draft.confirm)newShift();return}
  if(act==="cancel-new"){draft.confirm=false;return render()}
  if(!r){tab="crew";return render()}
  const now=Date.now();
  if(act==="confirm-history"){
    if(savePatch({historyConfirmed:true}))render();return;
  }
  if(act==="end"){if(!r.active&&r.endedAt==null){ending=true;render()}return}
  if(act==="cancel-end"){ending=false;render();return}
  if(act==="confirm-end"){
    if(ending&&!r.active&&r.endedAt==null){
      if(now<Math.max(r.start,...r.log.map(e=>e.b)))return flash("Kontroller enhetens klokke før vakten avsluttes.");
      if(savePatch({endedAt:now})){ending=false;clearForm();tab="home";render();window.scrollTo(0,0)}
    }return;
  }
  if(act==="edit-active-start"||act==="edit-active-finish"){
    if(!r.active||r.endedAt!=null)return;
    const mode=act==="edit-active-start"?"start":"finish",p=parts(mode==="start"?r.active.a:now);
    activeEdit={mode,...p};error="";render();return;
  }
  if(act==="cancel-active-edit"){activeEdit=null;error="";render();return}
  if(act==="save-active-edit"){
    if(!r.active||!activeEdit||r.endedAt!=null)return;
    const t=keepExact(activeEdit.mode==="start"?r.active.a:undefined,activeEdit.date,activeEdit.time);
    if(!Number.isFinite(t)||t>now)return fail("Velg et gyldig tidspunkt som ikke er frem i tid.");
    if(activeEdit.mode==="start"){
      if(t<Math.max(r.start,...r.log.map(e=>e.b)))return fail("Varslet må være etter vaktstart og tidligere registrerte aktiviteter.");
      if(savePatch({active:{...r.active,a:t}})){clearForm();render()}
    }else{
      if(t<=r.active.a)return fail("Ledig stasjon må være etter varsling.");
      if(savePatch({active:null,log:[...r.log,{...r.active,b:t}]})){clearForm();render()}
    }return;
  }
  if(act==="manual"){
    const p=parts(r.endedAt??now);form.manual=true;form.aDate=p.date;form.bDate=p.date;form.aTime="";form.bTime="";error="";return render();
  }
  if(act==="cancel"){clearForm();return render()}
  if(act==="start"){
    if(r.active||r.endedAt!=null)return render();
    if(now<Math.max(r.start,...r.log.map(e=>e.b)))return fail("Kontroller enhetens klokke.");
    const nr=form.nr.trim();if(nr&&r.log.some(e=>e.nr===nr))return fail("Oppdragsnummeret er allerede registrert.");
    if(savePatch({active:{id:uid(),nr,a:now,kind:form.kind}})){clearForm();render()}return;
  }
  if(act==="finish"){
    if(!r.active||r.endedAt!=null)return render();
    if(now<=r.active.a)return flash("Tidspunktet må være etter varsling.");
    if(savePatch({active:null,log:[...r.log,{...r.active,b:now}]})){clearForm();render()}return;
  }
  if(act==="save"){
    if(r.active)return fail("Avslutt pågående aktivitet først.");
    const old=r.log.find(x=>x.id===form.edit);
    if(form.edit&&!old)return fail("Registreringen finnes ikke lenger.");
    const a=keepExact(old?.a??r.start,form.aDate,form.aTime),b=keepExact(old?.b,form.bDate,form.bTime),nr=form.nr.trim();
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<r.start||b<=a||b>Math.min(r.endedAt??now,now))return fail("Kontroller dato og klokkeslett. Varslet må være før ledig, innenfor vakten og ikke i fremtiden.");
    if(r.log.some(x=>x.id!==form.edit&&a<x.b&&b>x.a))return fail("Tidene overlapper en annen aktivitet.");
    if(nr&&r.log.some(x=>x.id!==form.edit&&x.nr===nr))return fail("Oppdragsnummeret er allerede registrert.");
    if(savePatch({log:[...r.log.filter(x=>x.id!==form.edit),{id:form.edit||uid(),nr,a,b,kind:form.kind}]})){clearForm();render()}return;
  }
  if(act==="edit"){
    if(r.active)return;const x=r.log.find(x=>x.id===button.dataset.id);if(!x)return render();
    const p=parts(x.a),q=parts(x.b);
    form={nr:x.nr,kind:x.kind,manual:true,aDate:p.date,aTime:p.time,bDate:q.date,bTime:q.time,edit:x.id};deleting=null;error="";render();
    $("entry-"+x.id)?.scrollIntoView({block:"nearest",behavior:"instant"});return;
  }
  if(act==="delete"){clearForm();deleting=button.dataset.id;return render()}
  if(act==="cancel-delete"){deleting=null;return render()}
  if(act==="confirm-delete"&&!r.active&&deleting===button.dataset.id){if(savePatch({log:r.log.filter(x=>x.id!==deleting)})){deleting=null;render()}}
});
window.addEventListener("storage",e=>{
  if(e.key!==KEY)return;
  if(!latest())return render();
  if(!shift()){tab="crew";draft=newDraft(view.resource);clearForm();message="Vakten er erstattet i en annen fane. Velg vakt på nytt."}
  else {message="Registreringene er oppdatert fra en annen fane.";clearForm()}
  render();
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){latest();render()}});
render();setInterval(tick,1000);
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{message="Offline-oppsettet kunne ikke aktiveres i denne nettleseren.";renderNotice()});