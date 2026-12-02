// summarize.js <records.json...>: log loss at the best scale and share right, 1v1 and team modes, per variant.
// BASE=<name> sets the variant dAll is measured from; FIELD=skill picks the driver value compared.
const fs=require('fs');const list=require(__dirname+'/list.json').list.map(n=>n.toLowerCase());
const sig=z=>1/(1+Math.exp(-z));const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const all=[];for(const f of process.argv.slice(2))all.push(...JSON.parse(fs.readFileSync(f)));
const base=process.env.BASE||'base';
function evalRecs(recs,field){const out={};let LL=0,N=0,RT=0;
 for(const ms of [['1'],['2','3']]){const R=recs.filter(r=>ms.includes(r.mode));const d=R.map(r=>mean(r.A.map(x=>x[field]))-mean(r.B.map(x=>x[field])));
  let best=[1e9,0];for(let k=2;k<=40;k+=0.25){let ll=0;R.forEach((r,i)=>{const p=sig(d[i]/k);ll-=Math.log(r.y?p:1-p)});if(ll<best[0])best=[ll,k]}
  const right=R.filter((r,i)=>d[i]!==0&&(d[i]>0)===(r.y===1)).length;
  // list bias: coefficient on list diff with offset
  const z=d.map(v=>v/best[1]);const xs=R.map(r=>mean(r.A.map(x=>list.includes(x.n)?1:0))-mean(r.B.map(x=>list.includes(x.n)?1:0)));
  let b=0;for(let it=0;it<30;it++){let g=0,h=0;R.forEach((r,i)=>{const p=sig(z[i]+b*xs[i]);g+=(r.y-p)*xs[i];h+=p*(1-p)*xs[i]*xs[i]});b+=g/h}
  out[ms.join('')]={n:R.length,ll:best[0]/R.length,right:right/R.length,listBias:b*best[1]};LL+=best[0];N+=R.length;RT+=right}
 out.all={ll:LL/N,right:RT/N};return out}
const rows=all.map(r=>({...r,e:evalRecs(r.recs,process.env.FIELD||'skill')}));
const b=rows.find(r=>r.name===base);
console.log('name'.padEnd(26),'pairs top27 | ll1    ll23   llAll  dAll(x1000) | right1 right23 | listBias1 listBias23 | places');
for(const r of rows){const e=r.e;console.log(r.name.padEnd(26),(100*r.pairs).toFixed(1),String(r.top27).padStart(3),'|',e['1'].ll.toFixed(4),e['23'].ll.toFixed(4),e.all.ll.toFixed(4),b?((e.all.ll-b.e.all.ll)*1000).toFixed(1).padStart(6):'','|',(100*e['1'].right).toFixed(1),(100*e['23'].right).toFixed(1).padStart(6),'|',e['1'].listBias.toFixed(1).padStart(6),e['23'].listBias.toFixed(1).padStart(8),'|',Object.entries(r.places).map(([n,p])=>n.slice(0,5)+':'+p).join(' '))}
console.log('games',rows[0].e['1'].n,rows[0].e['23'].n);
