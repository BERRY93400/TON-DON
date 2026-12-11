const $=id=>document.getElementById(id);
const today=new Date();
$("date").textContent=today.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
const dayKey=today.toISOString().slice(0,10);
let state=JSON.parse(localStorage.getItem("tondot")||"{}");
if(state.day!==dayKey){state={day:dayKey,action:"",actionDone:false,tasks:state.tasks||[],note:state.note||""};}
function save(){localStorage.setItem("tondot",JSON.stringify(state));}
function renderAction(){
  $("actionText").textContent=state.action||"Pas encore d'action choisie.";
  $("actionText").style.textDecoration=state.actionDone?"line-through":"none";
  $("actionDone").textContent=state.actionDone?"↩️ Remettre en cours":"✅ Action terminée";
}
$("actionSave").onclick=()=>{const v=$("actionInput").value.trim();if(v){state.action=v;state.actionDone=false;$("actionInput").value="";save();renderAction();}};
$("actionDone").onclick=()=>{state.actionDone=!state.actionDone;save();renderAction();};
function renderTasks(){
  const ul=$("taskList");ul.replaceChildren();
  $("taskEmpty").style.display=state.tasks.length?"none":"block";
  state.tasks.forEach((t,i)=>{
    const li=document.createElement("li");if(t.done)li.className="done";
    const c=document.createElement("button");c.className="check";c.setAttribute("aria-label","terminer");
    c.onclick=()=>{t.done=!t.done;save();renderTasks();};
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
renderAction();renderTasks();
function validBackup(d){
  if(!d||typeof d!=="object"||Array.isArray(d))return false;
  if(d.app!=="TON-DOT")return false;
  if(typeof d.action!=="string"||d.action.length>500)return false;
  if(typeof d.note!=="string"||d.note.length>20000)return false;
  if(!Array.isArray(d.tasks)||d.tasks.length>500)return false;
  return d.tasks.every(t=>t&&typeof t.text==="string"&&t.text.length<=500&&typeof t.done==="boolean");
}
function backupMsg(t){$("backupMsg").textContent=t;}
$("exportBtn").onclick=()=>{
  const data={app:"TON-DOT",version:2,exportedAt:new Date().toISOString(),day:state.day,action:state.action,actionDone:!!state.actionDone,tasks:state.tasks,note:state.note};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download="ton-dot-sauvegarde-"+dayKey+".json";
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  backupMsg("✅ Sauvegarde téléchargée : action du jour, "+state.tasks.length+" tâche(s) et note incluses.");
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
    const ok=confirm("Remplacer tes données actuelles par cette sauvegarde ?\n\nAction : « "+(d.action||"—")+" »\nTâches : "+d.tasks.length+"\nNote : "+(d.note?d.note.length+" caractères":"vide"));
    if(!ok){backupMsg("Import annulé. Tes données actuelles sont intactes.");return;}
    state={day:dayKey,action:d.action,actionDone:!!d.actionDone,tasks:d.tasks.map(t=>({text:t.text,done:t.done})),note:d.note};
    save();renderAction();renderTasks();$("noteInput").value=state.note;
    backupMsg("✅ Sauvegarde restaurée : action, "+state.tasks.length+" tâche(s) et note récupérées.");
  }).catch(()=>backupMsg("⛔ Impossible de lire ce fichier. Tes données actuelles sont intactes."));
});
if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(()=>{});}
