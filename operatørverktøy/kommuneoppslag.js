/* OPSIX kommuneoppslag. Lokalt oppslag uten nettverkskall eller lagring av søk. */
(()=>{
'use strict';
const CONFIG=window.OPSIXVeiviserConfig;
const rawEntries=Array.isArray(window.OPSIX_KOMMUNER)?window.OPSIX_KOMMUNER:[];
const rawGeo=window.OPSIX_GEODATA;
const rawPostcodes=Array.isArray(window.OPSIX_POSTNUMMER)?window.OPSIX_POSTNUMMER:[];
const dataProblems=CONFIG?.geoProblems(rawEntries,rawGeo,rawPostcodes)||['veiviser-konfig.js'];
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
    get('veiGeoReset')?.addEventListener('click',()=>{clear();input.focus();});
    results.replaceChildren();
    return {clear};
  }
  if(error){error.hidden=true;input.removeAttribute('aria-describedby');}

  let lastSelection=null;
  const show=(entry,reason='select')=>{lastSelection=entry;onSelection(entry,reason);render(entry);};
  const ctrl=bindGeography({input,matches,selected,onSelect:show,onLayoutChange});
  get('veiGeoShow')?.addEventListener('click',()=>{if(lastSelection)show(lastSelection);});
  get('veiGeoReset')?.addEventListener('click',()=>{ctrl.clear();input.focus();});
  if(status){
    status.textContent='';status.hidden=true;
    if(CONFIG.needsCalendarReview()){status.textContent='Tid for ny kontroll av kommuneregisteret mot gjeldende kilder.';status.hidden=false;}
  }
  render(null);
  return ctrl;
};
window.OPSIXKommune={mount,bindSearch,search,exact,findGeography,bindGeography};
})();
