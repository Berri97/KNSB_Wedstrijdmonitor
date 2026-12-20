import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';
const id='3b13cea7-60ce-4671-8df2-281db73d723f',id2='20d9b927-5630-4591-a8f8-b7c5606ef7e6';
test('CLI: toevoegen, dubbele wedstrijd blokkeren, update, snapshot en geïsoleerde bronfout',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'knsb-test-'));
 try{
 await fs.cp(new URL('../scripts',import.meta.url),path.join(dir,'scripts'),{recursive:true});await fs.mkdir(path.join(dir,'public/data'),{recursive:true});await fs.writeFile(path.join(dir,'public/data/index.json'),'[]');
 await fs.writeFile(path.join(dir,'mock.mjs'),`globalThis.fetch=async url=>{const fail=process.env.FAIL_ID&&url.includes(process.env.FAIL_ID);return {ok:!fail,status:fail?503:200,json:async()=>[{id:'group',name:'Mannen',competitors:[{competitor:{id:'person',fullName:'Test Persoon',category:'HSA',startNumber:1,clubFullName:'Test'},reserve:null,status:Number(process.env.MOCK_STATUS||0)}]}]}};`);
 const run=(mode,id,extra={})=>spawnSync(process.execPath,['--import','./mock.mjs','scripts/monitor.mjs'],{cwd:dir,encoding:'utf8',env:{...process.env,MODE:mode,WEDSTRIJD_URL:`https://inschrijven.schaatsen.nl/#/wedstrijd/${id}/deelnemers`,WEDSTRIJD_NAAM:'Test '+id,GENDER:'men',INTERVAL:'5',END_DATE:'2099-12-31',FORCE:'true',GITHUB_OUTPUT:'',...extra}});
 const read=async f=>JSON.parse(await fs.readFile(path.join(dir,'public/data',f),'utf8'));
 let r=run('add',id);assert.equal(r.status,0,r.stderr);const baseline=await read(id+'.json');assert.equal(baseline.changes.length,0);assert.equal((await read('index.json')).length,1);
 r=run('add',id);assert.equal(r.status,1);assert.deepEqual(await read(id+'.json'),baseline);
 r=run('add',id2);assert.equal(r.status,0,r.stderr);assert.equal((await read('index.json')).length,2);
 r=run('update',id,{MOCK_STATUS:'1',FAIL_ID:id2});assert.equal(r.status,0,r.stderr);const s=await read(id+'.json'),f=await read(id2+'.json');assert.equal(s.changes.length,1);assert.equal(s.changes[0].type,'status');assert.equal(s.baselineAt,baseline.baselineAt);assert.equal(f.health,'error');assert.equal(f.participants[0].status,'pending');assert.equal((await fs.readdir(path.join(dir,'snapshots',id))).length,2);assert.equal((await fs.readdir(path.join(dir,'snapshots',id2))).length,1);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
