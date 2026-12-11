const $=id=>document.getElementById(id);
const today=new Date();
$("date").textContent=today.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
const dayKey=today.toISOString().slice(0,10);
let state=JSON.parse(localStorage.getItem("tondot")||"{}");
if(state.day!==dayKey){state={day:dayKey,action:"",actionDone:false,tasks:state.tasks||[],note:state.note||"",history:state.history||[]};}
if(!Array.isArray(state.history))state.history=[];
function save(){localStorage.setItem("tondot",JSON.stringify(state));}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function logHistory(type,text){
  state.history.unshift({id:uid(),date:dayKey,type:type,text:text,archived:false});
  if(state.history.length>5000)state.history.length=5000;
}
function unlogHistory(type,text){
  const i=state.history.findIndex(h=>h.date===dayKey&&h.type===type&&h.text===text&&!h.archived);
  if(i>=0)state.history.splice(i,1);
}
function renderAction(){
  $("actionText").textContent=state.action||"Pas encore d'action choisie.";
  $("actionText").style.textDecoration=state.actionDone?"line-through":"none";
  $("actionDone").textContent=state.actionDone?"↩️ Remettre en cours":"✅ Action terminée";
}
$("actionSave").onclick=()=>{const v=$("actionInput").value.trim();if(v){state.action=v;state.actionDone=false;$("actionInput").value="";save();renderAction();}};
$("actionDone").onclick=()=>{
  state.actionDone=!state.actionDone;
  if(state.actionDone&&state.action)logHistory("action",state.action);
  if(!state.actionDone&&state.action)unlogHistory("action",state.action);
  save();renderAction();renderAll();
};
function renderTasks(){
  const ul=$("taskList");ul.replaceChildren();
  $("taskEmpty").style.display=state.tasks.length?"none":"block";
  state.tasks.forEach((t,i)=>{
    const li=document.createElement("li");if(t.done)li.className="done";
    const c=document.createElement("button");c.className="check";c.setAttribute("aria-label","terminer");
    c.onclick=()=>{
      t.done=!t.done;
      if(t.done)logHistory("tâche",t.text);else unlogHistory("tâche",t.text);
      save();renderTasks();renderAll();
    };
    const s=document.createElement("span");s.className="txt";s.textContent=t.text;
    const d=document.createElement("button");d.className="del";d.textContent="✕";d.setAttribute("aria-label","supprimer");
    d.onclick=()=>{state.tasks.splice(i,1);save();renderTasks();};
    li.append(c,s,d);ul.appendChild(li);
  });
  const done=state.tasks.filter(t=>t.done).length,total=state.tasks.length;
  $("progressBar").style.width=total?Math.round(done/total*100)+"%":"0%";
  $("progressText").textContent=total?done+" / "+total+" tâches terminées":"";
}
$("taskAdd").onclick=()=>{const v=$("taskInput").value.trim();if(v){state.tasks.push({text:v,done:false});$("taskInput").value="";save();renderTasks();}};
$("taskInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("taskAdd").click();});
$("noteInput").value=state.note||"";
$("noteInput").addEventListener("input",e=>{state.note=e.target.value;save();});
/* ===== Historique, calendrier, statistiques ===== */
let calCursor=new Date(today.getFullYear(),today.getMonth(),1);
let selectedDay=null;
let showArchived=false;
function entriesFor(dateStr){return state.history.filter(h=>h.date===dateStr);}
function activeDays(){return new Set(state.history.map(h=>h.date));}
function computeStats(){
  const now=new Date(dayKey+"T12:00:00");
  const weekStart=new Date(now);weekStart.setDate(now.getDate()-((now.getDay()+6)%7));
  const monthPrefix=dayKey.slice(0,7);
  const week=state.history.filter(h=>new Date(h.date+"T12:00:00")>=weekStart).length;
  const month=state.history.filter(h=>h.date.slice(0,7)===monthPrefix).length;
  const days=activeDays();
  let streak=0;const cur=new Date(now);
  if(!days.has(dayKey))cur.setDate(cur.getDate()-1);
  while(days.has(cur.toISOString().slice(0,10))){streak++;cur.setDate(cur.getDate()-1);}
  return{week:week,month:month,streak:streak,total:state.history.length};
}
function renderStats(){
  const s=computeStats();
  $("statWeek").textContent=s.week;
  $("statMonth").textContent=s.month;
  $("statStreak").textContent=s.streak+(s.streak>1?" jours":" jour");
  $("statTotal").textContent=s.total;
}
function renderCalendar(){
  const y=calCursor.getFullYear(),m=calCursor.getMonth();
  $("calTitle").textContent=calCursor.toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
  const grid=$("calGrid");grid.replaceChildren();
  ["L","M","M","J","V","S","D"].forEach(d=>{const s=document.createElement("span");s.className="cal-head";s.textContent=d;grid.appendChild(s);});
  const first=new Date(y,m,1);const offset=(first.getDay()+6)%7;
  const daysInMonth=new Date(y,m+1,0).getDate();
  const active=activeDays();
  for(let i=0;i<offset;i++){const s=document.createElement("span");grid.appendChild(s);}
  for(let d=1;d<=daysInMonth;d++){
    const ds=y+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
    const b=document.createElement("button");b.className="cal-day";b.textContent=d;
    if(active.has(ds))b.classList.add("active");
    if(ds===dayKey)b.classList.add("today");
    if(ds===selectedDay)b.classList.add("selected");
    b.onclick=()=>{selectedDay=(selectedDay===ds?null:ds);renderAll();};
    grid.appendChild(b);
  }
}
$("calPrev").onclick=()=>{calCursor.setMonth(calCursor.getMonth()-1);renderCalendar();};
$("calNext").onclick=()=>{calCursor.setMonth(calCursor.getMonth()+1);renderCalendar();};
function renderHistory(){
  const q=$("searchInput").value.trim().toLowerCase();
  const list=$("historyList");list.replaceChildren();
  let items=state.history.filter(h=>showArchived?h.archived:!h.archived);
  if(selectedDay)items=items.filter(h=>h.date===selectedDay);
  if(q)items=items.filter(h=>h.text.toLowerCase().includes(q));
  $("historyEmpty").style.display=items.length?"none":"block";
  $("historyEmpty").textContent=showArchived?"Aucune entrée archivée.":"Aucune entrée pour le moment. Termine une action ou une tâche pour commencer ton historique.";
  $("filterInfo").textContent=selectedDay?("Jour sélectionné : "+new Date(selectedDay+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})+" — touche le jour à nouveau pour tout afficher."):"";
  let lastDate="";
  items.forEach(h=>{
    if(h.date!==lastDate){
      lastDate=h.date;
      const hd=document.createElement("p");hd.className="hist-day";
      hd.textContent=new Date(h.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
      list.appendChild(hd);
    }
    const li=document.createElement("li");
    const s=document.createElement("span");s.className="txt";
    s.textContent=(h.type==="action"?"🎯 ":"✅ ")+h.text;
    const arch=document.createElement("button");arch.className="del";arch.textContent=h.archived?"↩️":"🗄️";
    arch.setAttribute("aria-label",h.archived?"restaurer":"archiver");
    arch.onclick=()=>{h.archived=!h.archived;save();renderAll();};
    const del=document.createElement("button");del.className="del";del.textContent="✕";del.setAttribute("aria-label","supprimer");
    del.onclick=()=>{
      if(!confirm("Supprimer définitivement cette entrée ?\n\n« "+h.text+" »"))return;
      state.history=state.history.filter(x=>x.id!==h.id);save();renderAll();
    };
    li.append(s,arch,del);list.appendChild(li);
  });
}
$("searchInput").addEventListener("input",renderHistory);
$("archiveToggle").onclick=()=>{
  showArchived=!showArchived;
  $("archiveToggle").textContent=showArchived?"📋 Voir l'historique actif":"🗄️ Voir les archives";
  renderHistory();
};
function renderAll(){renderStats();renderCalendar();renderHistory();}
renderAction();renderTasks();renderAll();
/* ===== Sauvegarde ===== */
function validHistory(h){
  if(h===undefined)return true;
  if(!Array.isArray(h)||h.length>5000)return false;
  return h.every(e=>e&&typeof e.id==="string"&&typeof e.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&(e.type==="action"||e.type==="tâche")&&typeof e.text==="string"&&e.text.length<=500&&typeof e.archived==="boolean");
}
function validBackup(d){
  if(!d||typeof d!=="object"||Array.isArray(d))return false;
  if(d.app!=="TON-DOT")return false;
  if(typeof d.action!=="string"||d.action.length>500)return false;
  if(typeof d.note!=="string"||d.note.length>20000)return false;
  if(!Array.isArray(d.tasks)||d.tasks.length>500)return false;
  if(!d.tasks.every(t=>t&&typeof t.text==="string"&&t.text.length<=500&&typeof t.done==="boolean"))return false;
  return validHistory(d.history);
}
function backupMsg(t){$("backupMsg").textContent=t;}
$("exportBtn").onclick=()=>{
  const data={app:"TON-DOT",version:3,exportedAt:new Date().toISOString(),day:state.day,action:state.action,actionDone:!!state.actionDone,tasks:state.tasks,note:state.note,history:state.history};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download="ton-dot-sauvegarde-"+dayKey+".json";
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  backupMsg("✅ Sauvegarde téléchargée : action, "+state.tasks.length+" tâche(s), note et "+state.history.length+" entrée(s) d'historique incluses.");
};
$("importBtn").onclick=()=>$("importFile").click();
$("importFile").addEventListener("change",e=>{
  const f=e.target.files[0];e.target.value="";
  if(!f)return;
  if(f.size>1048576){backupMsg("⛔ Fichier refusé : trop volumineux (1 Mo maximum). Tes données actuelles sont intactes.");return;}
  f.text().then(txt=>{
    let d;
    try{d=JSON.parse(txt);}catch(err){backupMsg("⛔ Fichier refusé : ce n'est pas un JSON valide. Tes données actuelles sont intactes.");return;}
    if(!validBackup(d)){backupMsg("⛔ Fichier refusé : ce n'est pas une sauvegarde TON-DOT valide. Tes données actuelles sont intactes.");return;}
    const hasHistory=Array.isArray(d.history);
    const ok=confirm("Remplacer tes données actuelles par cette sauvegarde ?\n\nAction : « "+(d.action||"—")+" »\nTâches : "+d.tasks.length+"\nHistorique : "+(hasHistory?d.history.length+" entrée(s)":"absent (ancienne sauvegarde : ton historique actuel sera conservé)"));
    if(!ok){backupMsg("Import annulé. Tes données actuelles sont intactes.");return;}
    state={day:dayKey,action:d.action,actionDone:!!d.actionDone,tasks:d.tasks.map(t=>({text:t.text,done:t.done})),note:d.note,history:hasHistory?d.history.map(h=>({id:h.id,date:h.date,type:h.type,text:h.text,archived:h.archived})):state.history};
    save();renderAction();renderTasks();renderAll();$("noteInput").value=state.note;
    backupMsg("✅ Sauvegarde restaurée : action, "+state.tasks.length+" tâche(s), note et historique ("+state.history.length+" entrée(s)) récupérés.");
  }).catch(()=>backupMsg("⛔ Impossible de lire ce fichier. Tes données actuelles sont intactes."));
});
if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(()=>{});}
