/* OPSIX V1.3.28 – generated from veiviser-source; edit source modules and rebuild. */
/* OPSIX – AMK Oslo: godkjent konfigurasjonsversjon for veiviseren.
 * Konfigurasjonen er offentlig lesbar; den inneholder ingen passord, API-nøkler
 * eller pasientopplysninger. Redigeringsrettigheter må håndheves på serveren.
 * Endringer i kildedata og kontrollsummer krever ny faglig godkjenning.
 */
(() => {
  'use strict';
  const config = {
    schemaVersion: 1,
    scope: 'amk-oslo',
    release: '2026-12-31-01',
    approval: {
      approvedOn: '2026-12-31',
      approvedBy: 'Prosjektansvarlig',
      validFrom: '2026-12-31',
      calendarReviewYear: 2028,
      statusText: 'Matrisene og kildedata er godkjent av prosjektansvarlig 31.12.2026 og videreført inn i 2027. Kildene må kontrolleres ved faktiske endringer.'
    },
    expected: {
      matrixSchema: 1,
      osloPlaces: 15,
      osloRows: 24,
      ahusPlaces: 21,
      ahusRows: 25,
      municipalities: 357,
      postcodes: 5112
    },
    sourceSha256: {
      'veiviser-matriser.js': 'dd0701a043bef39e89d81e283a2e854677b7ccc2aaae7eefc6a0ad742d085639',
      'kommune-data.js': 'eedff74a11e9e6438877289652033c11bb4284cc3b0cea36f41c26ffa3f19e04',
      'postnummer-data.js': 'e59675120cf37ce6e6eda1e566551202b30349dbee45dfa2357b37d7a911a7ad'
    },
    display: {
      hospitalNames: {
        'OUS-U':'Ullevål', 'OUS-R':'Rikshospitalet', 'OUS-A/U':'Aker eller Ullevål',
        Ahus:'AHUS', NBH:'AHUS', KOS:'Kongsvinger'
      },
      specialtyNames: {
        'Kjemiske, biologiske, radiologiske, nukleære og eksplosive hendelser':'CBRNE'
      }
    },
    specialContacts: [
      {region:'oslo', rowId:'23', hospital:'LDS', numbers:['23 22 60 00']},
      {region:'oslo', rowId:'3', hospital:'OUS-U', numbers:['97 53 00 90','23 25 61 50']},
      {region:'ahus', rowId:'18', numbers:['67 96 82 34']},
      {region:'ahus', rowId:'7', hospital:'KOS', numbers:['62 88 67 50','62 88 71 13']},
      {region:'ahus', rowId:'16', hospital:'NBH', numbers:['67 96 61 48','67 96 11 18','67 96 11 11']},
      {region:'ahus', rowId:'20', numbers:['67 96 80 00']}
    ],
    specialGeographies: {'2100':'Svalbard','2211':'Jan Mayen'}
  };
  const nonempty = x => typeof x==='string' && x.trim().length>0;
  const digitCode = x => typeof x==='string' && /^\d{4}$/.test(x);
  const record = x => !!x && typeof x==='object' && !Array.isArray(x);
  const isoDate = x => typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
  const unique = xs => new Set(xs).size===xs.length;
  const validCounts = x => record(x) && ['matrixSchema','osloPlaces','osloRows','ahusPlaces','ahusRows','municipalities','postcodes']
    .every(key=>Number.isInteger(x[key])&&x[key]>0);
  const validConfig = c => {
    if(!record(c)||c.schemaVersion!==1||c.scope!=='amk-oslo'||!nonempty(c.release)||!validCounts(c.expected))return false;
    const a=c.approval;
    if(!record(a)||!isoDate(a.approvedOn)||!isoDate(a.validFrom)||a.validFrom<a.approvedOn||
       !nonempty(a.approvedBy)||!nonempty(a.statusText)||!Number.isInteger(a.calendarReviewYear)||a.calendarReviewYear<=Number(a.validFrom.slice(0,4)))return false;
    if(!record(c.display)||!record(c.display.hospitalNames)||!record(c.display.specialtyNames)||
       !Object.values(c.display.hospitalNames).every(nonempty)||!Object.values(c.display.specialtyNames).every(nonempty))return false;
    if(!record(c.sourceSha256)||!['veiviser-matriser.js','kommune-data.js','postnummer-data.js'].every(key=>/^[a-f0-9]{64}$/.test(c.sourceSha256[key]||'')))return false;
    if(!record(c.specialGeographies)||!Object.entries(c.specialGeographies).every(([key,value])=>digitCode(key)&&nonempty(value)))return false;
    return Array.isArray(c.specialContacts)&&c.specialContacts.every(x=>record(x)&&['oslo','ahus'].includes(x.region)&&nonempty(x.rowId)&&
      (x.hospital===undefined||nonempty(x.hospital))&&Array.isArray(x.numbers)&&x.numbers.length>0&&unique(x.numbers)&&x.numbers.every(n=>typeof n==='string'&&/^\+?[\d ]{3,20}$/.test(n)&&/\d/.test(n)))&&
      unique(c.specialContacts.map(x=>[x.region,x.rowId,x.hospital||'*'].join('|')));
  };
  function matrixValid(d,c=config){
    if(!validConfig(c)||!record(d)||d.schemaVersion!==c.expected.matrixSchema||!isoDate(d.sourceChecked)||!record(d.hospitals)||!record(d.common))return false;
    if(!['priority','birthday','mental'].every(k=>nonempty(d.common[k]))||
       !Object.values(d.hospitals).every(h=>record(h)&&nonempty(h.name)&&Array.isArray(h.phones)&&h.phones.every(nonempty)))return false;
    for(const [region,placeCount,rowCount] of [['oslo',c.expected.osloPlaces,c.expected.osloRows],['ahus',c.expected.ahusPlaces,c.expected.ahusRows]]){
      const m=d[region];
      if(!record(m)||!nonempty(m.date)||!nonempty(m.source)||!Array.isArray(m.places)||m.places.length!==placeCount||!m.places.every(nonempty)||
         !unique(m.places)||!Array.isArray(m.rows)||m.rows.length!==rowCount||!record(m.notes)||
         !Object.values(m.notes).every(n=>record(n)&&nonempty(n.title)&&nonempty(n.color)&&nonempty(n.text)))return false;
      if(!m.rows.every(r=>record(r)&&nonempty(r.id)&&nonempty(r.name)&&Array.isArray(r.cells)&&r.cells.length===placeCount&&Array.isArray(r.notes)&&r.notes.length===placeCount&&
          r.cells.every(key=>Object.hasOwn(d.hospitals,key))&&r.notes.every(list=>Array.isArray(list)&&list.every(key=>Object.hasOwn(m.notes,key))))||
         !unique(m.rows.map(r=>r.id)))return false;
    }
    const birthdays=d.oslo.birthdays;
    if(!Array.isArray(birthdays)||birthdays.length!==d.oslo.places.length||!birthdays.every(list=>Array.isArray(list)&&list.every(Number.isInteger)))return false;
    const days=birthdays.flat().sort((a,b)=>a-b);
    if(days.length!==31||days.some((d,i)=>d!==i+1))return false;
    if(!Object.keys(c.display.hospitalNames).every(key=>Object.hasOwn(d.hospitals,key)))return false;
    if(!Object.keys(c.display.specialtyNames).every(name=>['oslo','ahus'].some(region=>d[region].rows.some(r=>r.name===name))))return false;
    return c.specialContacts.every(x=>{
      const row=d[x.region].rows.find(r=>r.id===x.rowId);
      return !!row&&(x.hospital===undefined||row.cells.includes(x.hospital));
    });
  }
  function geoProblems(municipalities,geo,postcodes,c=config){
    if(!validConfig(c))return ['veiviser.js (konfigurasjon)'];
    const errors=[];
    const codesOk=Array.isArray(municipalities)&&municipalities.length===c.expected.municipalities&&
      municipalities.every(r=>Array.isArray(r)&&r.length===2&&digitCode(r[0])&&nonempty(r[1]))&&unique(municipalities.map(r=>r[0]));
    const codes=new Set(codesOk?municipalities.map(r=>r[0]):[]);
    const services=['lv','amk','police','fire'];
    if(!codesOk||!record(geo?.entries)||Object.keys(geo.entries).length!==c.expected.municipalities||
      [...codes].some(code=>services.some(service=>!nonempty(geo.entries[code]?.[service]?.name))))errors.push('kommune-data.js');
    if(!Array.isArray(postcodes)||postcodes.length!==c.expected.postcodes||
       !postcodes.every(r=>Array.isArray(r)&&r.length===4&&digitCode(r[0])&&nonempty(r[1])&&['B','P','S','G'].includes(r[2])&&
          Array.isArray(r[3])&&r[3].length>0&&unique(r[3])&&r[3].every(code=>digitCode(code)&&(codes.has(code)||Object.hasOwn(c.specialGeographies,code))))||
       !unique(postcodes.map(r=>r[0])))errors.push('postnummer-data.js');
    return errors;
  }
  const needsCalendarReview=(date=new Date(),c=config)=>{
    const year=Number(new Intl.DateTimeFormat('nb-NO',{year:'numeric',timeZone:'Europe/Oslo'}).format(date));
    return year>=c.approval.calendarReviewYear;
  };
  const specialNumbers=(region,rowId,hospital,c=config)=>c.specialContacts.find(x=>x.region===region&&x.rowId===rowId&&(x.hospital===undefined||hospital===x.hospital))?.numbers||[];
  const deepFreeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(deepFreeze);Object.freeze(x);}return x;};
  window.OPSIXVeiviserConfig=Object.freeze({config:deepFreeze(config),validConfig,matrixValid,geoProblems,needsCalendarReview,specialNumbers});
})();

/* OPSIX kommuneoppslag. Lokalt oppslag uten nettverkskall eller lagring av søk. */
(()=>{
'use strict';
const CONFIG=window.OPSIXVeiviserConfig;
const rawEntries=Array.isArray(window.OPSIX_KOMMUNER)?window.OPSIX_KOMMUNER:[];
const rawGeo=window.OPSIX_GEODATA;
const rawPostcodes=Array.isArray(window.OPSIX_POSTNUMMER)?window.OPSIX_POSTNUMMER:[];
const dataProblems=CONFIG?.geoProblems(rawEntries,rawGeo,rawPostcodes)||['veiviser.js (konfigurasjon)'];
const geoValid=dataProblems.length===0;
// Ikke bygg søkeindeks fra et ufullstendig eller skadet register.
const entries=geoValid?rawEntries:[], geo=geoValid?rawGeo:{entries:{}};
const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('nb-NO').replace(/ø/g,'o').replace(/æ/g,'ae').trim();
const search=(query,items=entries)=>{
  const q=norm(query);
  if(!q)return [];
  if(/^\d+$/.test(q))return items.filter(([code])=>code.startsWith(q));
  return items.filter(([,name])=>norm(name).includes(q)).sort((a,b)=>Number(!norm(a[1]).startsWith(q))-Number(!norm(b[1]).startsWith(q))||a[1].localeCompare(b[1],'nb'));
};
const exact=(query,items)=> {
  const q=norm(query);
  const found=items.filter(([code,name])=>code===q || norm(name)===q || norm(name).split(' - ').includes(q));
  return found.length===1?found[0]:null;
};
const bindSearch=({input,matches,selected,entries:items,onSelect,onLayoutChange=()=>{},alphabetical=false,showSelected=true,emptyText='Ingen kommune funnet. Kontroller kommunenummer og navn.'})=>{
  if(!input||!matches||!selected)return;
  const doc=()=>input.ownerDocument;
  let current=null;
  const choose=(entry)=>{
    current=entry;
    input.value=entry[0]+' · '+entry[1];
    matches.replaceChildren();
    selected.textContent=showSelected?'Valgt: '+entry[1]+' ('+entry[0]+')':'';
    input.dataset.selected='true';
    onSelect(entry,'select');onLayoutChange();
  };
  function clear(){current=null;input.value='';input.dataset.selected='false';selected.textContent='';matches.replaceChildren();onSelect(null,'clear');onLayoutChange();}
  function update(){
    current=null;input.dataset.selected='false';selected.textContent='';matches.replaceChildren();
    onSelect(null,'input');
    const value=input.value.trim();
    if(!value){onLayoutChange();return;}
    const direct=exact(value,items);
    if(direct && /^\d{4}$/.test(value)){choose(direct);return;}
    const found=search(value,items);
    if(alphabetical)found.sort((a,b)=>a[1].localeCompare(b[1],'nb-NO'));
    if(!found.length){
      const p=doc().createElement('p');
      p.textContent=emptyText;matches.append(p);
    }
    else{
      for(const entry of found.slice(0,9)){
        const button=doc().createElement('button');button.type='button';button.className='vei-match';
        button.textContent=entry[0]+' · '+entry[1];button.addEventListener('click',()=>choose(entry));matches.append(button);
      }
      if(found.length>9){const p=doc().createElement('p');p.textContent='Viser 9 av '+found.length+' treff. Skriv mer for å avgrense.';matches.append(p);}
    }
    onLayoutChange();
  }
  input.addEventListener('input',update);
  input.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();if(current)return;const entry=exact(input.value,items);if(entry)choose(entry);}
    if(event.key==='Escape'){event.preventDefault();clear();}
    if(event.key==='ArrowDown'&&matches.querySelector('button')){event.preventDefault();matches.querySelector('button').focus();}
  });
  return {clear,choose};
};
// Geographic search: combined municipal code/name and postal code/place. Only
// explicit exact unambiguous numeric street/municipality matches select automatically.
const postcodeRows=geoValid?rawPostcodes:[];
const municipalityMap=new Map(entries.map(e=>[e[0],e]));
const specialMap=new Map(Object.entries(CONFIG?.config.specialGeographies||{}).map(([code,name])=>[code,[code,name]]));
const postalSearchRows=postcodeRows.map(row=>({row,normalized:norm(row[1])}));
const nameMatch=(name,q)=>norm(name).includes(q);
const nameExact=(name,q)=>norm(name)===q||norm(name).split(' - ').includes(q);
const findGeography=query=>{
  let q=norm(query).replace(/\s+kommune$/,'');
  if(!q)return [];
  const numeric=/^\d+$/.test(q);
  if(numeric&&q.length>4)return [];
  const result=new Map();
  function group(code){
    if(!result.has(code)){
      const entry=municipalityMap.get(code)||specialMap.get(code);
      if(!entry)return null;
      result.set(code,{entry,municipality:false,exactMunicipality:false,postal:[],exactPostal:false,rank:9});
    }
    return result.get(code);
  }
  for(const [code,name] of entries){
    const exactMatch=numeric?code===q:nameExact(name,q);
    const match=numeric?code.startsWith(q):nameMatch(name,q);
    if(!match&&!exactMatch)continue;
    const item=group(code);item.municipality=true;item.exactMunicipality=exactMatch;
    item.rank=Math.min(item.rank,exactMatch?0:(numeric||norm(name).startsWith(q)?2:4));
  }
  for(const {row,normalized} of postalSearchRows){
    const [number,place,category,codes]=row;
    const exactMatch=numeric?number===q:normalized===q;
    const match=numeric?number.startsWith(q):normalized.includes(q);
    if(!match)continue;
    for(const code of codes){
      const item=group(code);if(!item)continue;
      item.postal.push(row);
      item.exactPostal ||= exactMatch;
      item.rank=Math.min(item.rank,exactMatch?1:(numeric||normalized.startsWith(q)?3:5));
    }
  }
  return [...result.values()].sort((a,b)=>a.rank-b.rank||a.entry[1].localeCompare(b.entry[1],'nb-NO')||a.entry[0].localeCompare(b.entry[0]));
};
function postalDescription(item,query){
  if(!item.postal.length)return '';
  const q=norm(query);const exactRows=item.postal.filter(r=>r[0]===q||norm(r[1])===q);
  const rows=exactRows.length?exactRows:item.postal;
  if(/^\d{4}$/.test(query)&&rows.some(r=>r[0]===query)){
    const r=rows.find(r=>r[0]===query);
    const qualifier=r[2]==='P'?' (postboks)':r[2]==='S'?' (særpostnummer)':r[3].length>1?' (flere kommuner)':'';
    return 'Postnummer '+r[0]+' '+r[1]+qualifier;
  }
  const places=[...new Set(rows.map(r=>r[1]))];
  return 'Poststed '+places.slice(0,3).join(', ')+(places.length>3?' + '+(places.length-3)+' til':'');
}
const bindGeography=({input,matches,selected,onSelect,onLayoutChange=()=>{}})=>{
  if(!input||!matches||!selected)return;
  const doc=()=>input.ownerDocument;
  let current=null, found=[];
  const addText=(message,cls='')=>{const p=doc().createElement('p');p.textContent=message;if(cls)p.className=cls;matches.append(p);};
  const choose=(item)=>{
    current=item;matches.replaceChildren();
    const [code,name]=item.entry, special=specialMap.has(code);
    const postal=postalDescription(item,input.value.trim());
    selected.textContent=(postal?postal+' → ':'')+(special?name+' (utenfor ordinær kommuneinndeling)':name+' · kommunenummer '+code);
    if(item.exactMunicipality&&!postal)selected.textContent='Valgt: '+name+' · kommunenummer '+code;
    onSelect(item.entry,'select');onLayoutChange();
  };
  function clear(){current=null;found=[];input.value='';selected.textContent='';matches.replaceChildren();onSelect(null,'clear');onLayoutChange();}
  function update(){
    current=null;found=[];selected.textContent='';matches.replaceChildren();onSelect(null,'input');
    const value=input.value.trim();
    if(!value){onLayoutChange();return;}
    if(norm(value).length<2){addText('Skriv minst to tegn.');onLayoutChange();return;}
    found=findGeography(value);
    const numeric=/^\d{4}$/.test(value);
    if(!found.length){addText('Ingen treff. Kontroller postnummer, poststed, kommunenummer eller kommunenavn.');onLayoutChange();return;}
    const post=postcodeRows.find(r=>r[0]===value);
    if(numeric&&found.length===1&&!specialMap.has(found[0].entry[0])&&(!post||post[2]==='G'||post[2]==='B')){
      choose(found[0]);return;
    }
    if(numeric&&post?.[3].length>1)addText('Postnummeret finnes i flere kommuner. Bekreft faktisk kommune før valg.','vei-search-warning');
    else if(numeric&&post&&['P','S'].includes(post[2]))addText('Dette er et postboks- eller særpostnummer. Kontroller oppdragets faktiske kommune.','vei-search-warning');
    else if(numeric&&found.some(x=>x.exactMunicipality)&&found.some(x=>x.exactPostal))addText('Nummeret kan være både kommunenummer og postnummer. Velg riktig treff.','vei-search-warning');
    else if(found.length>1)addText('Velg riktig kommune fra treffene.');
    for(const item of found.slice(0,15)){
      const [code,name]=item.entry;
      const button=doc().createElement('button');button.type='button';button.className='vei-match vei-geo-match';
      const main=doc().createElement('strong');main.textContent=specialMap.has(code)?name:code+' · '+name;
      const sub=doc().createElement('span');const labels=[];
      if(item.municipality)labels.push(numeric?'Kommunenummer':'Kommunenavn');
      const postal=postalDescription(item,value);if(postal)labels.push(postal);
      if(specialMap.has(code))labels.push('Utenfor ordinær kommuneinndeling');
      sub.textContent=labels.join(' · ');button.append(main,sub);
      button.addEventListener('click',()=>choose(item));matches.append(button);
    }
    if(found.length>15)addText('Viser 15 av '+found.length+' kommunetreff. Skriv mer for å avgrense.');
    onLayoutChange();
  }
  input.addEventListener('input',update);
  input.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();if(current)return;if(found.length===1)choose(found[0]);}
    if(event.key==='Escape'){event.preventDefault();clear();}
    if(event.key==='ArrowDown'&&matches.querySelector('button')){event.preventDefault();matches.querySelector('button').focus();}
  });
  return {clear};
};
const services=[
  ['lv','Legevakt'],
  ['amk','AMK'],
  ['police',''],
  ['fire','']
];
// Vis alle 110-sentraler i samme, korte format. Originalnavnet beholdes
// sammen med kildene i kommune-data.js; ingen geografisk kobling endres.
const fireNames=new Map([
  ['110 Sør-Vest','110 - Sør-Vest'],
  ['Møre og Romsdal 110-sentral','110 - Møre og Romsdal'],
  ['110 Nordland','110 - Nordland'],
  ['Midt-Norge 110-sentral','110 - Midt-Norge'],
  ['Øst 110-sentral','110 - Øst'],
  ['110-sentralen for Oslo, Asker og Bærum','110 - Oslo, Asker og Bærum'],
  ['Alarmsentral Brann Innlandet','110 - Innlandet'],
  ['Sør-Øst 110 IKS','110 - Sør-Øst'],
  ['110 Agder IKS','110 - Agder'],
  ['110 Vest','110 - Vest'],
  ['Tromsø 110-sentral','110 - Tromsø'],
  ['110 Finnmark','110 - Finnmark']
]);
// Originale, lokale tjenestepiktogrammer. Ikke offisielle etatslogoer.
// Tegnes som SVG i aktivt dokument, også når panelet er flyttet til Picture-in-Picture.
const serviceGlyphs={
  lv:['M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  amk:['M12 20.5c-1.5-1.2-9.4-7.1-9.4-12.1A5.15 5.15 0 0 1 12 5.5a5.15 5.15 0 0 1 9.4 2.9c0 5-7.9 10.9-9.4 12.1Z','M3.6 11.8h4.2l2.1-4.2 2.6 8 2-3.8h5.9'],
  police:['M12 2.7c2.5 2.2 5 3.2 8 3.7v5.1c0 4.9-3 8-8 10-5-2-8-5.1-8-10V6.4c3-.5 5.5-1.5 8-3.7Z'],
  fire:['M13.5 2.5C14.2 7.1 10 7.9 10 11c-2.1-.5-2.7-2.3-2.7-4.1C4.7 9.3 3.8 12 4.4 15c.7 3.7 3.8 6.2 7.6 6.2 4.4 0 7.7-3.1 7.7-7.3 0-4-2.8-7.6-6.2-11.4Z','M12 13c1.7 1.8 2.8 3 2.8 5.1 0 1.5-1.2 2.8-2.8 2.8s-2.8-1.3-2.8-2.8c0-1.9 1.1-3.3 2.8-5.1Z']
};
const serviceIcon=(doc,key)=>{
  const wrap=doc.createElement('span');wrap.className='vei-service-icon';
  wrap.setAttribute('aria-hidden','true');
  const ns='http://www.w3.org/2000/svg';
  const svg=doc.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','2');
  svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('focusable','false');
  for(const d of serviceGlyphs[key]||[]){
    const path=doc.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path);
  }
  wrap.append(svg);
  return wrap;
};
const mount=(pane,onLayoutChange=()=>{},onSelection=()=>{})=>{
  const get=id=>pane.querySelector('#'+id);
  const input=get('veiGeoInput'),matches=get('veiGeoMatches'),selected=get('veiGeoSelected'),results=get('veiGeoResults');
  if(!input||!results)return;
  const make=(tag,cls,value)=>{const el=pane.ownerDocument.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;};
  const render=(entry)=>{
    results.replaceChildren();
    if(entry&&specialMap.has(entry[0])){
      results.append(make('p','vei-service-alert','Området ligger utenfor den ordinære norske kommuneinndelingen. Bruk gjeldende oppslag for Svalbard eller Jan Mayen.'));
      onLayoutChange();return;
    }
    if(!entry){onLayoutChange();return;}
    for(const [key,title] of services){
      const data=geo.entries[entry[0]]?.[key];
      const card=make('article','vei-service');card.dataset.service=key;
      const head=make('div','vei-service-header');
      const labels=make('div','vei-service-labels');
      if(title)labels.append(make('h3','vei-service-label',title));
      if(data){
        const name=key==='fire'?(fireNames.get(data.name)||data.name):data.name;
        labels.append(make(title?'p':'h3','vei-service-name',name));
      }else{
        labels.append(make('p','vei-unverified','Tilhørighet ikke verifisert.'));
      }
      head.append(serviceIcon(pane.ownerDocument,key),labels);card.append(head);
      if(data?.extra)card.append(make('p','vei-service-alert',data.extra));
      results.append(card);
    }
    onLayoutChange();
  };
  // En manglende eller feil registerfil skal aldri gi et skjult, låst søk
  // eller resultater fra et ufullstendig register.
  const error=get('veiGeoError'), status=get('veiGeoStatus');
  const problems=dataProblems;
  input.disabled=false;
  if(problems.length){
    input.disabled=true;
    const message='Register kunne ikke lastes: '+problems.join(', ')+'. Kopier alle filene fra siste ZIP og oppdater siden (Ctrl+F5). Oppslag er ikke tilgjengelig før filene er på plass.';
    if(error){error.textContent=message;error.hidden=false;input.setAttribute('aria-describedby','veiGeoError');}
    if(status){status.textContent=message;status.hidden=false;}
    const clear=()=>{input.value='';input.dataset.selected='false';selected.textContent='';matches.replaceChildren();results.replaceChildren();onSelection(null,'clear');};
    results.replaceChildren();
    return {clear};
  }
  if(error){error.hidden=true;input.removeAttribute('aria-describedby');}

  let lastSelection=null;
  const show=(entry,reason='select')=>{lastSelection=entry;onSelection(entry,reason);render(entry);};
  const ctrl=bindGeography({input,matches,selected,onSelect:show,onLayoutChange});
  get('veiGeoShow')?.addEventListener('click',()=>{if(lastSelection)show(lastSelection);});
  if(status){
    status.textContent='';status.hidden=true;
    if(CONFIG.needsCalendarReview()){status.textContent='Tid for ny kontroll av kommuneregisteret mot gjeldende kilder.';status.hidden=false;}
  }
  render(null);
  return ctrl;
};
window.OPSIXKommune={mount,bindSearch,search,exact,findGeography,bindGeography};
})();

/* OPSIX Veiviseren – separat oppslagsmodul. Kjøres i hovedvinduet og følger DOM inn i PiP. */
(() => {
'use strict';
const DATA = window.OPSIX_VEIVISER_DATA;
const CONFIG = window.OPSIXVeiviserConfig;
const placeCollator = new Intl.Collator('nb-NO');
// Behold kolonneindeksen fra kildematrisen; sorter bare visningen.
const orderedPlaces = m => m.places.map((name,i)=>({name,i})).sort((a,b)=>placeCollator.compare(a.name,b.name));
// Sorter hele radobjekter, bare ved visning. Kolonner, rad-ID og merknader
// fra den offisielle matrisen beholdes i opprinnelig struktur.
const specialtyName = row => CONFIG?.config.display.specialtyNames[row.name] || row.name;
const orderedRows = m => [...m.rows].sort((a,b)=>placeCollator.compare(specialtyName(a),specialtyName(b)));
const displayHospital=(key,hospital)=>CONFIG?.config.display.hospitalNames[key]||hospital.name;
const validData = d => !!CONFIG?.matrixValid(d);
const dayInOslo = (date=new Date())=>Number(new Intl.DateTimeFormat('nb-NO',{day:'numeric',timeZone:'Europe/Oslo'}).format(date));
const dayToPlace = day=>Array.isArray(DATA?.oslo?.birthdays)?DATA.oslo.birthdays.findIndex(days=>Array.isArray(days)&&days.includes(Number(day))):-1;
const mountCore = (pane, onLayoutChange)=>{
  if(!pane) return;
  const get=id=>pane.querySelector('#'+id);
  const mode=get('veiMode'), place=get('veiPlace'), day=get('veiDay');
  const placeWrap=get('veiPlaceWrap'), today=get('veiToday'), birthShow=get('veiBirthShow'), municipalWrap=get('veiMunicipalityWrap');
  const municipalInput=get('veiMunicipalityInput'), municipalMatches=get('veiMunicipalityMatches'), municipalSelected=get('veiMunicipalitySelected');
  const modeButtons=[...pane.querySelectorAll('[data-vei-mode]')];
  let municipalityIndex=-1, municipalCtrl=null, geoCtrl=null;
  const areaInfo=get('veiAreaInfo'), results=get('veiResults'), count=get('veiCount');
  const version=get('veiVersion'), birthWrap=get('veiBirthWrap');
  const reset=get('veiReset'), sourceStatus=get('veiSourceStatus');
  const answerTitle=get('veiAnswerTitle'), answerContext=get('veiAnswerContext');
  const answerMatrix=get('veiAnswerMatrix'), answerGeo=get('veiAnswerGeo'), answerEmpty=get('veiAnswerEmpty');
  const geoControls=get('veiGeoControls'), matrixControls=get('veiMatrixControls'), geoShow=get('veiGeoShow');
  let activePanel='';
  let currentGeo=null;
  const syncActive=()=>{
    const current=mode.value;
    modeButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(activePanel==='matrix'&&(btn.dataset.veiMode===current||(btn.dataset.veiMode==='bydel'&&['birth','today'].includes(current))))));
    day.dataset.selected=String(!today.checked && Number(day.value)!==dayInOslo());
    place.dataset.selected=String(current==='bydel' && place.value!=='');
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
  const resultPhones=(key,row,region)=>CONFIG?.specialNumbers(region,row.id,key)||[];
  // Alle merknader beholdes uendret, men vises når operatøren åpner den aktuelle raden.
  let openNote=null;
  const addRowNotes=(head,card,notes,rowName,rowId,nums)=>{
    if(!notes.length&&!nums.length)return;
    card.dataset.hasNotes='true';
    const button=make('button','vei-note-toggle');
    button.type='button';
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-label','Informasjon om '+rowName+' – vis');
    const detailId='vei-detail-'+rowId;
    button.setAttribute('aria-controls',detailId);
    button.title=notes.map(note=>note.title).join(' · ')||'Kontaktinformasjon';
    button.append(make('span','vei-note-icon','i'));
    const detail=make('div','vei-row-notes');detail.id=detailId;detail.hidden=true;
    notes.forEach(note=>detail.append(renderNote(note)));
    if(nums.length){
      const phones=make('div','vei-note vei-note-phone');
      phones.append(make('strong','vei-note-title','Spesielle kontaktnumre'));
      const list=make('div','vei-phones');
      nums.forEach(num=>list.append(makePhone(num)));
      phones.append(list);detail.append(phones);
    }
    const close=()=>{
      detail.hidden=true;button.setAttribute('aria-expanded','false');
      button.setAttribute('aria-label','Informasjon om '+rowName+' – vis');
      button.title=notes.map(note=>note.title).join(' · ')||'Kontaktinformasjon';
      card.dataset.noteOpen='false';
      if(openNote?.close===close)openNote=null;
    };
    button.addEventListener('click',()=>{
      if(!detail.hidden){close();onLayoutChange();return;}
      if(openNote)openNote.close();
      detail.hidden=false;button.setAttribute('aria-expanded','true');
      button.setAttribute('aria-label','Informasjon om '+rowName+' – skjul');
      button.title='Skjul informasjon';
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
    syncActive();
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
      const h=make('h3','vei-speciality',specialtyName(row));
      const category=make('p','vei-destination',displayHospital(key,hospital));
      const mentalBirth=isBirth && region==='oslo' && (row.id==='23'||row.id==='24');
      if(mentalBirth)category.prepend(make('span','vei-condition','Kun matriseverdi – avklar særregel: '));
      const destinationBlock=make('div','vei-destination-block');
      destinationBlock.append(category);head.append(h,destinationBlock);card.append(head);
      // Telefonnummer er mottak eller konfereringsnummer som angitt i kilden.
      const nums=resultPhones(key,row,region);
      const notes=row.notes[index].map(noteKey=>m.notes[noteKey]);
      if(mentalBirth)notes.unshift({title:'Kontroller særregler for psykisk helse og rus',color:'sand',text:DATA.common.mental});
      if(region==='oslo'&&(index===9||index===10||index===11)&&key==='Ahus'){
        notes.unshift({title:'Oslo-matrisen',color:'pink',text:'Dette er fordeling etter Oslo-matrisen; se eventuelle avdelingsspesifikke regler i offisiell veiviser.'});
      }
      addRowNotes(head,card,notes,specialtyName(row),row.id,nums);
      results.append(card);
    }
    onLayoutChange();
  };
  const configure=()=>{
    const kind=currentMode(), m=matrix();
    syncActive();
    const ous=['bydel','birth','today'].includes(kind);
    placeWrap.hidden=!ous;
    birthWrap.hidden=!ous;
    municipalWrap.hidden=kind!=='kommune';

    if(kind!==lastMode){
      if(ous && !['bydel','birth','today'].includes(lastMode)){
        place.replaceChildren();addOpt(place,'','Velg bydel');
        orderedPlaces(m).forEach(({name,i})=>addOpt(place,String(i),name));
      }
      if(kind==='kommune'){
        municipalityIndex=-1;municipalCtrl?.clear();
      }
      lastMode=kind;
    }
    if(lastMatrix!==m){lastMatrix=m;setSources();}
    render();
  };
  // Geografisk oppslag initialiseres uavhengig av fordelingsmatrisens data.
  const kommune=window.OPSIXKommune;
  if(kommune?.mount){
    geoCtrl=kommune.mount(pane,onLayoutChange,geoSelection);
  }else{
    const message='Kommuneoppslaget kunne ikke starte. Kontroller at kommuneoppslag.js ligger i samme mappe som index.html.';
    const error=get('veiGeoError');
    if(error){error.textContent=message;error.hidden=false;}
    const kommuneButton=modeButtons.find(btn=>btn.dataset.veiMode==='kommune');
    if(kommuneButton){kommuneButton.disabled=true;kommuneButton.title=message;}
  }
  if(!validData(DATA)){
    sourceStatus.textContent='Fordelingsmatrisen kunne ikke valideres. Kontroller at veiviser-matriser.js og veiviser.js er fra samme versjon. Bruk den offisielle veiviseren inntil feilen er rettet.';
    sourceStatus.hidden=false;
    [place,day,today,birthShow,...modeButtons,municipalInput].forEach(el=>el.disabled=true);
    // Kommuneoppslaget er fortsatt selvstendig ved feil i matrisen.
    const clearUnavailable = () => {
      geoCtrl?.clear(); mode.value=''; place.value=''; municipalInput.value='';
      municipalInput.dataset.selected='false'; municipalMatches.replaceChildren();
      municipalSelected.textContent=''; results.replaceChildren();
      pane.querySelectorAll('.vei-context-info[open]').forEach(x=>x.open=false);
      showPanel(''); onLayoutChange();
    };
    reset.addEventListener('click',clearUnavailable);
    pane.addEventListener('opsix-veiviser-reset',clearUnavailable);
    return;
  }
  sourceStatus.hidden=true;
  put(sourceStatus,'');
  put(get('veiMatrixPriority'),DATA.common.priority);
  put(get('veiMatrixSourceStatus'),CONFIG.config.approval.statusText);
  put(get('veiBirthInfo'),DATA.common.birthday);
  for(let i=1;i<=31;i++)addOpt(day,String(i),String(i).padStart(2,'0')+'.');
  const resetBirth=()=>{today.checked=true;day.value=String(dayInOslo());day.dataset.selected='false';};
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
      if(value==='bydel' || mode.value!=='kommune'){lastMode=''; municipalityIndex=-1;resetBirth();}
    }
    activateMatrix(value);
    if(value==='bydel')place.focus();
    if(value==='kommune')municipalInput.focus();
  }));
  place.addEventListener('change',()=>{mode.value='bydel';resetBirth();showPanel('matrix');configure();});
  const showBirth=()=>{if(!['bydel','birth','today'].includes(currentMode()))return;place.value='';activateMatrix(today.checked?'today':'birth');};
  day.addEventListener('change',()=>{
    today.checked=Number(day.value)===dayInOslo();
    // Endret fødselsdag er et aktivt valg; ikke bruk dato fra kalenderen da.
    showBirth();
  });
  today.addEventListener('change',()=>{
    if(today.checked)day.value=String(dayInOslo());
    if(activePanel==='matrix'&&(mode.value==='birth'||mode.value==='today'))showBirth();
    else syncActive();
  });
  birthShow.addEventListener('click',showBirth);
  const resetMatrix=()=>{
    const wasMatrix=activePanel==='matrix';
    mode.value='';lastMode='';municipalityIndex=-1;place.value='';
    municipalCtrl?.clear();municipalInput.value='';municipalInput.dataset.selected='false';
    municipalMatches.replaceChildren();municipalSelected.textContent='';resetBirth();
    if(wasMatrix)showPanel('');else if(currentGeo)showPanel('geo',currentGeo[1]+' ('+currentGeo[0]+')');else showPanel('');
    pane.querySelectorAll('.vei-context-info[open]').forEach(x=>x.open=false);
    configure();
  };
  const resetAll=()=>{
    geoCtrl?.clear();
    resetMatrix();
    showPanel('');
  };
  reset.addEventListener('click',resetAll);
  pane.addEventListener('opsix-veiviser-reset',resetAll);
  const matrixMunicipalities=orderedPlaces(DATA.ahus).map(({name,i})=>{
    const match=(window.OPSIX_KOMMUNER||[]).find(entry=>entry[1]===name);
    return [match?.[0]||'',name,i];
  });
  municipalCtrl=kommune?.bindSearch({
    input:municipalInput,matches:municipalMatches,selected:municipalSelected,
    entries:matrixMunicipalities,
    alphabetical:true,showSelected:false,
    onSelect(entry,reason){municipalityIndex=entry?entry[2]:-1;if(mode.value==='kommune'&&reason!=='clear'){showPanel('matrix');render();}},
    onLayoutChange,
    emptyText:'Ingen treff i matrisen. Oslo søkes etter bydel. Asker, Bærum og øvrige områder: bruk offisiell veiviser.'
  });
  // Når dagens dato brukes, regnes norsk dato på nytt ved midnatt også uten å åpne panelet på nytt.
  let dayKey=dayInOslo();
  window.setInterval(()=>{const now=dayInOslo();if(now!==dayKey){dayKey=now;if(today.checked)day.value=String(now);if(activePanel==='matrix'&&currentMode()==='today')render();syncActive();}},30000);
  pane.querySelectorAll('.vei-context-info').forEach(info=>info.addEventListener('toggle',onLayoutChange));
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
