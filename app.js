/* TON-DOT Finale — assistant personnel 100 % local. Aucun appel réseau applicatif. */
const $=id=>document.getElementById(id);
const today=new Date();
const dayKey=today.toISOString().slice(0,10);
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function addDays(dateStr,n){const d=new Date(dateStr+"T12:00:00");d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);}
function fmtDate(ds){return new Date(ds+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});}
/* ===== État et migration (V2/V3 -> Finale, sans perte) ===== */
function defaultProfile(){return{name:"",domains:"",personal:"",pro:"",minutes:60,morning:"08:00",evening:"20:00",theme:"dark",onboarded:false};}
function migrate(raw){
  const s=(raw&&typeof raw==="object")?raw:{};
  const st={
    version:4,
    day:typeof s.day==="string"?s.day:dayKey,
    action:typeof s.action==="string"?s.action:"",
    actionDone:!!s.actionDone,
    tasks:Array.isArray(s.tasks)?s.tasks.map(t=>({
      id:t.id||uid(),text:String(t.text||""),done:!!t.done,
      priority:["haute","normale","basse"].includes(t.priority)?t.priority:"normale",
      effort:["faible","moyen","élevé"].includes(t.effort)?t.effort:"moyen",
      duration:Number.isFinite(t.duration)?t.duration:0,
      due:typeof t.due==="string"?t.due:"",
      domain:typeof t.domain==="string"?t.domain:"Personnel",
      projectId:typeof t.projectId==="string"?t.projectId:"",
      notes:typeof t.notes==="string"?t.notes:"",
      archived:!!t.archived,postponed:Number.isFinite(t.postponed)?t.postponed:0
    })):[],
    note:typeof s.note==="string"?s.note:"",
    notes:Array.isArray(s.notes)?s.notes:[],
    projects:Array.isArray(s.projects)?s.projects:[],
    history:Array.isArray(s.history)?s.history:[],
    bilans:(s.bilans&&typeof s.bilans==="object")?s.bilans:{},
    memory:Array.isArray(s.memory)?s.memory.filter(x=>typeof x==="string").slice(0,100):[],
    missions:Array.isArray(s.missions)?s.missions:[],
    chatHistory:Array.isArray(s.chatHistory)?s.chatHistory.slice(-200):[],
    profile:Object.assign(defaultProfile(),(s.profile&&typeof s.profile==="object")?s.profile:{})
  };
  if(st.day!==dayKey){st.day=dayKey;st.action="";st.actionDone=false;}
  return st;
}
let state=migrate(JSON.parse(localStorage.getItem("tondot")||"{}"));
function save(){localStorage.setItem("tondot",JSON.stringify(state));}
function applyTheme(){document.documentElement.setAttribute("data-theme",state.profile.theme==="light"?"light":"dark");}
/* ===== Historique ===== */
function logHistory(type,text){
  state.history.unshift({id:uid(),date:dayKey,type:type,text:text,archived:false});
  if(state.history.length>5000)state.history.length=5000;
}
function unlogHistory(type,text){
  const i=state.history.findIndex(h=>h.date===dayKey&&h.type===type&&h.text===text&&!h.archived);
  if(i>=0)state.history.splice(i,1);
}
/* ===== Statistiques (fonctions pures, testables) ===== */
function computeStats(history,dk){
  const now=new Date(dk+"T12:00:00");
  const weekStart=new Date(now);weekStart.setDate(now.getDate()-((now.getDay()+6)%7));
  const week=history.filter(h=>new Date(h.date+"T12:00:00")>=weekStart).length;
  const month=history.filter(h=>h.date.slice(0,7)===dk.slice(0,7)).length;
  const days=new Set(history.map(h=>h.date));
  let streak=0;const cur=new Date(now);
  if(!days.has(dk))cur.setDate(cur.getDate()-1);
  while(days.has(cur.toISOString().slice(0,10))){streak++;cur.setDate(cur.getDate()-1);}
  return{week:week,month:month,streak:streak,total:history.length};
}
function taskStats(tasks,dk){
  const open=tasks.filter(t=>!t.done&&!t.archived);
  return{
    pending:open.length,
    late:open.filter(t=>t.due&&t.due<dk).length,
    postponed:tasks.reduce((a,t)=>a+(t.postponed||0),0),
    doneToday:tasks.filter(t=>t.done).length,
    minutesDone:tasks.filter(t=>t.done).reduce((a,t)=>a+(t.duration||0),0)
  };
}
function projectProgress(p,tasks){
  const steps=p.steps||[];
  const linked=tasks.filter(t=>t.projectId===p.id);
  const total=steps.length+linked.length;
  if(!total)return 0;
  const done=steps.filter(s=>s.done).length+linked.filter(t=>t.done).length;
  return Math.round(done/total*100);
}
function planForGoal(name,horizon){
  const h=Number(horizon)||30;
  const base=[
    "Clarifier le résultat attendu pour « "+name+" »",
    "Lister les ressources et contraintes",
    "Première petite action concrète (15 minutes)",
    "Action principale n°1",
    "Point d'avancement et ajustement",
    "Action principale n°2",
    "Vérifier le résultat et corriger",
    "Finaliser et célébrer le résultat"
  ];
  if(h<=7)return base.slice(0,5);
  if(h>=90)return base.concat(["Bilan à mi-parcours","Relancer l'élan : nouvelle étape","Bilan final et leçons"]);
  return base;
}
/* ===== Navigation ===== */
document.querySelectorAll(".tab").forEach(b=>{
  b.onclick=()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
    document.querySelectorAll(".view").forEach(v=>v.style.display="none");
    $("view-"+b.dataset.view).style.display="block";
    window.scrollTo(0,0);
  };
});
function goView(name){document.querySelector('.tab[data-view="'+name+'"]').click();}
/* ===== Accueil ===== */
$("date").textContent=today.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
function renderAction(){
  $("actionText").textContent=state.action||"Pas encore d'action choisie.";
  $("actionText").style.textDecoration=state.actionDone?"line-through":"none";
  $("actionDone").textContent=state.actionDone?"↩️ Remettre en cours":"✅ Action terminée";
}
$("actionSave").onclick=()=>{const v=$("actionInput").value.trim();if(v){state.action=v;state.actionDone=false;$("actionInput").value="";save();renderAction();renderDashboard();}};
$("actionDone").onclick=()=>{
  state.actionDone=!state.actionDone;
  if(state.actionDone&&state.action)logHistory("action",state.action);
  if(!state.actionDone&&state.action)unlogHistory("action",state.action);
  save();renderAction();renderAll();
};
function renderDashboard(){
  const hour=today.getHours();
  const hello=hour<18?"Bonjour":"Bonsoir";
  $("greeting").textContent=hello+(state.profile.name?" "+state.profile.name:"")+" 👋";
  const ts=taskStats(state.tasks,dayKey);
  const cs=computeStats(state.history,dayKey);
  const totalToday=state.tasks.filter(t=>!t.archived).length+(state.action?1:0);
  const doneToday=state.tasks.filter(t=>t.done&&!t.archived).length+(state.actionDone?1:0);
  $("dayProgressBar").style.width=totalToday?Math.round(doneToday/totalToday*100)+"%":"0%";
  $("dayProgressText").textContent=totalToday?doneToday+" / "+totalToday+" accomplis aujourd'hui":"Définis ton action du jour pour commencer.";
  $("dashStreak").textContent=cs.streak;
  $("dashWeek").textContent=cs.week;
  $("dashLate").textContent=ts.late;
  $("dashGoals").textContent=state.projects.filter(p=>!p.archived).length;
  const prio=state.tasks.filter(t=>!t.done&&!t.archived&&(t.priority==="haute"||(t.due&&t.due<=addDays(dayKey,1)))).slice(0,5);
  const ul=$("dashTasks");ul.replaceChildren();
  $("dashTasksEmpty").style.display=prio.length?"none":"block";
  prio.forEach(t=>{
    const li=document.createElement("li");
    const s=document.createElement("span");s.className="txt";
    s.textContent=(t.priority==="haute"?"⭐ ":"")+"• "+t.text+(t.due?" (échéance "+fmtDate(t.due)+")":"");
    li.appendChild(s);ul.appendChild(li);
  });
  const dl=state.tasks.filter(t=>!t.done&&!t.archived&&t.due&&t.due>=dayKey&&t.due<=addDays(dayKey,7)).sort((a,b)=>a.due<b.due?-1:1).slice(0,5);
  const ul2=$("dashDeadlines");ul2.replaceChildren();
  $("dashDeadlinesEmpty").style.display=dl.length?"none":"block";
  dl.forEach(t=>{
    const li=document.createElement("li");
    const s=document.createElement("span");s.className="txt";
    s.textContent="• "+t.text+" — "+fmtDate(t.due);
    li.appendChild(s);ul2.appendChild(li);
  });
  const ul3=$("dashProjects");ul3.replaceChildren();
  const projs=state.projects.filter(p=>!p.archived).slice(0,4);
  $("dashProjectsEmpty").style.display=projs.length?"none":"block";
  projs.forEach(p=>{
    const li=document.createElement("li");
    const s=document.createElement("span");s.className="txt";
    s.textContent="• "+p.name+" — "+projectProgress(p,state.tasks)+"%";
    li.appendChild(s);ul3.appendChild(li);
  });
  $("bilanInput").value=(state.bilans[dayKey]&&state.bilans[dayKey].text)||"";
}
$("bilanSave").onclick=()=>{
  state.bilans[dayKey]={text:$("bilanInput").value.trim(),at:new Date().toISOString()};
  save();$("bilanMsg").textContent="✅ Bilan enregistré pour aujourd'hui.";
};
/* ===== Actions ===== */
function fillProjectSelects(){
  ["taskProject","noteProject"].forEach(id=>{
    const sel=$(id);const cur=sel.value;sel.replaceChildren();
    const o=document.createElement("option");o.value="";o.textContent="Aucun";sel.appendChild(o);
    state.projects.filter(p=>!p.archived).forEach(p=>{
      const op=document.createElement("option");op.value=p.id;op.textContent=p.name;sel.appendChild(op);
    });
    sel.value=cur;
  });
}
function renderTasks(){
  fillProjectSelects();
  const fs=$("filterStatus").value,fp=$("filterPriority").value,fd=$("filterDomain").value,fdt=$("filterDate").value;
  let items=state.tasks.slice();
  if(fs==="open")items=items.filter(t=>!t.done&&!t.archived);
  else if(fs==="done")items=items.filter(t=>t.done&&!t.archived);
  else if(fs==="late")items=items.filter(t=>!t.done&&!t.archived&&t.due&&t.due<dayKey);
  else if(fs==="archived")items=items.filter(t=>t.archived);
  else items=items.filter(t=>!t.archived);
  if(fp)items=items.filter(t=>t.priority===fp);
  if(fd)items=items.filter(t=>t.domain===fd);
  if(fdt==="today")items=items.filter(t=>t.due===dayKey);
  else if(fdt==="week")items=items.filter(t=>t.due&&t.due>=dayKey&&t.due<=addDays(dayKey,7));
  else if(fdt==="nodue")items=items.filter(t=>!t.due);
  items.sort((a,b)=>({haute:0,normale:1,basse:2}[a.priority]-{haute:0,normale:1,basse:2}[b.priority])||((a.due||"9999")<(b.due||"9999")?-1:1));
  const ul=$("taskList");ul.replaceChildren();
  $("taskEmpty").style.display=items.length?"none":"block";
  items.forEach(t=>{
    const li=document.createElement("li");if(t.done)li.className="done";
    const c=document.createElement("button");c.className="check";c.setAttribute("aria-label","terminer");
    c.onclick=()=>{
      t.done=!t.done;
      if(t.done)logHistory("tâche",t.text);else unlogHistory("tâche",t.text);
      save();renderAll();
    };
    const s=document.createElement("span");s.className="txt";
    const meta=[];
    if(t.priority==="haute")meta.push("⭐ haute");
    if(t.due)meta.push("📅 "+fmtDate(t.due)+(t.due<dayKey&&!t.done?" (en retard)":""));
    if(t.duration)meta.push("⏱️ "+t.duration+" min");
    meta.push(t.domain);
    if(t.postponed)meta.push("reportée ×"+t.postponed);
    s.textContent=t.text+(meta.length?" — "+meta.join(" · "):"");
    const post=document.createElement("button");post.className="del";post.textContent="⏭️";post.setAttribute("aria-label","reporter à demain");
    post.onclick=()=>{t.due=addDays(dayKey,1);t.postponed=(t.postponed||0)+1;save();renderAll();};
    const edit=document.createElement("button");edit.className="del";edit.textContent="✏️";edit.setAttribute("aria-label","modifier");
    edit.onclick=()=>{
      const nt=prompt("Modifier l'action :",t.text);
      if(nt&&nt.trim()){t.text=nt.trim().slice(0,200);save();renderAll();}
    };
    const arch=document.createElement("button");arch.className="del";arch.textContent=t.archived?"↩️":"🗄️";arch.setAttribute("aria-label",t.archived?"restaurer":"archiver");
    arch.onclick=()=>{t.archived=!t.archived;save();renderAll();};
    const del=document.createElement("button");del.className="del";del.textContent="✕";del.setAttribute("aria-label","supprimer");
    del.onclick=()=>{
      if(!confirm("Supprimer définitivement cette action ?\n\n« "+t.text+" »"))return;
      state.tasks=state.tasks.filter(x=>x.id!==t.id);save();renderAll();
    };
    li.append(c,s,post,edit,arch,del);ul.appendChild(li);
  });
  const done=state.tasks.filter(t=>t.done&&!t.archived).length,total=state.tasks.filter(t=>!t.archived).length;
  $("progressBar").style.width=total?Math.round(done/total*100)+"%":"0%";
  $("progressText").textContent=total?done+" / "+total+" actions terminées":"";
}
["filterStatus","filterPriority","filterDomain","filterDate"].forEach(id=>$(id).addEventListener("change",renderTasks));
$("taskAdd").onclick=()=>{
  const v=$("taskInput").value.trim();if(!v)return;
  state.tasks.push({
    id:uid(),text:v.slice(0,200),done:false,
    priority:$("taskPriority").value,effort:$("taskEffort").value,
    duration:Math.min(1440,Math.max(0,parseInt($("taskDuration").value||"0",10)||0)),
    due:$("taskDue").value||"",domain:$("taskDomain").value,
    projectId:$("taskProject").value||"",notes:$("taskNotes").value.trim().slice(0,2000),
    archived:false,postponed:0
  });
  $("taskInput").value="";$("taskNotes").value="";$("taskDuration").value="";$("taskDue").value="";
  save();renderAll();
};
$("taskInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("taskAdd").click();});
$("noteInput").value=state.note||"";
$("noteInput").addEventListener("input",e=>{state.note=e.target.value;save();});
/* ===== Projets et objectifs ===== */
function createProject(withPlan){
  const name=$("projName").value.trim();if(!name)return;
  const horizon=$("projHorizon").value;
  const p={
    id:uid(),name:name.slice(0,200),type:$("projType").value,
    horizon:horizon?Number(horizon):null,
    deadline:$("projDeadline").value||(horizon?addDays(dayKey,Number(horizon)):""),
    domain:$("projDomain").value,
    expected:$("projExpected").value.trim().slice(0,300),
    steps:[],archived:false,createdAt:dayKey
  };
  state.projects.unshift(p);
  if(withPlan){
    planForGoal(p.name,p.horizon).forEach((step,i)=>{
      state.tasks.push({id:uid(),text:step,done:false,priority:i===0?"haute":"normale",effort:"moyen",duration:30,due:addDays(dayKey,Math.min(i*2,(p.horizon||30)-1)),domain:p.domain,projectId:p.id,notes:"Étape du plan automatique pour « "+p.name+" »",archived:false,postponed:0});
    });
  }
  $("projName").value="";$("projExpected").value="";$("projDeadline").value="";
  save();renderAll();
}
$("projAdd").onclick=()=>createProject(false);
$("projPlan").onclick=()=>createProject(true);
function renderProjects(){
  const box=$("projectList");box.replaceChildren();
  const projs=state.projects.filter(p=>!p.archived);
  $("projectEmpty").style.display=projs.length?"none":"block";
  projs.forEach(p=>{
    const div=document.createElement("div");div.className="proj";
    const h=document.createElement("strong");h.textContent="🎯 "+p.name;
    const meta=document.createElement("p");meta.className="empty";
    meta.textContent=(p.type==="professionnel"?"Professionnel":"Personnel")+" · "+p.domain+(p.horizon?" · objectif "+p.horizon+" jours":"")+(p.deadline?" · limite "+fmtDate(p.deadline):"")+(p.expected?"\nRésultat attendu : "+p.expected:"");
    const prog=projectProgress(p,state.tasks);
    const bar=document.createElement("div");bar.className="progress";
    const fill=document.createElement("div");fill.style.width=prog+"%";bar.appendChild(fill);
    const pct=document.createElement("p");pct.className="empty";pct.textContent="Progression : "+prog+"%"+(prog===100?" — objectif atteint 🎉":"");
    const stepsUl=document.createElement("ul");
    (p.steps||[]).forEach((st,i)=>{
      const li=document.createElement("li");if(st.done)li.className="done";
      const c=document.createElement("button");c.className="check";
      c.onclick=()=>{st.done=!st.done;if(st.done)logHistory("tâche","Étape : "+st.text);save();renderAll();};
      const s=document.createElement("span");s.className="txt";s.textContent=st.text;
      li.append(c,s);stepsUl.appendChild(li);
    });
    const linked=state.tasks.filter(t=>t.projectId===p.id&&!t.archived);
    if(linked.length){
      const lp=document.createElement("p");lp.className="empty";
      lp.textContent="Actions liées : "+linked.filter(t=>t.done).length+" / "+linked.length+" terminées (onglet Actions).";
      div.append(h,meta,bar,pct,stepsUl,lp);
    }else div.append(h,meta,bar,pct,stepsUl);
    const row=document.createElement("div");row.className="row";row.style.marginTop="8px";
    const stepIn=document.createElement("input");stepIn.className="action-input";stepIn.placeholder="Nouvelle étape…";stepIn.maxLength=200;
    const stepBtn=document.createElement("button");stepBtn.textContent="+ Étape";
    stepBtn.onclick=()=>{const v=stepIn.value.trim();if(v){p.steps=p.steps||[];p.steps.push({text:v.slice(0,200),done:false});save();renderAll();}};
    row.append(stepIn,stepBtn);div.appendChild(row);
    const actions=document.createElement("div");actions.className="row";actions.style.marginTop="8px";
    const arch=document.createElement("button");arch.className="ghost";arch.textContent="🗄️ Archiver";arch.style.flex="1";
    arch.onclick=()=>{p.archived=true;save();renderAll();};
    const del=document.createElement("button");del.className="ghost";del.textContent="✕ Supprimer";del.style.flex="1";
    del.onclick=()=>{if(!confirm("Supprimer définitivement ce projet ?\n\n« "+p.name+" »"))return;state.projects=state.projects.filter(x=>x.id!==p.id);save();renderAll();};
    actions.append(arch,del);div.appendChild(actions);
    box.appendChild(div);
  });
}
/* ===== Notes et documents ===== */
$("noteAdd").onclick=()=>{
  const title=$("noteTitle").value.trim();const body=$("noteBody").value.trim();
  if(!title&&!body)return;
  state.notes.unshift({id:uid(),title:(title||"Sans titre").slice(0,200),body:body.slice(0,20000),category:$("noteCategory").value,projectId:$("noteProject").value||"",updatedAt:new Date().toISOString()});
  $("noteTitle").value="";$("noteBody").value="";
  save();renderNotes();
};
$("docImportBtn").onclick=()=>$("docFile").click();
$("docFile").addEventListener("change",e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  if(f.size>524288){$("docMsg").textContent="⛔ Document refusé : 512 Ko maximum pour rester dans le stockage local.";return;}
  f.text().then(txt=>{
    state.notes.unshift({id:uid(),title:f.name.slice(0,200),body:txt.slice(0,20000),category:"Autre",projectId:"",updatedAt:new Date().toISOString()});
    save();renderNotes();
    $("docMsg").textContent="✅ Document importé localement : "+f.name+" (lu sur ton appareil, jamais envoyé).";
  }).catch(()=>{$("docMsg").textContent="⛔ Impossible de lire ce document.";});
});
function renderNotes(){
  const q=$("noteSearch").value.trim().toLowerCase();
  const box=$("noteList");box.replaceChildren();
  let items=state.notes.slice();
  if(q)items=items.filter(n=>(n.title+" "+n.body).toLowerCase().includes(q));
  $("noteEmpty").style.display=items.length?"none":"block";
  items.forEach(n=>{
    const div=document.createElement("div");div.className="proj";
    const h=document.createElement("strong");h.textContent="🗒️ "+n.title;
    const meta=document.createElement("p");meta.className="empty";
    const proj=state.projects.find(p=>p.id===n.projectId);
    meta.textContent=n.category+" · "+new Date(n.updatedAt).toLocaleDateString("fr-FR")+(proj?" · projet : "+proj.name:"");
    const body=document.createElement("p");body.className="note-body";body.textContent=n.body;
    const del=document.createElement("button");del.className="ghost";del.textContent="✕ Supprimer";del.style.marginTop="8px";
    del.onclick=()=>{if(!confirm("Supprimer cette note ?\n\n« "+n.title+" »"))return;state.notes=state.notes.filter(x=>x.id!==n.id);save();renderNotes();};
    div.append(h,meta,body,del);box.appendChild(div);
  });
}
$("noteSearch").addEventListener("input",renderNotes);
/* ===== Assistant local (règles, aucune donnée transmise) ===== */
function assistantReply(raw){
  const msg=raw.toLowerCase();
  const open=state.tasks.filter(t=>!t.done&&!t.archived);
  const late=open.filter(t=>t.due&&t.due<dayKey);
  const cs=computeStats(state.history,dayKey);
  let m;
  if(/(organiser|organise|planifier|planifie|semaine|plan)/.test(msg))return organizeReply();
  if(/^(slt|salut|bonjour|bonsoir|hello|coucou|yo|hey)\b/.test(msg.trim())){
    return "Salut "+(state.profile&&state.profile.name?state.profile.name:"")+" ! Je peux t'aider avec tes tâches : dis « résumé », « priorités », « programme de demain », ou pose-moi une question libre si l'IA locale est activée.";
  }
  if(msg.includes("aide")){
    return "Je peux : ajouter une tâche (« ajoute tâche appeler le garage »), terminer (« termine courses »), résumer (« résumé »), préparer demain (« programme de demain »), prioriser (« priorités »), repérer les retards (« tâches en retard »), décomposer un objectif (« décompose objectif lancer mon activité »), compter (« combien de tâches ») et chercher (« recherche sport »). Tout reste sur ton appareil.";
  }
  if((m=msg.match(/(?:ajoute|ajouter|crée|cree|nouvelle tâche|nouvelle tache)\s+(?:tâche\s+|tache\s+)?(.+)/))){
    const text=m[1].trim().slice(0,200);
    state.tasks.push({id:uid(),text:text,done:false,priority:"normale",effort:"moyen",duration:0,due:"",domain:"Personnel",projectId:"",notes:"",archived:false,postponed:0});
    save();renderAll();
    return "✅ Tâche ajoutée : « "+text+" ». Tu peux préciser échéance et priorité dans l'onglet Actions.";
  }
  if((m=msg.match(/(?:termine|terminer|fini|fait)\s+(.+)/))){
    const q=m[1].trim();
    const t=open.find(x=>x.text.toLowerCase().includes(q));
    if(!t)return "Je n'ai pas trouvé de tâche ouverte contenant « "+q+" ».";
    t.done=true;logHistory("tâche",t.text);save();renderAll();
    return "✅ « "+t.text+" » marquée terminée et ajoutée à ton historique.";
  }
  if(msg.includes("résumé")||msg.includes("resume")||msg.includes("bilan")){
    const doneToday=state.history.filter(h=>h.date===dayKey).length;
    return "📋 Résumé : "+doneToday+" accomplissement(s) aujourd'hui, "+open.length+" tâche(s) ouverte(s), "+late.length+" en retard. Série active : "+cs.streak+" jour(s). Cette semaine : "+cs.week+", ce mois : "+cs.month+". Action du jour : "+(state.action?(state.actionDone?"✅ ":"⏳ ")+state.action:"non définie")+".";
  }
  if(msg.includes("demain")||msg.includes("programme")){
    const tomorrow=addDays(dayKey,1);
    const due=open.filter(t=>t.due===tomorrow);
    const prio=open.filter(t=>t.priority==="haute").slice(0,3);
    const mins=state.profile.minutes||60;
    let out="🌅 Programme de demain ("+fmtDate(tomorrow)+"), budget "+mins+" min :\n";
    if(late.length)out+="• D'abord les retards : "+late.slice(0,3).map(t=>t.text).join(", ")+".\n";
    if(due.length)out+="• Échéances demain : "+due.map(t=>t.text).join(", ")+".\n";
    if(prio.length)out+="• Priorités hautes : "+prio.map(t=>t.text).join(", ")+".\n";
    if(!late.length&&!due.length&&!prio.length)out+="• Rien d'urgent : choisis une action principale et une petite tâche facile pour démarrer.\n";
    out+="• Termine par ton bilan du soir dans l'Accueil.";
    return out;
  }
  if(msg.includes("priorité")||msg.includes("priorite")||msg.includes("prioriser")||msg.includes("réorganise")||msg.includes("reorganise")){
    const sorted=open.slice().sort((a,b)=>({haute:0,normale:1,basse:2}[a.priority]-{haute:0,normale:1,basse:2}[b.priority])||((a.due||"9999")<(b.due||"9999")?-1:1)).slice(0,5);
    if(!sorted.length)return "Aucune tâche ouverte à prioriser. Tout est fait 🎉";
    return "⭐ Ordre conseillé :\n"+sorted.map((t,i)=>(i+1)+". "+t.text+(t.due?" (échéance "+fmtDate(t.due)+")":"")+" — priorité "+t.priority+(t.duration?", "+t.duration+" min":"")).join("\n");
  }
  if(msg.includes("retard")||msg.includes("oubli")){
    if(!late.length)return "✅ Aucune tâche en retard. Beau travail.";
    return "⏰ "+late.length+" tâche(s) en retard :\n"+late.map(t=>"• "+t.text+" (échéance "+fmtDate(t.due)+")").join("\n")+"\nTu peux les reporter avec ⏭️ dans l'onglet Actions.";
  }
  if((m=msg.match(/(?:décompose|decompose|plan pour|objectif)\s+(.+)/))){
    const name=m[1].trim().slice(0,120);
    const steps=planForGoal(name,30);
    return "🧩 Plan proposé pour « "+name+" » :\n"+steps.map((s,i)=>(i+1)+". "+s).join("\n")+"\nDis « crée l'objectif » dans l'onglet Projets (bouton plan automatique) pour transformer ces étapes en tâches datées.";
  }
  if(msg.includes("combien")){
    return "Tu as "+open.length+" tâche(s) ouverte(s), "+state.tasks.filter(t=>t.done).length+" terminée(s), "+state.projects.filter(p=>!p.archived).length+" objectif(s) actif(s) et "+state.notes.length+" note(s).";
  }
  if((m=msg.match(/recherche\s+(.+)/))){
    const q=m[1].trim();
    const hits=state.history.filter(h=>h.text.toLowerCase().includes(q));
    const nhits=state.notes.filter(n=>(n.title+" "+n.body).toLowerCase().includes(q));
    return "🔎 « "+q+" » : "+hits.length+" entrée(s) d'historique"+(hits.length?" ("+hits.slice(0,3).map(h=>h.text+" le "+fmtDate(h.date)).join(" ; ")+")":"")+", "+nhits.length+" note(s).";
  }
  if(msg.includes("bonjour")||msg.includes("salut")){
    return "Bonjour"+(state.profile.name?" "+state.profile.name:"")+" 👋 Ton action du jour : "+(state.action||"pas encore définie")+". Dis « résumé » pour le point complet.";
  }
  return "Je n'ai pas compris cette demande. Essaie « aide » pour voir ce que je sais faire (ajouter, terminer, résumé, demain, priorités, retards, décomposer, recherche).";
}
function chatAdd(who,text,persist){
  const log=$("chatLog");
  const div=document.createElement("div");div.className="msg "+who;
  div.textContent=text;log.appendChild(div);log.scrollTop=log.scrollHeight;
  if(persist!==false&&(who==="user"||who==="bot")){
    state.chatHistory.push({who:who,text:String(text).slice(0,2000),date:dayKey});
    if(state.chatHistory.length>200)state.chatHistory=state.chatHistory.slice(-200);
    save();
  }
  return div;
}
function restoreChat(){
  state.chatHistory.forEach(m=>chatAdd(m.who,m.text,false));
}
/* ===== Mémoire contrôlée par l'utilisateur ===== */
function memoryReply(v){
  const low=v.toLowerCase();
  const remember=v.match(/souviens[- ]toi (?:que |de )?(.+)/i)||v.match(/retiens (?:que )?(.+)/i);
  if(remember){
    const fact=remember[1].trim().replace(/[.!]+$/,"");
    if(fact&&!state.memory.includes(fact)){state.memory.push(fact);save();renderMemory();}
    return "🧠 C'est noté dans ta mémoire : « "+fact+" ». Dis « que sais-tu de moi » pour la relire, ou « oublie "+fact+" » pour l'effacer.";
  }
  const forget=v.match(/oublie (.+)/i);
  if(forget){
    const q=forget[1].trim().toLowerCase();
    const before=state.memory.length;
    state.memory=state.memory.filter(f=>!f.toLowerCase().includes(q));
    save();renderMemory();
    return before>state.memory.length?"🧠 Oublié. Il te reste "+state.memory.length+" souvenir(s).":"Je n'ai pas trouvé ce souvenir.";
  }
  if(/(que sais[- ]tu de moi|ta mémoire|tes souvenirs|que retiens[- ]tu)/.test(low)){
    return state.memory.length?"🧠 Voici ce que je retiens de toi :\n"+state.memory.map((f,i)=>(i+1)+". "+f).join("\n"):"🧠 Ma mémoire est vide. Dis « souviens-toi que … » pour m'apprendre quelque chose.";
  }
  return null;
}
function renderMemory(){
  const box=$("memoryList");if(!box)return;
  box.innerHTML="";
  if(!state.memory.length){box.innerHTML='<p class="empty">Aucun souvenir. Dis « souviens-toi que … » dans la discussion.</p>';return;}
  state.memory.forEach((f,i)=>{
    const row=document.createElement("div");row.className="row";
    const span=document.createElement("span");span.style.flex="1";span.textContent=f;
    const del=document.createElement("button");del.className="ghost small";del.textContent="🗑️";
    del.onclick=()=>{state.memory.splice(i,1);save();renderMemory();};
    row.appendChild(span);row.appendChild(del);box.appendChild(row);
  });
}
/* ===== Missions : décomposition en étapes ===== */
function decomposeMission(title){
  const low=title.toLowerCase();
  if(/(site|application|app|logiciel|programme|code)/.test(low))return["Définir le besoin en une phrase","Lister les écrans et fonctions indispensables","Préparer les contenus (textes, images)","Construire une première version simple","Tester sur iPhone et corriger","Publier et vérifier"];
  if(/(voyage|vacances|déplacement)/.test(low))return["Choisir les dates et la destination","Réserver le transport","Réserver l'hébergement","Préparer les documents","Faire la liste des bagages","Planifier les activités jour par jour"];
  if(/(client|vente|entreprise|business|prospect)/.test(low))return["Définir l'offre en une phrase","Identifier 10 prospects précis","Préparer le message de présentation","Envoyer et suivre les réponses","Préparer le devis","Livrer et demander un avis"];
  return["Préciser l'objectif en une phrase","Lister ce qu'il faut pour réussir","Faire la première petite action aujourd'hui","Avancer étape par étape chaque jour","Vérifier le résultat","Clôturer et noter ce qui a marché"];
}
function renderMissions(){
  const box=$("missionList");if(!box)return;
  box.innerHTML="";
  if(!state.missions.length){box.innerHTML='<p class="empty">Aucune mission. Crée-en une ci-dessus : je la décompose en étapes.</p>';return;}
  state.missions.forEach(m=>{
    const card=document.createElement("div");card.className="card";card.style.marginTop="10px";
    const done=m.steps.filter(s=>s.done).length;
    const h=document.createElement("h3");h.textContent="🚀 "+m.title+" ("+done+"/"+m.steps.length+")";card.appendChild(h);
    const bar=document.createElement("div");bar.style.cssText="height:8px;background:var(--muted,#444);border-radius:4px;overflow:hidden;margin:6px 0";
    const fill=document.createElement("div");fill.style.cssText="height:100%;background:#22c55e;width:"+Math.round(done/m.steps.length*100)+"%";
    bar.appendChild(fill);card.appendChild(bar);
    m.steps.forEach((s,i)=>{
      const row=document.createElement("label");row.className="row";row.style.cursor="pointer";
      const cb=document.createElement("input");cb.type="checkbox";cb.checked=s.done;
      cb.onchange=()=>{s.done=cb.checked;save();renderMissions();if(s.done)logHistory("mission","Étape terminée : "+s.text);};
      const span=document.createElement("span");span.textContent=s.text;if(s.done)span.style.textDecoration="line-through";
      row.appendChild(cb);row.appendChild(span);card.appendChild(row);
    });
    const rep=document.createElement("button");rep.className="ghost small";rep.textContent="📋 Rapport";
    rep.onclick=()=>{const txt="Mission : "+m.title+"\nAvancement : "+done+"/"+m.steps.length+" étapes\n"+m.steps.map(s=>(s.done?"✅ ":"⬜ ")+s.text).join("\n");chatAdd("bot",txt);};
    const del=document.createElement("button");del.className="ghost small";del.textContent="🗑️ Supprimer";
    del.onclick=()=>{state.missions=state.missions.filter(x=>x.id!==m.id);save();renderMissions();};
    card.appendChild(rep);card.appendChild(del);
    box.appendChild(card);
  });
}
function detectLang(v){
  if(/[\u0600-\u06FF]/.test(v))return "ar";
  if(/\b(hello|please|thank|what|how|can you|i want|help me|good morning)\b/i.test(v))return "en";
  return "fr";
}

/* ===== LOT 6 : Agent programmeur local (analyse, sans exécution arbitraire) ===== */
function analyzeCode(code,filename){
  const lines=code.split("\n");
  const report=[];
  report.push("📄 "+(filename||"code collé")+" — "+lines.length+" lignes, "+code.length+" caractères");
  const fns=code.match(/function\s+([A-Za-z_$][\w$]*)/g)||[];
  const arrows=code.match(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/g)||[];
  report.push("Fonctions : "+(fns.length+arrows.length)+(fns.length?" ("+fns.slice(0,8).map(f=>f.replace("function ","")).join(", ")+(fns.length>8?"…":"")+")":""));
  const todos=lines.map((l,i)=>({l:l.trim(),n:i+1})).filter(x=>/TODO|FIXME|XXX/.test(x.l));
  report.push("TODO/FIXME : "+todos.length+(todos.length?" — "+todos.slice(0,5).map(t=>"ligne "+t.n).join(", "):""));
  const issues=[];
  lines.forEach((l,i)=>{
    if(/console\.log/.test(l))issues.push("ligne "+(i+1)+" : console.log laissé");
    if(/\beval\s*\(/.test(l))issues.push("ligne "+(i+1)+" : fonction eval dangereuse");
    if(/innerHTML\s*=/.test(l)&&/\+/.test(l))issues.push("ligne "+(i+1)+" : innerHTML concaténé (risque XSS)");
    if(/(api[_-]?key|password|secret|token)\s*[:=]\s*["'][^"']{8,}["']/i.test(l)||/\b(sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,})/.test(l))issues.push("ligne "+(i+1)+" : ⚠️ secret possible en clair — ne jamais publier");
    if(l.length>200)issues.push("ligne "+(i+1)+" : ligne très longue ("+l.length+" car.)");
  });
  const opens=(code.match(/\{/g)||[]).length, closes=(code.match(/\}/g)||[]).length;
  if(opens!==closes)issues.push("Accolades déséquilibrées : "+opens+" ouvrantes / "+closes+" fermantes");
  report.push(issues.length?"⚠️ Points à corriger :\n"+issues.slice(0,10).map(x=>"• "+x).join("\n"):"✅ Aucun problème évident détecté par l'analyse statique");
  report.push("Tests suggérés : vérifier les entrées vides, les cas limites et les erreurs réseau ; l'IA locale peut rédiger des tests si elle est activée.");
  return report.join("\n");
}
function codeReply(v){
  const m=v.match(/analyse (?:ce )?code\s*:\s*([\s\S]+)/i);
  if(m)return analyzeCode(m[1].trim());
  if(/^(analyse|analyser) (mon )?code$/i.test(v.trim()))return "Colle ton code après « analyse ce code : » ou importe un fichier dans l'espace Programmeur ci-dessus.";
  return null;
}
/* ===== LOT 7 : GitHub lecture seule (API publique, aucun token) ===== */
async function githubRepos(user){
  const r=await fetch("https://api.github.com/users/"+encodeURIComponent(user)+"/repos?per_page=20&sort=updated",{headers:{"Accept":"application/vnd.github+json"}});
  if(!r.ok)throw new Error("GitHub a répondu "+r.status);
  return r.json();
}
async function githubFile(user,repo,path){
  const r=await fetch("https://raw.githubusercontent.com/"+encodeURIComponent(user)+"/"+encodeURIComponent(repo)+"/HEAD/"+path.split("/").map(encodeURIComponent).join("/"));
  if(!r.ok)throw new Error("Fichier introuvable ("+r.status+")");
  return r.text();
}
function prepareCommit(repo,file,change){
  return "Commit préparé (à publier par toi, jamais automatiquement) :\nDépôt : "+repo+"\nFichier : "+file+"\nMessage : "+change+"\n\nÉtapes : ouvre GitHub → dépôt → fichier → crayon (Edit) → colle le nouveau contenu → Commit changes.";
}
/* ===== LOT 8 : Documents — extraction locale de texte ===== */
async function extractPdfText(file){
  if(!window.pdfjsLib){
    await new Promise((res,rej)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";s.onload=res;s.onerror=rej;document.head.appendChild(s);});
    window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  }
  const buf=await file.arrayBuffer();
  const pdf=await window.pdfjsLib.getDocument({data:buf}).promise;
  let text="";
  for(let p=1;p<=Math.min(pdf.numPages,20);p++){
    const page=await pdf.getPage(p);
    const tc=await page.getTextContent();
    text+=tc.items.map(i=>i.str).join(" ")+"\n";
  }
  return text.trim();
}
function summarizeText(text){
  const sentences=text.replace(/\s+/g," ").match(/[^.!?…]{20,}[.!?…]+/g)||[];
  const words=text.toLowerCase().match(/[a-zà-ÿ]{4,}/g)||[];
  const freq={};words.forEach(w=>freq[w]=(freq[w]||0)+1);
  const top=Object.entries(freq).sort((x,y)=>y[1]-x[1]).slice(0,8).map(x=>x[0]);
  return "📄 "+text.length+" caractères, "+sentences.length+" phrases. Mots clés : "+top.join(", ")+".\nDébut : "+text.slice(0,300)+"…";
}
/* ===== IA locale WebLLM : activation, contexte consenti, actions confirmées ===== */
let aiHistory=[];
function aiStatusUI(s,detail){
  const icons={off:"⚪",loading:"🟡",ready:"🟢",unavailable:"🔴",error:"🔴"};
  $("aiStatus").textContent=(icons[s]||"⚪")+" "+(detail||s);
  $("aiToggle").textContent=(s==="ready"||s==="loading")?"Désactiver l'IA locale":(s==="error"?"Réessayer le chargement":"Activer l'IA locale");
  $("aiProgressWrap").style.display=s==="loading"?"block":"none";
  if(s==="ready"||s==="loading")$("aiSafariHelp").style.display="none";
  $("aiCancel").style.display=TonDotAI.isGenerating()?"block":"none";
}
if(window.TonDotAI){TonDotAI.setOnStatus(aiStatusUI);TonDotAI.checkWebGPU().catch(()=>{});if(TonDotAI.isQuality())$("aiQuality").checked=true;}
$("aiQuality").onchange=async()=>{
  const on=$("aiQuality").checked;
  if(on&&!confirm("Mode qualité : télécharger le modèle 1,5 Md (environ 880 Mo) ?\n\nUtilise le Wi-Fi. La mémoire graphique requise est élevée (environ 2,7 Go) : si le chargement échoue, retour automatique au modèle 0,5 Md.")){$("aiQuality").checked=false;return;}
  TonDotAI.setQuality(on);
  if(TonDotAI.getStatus()==="ready"||TonDotAI.getStatus()==="loading")await TonDotAI.unload();
  chatAdd("bot",on?"Mode qualité activé : le prochain chargement utilisera le modèle 1,5 Md.":"Mode qualité désactivé : modèle 0,5 Md.");
};
let autoTestReport="";
$("aiAutoTest").onclick=async()=>{
  const out=$("aiAutoTestOut");out.style.display="block";out.textContent="Auto-test en cours…";
  const R=[];const fails=[];
  const add=(ok,label,val,err)=>{R.push((ok?"✅ ":"❌ ")+label+" : "+val);if(!ok)fails.push(label+" : "+(err||val));};
  try{
    const ver=$("aiVersion").textContent.replace("Version : ","");
    const vnum=(ver.match(/v(\d+)/)||[])[1];
    let swOk=false,swInfo="aucun cache service worker";
    try{
      if(typeof window!=="undefined"&&"caches" in window){const keys=await window.caches.keys();const mine=keys.filter(k=>k.startsWith("tondot-v"));swOk=mine.includes("tondot-v"+vnum);swInfo=mine.join(", ")||swInfo;}
      else if(navigator.serviceWorker){const reg=await navigator.serviceWorker.getRegistration();swOk=!!(reg&&reg.active);swInfo=swOk?"service worker actif (API caches non exposée ici)":"aucun service worker actif";}
      else swInfo="API caches et service worker non exposés dans ce navigateur";
    }catch(e){swInfo=e.message;}
    add(swOk,"1. Version",ver+" · SW : "+swInfo);
    const d=await TonDotAI.diagnose();
    add(!!d.adapterOk,"2. WebGPU","gpu "+(d.gpuPresent?"présent":"absent")+" · adaptateur "+(d.adapterOk?"OK":"échec")+" · shader-f16 "+(d.f16?"oui":"non")+" · maxBufferSize "+(d.limits?Math.round(d.limits.maxBufferSize/1048576)+" Mo":"?"),d.reason);
    add(TonDotAI.getBackend()!=="—"||d.storageEstimate!==null,"3. Stockage","backend "+TonDotAI.getBackend()+" · persistant "+(d.persisted===null?"?":(d.persisted?"oui":"non"))+" · "+(d.storageEstimate?Math.round(d.storageEstimate.usage/1048576)+" Mo / "+Math.round(d.storageEstimate.quota/1048576)+" Mo":"non mesurable"));
    const mc=await TonDotAI.getModelCacheInfo();
    add(mc.present,"4. Modèle en cache",(mc.present?"présent":"incomplet")+" · "+Math.round(mc.bytes/1048576)+" Mo · "+mc.complete+"/"+mc.total+" fichiers complets");
    const ls=TonDotAI.getLoadStats();
    add(TonDotAI.getStatus()==="ready","5. Moteur","état "+TonDotAI.getStatus()+" · chargement "+(ls.ms?(ls.ms/1000).toFixed(1)+" s":"non mesuré")+" · "+(ls.fromCache?"chargé depuis le stockage":"téléchargé"),"moteur non prêt (active l'IA locale puis relance l'auto-test)");
    const greet=assistantReply("Slt");
    add(/salut/i.test(greet),"6. Routage","« Slt » → assistant à règles : « "+greet.slice(0,60)+"… »");
    if(TonDotAI.getStatus()==="ready"){
      const t0=Date.now();
      const reply=await TonDotAI.generate([{role:"system",content:"Tu es l'assistant de TON-DOT. Réponds toujours en français, en 1 à 3 phrases courtes et simples. N'invente jamais d'informations. Si tu ne sais pas, dis-le."},{role:"user",content:"Comment organiser ma semaine ?"}]);
      const gs=TonDotAI.getGenStats();
      const processed=postProcessReply(reply);
      const sentences=processed.split(/[.!?]+/).filter(s=>s.trim().length>2).length;
      const words=processed.toLowerCase().split(/\s+/).filter(Boolean);
      const fr=words.filter(w=>/^(je|tu|les|des|une|un|le|la|et|est|pour|avec|dans|sur|pas|que|qui|ton|tes|à|de|du|en|au|aux|ce|sont|peut|chaque|semaine|tâches|journée)$/.test(w)).length;
      const vouvoie=/\b(vous|votre|vos)\b/i.test(processed);
      const orphanEnd=/(\d+[.)]|[-•*])\s*$/.test(processed.trim());
      const repetition=/\b(\w+)(\s+\1\b)/i.test(processed);
      const okFr=processed.trim().length>0&&sentences<=3&&(words.length<8||fr/words.length>=0.08)&&!vouvoie&&!orphanEnd&&!repetition;
      add(okFr,"7. Génération","modèle "+TonDotAI.getModelLabel()+" · français, tutoiement, sans numéro orphelin ni répétition, 3 phrases max : "+(okFr?"oui":"à vérifier")+" · "+sentences+" phrase(s) · "+((Date.now()-t0)/1000).toFixed(1)+" s · "+(gs.ms?Math.round(gs.tokens/(gs.ms/1000))+" tokens/s":"?")+" · réponse : « "+processed+" »",processed);
    }else add(false,"7. Génération","non testée","moteur non prêt");
    let swCached=false;try{if(typeof window!=="undefined"&&"caches" in window){const keys=await window.caches.keys();swCached=keys.some(k=>k.startsWith("tondot-v"));}else if(navigator.serviceWorker){const reg=await navigator.serviceWorker.getRegistration();swCached=!!(reg&&reg.active);}}catch(e){}
    add(swCached&&mc.present,"8. Hors ligne","app en cache SW : "+(swCached?"oui":"non")+" · modèle rechargeable sans réseau : "+(mc.present?"oui":"non"));
  }catch(e){fails.push("Auto-test interrompu : "+(e&&e.message?e.message:e));}
  const passed=R.filter(l=>l.startsWith("✅")).length;
  autoTestReport="TON-DOT Auto-test — "+new Date().toLocaleString("fr-FR")+"\nModèle actif : "+TonDotAI.getModelLabel()+"\n"+R.join("\n")+"\nSynthèse : "+passed+"/8 réussis"+(fails.length?"\nÉchecs :\n- "+fails.join("\n- "):"");
  out.textContent=autoTestReport;
  $("aiCopyReport").style.display="block";
};
$("aiCopyReport").onclick=async()=>{
  try{await navigator.clipboard.writeText(autoTestReport);$("aiCopyReport").textContent="✅ Rapport copié";}catch(e){$("aiCopyReport").textContent="Copie impossible";}
  setTimeout(()=>$("aiCopyReport").textContent="📋 Copier le rapport",2000);
};
$("aiCopyJournal").onclick=async()=>{
  const txt=($("aiVersion").textContent+"\n"+$("aiStorage").textContent+"\n"+$("aiWebgpu").textContent+"\n"+TonDotAI.getJournal().join("\n"));
  try{await navigator.clipboard.writeText(txt);$("aiCopyJournal").textContent="✅ Journal copié";}catch(e){$("aiCopyJournal").textContent="Copie impossible dans ce navigateur";}
  setTimeout(()=>$("aiCopyJournal").textContent="📋 Copier le journal",2000);
};
$("aiToggle").onclick=async()=>{
  if(!window.TonDotAI){$("aiStatus").textContent="🔴 Module IA introuvable. L'assistant à règles reste actif.";return;}
  const s=TonDotAI.getStatus();
  if(s==="ready"||s==="loading"){await TonDotAI.unload();return;}
  const cached=await TonDotAI.modelCached();
  const gpu=await TonDotAI.checkWebGPU();
  if(!gpu.ok){$("aiStatus").textContent="🔴 IA indisponible : "+gpu.reason+" L'assistant à règles reste actif.";await TonDotAI.shardPreflightLog();runDiagnostic();return;}
  const mem=navigator.deviceMemory?(" Mémoire détectée : environ "+navigator.deviceMemory+" Go."):"";
  const ok=confirm(cached?"Le modèle est déjà sur l'appareil : le charger maintenant ? (aucun téléchargement)":"Télécharger le modèle "+(TonDotAI.isQuality()?"Qwen2.5-1.5B (environ 880 Mo)":"Qwen2.5-0.5B (environ 276 Mo)")+" depuis Hugging Face ?\n\nSeuls les fichiers du modèle sont téléchargés : aucune donnée personnelle n'est envoyée."+mem+"\n\nConseil : utilise le Wi-Fi.");
  if(!ok)return;
  const loaded=await TonDotAI.load((pct)=>{$("aiProgressBar").style.width=pct+"%";});
  if(loaded)chatAdd("bot","🧠 IA locale prête. Je réponds maintenant avec le modèle sur ton appareil — rien ne sort du téléphone. Active la case « lire mes tâches » si tu veux des réponses basées sur tes données.");
};
$("aiCancel").onclick=()=>{TonDotAI.cancel();};
async function runDiagnostic(){
  const box=$("aiDiag");box.style.display="block";box.textContent="Diagnostic en cours…";
  const d=await TonDotAI.diagnose();
  const lines=[
    "Contexte : "+d.contextLabel,
    "Contexte sécurisé (HTTPS) : "+(d.secureContext?"oui":"non"),
    "navigator.gpu : "+(d.gpuPresent?"présent":"absent"),
    "Adaptateur graphique : "+(d.adapterOk?"accessible":"inaccessible")+(d.adapterInfo?" ("+d.adapterInfo+")":""),
    "shader-f16 : "+(d.f16?"oui":"non"),
    "Mémoire appareil (deviceMemory) : "+(d.deviceMemory?("environ "+d.deviceMemory+" Go"):"non exposée par ce navigateur"),
    "Stockage du site : "+(d.storageEstimate?("utilisé "+Math.round(d.storageEstimate.usage/1048576)+" Mo / quota "+Math.round(d.storageEstimate.quota/1048576)+" Mo"):"non mesurable"),
    "Stockage persistant : "+(d.persisted===null?"non mesurable":(d.persisted?"oui":"non")),
    "Limites GPU : "+(d.limits?("maxBufferSize "+Math.round(d.limits.maxBufferSize/1048576)+" Mo · maxStorageBufferBindingSize "+Math.round(d.limits.maxStorageBufferBindingSize/1048576)+" Mo"):"non exposées"),
    "Backend de stockage : "+TonDotAI.getBackend(),
    "Modèle : "+TonDotAI.getActiveModelId(),
    ($("aiVersion")?$("aiVersion").textContent:""),
    "Version iOS déclarée : "+(d.iosVersion?("iOS "+d.iosVersion):"non détectée")+" (iOS 26 requis pour WebGPU)",
    "Navigateur : "+d.userAgent
  ];
  if(d.reason)lines.push("Conclusion : "+d.reason);
  else lines.push("Conclusion : WebGPU prêt pour le modèle "+(d.f16?"q4f16":"q4f32")+".");
  box.replaceChildren();
  lines.forEach(l=>{const p=document.createElement("p");p.textContent=l;p.style.marginTop="4px";box.appendChild(p);});
  $("aiSafariHelp").style.display=(!d.gpuPresent||!d.adapterOk)?"block":"none";
  if($("aiLockdownHelp"))$("aiLockdownHelp").style.display=(d.context==="safari"||d.context==="pwa")?"inline":"none";
  return d;
}
$("aiDiagBtn").onclick=runDiagnostic;
$("aiCopyLink").onclick=async()=>{
  try{await navigator.clipboard.writeText("https://berry93400.github.io/TON-DON/");$("aiStatus").textContent="📋 Lien copié : colle-le dans Safari.";}
  catch(e){$("aiStatus").textContent="Copie impossible ici : tape berry93400.github.io/TON-DON dans Safari.";}
};
$("aiDelete").onclick=async()=>{
  if(!confirm("Supprimer le modèle téléchargé de cet appareil ?\n\nIl faudra le retélécharger (276 Mo) pour réactiver l'IA."))return;
  await TonDotAI.deleteModel();
};
function aiContext(){
  if(!$("aiDataConsent").checked)return "";
  const open=state.tasks.filter(t=>!t.done&&!t.archived);
  const late=open.filter(t=>t.due&&t.due<dayKey);
  const cs=computeStats(state.history,dayKey);
  let ctx="\n\nDonnées locales de l'utilisateur (à utiliser pour répondre) :";
  ctx+="\n- Action du jour : "+(state.action||"non définie")+(state.actionDone?" (terminée)":"");
  ctx+="\n- Tâches ("+Math.min(open.length,10)+" max) : "+open.slice(0,10).map(t=>t.text+(t.due?" [échéance "+t.due+"]":"")+" [statut : ouverte]").join(" ; ");
  ctx+="\n- Tâches en retard : "+late.length;
  ctx+="\n- Objectifs actifs : "+state.projects.filter(p=>!p.archived).map(p=>p.name+" ("+projectProgress(p,state.tasks)+"%)").join(" ; ");
  ctx+="\n- Accomplissements aujourd'hui : "+state.history.filter(h=>h.date===dayKey).map(h=>h.text).join(" ; ");
  ctx+="\n- Série de jours actifs : "+cs.streak+", cette semaine : "+cs.week+", ce mois : "+cs.month;
  ctx+="\n- Temps disponible par jour : "+(state.profile.minutes||60)+" minutes";
  return ctx;
}
function proposeActionsFromAI(text,anchor){
  const lines=text.split("\n").map(l=>l.trim()).filter(l=>/^([-*•]|\d+[.)])\s+/.test(l)).map(l=>l.replace(/^([-*•]|\d+[.)])\s+/,"").slice(0,200)).filter(Boolean);
  if(!lines.length)return;
  const btn=document.createElement("button");
  btn.className="ghost";btn.style.marginTop="8px";btn.style.width="100%";
  btn.textContent="➕ Créer ces "+lines.length+" tâche(s) proposée(s) (confirmation demandée)";
  btn.onclick=()=>{
    if(!confirm("Créer ces tâches dans TON-DOT ?\n\n"+lines.map((l,i)=>(i+1)+". "+l).join("\n")))return;
    lines.forEach(l=>state.tasks.push({id:uid(),text:l,done:false,priority:"normale",effort:"moyen",duration:0,due:"",domain:"Personnel",projectId:"",notes:"Proposée par l'IA locale, confirmée par l'utilisateur",archived:false,postponed:0}));
    save();renderAll();btn.remove();
    chatAdd("bot","✅ "+lines.length+" tâche(s) créée(s) après ta confirmation.");
  };
  anchor.after(btn);
}

/* Post-traitement : tronque à 3 phrases (dernière fin de phrase complète). */
function postProcessReply(reply){
  let clean=(reply||"").trim();
  if(!clean)return "";
  /* Tutoiement forcé. */
  clean=clean.replace(/\bvous devez\b/gi,"tu dois").replace(/\bvous pouvez\b/gi,"tu peux").replace(/\bvous avez\b/gi,"tu as").replace(/\bvous êtes\b/gi,"tu es").replace(/\bpour vous\b/gi,"pour t'").replace(/t' /g,"t'").replace(/\bVous\b/g,"Tu").replace(/\bvous\b/g,"tu").replace(/\bVotre\b/g,"Ton").replace(/\bvotre\b/g,"ton").replace(/\bVos\b/g,"Tes").replace(/\bvos\b/g,"tes").replace(/\bDéfinissez\b/g,"Définis").replace(/\bdéfinissez\b/g,"définis");
  /* Répétitions de mots et de groupes de mots consécutifs. */
  clean=clean.replace(/\b(\w+)(\s+\1\b)+/gi,"$1");
  clean=clean.replace(/\b(\w+\s+\w+)(\s+\1\b)+/gi,"$1");
  /* Tronque à 3 phrases sans couper une liste au milieu. */
  const parts=clean.match(/[^.!?…]+[.!?…]+["»)]?\s*/g)||[clean];
  if(parts.length>3)clean=parts.slice(0,3).join("").trim();
  /* Supprime toute fin orpheline : numéro ou puce seuls, ligne de liste incomplète. */
  clean=clean.replace(/(\n|^)\s*(\d+[.)]|[-•*])\s*$/g,"").trim();
  clean=clean.replace(/\s*\d+[.)]\s*$/,"").trim();
  clean=clean.replace(/[:：]\s*$/,".").trim();
  return clean;
}
async function chatSendAI(v){
  const lang=detectLang(v);
  const langInstr=lang==="ar"?" Réponds en arabe simple.":lang==="en"?" Réponds en anglais simple.":"";
  const memCtx=state.memory.length?" Souvenirs de l'utilisateur : "+state.memory.join(" ; ")+".":"";
  const sys="Tu es l'assistant de TON-DOT. Tutoie toujours l'utilisateur (tu, ton, ta, tes), jamais vous. Réponds en français simple, 3 phrases maximum, avec des conseils concrets. Base-toi uniquement sur les tâches fournies. Si tu ne sais pas, dis-le en une phrase. Termine par une phrase complète."+langInstr+memCtx+aiContext();
  const examples=[{role:"user",content:"Comment je m'organise demain ?"},{role:"assistant",content:"Choisis ta tâche la plus importante et bloque 30 minutes pour elle dès le matin. Ensuite, coche-la quand elle est finie et passe à la suivante."},{role:"user",content:"Je suis débordé, je fais quoi ?"},{role:"assistant",content:"Respire et note tes trois tâches urgentes. Commence par la plus courte pour retrouver ton élan."}];
  aiHistory.push({role:"user",content:v});
  const bubble=chatAdd("bot","…");
  $("aiCancel").style.display="block";
  try{
    const reply=await TonDotAI.generate([{role:"system",content:sys}].concat(examples).concat(aiHistory.slice(-6)),(partial)=>{
      bubble.textContent=partial;$("chatLog").scrollTop=$("chatLog").scrollHeight;
    });
    /* Filtre qualité : réponse vide, répétitive ou non française → assistant à règles. */
    const clean=postProcessReply(reply);
    const words=clean.toLowerCase().split(/\s+/).filter(Boolean);
    const frWords=words.filter(w=>/^(je|tu|il|elle|nous|vous|les|des|une|un|le|la|et|est|pour|avec|dans|sur|pas|que|qui|ton|tes|ta|mes|à|de|du|en|au|aux|ce|cette|sont|peut|veux|fais|dis|merci|salut|bonjour)$/.test(w)).length;
    const linesRep=clean.split("\n").filter(Boolean);
    const repetitive=linesRep.length>1&&new Set(linesRep).size===1;
    if(!clean||repetitive||(words.length>6&&frWords/words.length<0.08)){
      bubble.textContent=assistantReply(v);
      aiHistory.push({role:"assistant",content:bubble.textContent});
      return;
    }
    bubble.textContent=clean;
    const cp=document.createElement("button");cp.className="btn small";cp.textContent="📋 Copier";
    cp.onclick=async()=>{try{await navigator.clipboard.writeText(clean);cp.textContent="✅ Copié";setTimeout(()=>cp.textContent="📋 Copier",1500);}catch(e){}};
    bubble.after(cp);
    aiHistory.push({role:"assistant",content:clean});
    proposeActionsFromAI(reply,bubble);
  }catch(e){
    bubble.textContent="⚠️ L'IA locale a échoué ("+(e&&e.message?e.message:e)+"). Je réponds avec l'assistant à règles :\n"+assistantReply(v);
  }finally{$("aiCancel").style.display="none";}
}

/* Organisation : tâches locales si présentes, sinon 3 conseils courts. */
function organizeReply(){
  const open=state.tasks.filter(t=>!t.done&&!t.archived);
  if(open.length){
    const sorted=open.slice().sort((x,y)=>((x.due||"9999")<(y.due||"9999")?-1:1));
    return "🗓️ Ta semaine, à partir de tes tâches :\n"+sorted.slice(0,5).map((t,i)=>(i+1)+". "+t.text+(t.due?" (échéance "+fmtDate(t.due)+")":"")).join("\n")+"\nCommence par la première, une seule à la fois.";
  }
  return "🗓️ Pour organiser ta semaine :\n1. Note tes 3 tâches les plus importantes.\n2. Bloque 30 minutes pour la première, dès aujourd'hui.\n3. Le soir, coche ce qui est fait et choisis la tâche de demain.";
}
function chatSend(){
  const v=$("chatInput").value.trim();if(!v)return;
  $("chatInput").value="";
  chatAdd("user",v);
  /* Salutations et commandes simples : assistant à règles en priorité.
     Le modèle ne traite que les questions libres. */
  const low=v.toLowerCase();
  const mem=memoryReply(v);
  if(mem){chatAdd("bot",mem);return;}
  const code=codeReply(v);
  if(code){chatAdd("bot",code);return;}
  const gh=v.match(/github (?:dépôts?|repos?) (?:de )?([A-Za-z0-9-]+)/i);
  if(gh){chatAdd("bot","🔎 Je consulte les dépôts publics de "+gh[1]+"…");githubRepos(gh[1]).then(repos=>{chatAdd("bot","📦 "+repos.length+" dépôts publics récents de "+gh[1]+" :\n"+repos.slice(0,10).map(r=>"• "+r.name+(r.description?" — "+String(r.description).slice(0,60):"")).join("\n"));}).catch(e=>chatAdd("bot","❌ "+e.message));return;}
  const missionMatch=v.match(/(?:nouvelle mission|mission)\s*:\s*(.+)/i);
  if(missionMatch){
    const title=missionMatch[1].trim();
    state.missions.unshift({id:uid(),title:title,created:dayKey,steps:decomposeMission(title).map(t=>({text:t,done:false}))});
    save();renderMissions();
    chatAdd("bot","🚀 Mission créée : « "+title+" », décomposée en "+decomposeMission(title).length+" étapes dans l'espace Missions ci-dessus. Coche chaque étape au fur et à mesure.");
    return;
  }
  const lang=detectLang(v);
  if(lang==="ar"){chatAdd("bot","مرحباً! أنا مساعدك TON-DOT. يمكنني مساعدتك في مهامك وأهدافك. اكتب « aide » بالفرنسية لعرض الأوامر، أو فعّل الذكاء الاصطناعي المحلي للأسئلة الحرة.");return;}
  if(lang==="en"&&/^(hello|hi|hey|good morning)\b/i.test(low)){chatAdd("bot","Hello! I'm your TON-DOT assistant. I can help with your tasks and goals. Type « aide » to see my commands, or enable the local AI for free questions.");return;}
  const org=/(organiser|organise|planifier|planifie|priorités|priorites)/.test(low);
  if(org){chatAdd("bot",organizeReply());return;}
  const simple=/^(slt|salut|bonjour|bonsoir|hello|coucou|yo|hey)\b/.test(low)||/(résumé|resume|bilan|demain|programme|priorités|priorites|en retard|retards|aide|ajoute|ajouter|termine|terminer|combien|recherche|décompose|decompose)/.test(low);
  if(!simple&&window.TonDotAI&&TonDotAI.getStatus()==="ready"){chatSendAI(v);}
  else chatAdd("bot",assistantReply(v));
}
$("chatSend").onclick=chatSend;
$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")chatSend();});
document.querySelectorAll(".chip").forEach(c=>{c.onclick=()=>{$("chatInput").value=c.dataset.cmd;chatSend();};});
/* ===== Historique, calendrier, statistiques ===== */
let calCursor=new Date(today.getFullYear(),today.getMonth(),1);
let selectedDay=null;
let showArchived=false;
function activeDays(){return new Set(state.history.map(h=>h.date));}
function renderStats(){
  const s=computeStats(state.history,dayKey);
  const ts=taskStats(state.tasks,dayKey);
  $("statWeek").textContent=s.week;
  $("statMonth").textContent=s.month;
  $("statStreak").textContent=s.streak+(s.streak>1?" jours":" jour");
  $("statTotal").textContent=s.total;
  $("statPending").textContent=ts.pending;
  $("statPostponed").textContent=ts.postponed;
  $("statGoalsDone").textContent=state.projects.filter(p=>projectProgress(p,state.tasks)===100).length;
  $("statTime").textContent=ts.minutesDone>=60?Math.round(ts.minutesDone/6)/10+" h":ts.minutesDone+" min";
  const byDomain={};
  state.tasks.filter(t=>t.done).forEach(t=>{byDomain[t.domain]=(byDomain[t.domain]||0)+1;});
  const parts=Object.keys(byDomain).map(d=>d+" : "+byDomain[d]);
  $("statDomains").textContent=parts.length?("Actions terminées par domaine — "+parts.join(" · ")):"";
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
  $("filterInfo").textContent=selectedDay?("Jour sélectionné : "+fmtDate(selectedDay)+" — touche le jour à nouveau pour tout afficher."):"";
  let lastDate="";
  items.forEach(h=>{
    if(h.date!==lastDate){
      lastDate=h.date;
      const hd=document.createElement("p");hd.className="hist-day";
      hd.textContent=fmtDate(h.date);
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
/* ===== Profil et rappels ===== */
function renderProfile(){
  $("profName").value=state.profile.name||"";
  $("profMinutes").value=state.profile.minutes||60;
  $("profMorning").value=state.profile.morning||"08:00";
  $("profEvening").value=state.profile.evening||"20:00";
  $("profTheme").value=state.profile.theme||"dark";
  $("profDomains").value=state.profile.domains||"";
  $("profPersonal").value=state.profile.personal||"";
  $("profPro").value=state.profile.pro||"";
}
$("profSave").onclick=()=>{
  state.profile={
    name:$("profName").value.trim().slice(0,60),
    minutes:Math.min(1440,Math.max(5,parseInt($("profMinutes").value||"60",10)||60)),
    morning:$("profMorning").value||"08:00",evening:$("profEvening").value||"20:00",
    theme:$("profTheme").value,
    domains:$("profDomains").value.trim().slice(0,300),
    personal:$("profPersonal").value.trim().slice(0,300),
    pro:$("profPro").value.trim().slice(0,300),
    onboarded:true
  };
  save();applyTheme();renderDashboard();
  $("profMsg").textContent="✅ Profil enregistré sur ton appareil.";
};
function checkReminders(){
  const now=new Date();
  const hhmm=String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");
  const banner=$("reminderBanner");
  const msgs=[];
  if(hhmm>=state.profile.morning&&hhmm<state.profile.evening&&!state.action)msgs.push("🌅 Rappel du matin : définis ton action principale du jour.");
  const late=state.tasks.filter(t=>!t.done&&!t.archived&&t.due&&t.due<dayKey).length;
  if(late)msgs.push("⏰ "+late+" tâche(s) en retard à traiter.");
  const dueToday=state.tasks.filter(t=>!t.done&&!t.archived&&t.due===dayKey).length;
  if(dueToday)msgs.push("📅 "+dueToday+" échéance(s) aujourd'hui.");
  if(hhmm>=state.profile.evening&&!(state.bilans[dayKey]&&state.bilans[dayKey].text))msgs.push("🌙 Rappel du soir : fais ton bilan du jour et prépare demain.");
  if(msgs.length){banner.style.display="block";banner.textContent=msgs.join(" ");}
  else banner.style.display="none";
}
$("notifBtn").onclick=()=>{
  if(!("Notification" in window)){$("notifMsg").textContent="Notifications système non disponibles dans ce navigateur. Les rappels dans l'application restent actifs.";return;}
  Notification.requestPermission().then(p=>{
    $("notifMsg").textContent=p==="granted"?"✅ Notifications autorisées. Elles peuvent apparaître quand l'application est ouverte ou installée ; iOS ne garantit pas les rappels application fermée.":"Notifications refusées ou non accordées. Les rappels dans l'application restent actifs.";
  });
};
/* ===== Sauvegarde (V4, compatible V2/V3, chiffrement facultatif) ===== */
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
  if(!validHistory(d.history))return false;
  if(d.notes!==undefined&&(!Array.isArray(d.notes)||d.notes.length>1000))return false;
  if(d.projects!==undefined&&(!Array.isArray(d.projects)||d.projects.length>200))return false;
  return true;
}
function backupMsg(t){$("backupMsg").textContent=t;}
async function sha256Hex(text){
  const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,"0")).join("");
}
function buildBackup(){
  return{app:"TON-DOT",version:4,exportedAt:new Date().toISOString(),day:state.day,action:state.action,actionDone:!!state.actionDone,tasks:state.tasks,note:state.note,notes:state.notes,projects:state.projects,history:state.history,bilans:state.bilans,profile:state.profile,memory:state.memory,missions:state.missions,chatHistory:state.chatHistory};
}
function downloadJSON(obj,name){
  const blob=new Blob([JSON.stringify(obj,null,2)],{type:"application/json"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
$("exportBtn").onclick=async()=>{
  const data=buildBackup();
  data.checksum=await sha256Hex(JSON.stringify({...data,checksum:""}));
  downloadJSON(data,"ton-dot-sauvegarde-"+dayKey+".json");
  backupMsg("✅ Sauvegarde complète téléchargée (version 4, intégrité SHA-256 incluse).");
};
function b64(buf){return btoa(String.fromCharCode(...new Uint8Array(buf)));}
function unb64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function deriveKey(password,salt){
  const km=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt:salt,iterations:150000,hash:"SHA-256"},km,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
$("exportEncBtn").onclick=async()=>{
  const pw=prompt("Mot de passe de chiffrement (8 caractères minimum). Il n'est jamais stocké : sans lui, la sauvegarde est irrécupérable.");
  if(!pw||pw.length<8){backupMsg("Export chiffré annulé : mot de passe trop court ou absent.");return;}
  const pw2=prompt("Confirme le mot de passe :");
  if(pw!==pw2){backupMsg("⛔ Les mots de passe ne correspondent pas. Rien n'a été exporté.");return;}
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveKey(pw,salt);
  const data=buildBackup();
  data.checksum=await sha256Hex(JSON.stringify({...data,checksum:""}));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv:iv},key,new TextEncoder().encode(JSON.stringify(data)));
  downloadJSON({app:"TON-DOT",encrypted:true,version:4,salt:b64(salt),iv:b64(iv),data:b64(cipher)},"ton-dot-sauvegarde-chiffree-"+dayKey+".json");
  backupMsg("✅ Sauvegarde chiffrée téléchargée (AES-GCM). Garde ton mot de passe en lieu sûr.");
};
$("importBtn").onclick=()=>$("importFile").click();
async function applyImport(d){
  if(!validBackup(d)){backupMsg("⛔ Fichier refusé : ce n'est pas une sauvegarde TON-DOT valide. Tes données actuelles sont intactes.");return;}
  if(d.checksum){
    const expected=await sha256Hex(JSON.stringify({...d,checksum:""}));
    if(expected!==d.checksum){backupMsg("⛔ Fichier refusé : l'empreinte d'intégrité ne correspond pas (fichier modifié ou corrompu). Tes données sont intactes.");return;}
  }
  const hasHistory=Array.isArray(d.history);
  const ok=confirm("Remplacer tes données actuelles par cette sauvegarde (version "+(d.version||2)+") ?\n\nTâches : "+d.tasks.length+"\nHistorique : "+(hasHistory?d.history.length+" entrée(s)":"absent (ton historique actuel sera conservé)"));
  if(!ok){backupMsg("Import annulé. Tes données actuelles sont intactes.");return;}
  const migrated=migrate(d);
  if(!hasHistory)migrated.history=state.history;
  state=migrated;
  save();applyTheme();renderAll();renderProfile();$("noteInput").value=state.note;
  backupMsg("✅ Sauvegarde restaurée et migrée vers le format actuel : "+state.tasks.length+" tâche(s), "+state.projects.length+" projet(s), "+state.notes.length+" note(s), "+state.history.length+" entrée(s) d'historique.");
}
$("importFile").addEventListener("change",e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  if(f.size>2097152){backupMsg("⛔ Fichier refusé : trop volumineux (2 Mo maximum). Tes données actuelles sont intactes.");return;}
  f.text().then(async txt=>{
    let d;
    try{d=JSON.parse(txt);}catch(err){backupMsg("⛔ Fichier refusé : ce n'est pas un JSON valide. Tes données actuelles sont intactes.");return;}
    if(d&&d.encrypted===true){
      const pw=prompt("Cette sauvegarde est chiffrée. Entre ton mot de passe :");
      if(!pw){backupMsg("Import annulé.");return;}
      try{
        const key=await deriveKey(pw,unb64(d.salt));
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(d.iv)},key,unb64(d.data));
        d=JSON.parse(new TextDecoder().decode(plain));
      }catch(err){backupMsg("⛔ Déchiffrement impossible : mot de passe incorrect ou fichier corrompu. Tes données sont intactes.");return;}
    }
    applyImport(d);
  }).catch(()=>backupMsg("⛔ Impossible de lire ce fichier. Tes données actuelles sont intactes."));
});
/* ===== Rendu global et démarrage ===== */
function renderAll(){renderDashboard();renderTasks();renderProjects();renderNotes();renderStats();renderCalendar();renderHistory();checkReminders();}
applyTheme();
renderAction();renderProfile();renderAll();
restoreChat();renderMemory();renderMissions();
$("missionAdd").onclick=()=>{const t=$("missionInput").value.trim();if(!t)return;$("missionInput").value="";state.missions.unshift({id:uid(),title:t,created:dayKey,steps:decomposeMission(t).map(x=>({text:x,done:false}))});save();renderMissions();chatAdd("bot","🚀 Mission créée : « "+t+" », décomposée en étapes. Bon courage !");};
$("codeAnalyze").onclick=()=>{const c=$("codeInput").value.trim();if(!c){chatAdd("bot","Colle du code dans l'espace Programmeur puis touche Analyser.");return;}chatAdd("bot",analyzeCode(c));};
$("codeFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();$("codeInput").value=t;chatAdd("bot",analyzeCode(t,f.name));};
$("ghRepos").onclick=async()=>{const u=$("ghUser").value.trim();if(!u)return;try{const repos=await githubRepos(u);$("ghResult").textContent=repos.slice(0,15).map(r=>r.name+" ("+(r.language||"?")+", ★"+r.stargazers_count+")").join("\n")||"Aucun dépôt public.";}catch(err){$("ghResult").textContent="❌ "+err.message;}};
$("ghRead").onclick=async()=>{const u=$("ghUser").value.trim(),r=$("ghRepo").value.trim(),p=$("ghPath").value.trim()||"README.md";if(!u||!r)return;try{const t=await githubFile(u,r,p);$("ghResult").textContent=t.slice(0,1500);$("codeInput").value=t;}catch(err){$("ghResult").textContent="❌ "+err.message;}};
$("ghCommit").onclick=()=>{const r=$("ghRepo").value.trim()||"(dépôt)",p=$("ghPath").value.trim()||"README.md",c=$("ghChange").value.trim()||"Mise à jour";chatAdd("bot",prepareCommit(r,p,c));};
/* ===== v46 Lot 2 : index de projet GitHub (lecture seule, cache local) ===== */
(function(){
  if(typeof document==="undefined"||!$("ghIndex")||!window.TonDotGitHub)return;
  const out=t=>{$("ghResult").textContent=t;};
  function fillFiles(idx){
    const sel=$("ghFileSelect");sel.innerHTML="";
    idx.entries.filter(e=>e.text).forEach(e=>{
      const o=document.createElement("option");o.value=e.path;
      o.textContent=e.path+" ("+Math.round(e.size/102.4)/10+" Ko)";sel.appendChild(o);
    });
  }
  const savedIdx=TonDotGitHub.loadIndex();
  if(savedIdx){fillFiles(savedIdx);
    out("📦 Index local chargé : "+savedIdx.user+"/"+savedIdx.repo+" ("+savedIdx.entries.length+" fichiers, indexé le "+String(savedIdx.indexedAt).slice(0,16).replace("T"," ")+"). Utilisable hors ligne.");}
  $("ghIndex").onclick=async()=>{
    const u=$("ghUser").value.trim(),r=$("ghRepo").value.trim();
    if(!u||!r){out("Écris l'utilisateur et le dépôt (ex. BERRY93400 / TON-DON).");return;}
    out("⏳ Lecture de l'arbre complet de "+u+"/"+r+" (lecture seule, aucun token)…");
    try{
      const tree=await TonDotGitHub.fetchTree(u,r);
      const textFiles=tree.files.filter(f=>TonDotGitHub.TEXT_EXT.test(f.path)&&f.size<=60000);
      const contents={};let done=0;
      for(const f of textFiles){
        try{contents[f.path]=(await TonDotGitHub.fetchFile(u,r,tree.branch,f.path)).text;}catch(e){/* fichier illisible : métadonnées seules */}
        done++;if(done%10===0)out("⏳ Indexation… "+done+"/"+textFiles.length+" fichiers texte lus.");
      }
      const idx=TonDotGitHub.buildIndex(tree,contents);
      const saved=TonDotGitHub.saveIndex(idx);
      fillFiles(idx);
      out(TonDotGitHub.architectureReport(idx)+
        "\n"+(tree.fromCache?"(arbre servi depuis le cache local) ":"")+
        (tree.remaining!==null&&tree.remaining!==undefined?"Requêtes GitHub restantes cette heure : "+tree.remaining+". ":"")+
        (saved?"Index sauvegardé sur l'appareil.":"⚠️ Index non sauvegardé (stockage plein), utilisable pour cette session."));
    }catch(err){out("❌ "+err.message);}
  };
  $("ghWhere").onclick=()=>{
    const idx=TonDotGitHub.loadIndex();
    if(!idx){out("Indexe d'abord un dépôt avec « 🌳 Indexer le dépôt ».");return;}
    const q=$("ghQuery").value.trim();
    if(!q){out("Écris ce que tu cherches (ex. addition, mémoire, WebGPU).");return;}
    const hits=TonDotGitHub.searchIndex(idx,q);
    out(hits.length?"🔎 « "+q+" » dans "+idx.user+"/"+idx.repo+" :\n"+
      hits.map(h=>"• "+h.path+(h.hits.length?" — "+h.hits.join(", "):"")).join("\n")
      :"Aucun fichier de l'index ne mentionne « "+q+" ».");
  };
  $("ghLoadDev").onclick=async()=>{
    const idx=TonDotGitHub.loadIndex();
    const path=$("ghFileSelect").value;
    if(!idx||!path){out("Indexe un dépôt puis choisis un fichier dans la liste.");return;}
    const entry=idx.entries.find(e=>e.path===path);
    try{
      const text=entry&&entry.content!==null&&entry.content!==undefined?entry.content
        :(await TonDotGitHub.fetchFile(idx.user,idx.repo,idx.branch,path)).text;
      $("devFilename").value=path.split("/").pop();
      $("devCode").value=text;
      out("⬇️ « "+path+" » chargé en copie locale dans l'Agent développeur (original GitHub intact, aucune écriture). Écris ta mission puis « 🧩 Décomposer ».");
      $("devMission").scrollIntoView({behavior:"smooth",block:"center"});
    }catch(err){out("❌ "+err.message);}
  };
})();
$("docFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const t=f.name.toLowerCase().endsWith(".pdf")?await extractPdfText(f):await f.text();$("docResult").textContent=summarizeText(t);state.notes.unshift({id:uid(),title:f.name,content:t.slice(0,5000),date:dayKey});save();chatAdd("bot","📄 Document « "+f.name+" » lu localement et ajouté à tes Notes. "+summarizeText(t));}catch(err){$("docResult").textContent="❌ Lecture impossible : "+err.message;}};
$("chatClear").onclick=()=>{state.chatHistory=[];save();$("chatLog").innerHTML="";chatAdd("bot","Discussion effacée. Tes tâches, missions et souvenirs sont conservés.",false);};
/* Rechargement automatique du modèle mémorisé si déjà téléchargé. */
(async()=>{try{
  await TonDotAI.pickDefaultModel();
  const q=$("aiQuality");if(q)q.checked=TonDotAI.isQuality();
  const mc=await TonDotAI.getModelCacheInfo();
  const gpu=await TonDotAI.diagnose();
  if(mc.present&&gpu.adapterOk){const ok=await TonDotAI.load();if(ok)chatAdd("bot","🧠 IA locale rechargée automatiquement ("+TonDotAI.getModelLabel()+"). Pose-moi une question libre, ou dis « aide ».");}
}catch(e){}})();
if(!state.profile.onboarded){chatAdd("bot","Bienvenue 👋 Commence par remplir ton profil dans Réglages, puis définis ton action du jour dans l'Accueil. Dis « aide » pour découvrir mes commandes.");}
else chatAdd("bot","Bonjour"+(state.profile.name?" "+state.profile.name:"")+" 👋 Dis « résumé » pour ton point du jour, ou « aide » pour mes commandes.");
setInterval(checkReminders,60000);
if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(()=>{});}
/* Exports pour les tests automatisés (Node), sans effet dans le navigateur */
if(typeof module!=="undefined"&&module.exports){module.exports={migrate:migrate,computeStats:computeStats,taskStats:taskStats,projectProgress:projectProgress,planForGoal:planForGoal,validBackup:validBackup,validHistory:validHistory,addDays:addDays};}

/* ===== v45 : Agent développeur local (moteur dev-engine.js) =====
   Copie locale uniquement, aucune écriture GitHub, approbation obligatoire. */
(function(){
  if(typeof document==="undefined"||!$("devPlan"))return;
  let devState=null;      /* {mission, filename, content, tasks, proposal} — proposal persistée (v45) */
  let devProposal=null;    /* {result, diff, op} en attente d'approbation */
  const msg=t=>{$("devMsg").textContent=t;};
  function renderTasks(){
    if(!devState){$("devTasks").textContent="";return;}
    $("devTasks").textContent=devState.tasks.map((t,i)=>
      (t.etat==="applique"?"✅":t.etat==="propose"?"🟡":t.etat==="echoue"?"❌":"⬜")+
      " "+(i+1)+". ["+t.type+"] "+t.objectif+"\n    Critère : "+t.critere).join("\n");
  }
  function persist(){ if(devState&&window.TonDotDev)TonDotDev.saveMission(devState); }
  /* Correctif 1 : sauvegarder proposition + diff dans localStorage dès
     validation, AVANT affichage — une fermeture immédiate ne perd rien. */
  function showProposal(p,label,taskId){
    devProposal=p;
    if(devState){
      devState.proposal={result:p.result,diff:p.diff,op:p.op||null,label:label,taskId:taskId||"t2"};
      persist();
    }
    $("devDiff").textContent=label+"\n"+p.diff;
    $("devApprove").style.display="";$("devReject").style.display="";$("devCopy").style.display="none";
  }
  function hideProposal(){
    devProposal=null;$("devDiff").textContent="";
    $("devApprove").style.display="none";$("devReject").style.display="none";
  }
  /* Reprise de mission interrompue */
  const saved=window.TonDotDev&&TonDotDev.loadMission();
  if(saved&&saved.mission){
    devState=saved;
    $("devMission").value=saved.mission;$("devFilename").value=saved.filename||"exemple.js";
    $("devCode").value=saved.content||"";
    renderTasks();
    /* Correctif 3 : proposition validée sauvegardée → réafficher le diff
       avec Approuver/Refuser, SANS relancer le modèle. */
    if(saved.proposal&&TonDotDev.validProposal(saved.proposal)){
      showProposal({result:saved.proposal.result,diff:saved.proposal.diff,op:saved.proposal.op},
        saved.proposal.label,saved.proposal.taskId);
      msg("↩️ Mission reprise avec sa proposition validée : « "+saved.mission+" ». Diff réaffiché sans relancer le modèle — approuve ou refuse.");
    }else{
      msg("↩️ Mission reprise là où elle s'était arrêtée : « "+saved.mission+" ».");
    }
  }
  $("devFile").onchange=async e=>{
    const f=e.target.files[0];if(!f)return;
    $("devCode").value=await f.text();$("devFilename").value=f.name;
    msg("📂 « "+f.name+" » chargé en copie locale. L'original n'est pas touché.");
  };
  $("devPlan").onclick=()=>{
    const mission=$("devMission").value.trim();
    const filename=$("devFilename").value.trim()||"exemple.js";
    const content=$("devCode").value;
    if(!mission){msg("Écris d'abord la mission.");return;}
    if(!content.trim()){msg("Colle ou importe le code de travail.");return;}
    /* v46 anomalie : re-décomposer la même mission conserve l'avancement
       (étapes cochées et proposition), au lieu de repartir de zéro. */
    const rd=TonDotDev.redecomposePreserving(devState,mission,filename,content);
    devState=rd.state;
    if(rd.preserved){
      renderTasks();
      if(devState.proposal&&TonDotDev.validProposal(devState.proposal))
        showProposal({result:devState.proposal.result,diff:devState.proposal.diff,op:devState.proposal.op},
          devState.proposal.label,devState.proposal.taskId);
      msg("🧩 Mission déjà décomposée : état conservé (étapes et proposition intactes).");
      return;
    }
    hideProposal();renderTasks();persist();
    msg("🧩 Mission décomposée.\n"+analyzeCode(content,filename));
  };
  $("devRun").onclick=async()=>{
    if(!devState){msg("Décompose d'abord la mission.");return;}
    const task=devState.tasks.find(t=>t.etat==="a_faire"&&t.type!=="verifier");
    if(!task){msg("Aucune micro-tâche en attente.");return;}
    if(!TonDotAI.isQuality()){msg("⛔ Active le mode qualité (1,5 Md) ci-dessus : le 0,5 Md est trop faible pour coder.");return;}
    msg("⏳ Chargement du mode dev (contexte élargi)…");
    const ok=await TonDotAI.loadDev();
    if(!ok){msg("⛔ Mode dev indisponible (voir journal IA ci-dessus). Rien n'a été modifié.");return;}
    msg("⏳ Génération encadrée en cours (contexte "+TonDotAI.getContextSize()+" tokens)…");
    /* Lot 2 : signatures voisines depuis l'index de projet, si chargé. */
    const idx=window.TonDotGitHub&&TonDotGitHub.loadIndex();
    const extra=idx?TonDotGitHub.contextFromIndex(idx,devState.mission):"";
    const r=await TonDotDev.runMicroTask(task,devState.filename,devState.content,
      messages=>TonDotAI.generateDev(messages),
      step=>msg("⏳ "+step),extra||undefined);
    if(!r.ok){
      task.etat="echoue";renderTasks();persist();
      msg("❌ "+r.errors.join("\n")+"\nAucune modification appliquée.");
      return;
    }
    task.etat="propose";renderTasks();
    showProposal(r,"🟡 Proposition validée par le moteur ("+r.attempts+" essai(s), contexte ~"+r.contextTokens+" tokens"+(r.contextTruncated?", budgété":"")+") — raison : "+(r.op.raison||"—"),task.id);
    msg("Vérifie le diff, puis approuve ou refuse. Rien n'est encore appliqué.");
  };
  $("devRename").onclick=()=>{
    if(!devState){msg("Décompose d'abord la mission.");return;}
    const m=devState.mission.match(/renomm\w*\s+([A-Za-z_$][\w$]*)\s+en\s+([A-Za-z_$][\w$]*)/i);
    if(!m){msg("Écris la mission sous la forme : renomme ancienNom en nouveauNom");return;}
    const r=TonDotDev.renameExact(devState.content,m[1],m[2]);
    if(!r.ok){msg("❌ "+r.errors.join(" ; "));return;}
    const task=devState.tasks.find(t=>t.type==="renommer"&&t.etat==="a_faire");
    if(task)task.etat="propose";
    renderTasks();
    showProposal({result:r.result,diff:TonDotDev.computeDiff(devState.content,r.result),op:r.op},
      "🟡 Renommage déterministe (sans IA) : "+r.occurrences+" occurrence(s)",task?task.id:"t2");
    msg("Vérifie le diff, puis approuve ou refuse.");
  };
  $("devApprove").onclick=()=>{
    if(!devProposal||!devState)return;
    /* Correctif 2 : écrire la copie, cocher l'étape ✅, sauvegarder l'état
       AVANT tout le reste (affichage, analyse). */
    if(!devState.proposal)devState.proposal={result:devProposal.result,diff:devProposal.diff,op:devProposal.op,label:"",taskId:"t2"};
    if(!TonDotDev.approveProposal(devState))return;
    $("devCode").value=devState.content;
    persist();
    hideProposal();renderTasks();
    $("devCopy").style.display="";
    msg("✅ Appliqué à la copie locale seulement. Vérification : "+(devState.lastVerification||"—")+"\n"+analyzeCode(devState.content,devState.filename)+
        "\nAucune écriture GitHub (lot 3, après ton autorisation).");
  };
  $("devReject").onclick=()=>{
    if(!devState)return;
    devState.tasks.forEach(t=>{if(t.etat==="propose")t.etat="a_faire";});
    devState.proposal=null;
    hideProposal();renderTasks();persist();
    msg("❌ Proposition refusée, copie locale inchangée.");
  };
  $("devCopy").onclick=async()=>{
    try{await navigator.clipboard.writeText($("devCode").value);msg("📋 Résultat copié.");}
    catch(e){msg("Copie impossible ici : sélectionne le texte manuellement.");}
  };
})();

/* ===== v47 Lot 3 : écriture GitHub via GitHub App (device flow) =====
   Branche tondot/<mission> + PR uniquement, approbation explicite,
   jeton chiffré sur l'appareil, jamais main, jamais suppression. */
(function(){
  if(typeof document==="undefined"||!$("ghwConnect")||!window.TonDotGitHubWrite)return;
  const W=window.TonDotGitHubWrite;
  let sessionToken=null; /* en mémoire seulement, jamais persisté en clair */
  let allowedRepos=[];
  const status=t=>{$("ghwStatus").textContent=t;};
  const result=t=>{$("ghwResult").textContent=t;};
  const cfg=()=>W.saveConfig({clientId:$("ghwClientId").value,proxyUrl:$("ghwProxy").value});
  const savedCfg=W.loadConfig();
  $("ghwClientId").value=savedCfg.clientId;$("ghwProxy").value=savedCfg.proxyUrl;
  if(W.hasStoredToken())status("🔒 Jeton chiffré présent sur l'appareil. Entre ton code personnel puis « Déverrouiller ».");
  async function afterUnlock(tokenObj){
    sessionToken=tokenObj.access_token;
    allowedRepos=await W.listInstalledRepos(sessionToken);
    status("✅ Connecté. Dépôts autorisés par ton installation : "+
      (allowedRepos.map(r=>r.fullName).join(", ")||"aucun — installe l'App sur ton dépôt de démonstration (guide Lot 3)."));
  }
  $("ghwConnect").onclick=async()=>{
    try{
      const c=cfg();const code=$("ghwCode").value;
      if(!code||code.length<6){status("⛔ Choisis d'abord un code personnel (6 caractères minimum) : il chiffrera le jeton sur l'appareil.");return;}
      status("⏳ Demande de code à GitHub…");
      const dc=await W.requestDeviceCode(c);
      status("🔑 Ouvre "+dc.verificationUri+" et saisis ce code : "+dc.userCode+
        " (valable "+Math.round(dc.expiresIn/60)+" min). J'attends ton autorisation…");
      let interval=Math.max(5,dc.interval||5);
      const deadline=Date.now()+dc.expiresIn*1000;
      while(Date.now()<deadline){
        await new Promise(r=>setTimeout(r,interval*1000));
        const p=await W.pollOnce(c,dc.deviceCode);
        if(p.state==="ok"){
          await W.storeToken(p.token,code);
          await afterUnlock(p.token);
          result("✅ Jeton reçu et chiffré sur l'appareil. Il n'a été ni affiché ni envoyé ailleurs.");
          return;
        }
        if(p.state==="slow_down")interval=Math.max(interval+5,p.interval||10);
        if(p.state==="error"){status("❌ "+p.message);return;}
      }
      status("❌ Code expiré : recommence la connexion.");
    }catch(e){status("❌ "+e.message);}
  };
  $("ghwUnlock").onclick=async()=>{
    try{
      const code=$("ghwCode").value;
      let tok=await W.loadToken(code);
      if(!tok){status("Aucun jeton stocké : connecte-toi d'abord.");return;}
      if(tok.expires_at&&Date.now()>tok.expires_at-60000){
        status("⏳ Jeton expiré, renouvellement…");
        tok=await W.refreshToken(cfg(),tok);
        await W.storeToken(tok,code);
      }
      await afterUnlock(tok);
    }catch(e){status("❌ "+e.message);}
  };
  $("ghwDisconnect").onclick=()=>{
    W.eraseToken();sessionToken=null;allowedRepos=[];
    status("🧹 Jeton effacé de l'appareil. Pour révoquer complètement : GitHub → Settings → Applications → ton App → Revoke, ou désinstalle l'App du dépôt.");
    result("");
  };
  $("ghwPublish").onclick=async()=>{
    try{
      if(!sessionToken){result("⛔ Aucun jeton déverrouillé : aucune écriture possible.");return;}
      const target=$("ghwTarget").value.trim();
      const m=target.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/);
      if(!m){result("⛔ Écris le dépôt cible exact au format propriétaire/dépôt.");return;}
      if(!$("ghwDemo").checked){result("⛔ Coche la confirmation dépôt de démonstration + diff vu. Rien n'a été écrit.");return;}
      const saved=window.TonDotDev&&TonDotDev.loadMission();
      if(!saved||!saved.mission||!saved.content){result("⛔ Aucune mission locale prête : décompose, propose et approuve d'abord dans l'Agent développeur.");return;}
      const applied=saved.tasks&&saved.tasks.some(t=>t.etat==="applique");
      const diffShown=!!(saved.proposal&&saved.proposal.diff)||applied;
      if(!applied){result("⛔ Approuve d'abord la proposition dans l'Agent développeur (application à la copie locale). Rien n'a été écrit sur GitHub.");return;}
      const allowed=allowedRepos.find(r=>r.fullName.toLowerCase()===target.toLowerCase());
      result("⏳ Création branche + commit + Pull Request sur "+target+"…");
      const out=await W.createMissionPullRequest({
        token:sessionToken,owner:m[1],repo:m[2],
        defaultBranch:allowed?allowed.defaultBranch:"main",
        allowedRepos:allowedRepos,mission:saved.mission,
        files:[{path:saved.filename||"exemple.js",content:saved.content}],
        approved:true,diffShown:diffShown,
        commitMessage:"TON-DOT : "+saved.mission,
        prTitle:"TON-DOT : "+saved.mission,
        prBody:"Proposition préparée par TON-DOT (agent développeur local, Qwen sur l'appareil).\n\n"+
          "Mission : "+saved.mission+"\nFichier : "+(saved.filename||"exemple.js")+"\n\n"+
          "Diff approuvé par Broklin dans l'application avant envoi. Fusion réservée à Broklin. Aucune suppression."
      });
      result("✅ Branche "+out.branch+" créée, commit "+out.commitSha.slice(0,7)+
        ", Pull Request n°"+out.prNumber+" : "+out.prUrl+
        "\nVérifie-la dans GitHub : la fusion reste ton geste.");
    }catch(e){result("❌ "+e.message);}
  };
})();
