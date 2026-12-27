// Temporary research: current wiki strategy text for every boss
import fs from "node:fs";
const API="https://runescape.wiki/api.php",UA={"user-agent":"rs3-planner (github.com/Irianveensma/RS3-Planner)"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function api(q){for(let a=0;a<3;a++){try{const r=await fetch(API+"?"+new URLSearchParams({format:"json",formatversion:"2",...q}),{headers:UA});if(!r.ok)throw new Error(r.status);const j=await r.json();await sleep(400);return j}catch(e){console.log("retry",e.message);await sleep(3000)}}return{}}
async function page(title){const j=await api({action:"query",prop:"revisions",rvprop:"content|timestamp",rvslots:"main",redirects:"1",titles:title});const p=j.query&&j.query.pages&&j.query.pages[0];if(!p||p.missing||!p.revisions)return null;return{title:p.title,edited:p.revisions[0].timestamp,text:p.revisions[0].slots.main.content}}
const B=JSON.parse(fs.readFileSync("data/bosses.json","utf8"));const L=Array.isArray(B)?B:B.bosses;
const EXTRA={"Araxxi":["Araxxor/Strategies","Araxxi/Strategies"],"Legiones":["Legio/Strategies","Legio Primus/Strategies"],"Nex, Angel of Death":["Nex: Angel of Death/Strategies","Nex, Angel of Death/Strategies"],"The Barrows: Rise of the Six":["Barrows: Rise of the Six/Strategies"],"Dagannoth Kings":["Dagannoth Kings/Strategies"],"Nex":["Nex/Strategies"],"Zemouregal & Vorkath":["Vorkath/Strategies"],"Vindicta & Gorvek":["Vindicta/Strategies"],"Rex Matriarchs":["Rex Matriarchs/Strategies"],"The Gate of Elidinis":["Gate of Elidinis/Strategies","The Gate of Elidinis/Strategies"]};
const out={};
for(const b of L){const n=b.name,short=n.split(",")[0];const titles=[...new Set([...(EXTRA[n]||[]),n+"/Strategies",short+"/Strategies",n.replace(/^The /,"")+"/Strategies",n])];const got=[];
 for(const t of titles){const p=await page(t);if(p&&!got.some(g=>g.title===p.title))got.push(p);if(got.some(g=>g.title.includes("Strategies"))&&t===n)break}
 out[n]=got;console.log(n,got.map(g=>g.title+" "+g.edited.slice(0,10)+" "+g.text.length).join(" | ")||"NOTHING")}
fs.writeFileSync("research/guides.json",JSON.stringify(out));
