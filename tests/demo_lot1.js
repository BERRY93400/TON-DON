/* Démonstration Lot 1 — 5 micro-tâches réelles sur code d'exemple local.
   IMPORTANT : les sorties « modèle » ci-dessous sont SIMULÉES (le Qwen local
   WebGPU ne tourne pas dans cet environnement). Elles testent le MOTEUR
   (validation, rejet, correction, diff), pas le modèle. La validation du
   modèle réel se fera sur l'iPhone de Broklin. */
const Dev = require('../dev-engine.js');
const vm = require('vm');
let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('OK  ', name); } else { fail++; console.log('FAIL', name); } }
function realSyntax(code) { try { new vm.Script(code); return true; } catch (e) { return false; } }

const sample = [
  '// Exemple local de démonstration',
  'function addition(a, b) {',
  '  return a - b; // BUG: devrait additionner',
  '}',
  '',
  'function saluer(nom) {',
  '  return "Bonjour " + nom;',
  '}',
  '',
  'const total = addition(2, 3);',
  ''
].join('\n');

/* Sorties modèle SIMULÉES, étiquetées comme telles */
const simulated = {
  corriger: [
    // essai 1 : ancre fausse -> rejet attendu, erreur réinjectée
    '{"type":"remplacer","fichier":"exemple.js","ancre":"return a * b;","nouveau":"return a + b;","raison":"bug"}',
    // essai 2 : ancre exacte -> accepté
    '{"type":"remplacer","fichier":"exemple.js","ancre":"  return a - b; // BUG: devrait additionner","nouveau":"  return a + b;","raison":"addition, pas soustraction"}'
  ],
  ajouter_fonction: [
    '```json\n{"type":"ajouter_fin","fichier":"exemple.js","code":"function multiplier(a, b) {\\n  return a * b;\\n}","raison":"nouvelle fonction"}\n```'
  ],
  ajouter_test: [
    '{"type":"ajouter_fin","fichier":"exemple.js","code":"function test_addition() {\\n  return addition(2, 3) === 5 && addition(-1, 1) === 0;\\n}","raison":"test unitaire"}'
  ],
  documenter: [
    '{"type":"ajouter_apres","fichier":"exemple.js","apres":"// Exemple local de démonstration","code":"/** addition(a, b) : renvoie la somme de a et b. */","raison":"documentation"}'
  ]
};
function simGen(queue) {
  let i = 0;
  return async () => queue[Math.min(i++, queue.length - 1)];
}

(async () => {
  let validDiffs = 0;

  // 1. Corriger (avec rejet puis correction réinjectée)
  let tasks = Dev.decomposeDevMission('Corrige le bug dans addition', 'exemple.js');
  t('décomposition en 3 micro-tâches typées', tasks.length === 3 && tasks[1].type === 'corriger');
  let r1 = await Dev.runMicroTask(tasks[1], 'exemple.js', sample, simGen(simulated.corriger));
  t('1. corriger : diff valide après 2 essais (rejet puis correction)', r1.ok && r1.attempts === 2);
  if (r1.ok) { validDiffs++; console.log(r1.diff); t('1. résultat syntaxiquement valide (vm.Script)', realSyntax(r1.result)); }

  // 2. Ajouter une fonction
  let r2 = await Dev.runMicroTask({ objectif: 'Ajoute une fonction multiplier' }, 'exemple.js', sample, simGen(simulated.ajouter_fonction));
  t('2. ajouter fonction : diff valide (fences JSON tolérées)', r2.ok);
  if (r2.ok) { validDiffs++; t('2. syntaxe réelle valide', realSyntax(r2.result)); }

  // 3. Ajouter un test
  let r3 = await Dev.runMicroTask({ objectif: 'Ajoute un test pour addition' }, 'exemple.js', sample, simGen(simulated.ajouter_test));
  t('3. ajouter test : diff valide', r3.ok);
  if (r3.ok) validDiffs++;

  // 4. Documenter
  let r4 = await Dev.runMicroTask({ objectif: 'Documente la fonction addition' }, 'exemple.js', sample, simGen(simulated.documenter));
  t('4. documenter : diff valide', r4.ok);
  if (r4.ok) validDiffs++;

  // 5. Renommer — outil déterministe, aucun modèle
  let r5 = Dev.renameExact(sample, 'addition', 'somme');
  t('5. renommer déterministe : 2 occurrences', r5.ok && r5.occurrences === 2);
  if (r5.ok) { validDiffs++; console.log(Dev.computeDiff(sample, r5.result)); }

  t('CRITÈRE PLAN : au moins 4/5 micro-tâches avec diff valide (' + validDiffs + '/5)', validDiffs >= 4);

  // Garde-fous
  let bad1 = Dev.validateOperation({ type: 'remplacer', fichier: 'exemple.js', ancre: 'return', nouveau: 'return 0;' }, sample, 'exemple.js');
  t('ancre non unique rejetée', !bad1.ok);
  let bad2 = Dev.validateOperation({ type: 'ajouter_fin', fichier: 'exemple.js', code: 'const k = "sk-1234567890abcdef";' }, sample, 'exemple.js');
  t('secret rejeté', !bad2.ok);
  let bad3 = Dev.validateOperation({ type: 'ajouter_fin', fichier: 'exemple.js', code: 'function casse( { return 1;' }, sample, 'exemple.js');
  t('syntaxe cassée rejetée', !bad3.ok);
  t('checkSyntax accepte regex et gabarits', Dev.checkSyntax('const r = /a{2,3}/g; const s = `x ${1 + 2} y`;').ok);
  t('checkSyntax rejette accolade manquante', !Dev.checkSyntax('function f() { return 1;').ok);

  // Contexte budgété sur gros fichier
  const big = Array.from({ length: 2000 }, (_, i) => 'function f' + i + '() { return ' + i + '; }').join('\n') +
    '\nfunction cibleAddition(a,b){ return a+b; }';
  const ctx = Dev.selectContext(big, 'corrige cibleAddition', 2500);
  t('contexte budgété ≤ 2500 tokens et signalé tronqué', ctx.truncated && ctx.tokens <= 2600 && ctx.text.includes('cibleAddition'));

  // Persistance / reprise
  const mem = {}; const storage = { getItem: k => mem[k] || null, setItem: (k, v) => mem[k] = v, removeItem: k => delete mem[k] };
  Dev.saveMission({ mission: 'test', filename: 'exemple.js', tasks: tasks, content: sample }, storage);
  const restored = Dev.loadMission(storage);
  t('mission persistée et reprise exacte', restored && restored.mission === 'test' && restored.tasks.length === 3);
  Dev.clearMission(storage);
  t('mission effacée', Dev.loadMission(storage) === null);

  console.log('\nDÉMO LOT 1 (sorties modèle SIMULÉES) : ' + pass + ' réussis, ' + fail + ' échoués');
  process.exit(fail ? 1 : 0);
})();
