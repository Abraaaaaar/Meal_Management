// Exercise the real route handlers with a transactional SQLite-backed D1 adapter.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
for(const file of ['drizzle/0000_superb_spiral.sql','drizzle/0001_spooky_annihilus.sql'])sqlite.exec(readFileSync(file,'utf8'));
function statement(sql,params=[]){return {bind(...values){return statement(sql,values)},async run(){const r=sqlite.prepare(sql).run(...params);return {meta:{changes:Number(r.changes)}}},async first(){return sqlite.prepare(sql).get(...params)||null},async all(){return {results:sqlite.prepare(sql).all(...params)}}}}
// D1 batch returns SELECT rows and mutation metadata; Node SQLite .all also accepts writes, so identify SQL explicitly.
function prepare(sql,params=[]){return {sql,bind(...p){return prepare(sql,p)},run:()=>statement(sql,params).run(),first:()=>statement(sql,params).first(),all:()=>statement(sql,params).all()}}
globalThis.testDB={prepare};
globalThis.testDB.batch=async statements=>{sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(/^\s*SELECT/i.test(s.sql)?await s.all():await s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}};
const moduleURL=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString('base64');
let household=readFileSync('lib/household.ts','utf8').replace(/import \{ database \} from '[^']+';/,"const database=()=>globalThis.testDB;").replace(/import \{ getChatGPTUser, type ChatGPTUser \} from '[^']+';/,"const getChatGPTUser=async()=>globalThis.testUser;");
const householdURL=moduleURL(household);
const mealRateURL=moduleURL(readFileSync('lib/meal-rate.ts','utf8'));
async function route(path){return import(moduleURL(readFileSync(path,'utf8').replace(/import \{ database \} from '[^']+';/,"const database=()=>globalThis.testDB;").replace("'../../../lib/household'",JSON.stringify(householdURL)).replace("'../../../lib/meal-rate'",JSON.stringify(mealRateURL))))}
const ledger=await route('app/api/ledger/route.ts'),settings=await route('app/api/household/route.ts');
const users={owner:{userId:'owner-test',email:'dark.labib.69@gmail.com'},spectator:{userId:'spectator-test',email:'spectator@example.com'},manager:{userId:'manager-test',email:'manager@example.com'},stranger:{userId:'unknown-test',email:'unknown@example.com'}};
const host='https://mealhouse.example';
async function get(who,api=ledger,query=''){globalThis.testUser=users[who]||null;const response=await api.GET(new Request(host+'/api/ledger'+query));return {status:response.status,data:await response.json()}}
async function post(who,values,api=ledger,expected=200,origin=host){globalThis.testUser=users[who]||null;const response=await api.POST(new Request(host+'/api/ledger',{method:'POST',headers:{'Content-Type':'application/json','Origin':origin},body:JSON.stringify(values)}));const data=await response.json();assert.equal(response.status,expected,JSON.stringify(data));return data}
async function save(who,action,values={},expected=200){const current=await get(who);return post(who,{action,period:current.data.period?.id,revision:current.data.revision,...values},ledger,expected)}
async function admin(action,values={},expected=200,who='owner'){const current=await get('owner',settings);return post(who,{action,revision:current.data.household.revision,...values},settings,expected)}
assert.equal((await get(null)).status,401);assert.equal((await get('stranger')).status,403);
assert.equal((await get('owner')).data.viewer.role,'owner');
await admin('invite',{email:users.spectator.email});await admin('invite',{email:users.manager.email});
assert.equal((await get('spectator')).data.viewer.role,'spectator');
await admin('update',{email:users.manager.email,role:'manager'});
assert.equal((await get('spectator',settings)).status,403);assert.equal((await get('manager',settings)).status,403);
for(const action of ['member','member-edit','member-remove','expense','expense-edit','expense-remove','deposit','roster','reset'])await save('spectator',action,{},403);
for(const action of ['invite','update','remove'])await admin(action,{email:'another@example.com'},403,'manager');
await admin('remove',{email:users.owner.email},400);await admin('update',{email:users.owner.email,role:'spectator'},400);
await save('manager','member',{name:'Member One'});await save('owner','member',{name:'Member Two'});
let d=(await get('owner')).data;const m=d.members[0].id,m2=d.members[1].id,date=d.period.month+'-01';
await admin('link-owner',{email:users.owner.email,member:m2});
assert.equal((await get('owner')).data.viewer.member_id,m2);
assert.equal((await get('owner')).data.viewer.role,'owner');
await admin('link-owner',{email:users.owner.email,member:'missing'},400);
await admin('link-owner',{email:users.manager.email,member:m},403);
await admin('link-owner',{email:users.owner.email,member:m},403,'manager');
await admin('link-owner',{email:users.owner.email,member:m},403,'spectator');
await save('owner','deposit',{member:m,date,amount:1000});await save('manager','expense',{date,item:'Rice',quantity:'5 kg',amount:200});
await save('manager','roster',{date,rows:[{member:m,lunch:true,dinner:true},{member:m2,lunch:true,dinner:false}]});
d=(await get('owner')).data;assert.equal(d.deposits.reduce((a,x)=>a+x.amount,0)-d.expenses.reduce((a,x)=>a+x.amount,0),80000);assert.equal(d.meals.reduce((a,x)=>a+x.lunch+x.dinner,0),3);
await save('manager','member-edit',{member:m,name:'Corrected Name',amount:750});d=(await get('owner')).data;assert.equal(d.members.find(x=>x.id===m).name,'Corrected Name');assert.equal(d.deposits.reduce((a,x)=>a+x.amount,0),75000);
await save('manager','expense-edit',{id:d.expenses[0].id,date,item:'Rice & lentils',quantity:'6 kg',amount:300});
await admin('update',{email:users.spectator.email,role:'spectator',member:m});assert.equal((await get('spectator')).data.viewer.member_id,m);
await admin('update',{email:users.manager.email,role:'manager',member:m},400);
await admin('link-owner',{email:users.owner.email,member:m},400);
assert.equal((await get('owner')).data.viewer.member_id,m2);
await admin('link-owner',{email:users.owner.email,member:''});
assert.equal((await get('owner')).data.viewer.member_id,null);
await admin('link-owner',{email:users.owner.email,member:m2});
await post('owner',{action:'member',period:d.period.id,revision:d.revision,name:'Stale'},ledger,409);
d=(await get('owner')).data;await post('owner',{action:'member',period:d.period.id,revision:d.revision,name:'Cross origin'},ledger,403,'https://evil.example');
// Two sessions with the same revision: exactly one succeeds and stale data cannot overwrite it.
await post('manager',{action:'member-edit',period:d.period.id,revision:d.revision,member:m,name:'Corrected Name',amount:900});
await post('owner',{action:'member-edit',period:d.period.id,revision:d.revision,member:m,name:'Stale Name',amount:10},ledger,409);
await save('manager','reset',{month:'2099-01'},403);
d=(await get('owner')).data;const archived=d.period.id;await save('owner','reset',{month:'2099-01'});
await save('manager','member-edit',{member:m,name:'Changed Later',amount:50});await save('manager','deposit',{member:m2,date:'2099-01-01',amount:100});await save('manager','roster',{date:'2099-01-01',rows:[{member:m,lunch:true,dinner:false},{member:m2,lunch:true,dinner:true}]});
await save('manager','member-remove',{member:m});d=(await get('owner')).data;assert.equal(d.members.length,1);assert.ok(d.deposits.every(x=>x.member!==m));assert.ok(d.meals.every(x=>x.member!==m));assert.equal((await get('spectator')).data.viewer.member_id,null);
const archive=(await get('owner',ledger,'?period='+archived)).data;assert.equal(archive.members.find(x=>x.id===m).name,'Corrected Name');assert.equal(archive.deposits.reduce((a,x)=>a+x.amount,0),90000);assert.equal(archive.expenses[0].amount,30000);
await save('owner','expense',{date:'2099-01-01',item:'Test',quantity:'1',amount:10});d=(await get('owner')).data;await save('manager','expense-remove',{id:d.expenses[0].id});assert.equal((await get('owner')).data.expenses.length,0);
await admin('remove',{email:users.manager.email});assert.equal((await get('manager')).status,403);await post('manager',{action:'member',name:'Forbidden'},ledger,403);
// The email invitation cannot be reused by a different stable identity after it has been claimed.
globalThis.testUser={userId:'impostor-test',email:users.spectator.email};assert.equal((await ledger.GET(new Request(host+'/api/ledger'))).status,403);
// Previous calendar month only: never silently compare with a much older archive.
assert.equal((await get('owner')).data.previousMealRate,null);
const prior=(await get('owner')).data;
await save('owner','reset',{month:'2099-02'});
const compared=(await get('owner')).data;
assert.equal(compared.previousMealRate.period.month,'2099-01');
assert.deepEqual(compared.previousMealRate.expenses,prior.expenses.map(({date,amount})=>({date,amount})));
assert.deepEqual(compared.previousMealRate.meals,prior.meals.map(({date,lunch,dinner})=>({date,lunch,dinner})));
assert.equal((await get('spectator')).data.previousMealRate.period.month,'2099-01');
assert.equal((await get('owner',ledger,'?period='+archived)).data.previousMealRate,null);
console.log('PASS: authentication, invitation claims, all role boundaries, account linking, edits/removals, corrections, conflicts, origin checks, revocation, archives and ledger math.');
