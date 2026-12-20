import {createHash} from 'node:crypto';
export const LABELS={pending:'Onbevestigd',confirmed:'Bevestigd',withdrawn:'Afgemeld'};
const statuses={0:'pending',1:'confirmed',2:'withdrawn'};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const text=(v)=>typeof v==='string'&&v.trim().length>0;
export const localDate=(at=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
export function sourceId(link){
  let u;try{u=new URL(link.trim());}catch{throw Error('Ongeldige KNSB-link');}
  if(u.origin!=='https://inschrijven.schaatsen.nl'||u.username||u.password)throw Error('Gebruik uitsluitend https://inschrijven.schaatsen.nl');
  const route=u.hash?u.hash.slice(1):u.pathname;
  const id=route.match(/^\/wedstrijd\/([^/?#]+)(?:\/[^?#]*)?(?:\?[^#]*)?$/i)?.[1];
  if(!id||!uuid.test(id))throw Error('Geen geldig wedstrijd-ID in de link');
  return id.toLowerCase();
}
export function config(input,now=new Date()){
  const id=sourceId(input.url??'');const name=(input.name??'').trim();
  const gender=input.gender??'all', interval=Number(input.interval??15), end=(input.end??'').trim();
  if(!name||name.length>120)throw Error('Geef een weergavenaam op (1–120 tekens)');
  if(!['all','men','women'].includes(gender))throw Error('Onbekend deelnemersfilter');
  if(![5,15,30,60].includes(interval))throw Error('Ongeldige controlefrequentie');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(end)||!Number.isFinite(Date.parse(end))||new Date(end).toISOString().slice(0,10)!==end||end<localDate(now))throw Error('Geef een geldige einddatum op (JJJJ-MM-DD, vandaag of later)');
  return {id,name,gender,interval,end,url:`https://inschrijven.schaatsen.nl/#/wedstrijd/${id}/deelnemers`};
}
const identity=p=>JSON.stringify([p.groupId,p.id]);
const categoryGender=c=>/^H[A-Z0-9]*$/i.test(c)?'men':/^[DV][A-Z0-9]*$/i.test(c)?'women':null;
const position=p=>p.reserve===null?'Geen reserve':`Reserve ${p.reserve}`;
export function parse(raw,gender='all'){
  if(!Array.isArray(raw)||!raw.length)throw Error('Geen herkenbare wedstrijdgroepen in API');
  const groups=[],participants=[],groupIds=new Set(),keys=new Set();
  for(const g of raw){
    if(!text(g?.id)||!text(g.name)||!Array.isArray(g.competitors)||groupIds.has(g.id))throw Error('Ongeldige of dubbele wedstrijdgroep');
    groupIds.add(g.id);groups.push({id:g.id,name:g.name});
    for(const r of g.competitors){
      const c=r?.competitor;
      if(!text(c?.id)||!text(c.fullName)||!text(c.category)||typeof r.status!=='number'||!Object.hasOwn(statuses,r.status)||!Object.hasOwn(r,'reserve')||!(r.reserve===null||Number.isSafeInteger(r.reserve)&&r.reserve>=0))throw Error(`Onbekende deelnemerstructuur in groep ${g.name}`);
      if(c.startNumber!=null&&(!Number.isSafeInteger(c.startNumber)||c.startNumber<0))throw Error(`Onbekend startnummer in groep ${g.name}`);
      const p={groupId:g.id,id:c.id,name:c.fullName,category:c.category,number:c.startNumber??null,club:typeof c.clubFullName==='string'?c.clubFullName:'',status:statuses[r.status],reserve:r.reserve||null};
      const k=identity(p);if(keys.has(k))throw Error(`Dubbele deelnemers-ID in groep ${g.name}`);keys.add(k);
      const sex=categoryGender(c.category);
      if(gender!=='all'&&!sex)throw Error(`Onbekende categorie ${c.category}; gebruik iedereen of controleer de bron`);
      if(gender==='all'||gender===sex)participants.push(p);
    }
  }
  groups.sort((a,b)=>a.id.localeCompare(b.id));participants.sort((a,b)=>identity(a).localeCompare(identity(b)));
  return {groups,participants};
}
export const fingerprint=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
export function validateTransition(before,next){
  if(!next.participants.length)throw Error('Geen deelnemers in geselecteerde categorieën; vorige stand behouden');
  if(!before)return;
  const groupIds=new Set(next.groups.map(g=>g.id));
  if(before.groups.some(g=>!groupIds.has(g.id)))throw Error('Wedstrijdgroep verdwenen; handmatige broncontrole nodig');
  const ids=new Set(next.participants.map(identity));
  for(const g of before.groups){
    const old=before.participants.filter(p=>p.groupId===g.id);
    const overlap=old.filter(p=>ids.has(identity(p))).length;
    if(old.length>=5&&overlap<Math.ceil(old.length*.8))throw Error(`Minder dan 80% overlap in ${g.name}; handmatige broncontrole nodig`);
    if(old.length&& !next.participants.some(p=>p.groupId===g.id))throw Error(`Groep ${g.name} is leeg geworden; handmatige broncontrole nodig`);
  }
}
export function compare(before,next,at){
  const old=new Map(before.participants.map(p=>[identity(p),p])),current=new Map(next.participants.map(p=>[identity(p),p]));
  const groups=new Map([...before.groups,...next.groups].map(g=>[g.id,g.name]));const changes=[];
  const add=(p,type,title,detail,previous=null,after=null)=>changes.push({at,type,groupId:p.groupId,group:groups.get(p.groupId),participant:p.name,title,detail,before:previous,after});
  for(const p of next.participants){
    const q=old.get(identity(p));
    if(!q){add(p,'added','Nieuw op bronlijst',`${LABELS[p.status]} · ${position(p)}`,null,p);continue;}
    if(q.status!==p.status)add(p,'status',p.status==='withdrawn'?'Afmelding':p.status==='confirmed'?'Deelname bevestigd':'Status gewijzigd',`${LABELS[q.status]} → ${LABELS[p.status]}`,q,p);
    if(q.reserve!==p.reserve)add(p,'reserve',p.reserve===null?'Geen reserve meer':'Reservepositie gewijzigd',`${position(q)} → ${position(p)}`,q,p);
    for(const [field,label] of [['name','Naam'],['number','Startnummer'],['club','Vereniging'],['category','Categorie']])if(q[field]!==p[field])add(p,field,`${label} gewijzigd`,`${q[field]??'–'} → ${p[field]??'–'}`,q,p);
  }
  for(const p of before.participants)if(!current.has(identity(p)))add(p,'removed','Niet meer op bronlijst',`Laatste status: ${LABELS[p.status]}. Geen expliciete afmelding.`,p,null);
  return changes;
}
export function success(c,before,next,at){
  validateTransition(before,next);const changes=before?compare(before,next,at):[];
  return {...next,config:c,baselineAt:before?.baselineAt??at,checkedAt:at,lastAttempt:at,health:'ok',error:null,changes:[...(before?.changes??[]),...changes]};
}
export function failure(before,at,error){return {...before,lastAttempt:at,health:'error',error:String(error?.message??error).slice(0,350)};}
export function due(c,state,at,force=false){return localDate(at)<=c.end&&(force||!state||Date.parse(at)-Date.parse(state.lastAttempt)>=c.interval*60000);}
export function summary(s){const counts={confirmed:0,pending:0,withdrawn:0};for(const p of s.participants)counts[p.status]++;return {config:s.config,checkedAt:s.checkedAt,lastAttempt:s.lastAttempt,baselineAt:s.baselineAt,health:s.health,counts,changeCount:s.changes.length};}
