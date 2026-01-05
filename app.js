const STORE_KEY="kp_v3_store";
const BEFUNDE=[
  {key:"BF",name:"Ballenhornfäule"},{key:"RO",name:"Rollklaue"},{key:"SCH",name:"Scherenklaue"},{key:"UK",name:"ungleiche Klaue"},
  {key:"DD-M1",name:"Dermatitis Digitalis M1"},{key:"DD-M2",name:"Dermatitis Digitalis M2"},{key:"DD-M3",name:"Dermatitis Digitalis M3"},
  {key:"DD-M4",name:"Dermatitis Digitalis M4"},{key:"DD-M4.1",name:"Dermatitis Digitalis M4.1"},{key:"DD-M0",name:"Dermatitis Digitalis M0"},
  {key:"DS",name:"Doppelte Sohle"},{key:"DUN",name:"Dünne Sohle"},{key:"HK",name:"Hornkluft"},{key:"HS",name:"Hornspalt"},
  {key:"HSA",name:"Hornspalt axial"},{key:"KV",name:"Klauenrehe"},{key:"SBD",name:"Sohlenblutung flächenhaft"},{key:"SBU",name:"Sohlenblutung umschrieben"},
  {key:"SG",name:"Sohlengeschwür"},{key:"WLD",name:"Weiße-Linie-Defekt"},{key:"KF",name:"Klauenfäule"},{key:"UE",name:"Überwuchs"},
  {key:"K",name:"Klotz"},{key:"V",name:"Verband"},{key:"C",name:"Cast"},{key:"X",name:"Sonstiges"},
];
const $=id=>document.getElementById(id);
const screens={start:$("screenStart"),farm:$("screenFarm"),herd:$("screenHerd"),cows:$("screenCows"),entry:$("screenEntry"),reports:$("screenReports"),settings:$("screenSettings")};
const hdrTitle=$("hdrTitle"), hdrSub=$("hdrSub");
const farmList=$("farmList"), farmSearch=$("farmSearch");
const herdChips=$("herdChips"), visitDate=$("visitDate"), trimmer=$("trimmer");
const cowList=$("cowList"), cowSearch=$("cowSearch"), todoBadge=$("todoBadge");
const fileCSV=$("fileCSV"), filePhoto=$("filePhoto");
const cowTitle=$("cowTitle"), cowMeta=$("cowMeta"), findList=$("findList"), findSearch=$("findSearch"), note=$("note");
const fromDate=$("fromDate"), toDate=$("toDate"), recText=$("recText");
const fabbar=$("fabbar");
const modal=$("modal"), modalTitle=$("modalTitle"), modalBody=$("modalBody"), modalFoot=$("modalFoot"), modalClose=$("modalClose");
let donutChart=null;

let state={currentFarmId:null,currentHerd:null,visitDate:null,trimmer:"",currentCowId:null,currentHoof:"VL",currentPart:"ZK",selections:null,lameness:""};

function uuid(){ return crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now(); }
function todayISO(){ const d=new Date(); const z=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`; }
function defaultStore(){ return {farms:[],cows:[],entries:[]}; }
function loadStore(){ try{const raw=localStorage.getItem(STORE_KEY); return raw?Object.assign(defaultStore(),JSON.parse(raw)):defaultStore();}catch{return defaultStore();} }
function saveStore(s){ localStorage.setItem(STORE_KEY, JSON.stringify(s)); }

function showScreen(key){
  Object.values(screens).forEach(el=>el.classList.add("hide"));
  screens[key].classList.remove("hide");
  fabbar.style.display=(key==="entry")?"block":"none";
  const t={start:["Klauenpflege","Betrieb wählen → Herde → Kuh → Klaue → Befund"],farm:["Betrieb","Betrieb auswählen oder anlegen"],herd:["Herde","Gruppe wählen + Datum setzen"],cows:["Klauenpflege","Kuh wählen (Suche, Import, Foto)"],entry:["Erfassen","Klaue wählen → IK/ZK/AK → Befunde antippen"],reports:["Auswertungen","Grafiken + PDF/CSV"],settings:["Einstellungen","Backup, Restore, Daten löschen"]}[key];
  if(t){ hdrTitle.textContent=t[0]; hdrSub.textContent=t[1]; }
}

function validateHolding6(v){ return /^\d{6}$/.test((v||"").trim()); }
function currentFarm(store){ return store.farms.find(f=>f.id===state.currentFarmId)||null; }
function currentCow(store){ return store.cows.find(c=>c.id===state.currentCowId)||null; }

function openModal(title, bodyHTML, buttons){
  modalTitle.textContent=title;
  modalBody.innerHTML=bodyHTML;
  modalFoot.innerHTML="";
  buttons.forEach(b=>{
    const el=document.createElement("div");
    el.className="btn small "+(b.primary?"primary":"");
    el.textContent=b.label;
    el.addEventListener("click", b.onClick);
    modalFoot.appendChild(el);
  });
  modal.style.display="flex";
}
function closeModal(){ modal.style.display="none"; }
modalClose.addEventListener("click", closeModal);
modal.addEventListener("click", e=>{ if(e.target===modal) closeModal(); });

// Farms
function renderFarms(){
  const store=loadStore();
  const q=(farmSearch.value||"").toLowerCase().trim();
  const farms=store.farms.filter(f=>!q||(`${f.holding6} ${(f.name||"")}`).toLowerCase().includes(q)).sort((a,b)=>(a.holding6||"").localeCompare(b.holding6||""));
  farmList.innerHTML="";
  if(!farms.length){ farmList.innerHTML='<div class="item"><div class="meta"><div class="name">Noch kein Betrieb</div><div class="sub">Tippe „+ Betrieb“</div></div></div>'; return; }
  farms.forEach(f=>{
    const el=document.createElement("div");
    el.className="item";
    el.innerHTML=`<div class="avatar">🏠</div><div class="meta"><div class="top"><div class="name">${f.holding6}</div><span class="badge">${(f.name||"").slice(0,22)}</span></div><div class="sub">Tippen zum Auswählen</div></div><div class="right">›</div>`;
    el.addEventListener("click", ()=>{ state.currentFarmId=f.id; saveSession(); renderHerd(); showScreen("herd"); });
    farmList.appendChild(el);
  });
}
function addFarm(){
  openModal("Betrieb hinzufügen", `
    <label>Betriebsnummer (6-stellig)</label><input id="mHolding" inputmode="numeric" placeholder="z.B. 012345" maxlength="6"/>
    <label>Name (optional)</label><input id="mName" placeholder="Betriebsname/Ort"/>
  `,[
    {label:"Abbrechen", onClick: closeModal},
    {label:"Speichern", primary:true, onClick: ()=>{
      const holding=($("mHolding").value||"").replace(/\D/g,"").slice(0,6);
      const name=($("mName").value||"").trim();
      if(!validateHolding6(holding)) return alert("Bitte 6-stellige Betriebsnummer eingeben.");
      const store=loadStore();
      if(store.farms.some(x=>x.holding6===holding)) return alert("Betrieb existiert bereits.");
      store.farms.push({id:uuid(),holding6:holding,name});
      saveStore(store); closeModal(); renderFarms();
    }}
  ]);
}

// Herd
function renderHerd(){
  if(!state.visitDate) state.visitDate=todayISO();
  visitDate.value=state.visitDate;
  trimmer.value=state.trimmer||"";
  [...herdChips.querySelectorAll(".chip")].forEach(ch=>ch.classList.toggle("selected", ch.dataset.herd===state.currentHerd));
}
herdChips.addEventListener("click", e=>{ const chip=e.target.closest(".chip"); if(chip){ state.currentHerd=chip.dataset.herd; saveSession(); renderHerd(); } });
visitDate.addEventListener("change", ()=>{ state.visitDate=visitDate.value; saveSession(); });
trimmer.addEventListener("input", ()=>{ state.trimmer=trimmer.value; saveSession(); });

// Cows
function cowsForCurrent(store){ return store.cows.filter(c=>c.farmId===state.currentFarmId && c.herd===state.currentHerd); }
function cowHasEntryForDate(store,cowId,date){ return store.entries.some(e=>e.cowId===cowId && e.farmId===state.currentFarmId && e.herd===state.currentHerd && e.date===date); }
function renderCows(){
  const store=loadStore();
  const q=(cowSearch.value||"").toLowerCase().trim();
  const cows=cowsForCurrent(store).filter(c=>!q||(`${c.number||""} ${c.name||""} ${c.tag||""}`).toLowerCase().includes(q))
    .sort((a,b)=>(Number(b.number||0)-Number(a.number||0)) || (a.name||"").localeCompare(b.name||""));
  todoBadge.textContent=`${cows.filter(c=>!cowHasEntryForDate(store,c.id,state.visitDate)).length} offen`;
  cowList.innerHTML="";
  if(!cows.length){ cowList.innerHTML='<div class="item"><div class="meta"><div class="name">Noch keine Kühe</div><div class="sub">+ Kuh oder Import CSV</div></div></div>'; return; }
  cows.forEach(c=>{
    const done=cowHasEntryForDate(store,c.id,state.visitDate);
    const el=document.createElement("div"); el.className="item";
    el.innerHTML=`<div class="avatar">${((c.number||c.name||"??")+"").slice(0,2).toUpperCase()}</div>
      <div class="meta"><div class="top"><div class="name">${(c.number||"—")} ${(c.name||"")}</div><span class="badge">${c.tag||""}</span></div><div class="sub">${c.herd||""}</div></div>
      <div class="right"><span class="badge ${done?"good":"todo"}">${done?"erfasst":"offen"}</span>›</div>`;
    el.addEventListener("click", ()=>openEntryForCow(c.id));
    cowList.appendChild(el);
  });
}
function addCow(){
  openModal("Kuh hinzufügen", `
    <label>Kuhnummer</label><input id="mCowNum" inputmode="numeric" placeholder="z.B. 150"/>
    <label>Name (optional)</label><input id="mCowName" placeholder="z.B. LEMA"/>
    <label>Ohrmarke (optional)</label><input id="mCowTag" placeholder="z.B. LU 123.456.789"/>
  `,[
    {label:"Abbrechen", onClick: closeModal},
    {label:"Speichern", primary:true, onClick: ()=>{
      const number=($("mCowNum").value||"").trim();
      const name=($("mCowName").value||"").trim();
      const tag=($("mCowTag").value||"").trim();
      if(!number && !name && !tag) return alert("Bitte mindestens Kuhnummer oder Name eingeben.");
      const store=loadStore();
      store.cows.push({id:uuid(),farmId:state.currentFarmId,herd:state.currentHerd,number,name,tag});
      saveStore(store); closeModal(); renderCows();
    }}
  ]);
}
function parseCSV(text){
  const lines=text.split(/\r?\n/).filter(l=>l.trim().length);
  if(!lines.length) return [];
  const delim=lines[0].includes(";")?";":",";
  const hdr=lines[0].split(delim).map(s=>s.trim().toLowerCase());
  const idx=n=>hdr.indexOf(n);
  const iNum=idx("tiernummer")>=0?idx("tiernummer"):idx("nummer");
  const iName=idx("name");
  const iTag=idx("ohrmarke")>=0?idx("ohrmarke"):idx("tag");
  const rows=[];
  for(let i=1;i<lines.length;i++){
    const cols=lines[i].split(delim).map(s=>s.trim());
    const number=iNum>=0?(cols[iNum]||""):"";
    const name=iName>=0?(cols[iName]||""):"";
    const tag=iTag>=0?(cols[iTag]||""):"";
    if(!number && !name && !tag) continue;
    rows.push({number,name,tag});
  }
  return rows;
}
function importCSV(file){
  const r=new FileReader();
  r.onload=()=>{
    const rows=parseCSV(String(r.result||""));
    if(!rows.length) return alert("CSV leer oder Format unbekannt.");
    const store=loadStore();
    rows.forEach(x=>store.cows.push({id:uuid(),farmId:state.currentFarmId,herd:state.currentHerd,number:x.number,name:x.name,tag:x.tag}));
    saveStore(store); alert(`Import fertig: ${rows.length} Kühe hinzugefügt.`); renderCows();
  };
  r.readAsText(file,"utf-8");
}

// OCR
async function ocrFromImage(file){
  const url=URL.createObjectURL(file);
  try{
    const {data}=await Tesseract.recognize(url,"eng",{tessedit_char_whitelist:"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.- "});
    const text=(data.text||"").replace(/\s+/g," ").trim();
    const m=text.match(/(\d[\d\.\-\s]{5,}\d)/);
    return (m?m[1].replace(/\s+/g,""):text);
  }finally{ URL.revokeObjectURL(url); }
}
function escapeHtml(s){ return String(s).replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escapeAttr(s){ return escapeHtml(s).replace(/"/g,"&quot;"); }

filePhoto.addEventListener("change", async ()=>{
  const file=filePhoto.files?.[0]; if(!file) return;
  try{
    openModal("Ohrmarke erkennen (Beta)", '<div class="hint">Foto wird ausgewertet… (erstes Mal kann länger dauern)</div>', [{label:"Abbrechen", onClick: closeModal}]);
    const result=await ocrFromImage(file);
    closeModal();
    if(!result) return alert("Keine Nummer erkannt.");
    cowSearch.value=result; renderCows();
    openModal("Nummer erkannt", `<div class="hint">Erkannt: <b>${escapeHtml(result)}</b></div><div class="hint" style="margin-top:8px">Kuh mit dieser Ohrmarke anlegen?</div>`, [
      {label:"Nein", onClick: closeModal},
      {label:"Ja", primary:true, onClick: ()=>{
        closeModal();
        openModal("Kuh hinzufügen", `
          <label>Kuhnummer (optional)</label><input id="mCowNum" inputmode="numeric" placeholder="optional"/>
          <label>Name (optional)</label><input id="mCowName" placeholder="optional"/>
          <label>Ohrmarke</label><input id="mCowTag" value="${escapeAttr(result)}"/>
        `,[
          {label:"Abbrechen", onClick: closeModal},
          {label:"Speichern", primary:true, onClick: ()=>{
            const number=($("mCowNum").value||"").trim();
            const name=($("mCowName").value||"").trim();
            const tag=($("mCowTag").value||"").trim();
            const store=loadStore();
            store.cows.push({id:uuid(),farmId:state.currentFarmId,herd:state.currentHerd,number,name,tag});
            saveStore(store); closeModal(); renderCows();
          }}
        ]);
      }}
    ]);
  }catch(err){
    closeModal(); alert("OCR hat nicht geklappt. Tipp: näher ran, gutes Licht. Du kannst auch manuell suchen.");
    console.warn(err);
  }finally{ filePhoto.value=""; }
});

// Entry
function blankSelections(){ const mk=()=>({IK:new Set(),ZK:new Set(),AK:new Set()}); return {VL:mk(),VR:mk(),HL:mk(),HR:mk()}; }
function renderHoofNav(){ document.querySelectorAll("#hoofNav .tab").forEach(t=>t.classList.toggle("selected", t.dataset.hoof===state.currentHoof)); }
function setPart(part){
  state.currentPart=part;
  ["IK","ZK","AK"].forEach(p=>$("chip"+p).classList.toggle("selected", p===part));
  $("partIK").classList.toggle("selected", part==="IK");
  $("partZK").classList.toggle("selected", part==="ZK");
  $("partAK").classList.toggle("selected", part==="AK");
  renderFindList();
}
$("hoofNav").addEventListener("click", e=>{ const tab=e.target.closest(".tab"); if(tab){ state.currentHoof=tab.dataset.hoof; renderHoofNav(); renderFindList(); } });
$("chipIK").addEventListener("click", ()=>setPart("IK"));
$("chipZK").addEventListener("click", ()=>setPart("ZK"));
$("chipAK").addEventListener("click", ()=>setPart("AK"));
$("partIK").addEventListener("click", ()=>setPart("IK"));
$("partZK").addEventListener("click", ()=>setPart("ZK"));
$("partAK").addEventListener("click", ()=>setPart("AK"));

function openEntryForCow(cowId){
  state.currentCowId=cowId; state.currentHoof="VL"; state.currentPart="ZK"; state.selections=blankSelections(); state.lameness=""; note.value="";
  const store=loadStore(); const cow=store.cows.find(c=>c.id===cowId); if(!cow) return alert("Kuh nicht gefunden.");
  cowTitle.textContent=`${cow.number||"—"} ${cow.name||""}`.trim(); cowMeta.textContent=cow.tag||"—";
  renderHoofNav(); setPart(state.currentPart); renderFindList(); showScreen("entry");
}
function toggleFind(key){
  const set=state.selections[state.currentHoof][state.currentPart];
  set.has(key)?set.delete(key):set.add(key);
  renderFindList();
}
function renderFindList(){
  const q=(findSearch.value||"").toLowerCase().trim();
  const filtered=BEFUNDE.filter(b=>!q||(`${b.name} ${b.key}`).toLowerCase().includes(q));
  findList.innerHTML="";
  filtered.forEach(b=>{
    const selected=state.selections[state.currentHoof][state.currentPart].has(b.key);
    const el=document.createElement("div");
    el.className="kachel "+(selected?"selected":"");
    el.innerHTML=`<div class="img">${b.key}</div><div class="txt"><div class="t">${b.name} (${b.key})</div><div class="s">${state.currentHoof} • ${state.currentPart}</div></div><div class="check">${selected?"✓":""}</div>`;
    el.addEventListener("click", ()=>toggleFind(b.key));
    findList.appendChild(el);
  });
}
findSearch.addEventListener("input", renderFindList);
$("btnWholeFoot").addEventListener("click", ()=>{
  const current=state.selections[state.currentHoof][state.currentPart];
  ["IK","ZK","AK"].forEach(p=>{ const t=state.selections[state.currentHoof][p]; current.forEach(k=>t.add(k)); });
  renderFindList();
});
$("btnNoFind").addEventListener("click", ()=>{
  state.selections=blankSelections();
  note.value=(note.value?note.value+"\n":"")+"Ohne Befund (gesund)";
  renderFindList();
});
$("lamYes").addEventListener("click", ()=>{ state.lameness="Ja"; $("lamYes").classList.add("primary"); $("lamNo").classList.remove("primary"); });
$("lamNo").addEventListener("click", ()=>{ state.lameness="Nein"; $("lamNo").classList.add("primary"); $("lamYes").classList.remove("primary"); });

function serializeSelections(sel){
  const out={};
  for(const hoof of ["VL","VR","HL","HR"]){ out[hoof]={}; for(const part of ["IK","ZK","AK"]){ out[hoof][part]=Array.from(sel[hoof][part]); } }
  return out;
}
function getSortedCowIds(store){
  return cowsForCurrent(store).sort((a,b)=>(Number(b.number||0)-Number(a.number||0)) || (a.name||"").localeCompare(b.name||"")).map(c=>c.id);
}
function getNextCowId(store,cowId){ const ids=getSortedCowIds(store); const i=ids.indexOf(cowId); return i>=0?(ids[i+1]||null):null; }
function getPrevCowId(store,cowId){ const ids=getSortedCowIds(store); const i=ids.indexOf(cowId); return i>=0?(ids[i-1]||null):null; }

function saveEntry(goNext=false, goPrev=false){
  const store=loadStore(); const farm=currentFarm(store); const cow=currentCow(store);
  if(!farm||!cow) return alert("Betrieb/Kuh fehlt.");
  if(!state.visitDate) return alert("Datum fehlt.");
  const entry={id:uuid(),createdAt:new Date().toISOString(),farmId:farm.id,holding6:farm.holding6,farmName:farm.name||"",herd:state.currentHerd,date:state.visitDate,trimmer:state.trimmer||"",
    cowId:cow.id,cowNumber:cow.number||"",cowName:cow.name||"",tag:cow.tag||"",lameness:state.lameness||"",data:serializeSelections(state.selections),note:note.value||""};
  store.entries=store.entries.filter(e=>!(e.cowId===cow.id && e.farmId===farm.id && e.herd===state.currentHerd && e.date===state.visitDate));
  store.entries.push(entry); saveStore(store);

  if(goNext){ const next=getNextCowId(store,cow.id); if(next) return openEntryForCow(next); return alert("Keine nächste Kuh in dieser Herde."); }
  if(goPrev){ const prev=getPrevCowId(store,cow.id); if(prev) return openEntryForCow(prev); return alert("Keine vorherige Kuh."); }
  renderCows(); showScreen("cows");
}
$("btnSave").addEventListener("click", ()=>saveEntry(false,false));
$("btnSaveNext").addEventListener("click", ()=>saveEntry(true,false));
// Wunsch: Button zurück zur vorherigen Kuh
$("btnBackCow").addEventListener("click", ()=>saveEntry(false,true));
$("btnBackList").addEventListener("click", ()=>{ renderCows(); showScreen("cows"); });

// Reports
function withinRange(dateStr, from, to){
  if(!from && !to) return true;
  const d=new Date(dateStr), f=from?new Date(from):new Date("2000-01-01"), t=to?new Date(to):new Date("2099-12-31");
  return d>=f && d<=t;
}
function entriesForCurrentFarm(store){ return store.entries.filter(e=>e.farmId===state.currentFarmId && e.herd===state.currentHerd); }
function flattenFindings(entry){
  const keys=[];
  for(const hoof of ["VL","VR","HL","HR"]){ for(const part of ["IK","ZK","AK"]){ (entry.data?.[hoof]?.[part]||[]).forEach(k=>keys.push(k)); } }
  return keys;
}
function recommend(entries){
  if(!entries.length) return "Noch keine Daten für diesen Betrieb/Herde.";
  const counts={}; let total=0;
  entries.forEach(e=>{ flattenFindings(e).forEach(k=>{ counts[k]=(counts[k]||0)+1; total++; }); });
  const lRate=entries.filter(e=>e.lameness==="Ja").length/entries.length;
  const mort=(counts["DD-M2"]||0)+(counts["DD-M1"]||0)+(counts["DD-M3"]||0)+(counts["DD-M4"]||0);
  const lines=[];
  if(total && mort/total>=0.20) lines.push("• Mortellaro/DD häufig → Hygiene, trockene Laufgänge, ggf. Fußbad.");
  if((counts["SG"]||0)>=5) lines.push("• Sohlengeschwür auffällig → Liegekomfort/Bettung prüfen, Rutschigkeit reduzieren.");
  if((counts["WLD"]||0)>=5) lines.push("• Weiße-Linie-Defekte → Laufflächen/Drehpunkte prüfen.");
  if((counts["KF"]||0)>=3) lines.push("• Klauenfäule → Nässe/Hygiene prüfen, Behandlung nach Befund.");
  if((counts["UE"]||0)>=8) lines.push("• Überwuchs häufig → Pflegeintervall & Abrieb prüfen.");
  if(lRate>=0.10) lines.push("• Lahmheitsquote hoch → schmerzhafte Läsionen priorisieren + Stallmanagement anpassen.");
  if(!lines.length) lines.push("Keine Auffälligkeiten nach Regeln erkannt.");
  return lines.join("\n");
}
function buildDonut(){
  const store=loadStore();
  const all=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  const total=all.length;
  const withFind=all.filter(e=>flattenFindings(e).length>0).length;
  const healthy=total-withFind;
  if(donutChart) donutChart.destroy();
  donutChart=new Chart($("chartDonut"),{type:"doughnut",data:{labels:["mit Befund","gesund"],datasets:[{data:[withFind,healthy]}]},options:{plugins:{legend:{position:"bottom"}},cutout:"70%"}});
  recText.textContent=recommend(all);
}
async function exportPDF(){
  const store=loadStore(); const farm=currentFarm(store); if(!farm) return alert("Betrieb fehlt.");
  const entries=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  const {jsPDF}=window.jspdf; const doc=new jsPDF({unit:"pt",format:"a4"});
  const m=40; let y=50;
  doc.setFont("helvetica","bold"); doc.setFontSize(18); doc.text("Betriebsbericht – Klauenbefunde", m, y); y+=24;
  doc.setFont("helvetica","normal"); doc.setFontSize(12);
  doc.text(`Betriebsnummer: ${farm.holding6}`, m, y); y+=16;
  if(farm.name){ doc.text(`Betrieb: ${farm.name}`, m, y); y+=16; }
  doc.text(`Herde: ${state.currentHerd||"—"}`, m, y); y+=16;
  doc.text(`Zeitraum: ${fromDate.value||"—"} bis ${toDate.value||"—"}`, m, y); y+=16;
  doc.text(`Tiere dokumentiert: ${entries.length}`, m, y); y+=22;
  doc.setFont("helvetica","bold"); doc.text("Handlungsempfehlung", m, y); y+=14;
  doc.setFont("helvetica","normal");
  const rec=doc.splitTextToSize(recommend(entries), 520);
  doc.text(rec, m, y); y+=rec.length*14+10;
  doc.setFont("helvetica","bold"); doc.text("Letzte Einträge", m, y); y+=14;
  doc.setFont("helvetica","normal");
  entries.slice(-25).forEach(e=>{ if(y>760){ doc.addPage(); y=50; } doc.text(`${e.date}  ${e.cowNumber||""} ${e.cowName||""}  Lahm:${e.lameness||"—"}`, m, y); y+=14; });
  doc.save(`Betriebsbericht_${farm.holding6}_${state.currentHerd||""}.pdf`);
}
function exportCSV(){
  const store=loadStore(); const farm=currentFarm(store); if(!farm) return alert("Betrieb fehlt.");
  const entries=entriesForCurrentFarm(store).filter(e=>withinRange(e.date, fromDate.value, toDate.value));
  const header=["Datum","Betriebsnr","Betrieb","Herde","Kuhnr","Name","Ohrmarke","Lahmheit","VL","VR","HL","HR","Notiz","Klauenpfleger"];
  const lines=[header.join(";")];
  const fmt=(e,hoof)=>["IK","ZK","AK"].map(p=>`${p}:${(e.data?.[hoof]?.[p]||[]).join(",")}`).join(" | ");
  entries.forEach(e=>{
    const row=[e.date,farm.holding6,farm.name||"",e.herd||"",e.cowNumber||"",e.cowName||"",e.tag||"",e.lameness||"",fmt(e,"VL"),fmt(e,"VR"),fmt(e,"HL"),fmt(e,"HR"),(e.note||"").replace(/\n/g," "),e.trimmer||""].map(v=>String(v??"").replace(/;/g,","));
    lines.push(row.join(";"));
  });
  const blob=new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`Klauenpflege_${farm.holding6}_${state.currentHerd||""}.csv`; a.click(); URL.revokeObjectURL(url);
}

// Settings
$("btnBackup").addEventListener("click", ()=>{
  const store=loadStore(); const blob=new Blob([JSON.stringify(store,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`Klauenpflege_Backup_${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(url);
});
$("btnRestore").addEventListener("click", ()=>$("fileJSON").click());
$("fileJSON").addEventListener("change", ()=>{
  const file=$("fileJSON").files?.[0]; if(!file) return;
  const r=new FileReader();
  r.onload=()=>{ try{ saveStore(JSON.parse(String(r.result||""))); alert("Restore fertig."); init(); } catch{ alert("Ungültige JSON."); } };
  r.readAsText(file,"utf-8"); $("fileJSON").value="";
});
$("btnWipe").addEventListener("click", ()=>{ if(confirm("Wirklich ALLE Daten löschen?")){ localStorage.removeItem(STORE_KEY); localStorage.removeItem("kp_v3_session"); alert("Gelöscht."); init(); } });

// Nav bindings
$("goDoc").addEventListener("click", ()=>{ showScreen("farm"); renderFarms(); });
$("goReports").addEventListener("click", ()=>{ showScreen("reports"); buildDonut(); });
$("goSettings").addEventListener("click", ()=>{ showScreen("settings"); });
$("btnHome").addEventListener("click", ()=>showScreen("start"));
$("btnMenu").addEventListener("click", ()=>showScreen("start"));
$("btnAddFarm").addEventListener("click", addFarm);
farmSearch.addEventListener("input", renderFarms);

$("btnToCows").addEventListener("click", ()=>{
  if(!state.currentFarmId) return alert("Bitte Betrieb auswählen.");
  if(!state.currentHerd) return alert("Bitte Herde auswählen.");
  if(!visitDate.value) return alert("Bitte Datum wählen.");
  state.visitDate=visitDate.value; state.trimmer=trimmer.value||""; saveSession();
  showScreen("cows"); renderCows();
});
$("btnAddCow").addEventListener("click", ()=>{ if(!state.currentHerd) return alert("Bitte zuerst Herde wählen."); addCow(); });
$("btnImportCSV").addEventListener("click", ()=>fileCSV.click());
fileCSV.addEventListener("change", ()=>{ const f=fileCSV.files?.[0]; if(f) importCSV(f); fileCSV.value=""; });
$("btnScanTag").addEventListener("click", ()=>filePhoto.click());
cowSearch.addEventListener("input", renderCows);
fromDate.addEventListener("change", buildDonut);
toDate.addEventListener("change", buildDonut);
$("btnExportPDF").addEventListener("click", exportPDF);
$("btnExportCSV").addEventListener("click", exportCSV);

// Session
function loadSession(){ try{ const raw=localStorage.getItem("kp_v3_session"); if(raw) Object.assign(state, JSON.parse(raw)); }catch{} }
function saveSession(){ localStorage.setItem("kp_v3_session", JSON.stringify({currentFarmId:state.currentFarmId,currentHerd:state.currentHerd,visitDate:state.visitDate,trimmer:state.trimmer})); }

function init(){
  loadSession();
  if(!state.visitDate) state.visitDate=todayISO();
  visitDate.value=state.visitDate;
  trimmer.value=state.trimmer||"";
  renderHerd();
  showScreen("start");
  if("serviceWorker" in navigator){ navigator.serviceWorker.register("./sw.js").catch(()=>{}); }
}
init();
