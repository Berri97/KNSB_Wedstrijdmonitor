import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {config,parse,fingerprint,success,failure,due,summary} from './model.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const dataDir=path.join(root,'public/data');
const registryFile=path.join(dataDir,'index.json');
const stateFile=id=>path.join(dataDir,`${id}.json`);
const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
async function write(f,v){await fs.mkdir(path.dirname(f),{recursive:true});await fs.writeFile(f+'.tmp',JSON.stringify(v,null,2)+'\n');await fs.rename(f+'.tmp',f);}
async function fetchOnce(c){
  const response=await fetch(`https://inschrijven.schaatsen.nl/api/competitions/${c.id}/competitors`,{headers:{accept:'application/json','cache-control':'no-cache'},signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!response.ok)throw Error(`KNSB API HTTP ${response.status}`);
  return parse(await response.json(),c.gender);
}
async function source(c){const a=await fetchOnce(c),b=await fetchOnce(c);if(fingerprint(a)!==fingerprint(b))throw Error('Twee bronmetingen verschillen; volgende controle probeert opnieuw');return b;}
async function persist(s){
  const f=path.join(root,'snapshots',s.config.id,s.checkedAt.replace(/[:.]/g,'-')+'.json');
  await write(f,{checkedAt:s.checkedAt,groups:s.groups,participants:s.participants});
  await write(stateFile(s.config.id),s);
}
async function main(){
  const registry=await read(registryFile);if(!Array.isArray(registry))throw Error('Ongeldig wedstrijdregister');
  const mode=process.env.MODE??'update';
  if(mode==='add'){
    const c=config({url:process.env.WEDSTRIJD_URL,name:process.env.WEDSTRIJD_NAAM,gender:process.env.GENDER,interval:process.env.INTERVAL,end:process.env.END_DATE});
    if(registry.some(x=>x.config.id===c.id))throw Error('Wedstrijd bestaat al; bestaande historie blijft ongewijzigd');
    const data=await source(c);const s=success(c,null,data,new Date().toISOString());
    await persist(s);registry.push(summary(s));await write(registryFile,registry);
    console.log(`Toegevoegd: ${c.name} · ${s.groups.length} brongroepen · ${s.participants.length} geselecteerde inschrijvingen`);
    return;
  }
  if(mode!=='update')throw Error('Onbekende modus');
  let errors=0,updated=0;
  for(let i=0;i<registry.length;i++){
    const c=registry[i].config;
    if(!due(c,registry[i],new Date().toISOString(),process.env.FORCE==='true'))continue;
    const before=await read(stateFile(c.id));let next;
    try{const data=await source(c);next=success(c,before,data,new Date().toISOString());}
    catch(e){errors++;next=failure(before,new Date().toISOString(),e);console.warn(`Bronfout ${c.name}: ${next.error}`);await write(stateFile(c.id),next);registry[i]=summary(next);continue;}
    await persist(next);registry[i]=summary(next);updated++;
    console.log(`${c.name}: ${next.participants.length} inschrijvingen, ${next.changes.length-before.changes.length} nieuwe mutaties`);
  }
  if(updated||errors)await write(registryFile,registry);
  console.log(`${updated} bijgewerkt, ${errors} bronfouten. Bij bronfout blijven vorige gegevens bewaard.`);
  if(process.env.GITHUB_OUTPUT)await fs.appendFile(process.env.GITHUB_OUTPUT,`source_errors=${errors}\n`);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
