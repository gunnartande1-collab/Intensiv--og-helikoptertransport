import {beregn,H} from "./regler.js";
import {buildHistory} from "./historikk.js";
import {VAKTTYPER,typeLabel,isVaktType,ruleSupported,shiftEnd,parts,parseParts,keepExact,formatHuman} from "./tid.js";
const VIEW="opsix.dutytid.shared.view.v1";
const POLL_MS=5000, TIMEOUT_MS=7000;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const format=(n,seconds=false)=>{n=Math.max(0,Math.floor(n/1000));return String(Math.floor(n/3600)).padStart(2,"0")+":"+String(Math.floor(n/60)%60).padStart(2,"0")+(seconds?":"+String(n%60).padStart(2,"0"):"")};
const countdown=n=>format(Math.ceil(Math.max(0,n)/60000)*60000);
const time=t=>new Date(t).toLocaleTimeString("nb-NO",{hour:"2-digit",minute:"2-digit"});
const date=t=>new Date(t).toLocaleDateString("nb-NO",{day:"2-digit",month:"2-digit"});
const when=t=>date(t)+" kl. "+time(t);
const resourceValid=r=>/^\d{4}$/.test(r);
const emptyForm=()=>({nr:"",kind:"Oppdrag",comment:"",manual:false,aDate:"",aTime:"",bDate:"",bTime:"",edit:null});
const newDraft=()=>({resource:"",type:"",startDate:"",startTime:"",confirm:null});
let message="", error="", tab="home";
let form=emptyForm(), draft=newDraft(), deleting=null, alertKey=null, alertMinute=null, activeEdit=null, ending=false;
let historyFilter="all",historyStamp="";
const warningKey=c=>JSON.stringify([c.uncertain,c.incomplete,c.alert?.at,c.alert?.reason,c.stopped]);
const state={records:{},revisions:{},checked:{}};
let view={resource:"",shiftId:null}, offset=0, pending=false,polling=false,lookupToken=0,lookupBusy=false;
try{const v=JSON.parse(localStorage.getItem(VIEW)||"null");if(resourceValid(v?.resource)&&typeof v?.shiftId==="string")view=v}catch{}
let restoring=Boolean(view.shiftId), renderedConnected=false;
const clockNow=()=>Date.now()+offset;
const connected=resource=>Boolean(state.checked[resource]&&Date.now()-state.checked[resource]<14000);
function rememberView(){try{localStorage.setItem(VIEW,JSON.stringify(view))}catch{}}
function shift(){const r=state.records[view.resource];return r?.id===view.shiftId?r:null}
function select(resource){restoring=false;draft=newDraft();ending=false;historyFilter="all";view={resource,shiftId:state.records[resource].id};rememberView();tab="home";clearForm();deleting=null;alertKey=null}
function clearForm(){form=emptyForm();activeEdit=null;error=""}
function flash(text){message=text;renderNotice()}
function renderNotice(){
  const res=tab==="crew"&&resourceValid(draft.resource)?draft.resource:view.resource;
  const synced=resourceValid(res)&&connected(res);
  $("notice").innerHTML='<div class="sync-line"><span class="'+(synced?'success':'muted')+'"><span class="status-dot" aria-hidden="true"></span> '+(pending?'Lagrer …':synced?'Synkronisert':'Ikke synkronisert')+'</span><span>Felles test · kun fiktive data</span></div>'+
    (message?'<div class="notice">'+esc(message)+' <button class="mini" data-action="dismiss" aria-label="Lukk melding">Lukk</button></div>':"");
}
async function request(resource,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);
  try{
    const res=await fetch("/dutytid-api/resource/"+resource,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined,cache:"no-store",signal:controller.signal});
    const data=await res.json();
    if(!Number.isSafeInteger(data.revision)||!Number.isSafeInteger(data.serverNow)||!("record" in data))throw Error("Ingen gyldig bekreftelse fra server.");
    return {data,ok:res.ok};
  }finally{clearTimeout(timer)}
}
function adopt(resource,data,remote=true){
  if(data.revision<(state.revisions[resource]??-1))return false;
  const changed=data.revision!==state.revisions[resource];
  state.revisions[resource]=data.revision;state.records[resource]=data.record;state.checked[resource]=Date.now();offset=data.serverNow-Date.now();
  if(changed&&remote&&view.resource===resource&&view.shiftId){
    if(shift()){
      if(form.manual||form.nr||form.comment||activeEdit||deleting||ending)message="Vakten ble oppdatert på en annen enhet. Kontroller registreringen før du prøver igjen.";
      clearForm();deleting=null;ending=false;
    }else{
      view={resource:"",shiftId:null};rememberView();tab="crew";draft=newDraft();draft.resource=resource;clearForm();deleting=null;ending=false;
      message="Mannskapet er byttet. Velg aktuell vakt på nytt.";
    }
  }
  if(changed&&remote&&draft.resource===resource)draft.confirm=null;
  return changed;
}
function offline(resource){
  state.checked[resource]=0;
  if(view.resource===resource){clearForm();deleting=null;ending=false;message="Ingen kontakt med fellesvakten. Registrering og beregning er stanset. Kontroller vakthistorikken når forbindelsen er tilbake.";}
}
async function lookup(resource){
  const token=++lookupToken;
  if(!resourceValid(resource)){lookupBusy=false;refreshCrew(false);return}
  lookupBusy=true;refreshCrew(false);
  try{
    const {data,ok}=await request(resource);
    if(token!==lookupToken||draft.resource!==resource)return;
    if(!ok)throw Error("Oppslag mislyktes");
    const selected=view.resource===resource;
    const changed=adopt(resource,data);
    if(selected&&changed)render();
  }catch{if(token===lookupToken&&draft.resource===resource)offline(resource)}
  finally{
    if(token===lookupToken){lookupBusy=false;refreshCrew(false);renderNotice()}
  }
}
async function poll(){
  if(pending||polling||document.hidden)return;
  const resource=view.resource;
  if(!resourceValid(resource)){
    if(tab==="crew"&&resourceValid(draft.resource)&&!lookupBusy)await lookup(draft.resource);
    return;
  }
  polling=true;const was=connected(resource);
  try{
    const {data,ok}=await request(resource);if(!ok)throw Error("Oppslag mislyktes");
    if(view.resource!==resource||pending)return;
    const changed=adopt(resource,data);
    if(restoring){restoring=false;if(shift()&&!draft.resource)tab="home";}
    if(changed||!was)render();else renderNotice();
  }catch{
    if(view.resource===resource&&!pending){if(was||state.checked[resource]!==0){offline(resource);render()}}
  }finally{polling=false}
  if(tab==="crew"&&resourceValid(draft.resource)&&draft.resource!==view.resource&&!lookupBusy&&!pending)lookup(draft.resource);
}
async function mutate(resource,action,payload={},create=false){
  if(pending||!connected(resource)){flash("Vent til kontakten med fellesvakten er bekreftet.");return false}
  pending=true;renderNotice();
  const body={...payload,action,expectedRevision:state.revisions[resource],shiftId:view.shiftId};
  try{
    const {data,ok}=await request(resource,body);
    adopt(resource,data,!ok);
    if(!ok){message=data.error||"Registreringen ble avvist. Kontroller vakten.";return false}
    if(create)select(resource);
    message="";return true;
  }catch{
    offline(resource);message="Lagring kunne ikke bekreftes. Ikke registrer på nytt før du har kontrollert vakthistorikken etter gjenoppkobling.";return false;
  }finally{pending=false;render()}
}
function saveAction(action,payload={}){return mutate(view.resource,action,payload)}
function calculated(r,now){
  const c=beregn(r,now);
  if(!connected(view.resource))return {...c,uncertain:true,incomplete:false};
  return c;
}
function resourceSummary(r){
  return `<div class="row resource-summary"><div><small>Ressurs</small><div class="resource">${esc(view.resource)}</div></div><div class="right shift-summary"><strong>${typeLabel(r.type)}</strong><div><small>Start</small> ${when(r.start)}</div><div><small>Planlagt slutt</small> ${when(shiftEnd(r))}</div>${r.endedAt!=null?'<div><small>Avsluttet</small> '+when(r.endedAt)+'</div>':'<div id="planned-status" class="warn" '+(clockNow()<=shiftEnd(r)?"hidden":"")+'>Planlagt vaktslutt passert</div>'}</div></div>`;
}
const metric=(label,value,cls="")=>`<div class="metric ${cls}"><div class="metric-label">${label}</div><output>${value}</output></div>`;
function dutyBox(label,value,cls="",description=""){
  return `<div class="duty-cell"${description?' title="'+esc(description)+'"':""}><div class="duty-label">${label}</div><output class="duty-value ${cls}"${description?' aria-label="'+esc(description)+': '+esc(value)+'"':""}>${value}</output></div>`;
}
function duty(r,c){
  const supported=ruleSupported(r.type),ok=supported&&!c.uncertain;
  const remaining=c.dutyRemaining;
  const red=Boolean(c.alert);
  const status=!connected(view.resource)?["warn","Ikke synkronisert"]:c.uncertain?["neutral","Manuell vurdering"]:!supported?["neutral","Regler ikke konfigurert"]:red?["danger","Hviletidskrav utløst"]:c.stopped?["neutral","Vakt avsluttet"]:c.projection<H?["warn","Nær hviletidsgrense"]:["success","Ingen beregnede krav"];
  const reset=ok?c.resetRemaining:null;
  const resetColor=reset===null?"":reset===0?"success":c.alert?"danger":"warn";
  const remainingColor=ok?(red?"danger":!c.stopped&&remaining<H?"warn":""):"";
  return `<section class="panel duty-panel">${resourceSummary(r)}<hr><div class="duty-heading"><h2>Dutytid</h2><span class="duty-status ${status[0]}"><span aria-hidden="true" class="status-dot"></span>${status[1]}</span></div><div class="duty-grid">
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
  if(!connected(view.resource))return '<section class="panel"><h2 class="warn">Ingen kontakt med fellesvakten</h2><p>Duty-tall og registrering er utilgjengelige til forbindelsen er tilbake.</p></section>';
  if(c.incomplete) return '<section class="panel"><h2 class="warn">Bekreft vakthistorikken</h2><p>Registrer alle aktiviteter fra vaktstart før beregningen kan brukes.</p><button class="action green" data-action="confirm-history">Bekreft fullstendig historikk</button><p class="muted">Bekreft kun dersom alle tidligere oppdrag og forflytninger er registrert.</p></section>';
  if(c.uncertain) return '<section class="panel"><h2 class="warn">Manuell vurdering nødvendig</h2><p class="muted">Beredskapsforflytning, tidsavvik eller overlapp gjør at regelberegningen ikke kan brukes. Kontroller registreringene og prosedyren.</p></section>';
  if(!ruleSupported(r.type)||!c.alert)return "";
  const done=r.tasks[String(c.alert.at)]||[];
  const evaluationTime=c.stopped?r.endedAt:now;
  return `<section class="panel alert"><h2 class="danger">⚠ Hviletidskrav utløst</h2><div class="muted">${c.alert.reason} · ${when(c.alert.at)}</div><div class="center"><small>Påkrevd sammenhengende oppdragsfri</small><div class="timer danger">04:00</div><small>${c.stopped?"Kravet var utløst ved vaktslutt":r.active?"Pågående oppdrag fullføres først":"Beregnet gjenstående: "+countdown(c.restRemaining)+" · forventet "+when(evaluationTime+c.restRemaining)}</small></div><hr><strong>Tiltak</strong>${tasks.map((t,i)=>`<label class="check"><input type="checkbox" data-task="${i}" ${done.includes(i)?"checked":""} ${c.stopped?"disabled":""}>${t}</label>`).join("")}<hr><strong>Husk</strong><p>Pågående oppdrag fullføres før hvile. Ressursen skal være tilgjengelig for akuttoppdrag.</p></section>`;
}
function dateTimeFields(label,prefix,timeValue,dateValue){
  const crew=prefix==="shift";
  return `<fieldset class="time-fields${crew?" crew-start":""}"><legend>${label}${crew?' <button class="mini now-button" data-action="shift-now" type="button">Bruk nå</button>':""}</legend><div class="time-grid">
    <label class="field"><span>TT:MM</span><input type="time" step="60" id="${prefix}-time" aria-label="${label} – klokkeslett" data-empty="${!timeValue}" value="${esc(timeValue)}"></label>
    <label class="field"><span>Dato</span><input type="date" id="${prefix}-date" aria-label="${label} – dato" data-empty="${!dateValue}" value="${esc(dateValue)}"></label></div></fieldset>`;
}
function entryFields(){
  return `<div class="entry-fields"><div class="entry-inputs"><label class="field"><span>Oppdragsnummer</span><input id="nr" value="${esc(form.nr)}" maxlength="32" inputmode="numeric" autocomplete="off" placeholder="Valgfritt"></label>
    <label class="field kind-field"><span>Type</span><select id="kind"><option value="Oppdrag" ${form.kind==="Oppdrag"?"selected":""}>Oppdrag</option><option value="Forflytning" ${form.kind==="Forflytning"?"selected":""}>Forflytning</option></select></label></div>
    <label class="field comment-field"><span>Kommentar (valgfritt)</span><textarea id="comment" maxlength="240" rows="2" autocomplete="off" placeholder="Kun fiktiv informasjon">${esc(form.comment)}</textarea></label>
    ${form.manual?dateTimeFields("Varslet","a",form.aTime,form.aDate)+dateTimeFields("Ledig stasjon","b",form.bTime,form.bDate):""}
    ${form.manual?`<div class="grid button-grid entry-buttons"><button class="action outline" data-action="cancel">Avbryt</button><button class="action green" data-action="save">Lagre ${form.edit?"endringer":"oppdrag"}</button></div>`:`<div class="grid button-grid entry-buttons"><button class="action red" data-action="start">Varslet nå</button><button class="action green" data-action="manual">Registrer manuelt</button></div>`}
    <div id="form-error" class="error" role="alert">${esc(error)}</div></div>`;
}
function registration(r){
  if(!connected(view.resource))return "";
  if(r.endedAt!=null)return `<section class="panel"><h2>Vakt avsluttet</h2><p class="muted">Avsluttet ${when(r.endedAt)}. Historikken er bevart frem til en ny vakt opprettes.</p>${form.manual?entryFields():'<button class="action outline" data-action="manual">Etterregistrer oppdrag</button>'}</section>`;
  if(r.active)return `<section class="panel"><h2>Pågående aktivitet</h2><div class="row"><small>Oppdragsnummer</small><strong>${esc(r.active.nr||"Ikke oppgitt")}</strong></div><div class="row"><small>Varslet</small><strong>${when(r.active.a)}</strong></div><div class="center"><div class="timer danger" id="active-time">${format(clockNow()-r.active.a,true)}</div><small>${esc(r.active.kind)}</small></div>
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
    ${e.comment&&form.edit!==e.id?'<details class="mission-comment"><summary>Kommentar</summary><p>'+esc(e.comment)+'</p></details>':""}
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
function draftStartValid(){
  const old=state.records[draft.resource],beginning=parseParts(draft.startDate,draft.startTime);
  return resourceValid(draft.resource)&&!lookupBusy&&connected(draft.resource)&&isVaktType(draft.type)&&Number.isFinite(beginning)&&beginning<=clockNow()&&!old?.active;
}
function savedChoice(){
  if(!resourceValid(draft.resource))return "";
  if(lookupBusy)return '<p class="muted">Søker etter felles vakt …</p>';
  if(!connected(draft.resource))return '<p class="warn">Finner ikke kontakt med fellesvakten.</p><button class="mini" data-action="retry-lookup">Prøv igjen</button>';
  const old=state.records[draft.resource];
  if(!old)return '<p class="muted">Ingen registrert felles vakt.</p>';
  return `<div class="saved-choice"><p class="muted">${old.endedAt!=null?"Avsluttet vakt":"Aktiv felles vakt"} · ${typeLabel(old.type)} · start ${when(old.start)}</p><button class="action green" data-action="open-saved">${old.endedAt!=null?"Åpne avsluttet vakt":"Åpne felles vakt"}</button></div>`;
}
function crew(){
  const r=shift();
  const current=r?`<section class="panel current-shift"><div class="row current-heading"><h2>${r.endedAt!=null?"Avsluttet vakt":"Valgt vakt"}</h2><span class="duty-status ${!connected(view.resource)||r.endedAt!=null?"neutral":"success"}"><span class="status-dot" aria-hidden="true"></span>${!connected(view.resource)?"Ikke synkronisert":r.endedAt!=null?"Avsluttet":"Aktiv"}</span></div>${resourceSummary(r)}${r.endedAt!=null?"":r.active?'<p class="muted">Avslutt pågående oppdrag før vakten avsluttes.</p>':ending?'<div class="confirmation"><p>Avslutte vakten nå? Tidsberegningen stopper, og historikken beholdes.</p><div class="grid button-grid"><button class="action outline" data-action="cancel-end">Avbryt</button><button class="action red" data-action="confirm-end">Avslutt vakt</button></div></div>':'<button class="action red end-button" data-action="end">Avslutt vakt</button>'}</section>`:"";
  return current+`<section class="panel new-shift"><h2>Velg ressurs</h2><div class="crew-fields"><label class="field"><span>Ressursnummer</span><input id="resource-input" value="${esc(draft.resource)}" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]{4}" required></label>
    <label class="field"><span>Vakttype</span><select id="shift-type" required><option value="" disabled ${draft.type===""?"selected":""}></option>${Object.entries(VAKTTYPER).sort((a,b)=>Number(a[0])-Number(b[0])).map(([v,t])=>`<option value="${v}" ${draft.type===v?"selected":""}>${t}</option>`).join("")}</select></label></div>
    <div id="saved-choice">${savedChoice()}</div>
    ${dateTimeFields("Vaktstart","shift",draft.startTime,draft.startDate)}
    <button id="new-button" class="action green" data-action="new" ${draftStartValid()?"":"disabled"}>Start ny vakt</button>
    <div id="new-confirm">${draft.confirm?`<div class="confirmation"><strong>Bekreft mannskapsbytte</strong><p>Har hele mannskapet blitt byttet? Tidligere registreringer for ressurs ${esc(draft.resource)} erstattes. Dette kan ikke angres.</p><div class="grid button-grid"><button class="action outline" data-action="cancel-new">Avbryt</button><button class="action red" data-action="confirm-new">Bekreft ny vakt</button></div></div>`:""}</div><p class="muted">Deles med alle som kjenner ressursnummeret. Ikke legg inn reelle oppdragsnummer, person- eller pasientopplysninger.</p></section>`;
}
function render(){
  const r=shift(), now=clockNow(); if(!r)tab="crew";
  const c=r?calculated(r,now):null;renderedConnected=connected(view.resource);renderNotice();
  $("nav").querySelectorAll("button").forEach(b=>{b.classList.toggle("on",b.dataset.tab===tab);b.setAttribute("aria-current",b.dataset.tab===tab?"page":"false");b.disabled=!r&&b.dataset.tab!=="crew"});
  const headings={home:"Kjøre- og hviletid",history:"Vakthistorikk",crew:"Ressurs og mannskap"};
  $("page-title").textContent=headings[tab];
  const heading=$("page-heading")||$("page-title")?.parentElement;
  if(heading)heading.hidden=tab==="home";
  $("app").innerHTML=tab==="home"&&r?'<div id="metrics">'+duty(r,c)+'</div><div id="alert-panel">'+alertCard(r,c,now)+'</div>'+registration(r):
    tab==="history"&&r?(connected(view.resource)?historyPage(r,c,now):'<p class="notice">Vakthistorikken er utilgjengelig til forbindelsen er tilbake.</p>'):crew();
  alertKey=c?warningKey(c):null;
  alertMinute=c?.alert&&!c.stopped&&!r.active?Math.ceil(c.restRemaining/60000):null;
  historyStamp=c?JSON.stringify([Math.floor(now/60000),c.historyEvents.length,c.alert?.at]):"";
}
function tick(){
  const r=shift();if(!r)return;
  if(!connected(view.resource)&&renderedConnected){offline(view.resource);render();return}
  const now=clockNow(),c=calculated(r,now);
  if(!connected(view.resource)&&$("history-list")){offline(view.resource);render();return}
  if($("active-time")&&r.active&&connected(view.resource))$("active-time").textContent=format(now-r.active.a,true);
  if($("metrics"))$("metrics").innerHTML=duty(r,c);
  const shiftStatus=$("planned-status");if(shiftStatus)shiftStatus.hidden=now<=shiftEnd(r);
  const stamp=JSON.stringify([Math.floor(now/60000),c.historyEvents.length,c.alert?.at]);
  if($("history-list")&&!form.edit&&!deleting&&!$("history-list").querySelector?.("details[open]")&&stamp!==historyStamp){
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
async function newShift(){
  const id=draft.resource,old=state.records[id];
  if(!draftStartValid())return flash("Fyll inn ressursnummer, vakttype og gyldig vaktstart.");
  if(old&&draft.confirm!==old.id)return flash("Bekreft mannskapsbyttet på nytt.");
  const beginning=parseParts(draft.startDate,draft.startTime);
  if(await mutate(id,"create",{type:draft.type,start:beginning,replaceId:old?.id??null},true))window.scrollTo(0,0);
}
function go(t){
  if(!shift()&&t!=="crew")return;
  if(tab!==t){clearForm();deleting=null;ending=false;if(t==="history")historyFilter="all";if(t==="crew")draft=newDraft();}
  tab=t;
  render();window.scrollTo({top:0,behavior:"instant"});
}
function refreshCrew(reset=true){
  if(reset)draft.confirm=null;
  if($("new-button"))$("new-button").disabled=!draftStartValid();
  if($("new-confirm")&&!draft.confirm)$("new-confirm").innerHTML="";
  if($("saved-choice"))$("saved-choice").innerHTML=savedChoice();
}
function handleInput(t){
  if(t.dataset&&["shift-time","shift-date"].includes(t.id))t.dataset.empty=String(!t.value);
  if(t.id==="active-edit-time"&&activeEdit)activeEdit.time=t.value;
  if(t.id==="active-edit-date"&&activeEdit)activeEdit.date=t.value;
  if(t.id==="nr")form.nr=t.value;
  if(t.id==="comment")form.comment=t.value;
  if(t.id==="kind")form.kind=t.value;
  if(t.id==="a-time")form.aTime=t.value;
  if(t.id==="a-date")form.aDate=t.value;
  if(t.id==="b-time")form.bTime=t.value;
  if(t.id==="b-date")form.bDate=t.value;
  if(t.id==="resource-input"){const next=t.value.replace(/\D/g,"").slice(0,4);t.value=next;if(draft.resource!==next){draft.resource=next;draft.confirm=null;lookup(next)}}
  if(t.id==="shift-type"){draft.type=t.value;refreshCrew()}
  if(t.id==="shift-time"){draft.startTime=t.value;refreshCrew()}
  if(t.id==="shift-date"){draft.startDate=t.value;refreshCrew()}
}
document.addEventListener("input",e=>handleInput(e.target));
document.addEventListener("change",async e=>{
  const t=e.target;
  if(t.matches("input:not([type=checkbox]),select"))handleInput(t);
  if(!t.matches("[data-task]"))return;
  const r=shift();if(pending||!connected(view.resource)||!r||r.endedAt!=null||!ruleSupported(r.type))return render();
  const c=beregn(r,clockNow());if(!c.alert||c.uncertain)return render();
  await saveAction("task",{key:String(c.alert.at),index:Number(t.dataset.task),checked:t.checked});
});
document.addEventListener("click",async e=>{
  const button=e.target.closest("button");if(!button||button.disabled||pending)return;
    if(button.dataset.tab)return go(button.dataset.tab);
  const act=button.dataset.action;if(!act)return;
  if(act==="dismiss"){message="";return renderNotice()}
  if(act==="history-filter"){historyFilter=button.dataset.filter;clearForm();deleting=null;return render()}
  const r=shift();
  if(act==="shift-now"){
    const p=parts(clockNow());draft.startDate=p.date;draft.startTime=p.time;draft.confirm=null;render();return;
  }
  if(act==="retry-lookup"){await lookup(draft.resource);return}
  if(act==="open-saved"){
    const id=draft.resource,old=state.records[id];
    if(resourceValid(id)&&connected(id)&&old){select(id);message="";render();window.scrollTo(0,0);await poll()}
    return;
  }
  if(act==="new"){
    if(!draftStartValid())return flash("Fyll inn ressursnummer, vakttype og gyldig vaktstart.");
    const old=state.records[draft.resource];
    if(old){draft.confirm=old.id;render()}else await newShift();return;
  }
  if(act==="confirm-new"){if(draft.confirm)await newShift();return}
  if(act==="cancel-new"){draft.confirm=null;return render()}
  if(!r){tab="crew";return render()}
  const now=clockNow();
  if(act==="confirm-history"){
    await saveAction("confirm-history");return;
  }
  if(act==="end"){if(!r.active&&r.endedAt==null){ending=true;render()}return}
  if(act==="cancel-end"){ending=false;render();return}
  if(act==="confirm-end"){
    if(ending&&!r.active&&r.endedAt==null){
      if(now<Math.max(r.start,...r.log.map(e=>e.b)))return flash("Kontroller enhetens klokke før vakten avsluttes.");
      if(await saveAction("end")){ending=false;clearForm();tab="home";render();window.scrollTo(0,0)}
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
      if(await saveAction("correct-start",{entryId:r.active.id,a:t})){clearForm();render()}
    }else{
      if(t<=r.active.a)return fail("Ledig stasjon må være etter varsling.");
      if(await saveAction("finish",{entryId:r.active.id,b:t})){clearForm();render()}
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
    if(await saveAction("start",{nr,kind:form.kind,comment:form.comment})){clearForm();render()}return;
  }
  if(act==="finish"){
    if(!r.active||r.endedAt!=null)return render();
    if(now<=r.active.a)return flash("Tidspunktet må være etter varsling.");
    if(await saveAction("finish",{entryId:r.active.id})){clearForm();render()}return;
  }
  if(act==="save"){
    if(r.active)return fail("Avslutt pågående aktivitet først.");
    const old=r.log.find(x=>x.id===form.edit);
    if(form.edit&&!old)return fail("Registreringen finnes ikke lenger.");
    const a=keepExact(old?.a??r.start,form.aDate,form.aTime),b=keepExact(old?.b,form.bDate,form.bTime),nr=form.nr.trim();
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<r.start||b<=a||b>Math.min(r.endedAt??now,now))return fail("Kontroller dato og klokkeslett. Varslet må være før ledig, innenfor vakten og ikke i fremtiden.");
    if(r.log.some(x=>x.id!==form.edit&&a<x.b&&b>x.a))return fail("Tidene overlapper en annen aktivitet.");
    if(nr&&r.log.some(x=>x.id!==form.edit&&x.nr===nr))return fail("Oppdragsnummeret er allerede registrert.");
    if(await saveAction("save",{entryId:form.edit,nr,a,b,kind:form.kind,comment:form.comment})){clearForm();render()}return;
  }
  if(act==="edit"){
    if(r.active)return;const x=r.log.find(x=>x.id===button.dataset.id);if(!x)return render();
    const p=parts(x.a),q=parts(x.b);
    form={nr:x.nr,kind:x.kind,comment:x.comment||"",manual:true,aDate:p.date,aTime:p.time,bDate:q.date,bTime:q.time,edit:x.id};deleting=null;error="";render();
    $("entry-"+x.id)?.scrollIntoView({block:"nearest",behavior:"instant"});return;
  }
  if(act==="delete"){clearForm();deleting=button.dataset.id;return render()}
  if(act==="cancel-delete"){deleting=null;return render()}
  if(act==="confirm-delete"&&!r.active&&deleting===button.dataset.id){if(await saveAction("delete",{entryId:deleting})){deleting=null;render()}}
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){if(view.resource){state.checked[view.resource]=0;render()}poll()}});
window.addEventListener("online",()=>poll());
window.addEventListener("offline",()=>{if(view.resource)offline(view.resource);if(draft.resource)offline(draft.resource);render()});
render();poll();setInterval(tick,1000);setInterval(poll,POLL_MS);
// Remove only the old duty-app offline cache. Other OPSIX apps are untouched.
if("serviceWorker" in navigator)navigator.serviceWorker.getRegistrations().then(async registrations=>{
  const scope=new URL("./",location.href).href;
  for(const registration of registrations)if(registration.scope===scope)await registration.unregister();
  if("caches" in window)for(const key of await caches.keys())if(key.startsWith("opsix-dutytid-"))await caches.delete(key);
}).catch(()=>{});