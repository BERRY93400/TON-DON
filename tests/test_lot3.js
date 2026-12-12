/* Tests LOT 13 (v47 écriture GitHub App) — API SIMULÉE, aucun appel réel.
   Exécution : node tests/test_lot3.js */
const fs=require('fs'), path=require('path');
const htmlSrc=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const js=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
let pass=0,fail=0;
function t(name,cond){if(cond){pass++;console.log('OK  ',name);}else{fail++;console.log('FAIL',name);}}

/* ===== LOT 13 : v47 écriture GitHub App — API SIMULÉE, aucun appel réel ===== */
(async()=>{
  const W=require('../github-write.js');
  const store={}; const fake={getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}};
  /* Coffre chiffré : jeton jamais en clair, code personnel requis */
  await W.storeToken({access_token:'gho_SIMULE',refresh_token:'ghr_SIMULE'},'code-perso-123',{storage:fake});
  t('lot3 : jeton stocké chiffré (absent en clair)', W.hasStoredToken(fake)&&!JSON.stringify(store).includes('gho_SIMULE'));
  const back=await W.loadToken('code-perso-123',{storage:fake});
  t('lot3 : déverrouillage avec le bon code', back.access_token==='gho_SIMULE');
  let wrong=false; try{await W.loadToken('mauvais-code',{storage:fake});}catch(e){wrong=/incorrect/.test(e.message);}
  t('lot3 : mauvais code rejeté', wrong);
  W.eraseToken(fake);
  t('lot3 : effacement du jeton (déconnexion)', !W.hasStoredToken(fake));
  /* Config : Client ID public, relais workers.dev uniquement */
  const cfg=W.saveConfig({clientId:'Iv23liSIMULE',proxyUrl:'https://tondot-auth.exemple.workers.dev/'},fake);
  t('lot3 : config relais normalisée', cfg.proxyUrl==='https://tondot-auth.exemple.workers.dev');
  let badProxy=false; try{W.saveConfig({clientId:'x',proxyUrl:'https://evil.example.com'},fake);}catch(e){badProxy=true;}
  t('lot3 : relais hors workers.dev refusé', badProxy);
  /* Device flow simulé : code, pending, slow_down, ok, refus, désactivé */
  let pollStep=0;
  const authFetch=async(url,opts)=>{
    const body=new URLSearchParams(opts.body);
    let data;
    if(url.endsWith('/login/device/code')){
      data=body.get('client_id')==='Iv23liSIMULE'
        ?{device_code:'dev_SIMULE',user_code:'ABCD-1234',verification_uri:'https://github.com/login/device',expires_in:900,interval:5}
        :{error:'incorrect_client_credentials'};
    }else{
      pollStep++;
      data=pollStep===1?{error:'authorization_pending'}
        :pollStep===2?{error:'slow_down',interval:10}
        :{access_token:'gho_SIMULE',refresh_token:'ghr_SIMULE',expires_in:28800,refresh_token_expires_in:15897600,token_type:'bearer'};
    }
    return {ok:true,status:200,json:async()=>data};
  };
  const dc=await W.requestDeviceCode(cfg,authFetch);
  t('lot3 : device code simulé reçu', dc.userCode==='ABCD-1234'&&dc.interval===5);
  t('lot3 : poll pending simulé', (await W.pollOnce(cfg,dc.deviceCode,authFetch)).state==='pending');
  t('lot3 : poll slow_down simulé', (await W.pollOnce(cfg,dc.deviceCode,authFetch)).state==='slow_down');
  const okPoll=await W.pollOnce(cfg,dc.deviceCode,authFetch);
  t('lot3 : poll ok simulé (jeton + renouvellement)', okPoll.state==='ok'&&okPoll.token.refresh_token==='ghr_SIMULE');
  const denied=async()=>({ok:true,status:200,json:async()=>({error:'access_denied'})});
  t('lot3 : refus utilisateur = aucun jeton', (await W.pollOnce(cfg,'x',denied)).state==='error');
  const disabled=async()=>({ok:true,status:200,json:async()=>({error:'device_flow_disabled'})});
  t('lot3 : device flow désactivé expliqué', /Enable Device Flow/.test((await W.pollOnce(cfg,'x',disabled)).message));
  const corsFail=async()=>{throw new TypeError('Failed to fetch');};
  let corsMsg=''; try{await W.requestDeviceCode({clientId:'Iv23liSIMULE',proxyUrl:''},corsFail);}catch(e){corsMsg=e.message;}
  t('lot3 : blocage CORS direct expliqué (relais requis)', /CORS/.test(corsMsg)&&/relais/.test(corsMsg));
  /* Garde-fous */
  t('lot3 : branche mission slugifiée', W.branchForMission('Corrige le bug dans addition')==='tondot/corrige-le-bug-dans-addition');
  let mainRefused=false; try{W.assertWritableBranch('main','main');}catch(e){mainRefused=true;}
  let otherRefused=false; try{W.assertWritableBranch('feature/x','main');}catch(e){otherRefused=true;}
  t('lot3 : écriture main et branches libres refusées', mainRefused&&otherRefused&&W.assertWritableBranch('tondot/mission','main')==='tondot/mission');
  let delRefused=false; try{W.assertFilesWritable([{path:'a.js',content:'x',sha:null}]);}catch(e){delRefused=/Suppression/.test(e.message);}
  t('lot3 : suppression de fichier refusée', delRefused);
  let repoRefused=false; try{W.assertRepoAllowed([{owner:'BERRY93400',repo:'tondot-demo'}],'BERRY93400','TON-DON');}catch(e){repoRefused=true;}
  t('lot3 : dépôt hors installation refusé', repoRefused);
  /* Écriture complète SIMULÉE : branche + commit + PR, ordre des appels */
  const calls=[];
  const apiFetch=async(url,opts)=>{
    const method=(opts&&opts.method)||'GET'; const path=url.replace('https://api.github.com','');
    calls.push(method+' '+path);
    let data={};
    if(path.includes('/git/ref/heads/'))data={object:{sha:'baseSHA'}};
    else if(path.includes('/git/commits/baseSHA'))data={tree:{sha:'baseTree'}};
    else if(path.endsWith('/git/blobs'))data={sha:'blobSHA'};
    else if(path.endsWith('/git/trees'))data={sha:'treeSHA'};
    else if(path.endsWith('/git/commits'))data={sha:'commitSHA1234567'};
    else if(path.endsWith('/git/refs'))data={ref:'refs/heads/tondot/corrige-le-bug'};
    else if(path.endsWith('/pulls'))data={number:7,html_url:'https://github.com/BERRY93400/tondot-demo/pull/7'};
    else if(path==='/user/installations')data={installations:[{id:42}]};
    else if(path.includes('/repositories'))data={repositories:[{name:'tondot-demo',full_name:'BERRY93400/tondot-demo',default_branch:'main',private:false,owner:{login:'BERRY93400'}}]};
    return {ok:true,status:201,json:async()=>data};
  };
  const allowed=await W.listInstalledRepos('gho_SIMULE',apiFetch);
  t('lot3 : dépôts installés listés (simulé)', allowed.length===1&&allowed[0].fullName==='BERRY93400/tondot-demo');
  const out=await W.createMissionPullRequest({token:'gho_SIMULE',owner:'BERRY93400',repo:'tondot-demo',
    defaultBranch:'main',allowedRepos:allowed,mission:'Corrige le bug',
    files:[{path:'exemple.js',content:'function addition(a,b){return a+b;}'}],
    approved:true,diffShown:true,fetchFn:apiFetch});
  t('lot3 : branche+commit+PR simulés', out.branch==='tondot/corrige-le-bug'&&out.prNumber===7&&
    calls.some(c=>c.startsWith('POST /repos/BERRY93400/tondot-demo/git/refs'))&&
    !calls.some(c=>c.includes('DELETE')));
  /* Refus avant tout appel : pas de jeton / pas d'approbation / diff non vu */
  const before=calls.length; let refusals=0;
  for(const bad of [{token:'',approved:true,diffShown:true},{token:'gho_SIMULE',approved:false,diffShown:true},
                    {token:'gho_SIMULE',approved:true,diffShown:false}]){
    try{await W.createMissionPullRequest(Object.assign({owner:'BERRY93400',repo:'tondot-demo',
      allowedRepos:allowed,mission:'X',files:[{path:'a.js',content:'x'}],fetchFn:apiFetch},bad));}
    catch(e){refusals++;}
  }
  t('lot3 : sans jeton/approbation/diff = zéro appel API', refusals===3&&calls.length===before);
  /* Branche déjà existante : arrêt, aucun force-push */
  const existsFetch=async(url,opts)=>{
    const path=url.replace('https://api.github.com','');
    if(path.endsWith('/git/refs'))return {ok:false,status:422,json:async()=>({message:'Reference already exists'})};
    return apiFetch(url,opts);
  };
  let existsMsg='';
  try{await W.createMissionPullRequest({token:'gho_SIMULE',owner:'BERRY93400',repo:'tondot-demo',
    defaultBranch:'main',allowedRepos:allowed,mission:'Corrige le bug',
    files:[{path:'exemple.js',content:'x'}],approved:true,diffShown:true,fetchFn:existsFetch});}
  catch(e){existsMsg=e.message;}
  t('lot3 : branche existante = arrêt sans écrasement', /existe déjà/.test(existsMsg));
  /* Aucun secret dans le code livré, panneau présent */
  const writeSrc=fs.readFileSync(path.join(__dirname,'..','github-write.js'),'utf8');
  t('lot3 : aucun client_secret ni jeton codé en dur', !/client_secret\s*[:=]\s*['"][^'"]+['"]/.test(writeSrc)&&!/gh[opusr]_[A-Za-z0-9]{20,}/.test(writeSrc+htmlSrc+js));
  t('lot3 : panneau écriture présent v47', htmlSrc.includes('ghwConnect')&&htmlSrc.includes('github-write.js?v=47')&&htmlSrc.includes('jamais main'));
  console.log('\nRésultat LOT 13 : '+pass+' réussis, '+fail+' échoués');
  if(fail>0)process.exitCode=1;
})();
