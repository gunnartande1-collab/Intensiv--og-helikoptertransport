/* OPSIX Veiviseren – separat oppslagsmodul. Kjøres i hovedvinduet og følger DOM inn i PiP. */
(() => {
'use strict';
const DATA = window.OPSIX_VEIVISER_DATA;
const placeCollator = new Intl.Collator('nb-NO');
// Behold kolonneindeksen fra kildematrisen; sorter bare visningen.
const orderedPlaces = m => m.places.map((name,i)=>({name,i})).sort((a,b)=>placeCollator.compare(a.name,b.name));
// Sorter hele radobjekter, bare ved visning. Kolonner, rad-ID og merknader
// fra den offisielle matrisen beholdes i opprinnelig struktur.
const orderedRows = m => [...m.rows].sort((a,b)=>placeCollator.compare(a.name,b.name));
const validData = d => {
  if(!d || d.schemaVersion!==1 || !d.hospitals || !d.common) return false;
  if(d.oslo?.places?.length!==15 || d.ahus?.places?.length!==21) return false;
  if(d.oslo.rows.length!==24 || d.ahus.rows.length!==25) return false;
  const days=d.oslo.birthdays.flat().sort((a,b)=>a-b);
  if(days.length!==31 || days.some((day,i)=>day!==i+1)) return false;
  return ['oslo','ahus'].every(region=>{
    const m=d[region];
    return new Set(m.places).size===m.places.length &&
    new Set(m.rows.map(r=>r.id)).size===m.rows.length &&
    m.rows.every(r=>r.cells.length===m.places.length &&
      r.notes.length===m.places.length &&
      r.cells.every(key=>Object.hasOwn(d.hospitals,key)) &&
      r.notes.every(list=>Array.isArray(list)&&list.every(key=>Object.hasOwn(m.notes,key))));
  });
};
const dayInOslo = (date=new Date())=>Number(new Intl.DateTimeFormat('nb-NO',{day:'numeric',timeZone:'Europe/Oslo'}).format(date));
const dayToPlace = day=>DATA?.oslo.birthdays.findIndex(days=>days.includes(Number(day)))??-1;
const mountCore = (pane, onLayoutChange)=>{
  if(!pane) return;
  const get=id=>pane.querySelector('#'+id);
  const mode=get('veiMode'), place=get('veiPlace'), day=get('veiDay');
  const placeWrap=get('veiPlaceWrap'), today=get('veiToday'), birthShow=get('veiBirthShow'), municipalWrap=get('veiMunicipalityWrap');
  const municipalInput=get('veiMunicipalityInput'), municipalMatches=get('veiMunicipalityMatches'), municipalSelected=get('veiMunicipalitySelected');
  const modeButtons=[...pane.querySelectorAll('[data-vei-mode]')];
  let municipalityIndex=-1;
  const areaInfo=get('veiAreaInfo'), results=get('veiResults'), count=get('veiCount');
  const sourceLink=get('veiSource'), version=get('veiVersion');
  const warning=get('veiWarning');
  const reset=get('veiReset'), sourceStatus=get('veiSourceStatus');
  const answerTitle=get('veiAnswerTitle'), answerContext=get('veiAnswerContext');
  const answerMatrix=get('veiAnswerMatrix'), answerGeo=get('veiAnswerGeo'), answerEmpty=get('veiAnswerEmpty');
  const geoControls=get('veiGeoControls'), matrixControls=get('veiMatrixControls'), geoShow=get('veiGeoShow');
  let activePanel='';
  let currentGeo=null;
  const syncActive=()=>{
    const current=mode.value;
    modeButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(activePanel==='matrix'&&btn.dataset.veiMode===current)));
    birthShow.setAttribute('aria-pressed',String(activePanel==='matrix'&&(current==='birth'||current==='today')));
    matrixControls.dataset.active=String(activePanel==='matrix');
    geoControls.dataset.active=String(activePanel==='geo');
    geoShow.hidden=!currentGeo||activePanel==='geo';
  };
  const showPanel=(panel,context)=>{
    activePanel=panel;
    answerMatrix.hidden=panel!=='matrix';
    answerGeo.hidden=panel!=='geo';
    answerEmpty.hidden=!!panel;
    answerTitle.textContent=panel==='matrix'?'Fordelingsmatrise':panel==='geo'?'Kommuneoppslag':'Resultat';
    answerContext.textContent=context||(panel==='matrix'?'Velg grunnlag og område.':panel==='geo'?'Velg kommune.':'Velg et oppslag til venstre.');
    syncActive();
  };
  const geoSelection=(entry,reason)=>{
    currentGeo=entry;
    if(reason==='clear'){
      if(activePanel==='geo')showPanel('');else syncActive();
      return;
    }
    if(activePanel==='matrix'){today.checked=true;day.value=String(dayInOslo());}
    showPanel('geo',entry?entry[1]+' ('+entry[0]+')':'Velg kommune for å se tilhørigheten.');
  };
  // Bare brukerstyrt oppslag får bytte høyre resultatfelt. Bakgrunnsoppdatering kan ikke overstyre det.

  const doc=()=>pane.ownerDocument;
  const make=(tag,cls,text)=>{
    const el=doc().createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  };
  const put=(el,text)=>el.textContent=text;
  const addOpt=(el,value,label)=>{const opt=make('option','',label);opt.value=value;el.append(opt);};
  const makePhone=(number,label=number)=>{
    const el=make('a','vei-phone',label);
    el.href='tel:'+number.replace(/[^0-9+]/g,'');
    return el;
  };
  const renderNote = (item)=>{
    const note=make('div','vei-note');
    note.dataset.color=item.color;
    note.append(make('strong','vei-note-title',item.title),make('p','',item.text));
    return note;
  };
  const matrix=()=>mode.value==='kommune'?DATA.ahus:DATA.oslo;
  const currentMode=()=>mode.value;
  let lastMode='';
  let lastMatrix=null;
  const setSources=()=>{
    const model=matrix();
    sourceLink.href=model.source;
    put(version,'Matrise '+model.date+' · Kilde hentet '+DATA.sourceChecked.split('-').reverse().join('.'));

  };
  const selectedPlace=()=>{
    switch(currentMode()){
      case 'bydel': return place.value===''?-1:Number(place.value);
      case 'kommune': return municipalityIndex;
      case 'birth': return day.value===''?-1:dayToPlace(Number(day.value));
      case 'today': return dayToPlace(dayInOslo());
      default:return -1;
    }
  };
  const sourceInfo=()=>{
    const kind=currentMode();
    if(kind==='birth'||kind==='today')return '';
    if(kind==='other')return 'Asker og Bærum: se fordelingsmatrisen for Vestre Viken på den offisielle veiviseren. For øvrige områder må tilhørighet avklares i gjeldende kilde.';
    if(kind==='bydel')return selectedPlace()<0?'Velg folkeregistrert bydel.':'';
    if(kind==='kommune')return selectedPlace()<0?'Velg kommune i opptaksområdet.':'';
    return 'Velg bydel, kommune eller fødselsdag. For Asker, Bærum og andre opptaksområder: åpne den offisielle veiviseren.';
  };
  const resultPhones=(key,row,region)=>{
    if(region==='oslo'&&row.id==='23'&&key==='LDS')return ['23 22 60 00'];
    if(region==='oslo'&&row.id==='3'&&key==='OUS-U')return ['97 53 00 90','23 25 61 50'];
    if(region==='ahus'){
      if(row.id==='18')return ['67 96 82 34'];
      if(row.id==='7'&&key==='KOS')return ['62 88 67 50','62 88 71 13'];
      if(row.id==='16'&&key==='NBH')return ['67 96 61 48','67 96 11 18','67 96 11 11'];
      if(row.id==='20')return ['67 96 80 00'];
    }
    return DATA.hospitals[key].phones;
  };
  // Alle merknader beholdes uendret, men vises når operatøren åpner den aktuelle raden.
  let openNote=null;
  const addRowNotes=(head,card,notes,rowName,rowId)=>{
    if(!notes.length)return;
    card.dataset.hasNotes='true';
    const button=make('button','vei-note-toggle');
    button.type='button';
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-label','Særregler for '+rowName+' – vis informasjon');
    const detailId='vei-detail-'+rowId;
    button.setAttribute('aria-controls',detailId);
    button.title=notes.map(note=>note.title).join(' · ');
    button.append(make('span','vei-note-icon','i'),make('span','vei-note-label','Særregel'));
    const detail=make('div','vei-row-notes');detail.id=detailId;detail.hidden=true;
    notes.forEach(note=>detail.append(renderNote(note)));
    const close=()=>{
      detail.hidden=true;button.setAttribute('aria-expanded','false');
      button.setAttribute('aria-label','Særregler for '+rowName+' – vis informasjon');
      button.title=notes.map(note=>note.title).join(' · ');
      card.dataset.noteOpen='false';
      if(openNote?.close===close)openNote=null;
    };
    button.addEventListener('click',()=>{
      if(!detail.hidden){close();onLayoutChange();return;}
      if(openNote)openNote.close();
      detail.hidden=false;button.setAttribute('aria-expanded','true');
      button.setAttribute('aria-label','Særregler for '+rowName+' – skjul informasjon');
      button.title='Skjul særregler';
      card.dataset.noteOpen='true';openNote={close};
      onLayoutChange();
    });
    detail.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();close();button.focus();onLayoutChange();}
    });
    head.append(button);card.append(detail);
  };
  const render=()=>{
    const kind=currentMode(), m=matrix(), index=selectedPlace();
    const region=kind==='kommune'?'ahus':'oslo';
    openNote=null;
    results.replaceChildren();
    results.scrollTop=0;
    put(areaInfo,sourceInfo());
    put(count,'');
    if(kind==='other'||!kind||index<0||index>=m.places.length){
      if(activePanel==='matrix')answerContext.textContent=kind==='bydel'?'Oslo universitetssykehus · velg bydel':kind==='kommune'?'Akershus universitetssykehus · velg kommune':'Velg grunnlag og område.';
      results.append(make('p','vei-empty',kind==='other'?'Ingen lokal matrise for dette området. Åpne offisiell veiviser.':'Velg grunnlag og område for å se fordelingsmatrisen.'));
      onLayoutChange(); return;
    }
    const label=m.places[index];
    const isBirth=kind==='birth'||kind==='today';
    const birthDay=kind==='today'?dayInOslo():Number(day.value);
    if(activePanel==='matrix')answerContext.textContent=isBirth?(kind==='today'?'Dagens dato':'Fødselsdag')+' '+birthDay+'. · Sektor '+label:label+' · '+(region==='oslo'?'Oslo-matrisen':'Akershus-matrisen');
    put(areaInfo,sourceInfo());
    const found=orderedRows(m);
    put(count,found.length+' fagområde'+(found.length===1?'':'r'));
    for(const row of found){
      const key=row.cells[index],hospital=DATA.hospitals[key];
      const card=make('article','vei-result');
      const head=make('div','vei-result-head');
      const h=make('h3','vei-speciality',row.name);
      const category=make('p','vei-destination',hospital.name);
      const mentalBirth=isBirth && region==='oslo' && (row.id==='23'||row.id==='24');
      if(mentalBirth)category.prepend(make('span','vei-condition','Kun matriseverdi – avklar særregel: '));
      const destinationBlock=make('div','vei-destination-block');
      destinationBlock.append(category);head.append(h,destinationBlock);card.append(head);
      // Telefonnummer er mottak eller konfereringsnummer som angitt i kilden.
      const nums=resultPhones(key,row,region);
      if(nums.length){
        const phones=make('div','vei-phones');
        for(const num of nums)phones.append(makePhone(num));
        destinationBlock.append(phones);
      }
      const notes=row.notes[index].map(noteKey=>m.notes[noteKey]);
      if(mentalBirth)notes.unshift({title:'Kontroller særregler for psykisk helse og rus',color:'sand',text:DATA.common.mental});
      if(region==='oslo'&&(index===9||index===10||index===11)&&key==='Ahus'){
        notes.unshift({title:'Oslo-matrisen',color:'pink',text:'Dette er fordeling etter Oslo-matrisen; se eventuelle avdelingsspesifikke regler i offisiell veiviser.'});
      }
      addRowNotes(head,card,notes,row.name,row.id);
      results.append(card);
    }
    onLayoutChange();
  };
  const configure=()=>{
    const kind=currentMode(), m=matrix();
    syncActive();
    placeWrap.hidden=kind!=='bydel';
    municipalWrap.hidden=kind!=='kommune';

    if(kind!==lastMode){
      if(kind==='bydel'){
        place.replaceChildren();addOpt(place,'','Velg bydel');
        orderedPlaces(m).forEach(({name,i})=>addOpt(place,String(i),name));
      }
      if(kind==='kommune'){
        municipalityIndex=-1;municipalInput.value='';municipalMatches.replaceChildren();
        municipalSelected.textContent='';
      }
      lastMode=kind;
    }
    if(lastMatrix!==m){lastMatrix=m;setSources();}
    render();
  };
  // Geografisk oppslag initialiseres uavhengig av fordelingsmatrisens data.
  const kommune=window.OPSIXKommune;
  if(kommune?.mount){
    kommune.mount(pane,onLayoutChange,geoSelection);
  }else{
    const message='Kommuneoppslaget kunne ikke starte. Kontroller at kommuneoppslag.js ligger i samme mappe som index.html.';
    const error=get('veiGeoError');
    if(error){error.textContent=message;error.hidden=false;}
    const kommuneButton=modeButtons.find(btn=>btn.dataset.veiMode==='kommune');
    if(kommuneButton){kommuneButton.disabled=true;kommuneButton.title=message;}
  }
  if(!validData(DATA)){
    sourceStatus.textContent='Matrisefilen kunne ikke valideres. Bruk de offisielle veiviserne.';
    sourceStatus.hidden=false;
    [place,day,today,birthShow,reset,...modeButtons,municipalInput].forEach(el=>el.disabled=true);
    return;
  }
  sourceStatus.hidden=true;
  put(sourceStatus,'');
  put(warning,DATA.common.priority);
  for(let i=1;i<=31;i++)addOpt(day,String(i),String(i).padStart(2,'0')+'.');
  const resetBirth=()=>{today.checked=true;day.value=String(dayInOslo());};
  resetBirth();
  const activateMatrix=value=>{
    mode.value=value;
    showPanel('matrix');
    configure();
  };
  modeButtons.forEach(btn=>btn.addEventListener('click',()=>{
    const value=btn.dataset.veiMode;
    // Et nytt eksplisitt valg av matrise skal ikke gjenbruke en tidligere pasients område.
    if(activePanel!=='matrix'||mode.value!==value){
      lastMode=''; municipalityIndex=-1;resetBirth();
    }
    activateMatrix(value);
    if(value==='bydel')place.focus();
    if(value==='kommune')municipalInput.focus();
  }));
  place.addEventListener('change',()=>{showPanel('matrix');render();});
  const showBirth=()=>activateMatrix(today.checked?'today':'birth');
  day.addEventListener('change',()=>{
    today.checked=false;
    // Endret fødselsdag er et aktivt valg; ikke bruk dato fra kalenderen da.
    showBirth();
  });
  today.addEventListener('change',()=>{
    if(today.checked)day.value=String(dayInOslo());
    if(activePanel==='matrix'&&(mode.value==='birth'||mode.value==='today'))showBirth();
  });
  birthShow.addEventListener('click',showBirth);
  reset.addEventListener('click',()=>{
    mode.value='';lastMode='';municipalityIndex=-1;place.value='';municipalInput.value='';
    municipalMatches.replaceChildren();municipalSelected.textContent='';resetBirth();
    if(activePanel==='matrix')showPanel('');
    configure();modeButtons[0].focus();
  });
  const matrixMunicipalities=orderedPlaces(DATA.ahus).map(({name,i})=>{
    const match=(window.OPSIX_KOMMUNER||[]).find(entry=>entry[1]===name);
    return [match?.[0]||'',name,i];
  });
  kommune?.bindSearch({
    input:municipalInput,matches:municipalMatches,selected:municipalSelected,
    entries:matrixMunicipalities,
    alphabetical:true,
    onSelect(entry){municipalityIndex=entry?entry[2]:-1;showPanel('matrix');render();},
    onLayoutChange,
    emptyText:'Ingen treff i matrisen. Oslo søkes etter bydel. Asker, Bærum og øvrige områder: bruk offisiell veiviser.'
  });
  // Når dagens dato brukes, regnes norsk dato på nytt ved midnatt også uten å åpne panelet på nytt.
  let dayKey=dayInOslo();
  window.setInterval(()=>{const now=dayInOslo();if(now!==dayKey){dayKey=now;if(today.checked)day.value=String(now);if(activePanel==='matrix'&&currentMode()==='today')render();}},30000);
  showPanel('');
  configure();
};
// Veiviseren kan startes både av det eksisterende klokkeverktøyet og av
// dokumentet selv. Bare én binding per panel, også når DOM-en flyttes til PiP.
const mounts=new WeakMap();
const mount=(pane,onLayoutChange)=>{
  if(!pane)return;
  const existing=mounts.get(pane);
  if(existing){
    if(typeof onLayoutChange==='function')existing.layout=onLayoutChange;
    return existing.ready;
  }
  const state={layout:typeof onLayoutChange==='function'?onLayoutChange:()=>{},ready:false};
  mounts.set(pane,state);
  try{
    mountCore(pane,()=>state.layout());
    state.ready=true;
    pane.dataset.veiviserInit='ok';
    return true;
  }catch(error){
    console.error('OPSIX: Veiviseren kunne ikke initialiseres.',error);
    pane.dataset.veiviserInit='error';
    const message='Veiviseren kunne ikke starte. Kontroller at alle filene fra samme versjon ligger i operatørverktøy-mappen. Lukk flytende vindu og oppdater siden.';
    for(const id of ['veiSourceStatus','veiGeoError']){
      const el=pane.querySelector('#'+id);
      if(el){el.textContent=message;el.hidden=false;}
    }
    for(const id of ['veiGeoResults','veiResults']){
      pane.querySelector('#'+id)?.replaceChildren();
    }
    for(const el of pane.querySelectorAll('input, select, button'))el.disabled=true;
    return false;
  }
};
const autoMount=()=>mount(document.getElementById('veiviseren'));
window.OPSIXVeiviser={mount,validData,dayToPlace,dayInOslo,orderedPlaces,orderedRows};
if(typeof document!=='undefined'){
  if(document.readyState==='loading'||document.readyState==='interactive'){
    document.addEventListener('DOMContentLoaded',autoMount,{once:true});
  }else autoMount();
}
})();