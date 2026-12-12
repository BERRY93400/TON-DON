/* Test statique v48 : garde-fous CSS anti-débordement horizontal mobile. */
const fs = require("fs"), path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
let ok = 0, ko = 0;
function t(name, cond) { if (cond) { ok++; console.log("OK   " + name); } else { ko++; console.log("KO   " + name); } }
t("box-sizing global", /\*\{box-sizing:border-box/.test(css));
t("overflow-x hidden html/body", /html,body\{[^}]*overflow-x:hidden/.test(css));
t("pre/code retour à la ligne + coupure", /pre,code\{[^}]*white-space:pre-wrap[^}]*overflow-wrap:anywhere/.test(css));
t("champs min-width 0 / max-width 100%", /textarea,input,select\{[^}]*min-width:0[^}]*\}/.test(css) && /textarea,input,select\{[^}]*max-width:100%/.test(css));
t("rangées flex-wrap", /\.row\{[^}]*flex-wrap:wrap/.test(css));
t("enfants de rangée compressibles", /\.row>\*\{[^}]*min-width:0/.test(css));
t("boutons max-width 100%", /button\{max-width:100%/.test(css));
t("grilles auto-fit bornées", /grid-template-columns:repeat\(auto-fit,minmax\(min\(/.test(css));
t("viewport width=device-width", /name="viewport" content="width=device-width, initial-scale=1/.test(html));
t("version v48 affichée", /Version : v48/.test(html));
t("assets ?v=48", (html.match(/\?v=48/g) || []).length >= 6 && !/\?v=47/.test(html));
console.log("\nRésultat CSS v48 : " + ok + " réussis, " + ko + " échoués");
process.exit(ko ? 1 : 0);
