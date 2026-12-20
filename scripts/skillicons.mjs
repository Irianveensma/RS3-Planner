// Fetches the RS3 skill icons from the RuneScape Wiki and packs them into data/skill_icons.json (data URLs)
import { writeFileSync } from "node:fs";
const SK=["Attack","Defence","Strength","Constitution","Ranged","Prayer","Magic","Cooking","Woodcutting","Fletching","Fishing","Firemaking","Crafting","Smithing","Mining","Herblore","Agility","Thieving","Slayer","Farming","Runecrafting","Hunter","Construction","Summoning","Dungeoneering","Divination","Invention","Archaeology","Necromancy"];
const UA={"User-Agent":"RS3-Planner (github.com/Irianveensma/RS3-Planner)"};
const out={};
for(const s of SK){
  for(const f of [`${s}.png`,`${s}-icon.png`]){
    try{const r=await fetch("https://runescape.wiki/images/"+encodeURIComponent(f),{headers:UA});
      if(!r.ok)continue;const b=Buffer.from(await r.arrayBuffer());
      if(b.length<100)continue;out[s]="data:image/png;base64,"+b.toString("base64");console.log(s,f,b.length);break}catch(e){}
  }
  if(!out[s])console.log("missing",s);
  await new Promise(r=>setTimeout(r,300));
}
writeFileSync("data/skill_icons.json",JSON.stringify(out));
