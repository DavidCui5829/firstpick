const fs = require('node:fs');
const archive = JSON.parse(fs.readFileSync('build/seasons/1/players.json'));
const current = JSON.parse(fs.readFileSync('build/seasons/2/players.json'));
const aliases = new Map(current.flatMap((p) => (p.was || []).map((n) => [n.toLowerCase(), p.player])));
const queue = [...new Set(archive.map((p) => aliases.get(p.player.toLowerCase()) || p.player))];
const profiles = {};
let next=0, missing=0;
(async()=>{
  await Promise.all(Array.from({length:5},async()=> {
    while(next<queue.length) {
      const name=queue[next++];
      try {
        const response=await fetch('https://reefscape-ws.frsim.com/account/profile?name='+encodeURIComponent(name),{signal:AbortSignal.timeout(8000)});
        if(response.status===429) { next=queue.length; break; }
        if(!response.ok) { missing++; continue; }
        const {profile}=await response.json();
        if(profile?.name?.toLowerCase()===name.toLowerCase()) profiles[name]=profile; else missing++;
      } catch {missing++}
      await new Promise(r=>setTimeout(r,125));
    }
  }));
  const records=Object.values(profiles).flatMap(p=>(p.rebuiltRanked?.recent||[]).filter(r=>r.at<p.rebuiltRanked.season?.start));
  console.log('Profiles checked',Object.keys(profiles).length,'missing',missing,'Season 1 unique recent match IDs',new Set(records.map(r=>r.game)).size);
  fs.writeFileSync('.firstpick-season1/profiles.json',JSON.stringify(profiles));
})().catch(e=>{console.error(e);process.exitCode=1});
