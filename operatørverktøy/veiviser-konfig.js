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
    if(!validConfig(c))return ['veiviser-konfig.js'];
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
