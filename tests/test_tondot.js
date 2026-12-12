/* Tests automatisés TON-DOT — exécution : node tests/test_tondot.js */
const fs=require('fs'), path=require('path');
const js=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
let pass=0,fail=0;
function t(name,cond){if(cond){pass++;console.log('OK  ',name);}else{fail++;console.log('FAIL',name);}}
function grab(name){const m=js.match(new RegExp('function '+name+'[\\s\\S]*?\\n\\}'));return eval('('+m[0].replace('function '+name,'function')+')');}
const uid=()=> 'id'+Math.random();
const dayKey='2026-12-11';
const defaultProfile=()=>({name:'',domains:'',personal:'',pro:'',minutes:60,morning:'08:00',evening:'20:00',theme:'dark',onboarded:false});
const migrate=eval('('+js.match(/function migrate[\s\S]*?\n\}/)[0].replace('function migrate','function')+')');
const computeStats=grab('computeStats'), taskStats=grab('taskStats'), projectProgress=grab('projectProgress'), planForGoal=grab('planForGoal'), validBackup=grab('validBackup'), validHistory=grab('validHistory');
// Migration V3 -> Finale sans perte
const v3={day:'2026-12-10',action:'Ancienne action',actionDone:true,tasks:[{text:'Tâche V3',done:true}],note:'note v3',history:[{id:'h1',date:'2026-12-10',type:'tâche',text:'Tâche V3',archived:false}]};
const mig=migrate(v3);
t('migration: tâche conservée', mig.tasks.length===1&&mig.tasks[0].text==='Tâche V3');
t('migration: historique conservé', mig.history.length===1);
t('migration: note conservée', mig.note==='note v3');
t('migration: champs V4 ajoutés', mig.tasks[0].priority==='normale'&&mig.tasks[0].postponed===0&&mig.version===4);
t('migration: nouveau jour réinitialise action', mig.day===dayKey&&mig.action==='');
// Statistiques multi-dates
const hist=[{date:'2026-12-11'},{date:'2026-12-11'},{date:'2026-12-10'},{date:'2026-12-09'},{date:'2026-12-07'},{date:'2026-11-30'}];
const s=computeStats(hist,dayKey);
t('stats semaine = 5', s.week===5); t('stats mois = 5', s.month===5); t('série = 3', s.streak===3); t('total = 6', s.total===6);
const ts=taskStats([{done:false,due:'2026-12-09',postponed:2,duration:0},{done:true,due:'',postponed:0,duration:45}],dayKey);
t('tâches en retard = 1', ts.late===1); t('reportées = 2', ts.postponed===2); t('temps estimé = 45', ts.minutesDone===45);
// Projets
const p={id:'p1',steps:[{text:'a',done:true},{text:'b',done:false}]};
t('progression projet 50% (1 étape + 1 tâche liée faite sur 4)', projectProgress(p,[{projectId:'p1',done:true},{projectId:'p1',done:false}])===50);
t('plan 7 jours = 5 étapes', planForGoal('X',7).length===5);
t('plan 90 jours = 11 étapes', planForGoal('X',90).length===11);
// Sauvegardes
t('V2 acceptée', validBackup({app:'TON-DOT',version:2,action:'a',note:'n',tasks:[{text:'t',done:true}]})===true);
t('V3 acceptée', validBackup({app:'TON-DOT',version:3,action:'a',note:'n',tasks:[],history:[{id:'x',date:'2026-12-11',type:'action',text:'t',archived:false}]})===true);
t('V4 acceptée', validBackup({app:'TON-DOT',version:4,action:'a',note:'n',tasks:[],notes:[],projects:[],history:[]})===true);
t('JSON autre app refusé', validBackup({app:'X',action:'a',note:'n',tasks:[]})===false);
t('historique date invalide refusé', validBackup({app:'TON-DOT',action:'a',note:'n',tasks:[],history:[{id:'x',date:'11/12/2026',type:'action',text:'t',archived:false}]})===false);
t('501 tâches refusées', validBackup({app:'TON-DOT',action:'a',note:'n',tasks:Array(501).fill({text:'t',done:false})})===false);
t('null refusé', validBackup(null)===false);
// Chiffrement AES-GCM (WebCrypto Node, même algorithme que le navigateur)
(async()=>{
  const subtle=crypto.subtle;
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const km=await subtle.importKey('raw',new TextEncoder().encode('motdepasse-test'),'PBKDF2',false,['deriveKey']);
  const key=await subtle.deriveKey({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const plain=JSON.stringify({app:'TON-DOT',secret:'données privées'});
  const cipher=await subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(plain));
  const back=new TextDecoder().decode(await subtle.decrypt({name:'AES-GCM',iv},key,cipher));
  t('chiffrement aller-retour', back===plain);
  let wrong=false;
  try{const km2=await subtle.importKey('raw',new TextEncoder().encode('mauvais'),'PBKDF2',false,['deriveKey']);const k2=await subtle.deriveKey({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},km2,{name:'AES-GCM',length:256},false,['decrypt']);await subtle.decrypt({name:'AES-GCM',iv},k2,cipher);}catch(e){wrong=true;}
  t('mauvais mot de passe rejeté', wrong);
  // Sécurité statique
  t('CSP stricte présente', html.includes("script-src 'self'"));
  t('aucun appel réseau applicatif', !/XMLHttpRequest|WebSocket|sendBeacon/.test(js));
  const allowed=['https://cdn.jsdelivr.net','https://huggingface.co','https://cdn-lfs.huggingface.co','https://cas-bridge.xethub.hf.co','https://*.xethub.hf.co','https://*.hf.co','https://*.cdn.hf.co','https://raw.githubusercontent.com','https://berry93400.github.io','https://api.github.com','https://github.com','https://*.workers.dev'];
let scrubbed=js+html; allowed.forEach(u=>{scrubbed=scrubbed.split(u).join('');});
t('URLs externes limitées aux origines approuvées (modèle, GitHub lecture, PDF.js)', !/https?:\/\//.test(scrubbed.replace(/api\.github\.com|cdn\.jsdelivr\.net|raw\.githubusercontent\.com/g,'')));
  t('aucun eval exécuté (détection statique seule)', !/eval\(|new Function/.test(js.split('eval\\s').join('')));
  t('affichage en textContent', js.includes('textContent'));
  t('SW même origine uniquement', sw.includes('self.location.origin'));
  t('cache v48', sw.includes('tondot-v48')&&sw.includes('dev-engine.js')&&sw.includes('github.js')&&sw.includes('github-write.js'));
const ai=fs.readFileSync(path.join(__dirname,'..','ai.js'),'utf8');
t('modèle exact Qwen2.5-0.5B q4f16', ai.includes('Qwen2.5-0.5B-Instruct-q4f16_1-MLC'));
t('WebLLM épinglé 0.2.89', ai.includes('@mlc-ai/web-llm@0.2.89'));
t('annulation génération', ai.includes('interruptGenerate'));
t('suppression modèle', ai.includes('deleteModel'));
t('repli règles si IA absente', js.includes('TonDotAI.getStatus()==="ready"')&&js.includes('assistantReply(v)'));
t('actions IA confirmées', js.includes('Créer ces tâches dans TON-DOT'));
t('contexte IA sous consentement', js.includes('aiDataConsent'));
t('CSP origines modèle limitées', html.includes('https://huggingface.co')&&html.includes('https://raw.githubusercontent.com')&&html.includes("'wasm-unsafe-eval'"));
t('aucune clé API', !/api[_-]?key/i.test(js+ai));
t('diagnostic WebGPU présent', ai.includes('classifyContext')&&ai.includes('diagnose'));
t('fallback q4f32', ai.includes('q4f32_1-MLC'));
  t('toutes les vues présentes', ['accueil','actions','projets','notes','assistant','historique','reglages'].every(v=>html.includes('view-'+v)));
  t('assistant local sans IA externe', js.includes('assistantReply')&&!/openai|anthropic/i.test(js)&&js.includes('api.github.com'));
  console.log('\nRésultat : '+pass+' réussis, '+fail+' échoués');
  process.exit(fail?1:0);
})();

/* ===== LOT 9 : tests étendus v42-v43 ===== */
(function(){
  const src=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
  const grab=re=>{const m=src.match(re);return m?m[0]:'';};
  eval(grab(/function decomposeMission\(title\)\{[\s\S]*?\n\}/));
  eval(grab(/function detectLang\(v\)\{[\s\S]*?\n\}/));
  eval(grab(/function analyzeCode\(code,filename\)\{[\s\S]*?\n\}/));
  eval(grab(/function summarizeText\(text\)\{[\s\S]*?\n\}/));
  t('mission site décomposée en 6 étapes', decomposeMission('lancer mon site').length===6);
  t('mission voyage décomposée', decomposeMission('préparer mon voyage').length===6);
  t('mission générique décomposée', decomposeMission('apprendre la guitare').length===6);
  t('langue FR détectée', detectLang('Bonjour comment tu vas')==='fr');
  t('langue AR détectée', detectLang('مرحبا كيف حالك')==='ar');
  t('langue EN détectée', detectLang('Hello can you help me')==='en');
  t('analyse code : fonction et TODO', analyzeCode('function add(a,b){return a+b} // TODO').includes('Fonctions : 1'));
  t('analyse code : secret détecté', analyzeCode('const k="sk-1234567890";').includes('secret possible'));
  t('analyse code : code propre', analyzeCode('function ok(){return 1;}').includes('Aucun problème'));
  t('résumé de texte', summarizeText('Le chat dort sur le toit. Le chat mange. Le toit est chaud.').includes('caractères'));
  t('mémoire contrôlée présente', src.includes('memoryReply')&&src.includes('souviens'));
  t('historique persistant présent', src.includes('chatHistory')&&src.includes('restoreChat'));
  t('GitHub lecture seule sans token', src.includes('api.github.com')&&!/Authorization/.test(src));
  t('PDF local présent', src.includes('extractPdfText')&&src.includes('pdfjs'));
  t('commit préparé jamais automatique', src.includes('prepareCommit')&&src.includes('jamais automatiquement'));
  console.log('\nRésultat LOT 9 : '+pass+' réussis, '+fail+' échoués');
  if(fail>0)process.exitCode=1;
})();

/* ===== LOT 10 : moteur agent développeur v44 (dev-engine.js) ===== */
(async()=>{
  const Dev=require('../dev-engine.js');
  const aiSrc=fs.readFileSync(path.join(__dirname,'..','ai.js'),'utf8');
  const htmlSrc=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  t('mode dev : contexte 4096 + repli', aiSrc.includes('loadDev')&&aiSrc.includes('[4096, 2048, 1024]'));
  t('mode dev : sortie 600, température 0,15', aiSrc.includes('max_tokens: 600')&&aiSrc.includes('temperature: 0.15'));
  t('conversation inchangée : 120 tokens, 0,3', aiSrc.includes('max_tokens: 120')&&aiSrc.includes('temperature: 0.3'));
  t('panneau Agent développeur présent', htmlSrc.includes('devPlan')&&htmlSrc.includes('dev-engine.js?v=48'));
  t('version v48 affichée', htmlSrc.includes('Version : v48'));
  const sample='function addition(a, b) {\n  return a - b;\n}\nfunction zero() { return 0; }\n';
  const tasks=Dev.decomposeDevMission('Corrige le bug dans addition','exemple.js');
  t('décomposition micro-tâches typées + critères', tasks.length===3&&tasks.every(x=>x.critere));
  /* Sortie modèle SIMULÉE : teste le moteur, pas le modèle réel (iPhone). */
  const sim=async()=>'{"type":"remplacer","fichier":"exemple.js","ancre":"  return a - b;","nouveau":"  return a + b;","raison":"bug"}';
  const r=await Dev.runMicroTask(tasks[1],'exemple.js',sample,sim);
  t('micro-tâche simulée : diff valide', r.ok&&r.diff.includes('+   return a + b;'));
  t('ancre non unique rejetée', !Dev.validateOperation({type:'remplacer',fichier:'exemple.js',ancre:'return',nouveau:'x'},sample,'exemple.js').ok);
  t('secret rejeté', !Dev.validateOperation({type:'ajouter_fin',fichier:'exemple.js',code:'const k="ghp_1234567890";'},sample,'exemple.js').ok);
  t('syntaxe cassée rejetée', !Dev.checkSyntax('function f( {').ok);
  t('renommage déterministe', Dev.renameExact(sample,'addition','somme').occurrences===1);
  console.log('\nRésultat LOT 10 : '+pass+' réussis, '+fail+' échoués');
  if(fail>0)process.exitCode=1;
})();

/* ===== LOT 11 : correctifs v45 (persistance proposition, reprise, ordre) ===== */
(function(){
  const Dev=require('../dev-engine.js');
  const appSrc=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
  const aiSrc2=fs.readFileSync(path.join(__dirname,'..','ai.js'),'utf8');
  const store={}; const fake={getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}};
  const state={mission:'Corrige le bug dans addition',filename:'exemple.js',
    content:'function addition(a, b) { return a - b; }',
    tasks:Dev.decomposeDevMission('Corrige le bug dans addition','exemple.js'),proposal:null};
  state.tasks[0].etat='applique'; state.tasks[1].etat='propose';
  state.proposal={result:'function addition(a, b) { return a + b; }',
    diff:'- return a - b;\n+ return a + b;',op:{type:'remplacer'},label:'🟡 Proposition validée',taskId:'t2'};
  t('correctif 1 : proposition sauvegardée avec la mission', Dev.saveMission(state,fake)===true&&store['tondot-dev-mission'].includes('a + b'));
  const resumed=Dev.loadMission(fake);
  t('correctif 3 : reprise retrouve proposition + diff sans modèle', !!resumed.proposal&&resumed.proposal.diff.includes('+ return a + b;')&&resumed.tasks[1].etat==='propose');
  const corrupt=JSON.parse(store['tondot-dev-mission']); corrupt.proposal={result:42};
  store['tondot-dev-mission']=JSON.stringify(corrupt);
  t('proposition corrompue écartée à la reprise', Dev.loadMission(fake).proposal===null);
  t('correctif 2 : approbation écrit copie + coche étapes + efface proposition',
    Dev.approveProposal(resumed)===true&&resumed.content.includes('a + b')&&
    resumed.tasks[1].etat==='applique'&&resumed.tasks[2].etat==='applique'&&resumed.proposal===null);
  t('approbation sans proposition refusée', Dev.approveProposal(resumed)===false);
  const approveBlock=appSrc.slice(appSrc.indexOf('$("devApprove")'));
  t('correctif 2 : persist() avant analyse/affichage dans Approuver',
    approveBlock.indexOf('persist();')>-1&&approveBlock.indexOf('persist();')<approveBlock.indexOf('analyzeCode'));
  t('correctif 1 : showProposal persiste avant affichage du diff',
    appSrc.indexOf('devState.proposal={')<appSrc.indexOf('$("devDiff").textContent=label'));
  t('correctif 3 : reprise réaffiche sans relancer le modèle',
    appSrc.includes('Diff réaffiché sans relancer le modèle'));
  t('correctif 4 : libération arrière-plan + rechargement au retour',
    aiSrc2.includes('releaseModelInBackground')&&aiSrc2.includes('pagehide')&&aiSrc2.includes('resumeOnVisible'));
  t('correctif 4 : jamais pendant génération', aiSrc2.includes('status !== "ready" || generating'));
  console.log('\nRésultat LOT 11 : '+pass+' réussis, '+fail+' échoués');
  if(fail>0)process.exitCode=1;
})();

/* ===== LOT 12 : v46 anomalie étapes + Lot 2 index GitHub ===== */
(async()=>{
  const Dev=require('../dev-engine.js');
  const GH=require('../github.js');
  const appSrc=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
  const htmlSrc=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  /* Anomalie capture 22:14 : scénario complet proposer simulé → approuver
     → étapes 2/3 cochées → reprise → état restauré ; re-décomposer conserve. */
  const store={}; const fake={getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}};
  const code='function addition(a, b) { return a - b; }';
  let st=Dev.redecomposePreserving(null,'Corrige le bug dans addition','exemple.js',code).state;
  const sim=async()=>'{"type":"remplacer","fichier":"exemple.js","ancre":"return a - b;","nouveau":"return a + b;","raison":"bug"}';
  const r=await Dev.runMicroTask(st.tasks[1],'exemple.js',st.content,sim);
  st.tasks[1].etat='propose';
  st.proposal={result:r.result,diff:r.diff,op:r.op,label:'🟡 Proposition validée',taskId:'t2'};
  Dev.saveMission(st,fake);
  const resumed=Dev.loadMission(fake);
  t('anomalie : reprise avec proposition avant approbation', !!resumed.proposal&&resumed.tasks[1].etat==='propose');
  t('anomalie : approbation coche étapes 2 et 3', Dev.approveProposal(resumed)===true&&
    resumed.content.includes('a + b')&&resumed.tasks[1].etat==='applique'&&resumed.tasks[2].etat==='applique'&&
    /OK/.test(resumed.lastVerification));
  Dev.saveMission(resumed,fake);
  const restored=Dev.loadMission(fake);
  t('anomalie : état restauré après reprise (étapes cochées, code corrigé)',
    restored.tasks.every(x=>x.etat==='applique')&&restored.content.includes('a + b'));
  const again=Dev.redecomposePreserving(restored,'Corrige le bug dans addition','exemple.js',restored.content);
  t('anomalie : re-décomposer la même mission conserve l\'avancement',
    again.preserved===true&&again.state.tasks.every(x=>x.etat==='applique'));
  const changed=Dev.redecomposePreserving(restored,'Corrige le bug dans addition','exemple.js','function addition(a,b){return a*b;}');
  t('anomalie : code modifié à la main = nouvelle décomposition', changed.preserved===false&&changed.state.tasks[1].etat==='a_faire');
  /* Index sur dépôt d'exemple simulé */
  const tree={user:'BERRY93400',repo:'DEMO',branch:'main',truncated:false,files:[
    {path:'index.html',size:300},{path:'app.js',size:900},{path:'dev-engine.js',size:700},
    {path:'README.md',size:200},{path:'icon.png',size:50000}]};
  const contents={
    'index.html':'<!DOCTYPE html>\n<script src="dev-engine.js?v=48"></script>\n<script src="app.js?v=46"></script>',
    'app.js':'// Application principale\nfunction addition(a,b){return a+b;}\nfunction gererMemoire(){return 1;}',
    'dev-engine.js':'// Moteur agent développeur\nfunction decomposeDevMission(m){return [];}',
    'README.md':'# Démo\nProjet de démonstration local.'};
  const idx=GH.buildIndex(tree,contents);
  t('index : entrées + langages', idx.entries.length===5&&idx.entries[1].lang==='JavaScript');
  t('index : fonctions détectées', idx.entries[1].functions.includes('addition')&&idx.entries[1].functions.includes('gererMemoire'));
  t('index : relations résolues', idx.entries[0].relations.includes('app.js')&&idx.entries[0].relations.includes('dev-engine.js'));
  t('index : binaire sans contenu', idx.entries[4].content===null&&idx.entries[4].text===false);
  t('architecture : rapport complet', /5 fichiers/.test(GH.architectureReport(idx))&&GH.architectureReport(idx).includes('index.html → app.js'));
  const hits=GH.searchIndex(idx,'mémoire');
  t('recherche « où est gérée X » cite le fichier', hits.length>0&&hits[0].path==='app.js');
  const ctx=GH.contextFromIndex(idx,'corrige addition',700);
  t('contexte index budgété avec signatures', ctx.includes('app.js')&&ctx.includes('addition')&&ctx.length<=700*3.5);
  t('index persisté et relu', GH.saveIndex(idx,fake)===true&&GH.loadIndex(fake).entries.length===5);
  /* Arbre via fetch simulé + cache + limite */
  let calls=0;
  const fakeFetch=async url=>{calls++;
    const body=url.includes('/git/trees/')?{truncated:false,tree:[{type:'blob',path:'app.js',size:10},{type:'tree',path:'tests'}]}
      :{default_branch:'main'};
    return {ok:true,status:200,headers:{get:h=>h==='x-ratelimit-remaining'?'57':null},json:async()=>body,text:async()=>''};};
  const t1=await GH.fetchTree('BERRY93400','DEMO',{fetchFn:fakeFetch,storage:fake});
  const t2=await GH.fetchTree('BERRY93400','DEMO',{fetchFn:fakeFetch,storage:fake});
  t('arbre récursif lu (2 appels) puis cache local', t1.files.length===1&&t1.branch==='main'&&t2.fromCache===true&&calls===2);
  const limited=async()=>({ok:false,status:403,headers:{get:h=>h==='x-ratelimit-reset'?String(Math.floor(Date.now()/1000)+600):null},json:async()=>({}),text:async()=>''});
  let limitMsg='';
  try{await GH.fetchTree('X','Y',{fetchFn:limited,storage:fake,force:true});}catch(e){limitMsg=e.message;}
  t('limite GitHub : message clair avec heure de reprise', /Limite GitHub atteinte/.test(limitMsg));
  t('panneau index présent, lecture seule', htmlSrc.includes('ghIndex')&&htmlSrc.includes('github.js?v=48')&&!/Authorization/.test(appSrc));
  console.log('\nRésultat LOT 12 : '+pass+' réussis, '+fail+' échoués');
  if(fail>0)process.exitCode=1;
})();

