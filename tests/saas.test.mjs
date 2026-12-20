import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';
const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync('migrations/0001_saas.sql','utf8'));sqlite.exec(readFileSync('migrations/0002_super_admin.sql','utf8'));sqlite.exec(readFileSync('migrations/0003_user_tutorial.sql','utf8'));sqlite.exec(readFileSync('migrations/0004_household_audit.sql','utf8'));
const preparedSQL=[];
function prepare(sql,params=[]){preparedSQL.push(sql);return {sql,bind(...p){return prepare(sql,p)},async run(){const r=sqlite.prepare(sql).run(...params);return {meta:{changes:Number(r.changes)}}},async first(){return sqlite.prepare(sql).get(...params)||null},async all(){return {results:sqlite.prepare(sql).all(...params)}}};}
globalThis.testDB={prepare,batch:async statements=>{sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(/^\s*SELECT/i.test(s.sql)?await s.all():await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const cache=new Map();function moduleURL(code){return 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');}
function load(file){file=path.resolve(file);if(!path.extname(file))file=existsSync(file+'.ts')?file+'.ts':file+'/index.ts';if(cache.has(file))return cache.get(file);let source;
if(file.endsWith('/db/index.ts'))source='export const database=()=>globalThis.testDB;';
else if(file.endsWith('/lib/runtime.ts'))source="export const settings=()=>({origin:'https://meal.test',pepper:'a-secure-test-secret-over-32-characters',clientId:'test-client',clientSecret:'test-secret'});";
else if(file.endsWith('/lib/auth.ts'))source="export async function getGoogleUser(){const u=globalThis.testUser;if(!u)return null;const s=await globalThis.testDB.prepare('SELECT household_id FROM sessions WHERE token_hash=? AND expires>?').bind(u.sessionHash,Date.now()).first();return s?{...u,householdId:s.household_id}:null;}";
else source=readFileSync(file,'utf8');
let code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;code=code.replace(/from\s+(['"])(\.[^'"]+)\1/g,(_,quote,relative)=>'from '+JSON.stringify(load(path.resolve(path.dirname(file),relative))));const url=moduleURL(code);cache.set(file,url);return url;}
const ledger=await import(load('app/api/ledger/route.ts')),settings=await import(load('app/api/household/route.ts')),onboard=await import(load('app/api/onboarding/route.ts'));
const ids=['alice','bob','carol','dave'];for(const id of ids){sqlite.prepare('INSERT INTO users(id,google_sub,email,name,created) VALUES (?,?,?,?,?)').run(id,'google-'+id,id+'@gmail.com',id,'2026-01-01');sqlite.prepare('INSERT INTO sessions VALUES (?,?,NULL,?)').run('session-'+id,id,Date.now()+3600000);}
function who(id){globalThis.testUser=id?{userId:id,email:id+'@gmail.com',displayName:id,sessionHash:'session-'+id}:null;}
async function get(id,api=ledger,period=''){who(id);const r=await api.GET(new Request('https://meal.test/api/ledger'+(period?'?period='+period:'')));return {status:r.status,data:await r.json()};}
async function post(id,api,body,status=200,origin='https://meal.test'){who(id);const r=await api.POST(new Request('https://meal.test/api/test',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;}
async function save(id,action,body={},status=200){const {data}=await get(id);return post(id,ledger,{action,revision:data.revision,period:data.period?.id,...body},status);}
async function admin(id,action,body={},status=200){const {data}=await get(id,settings);return post(id,settings,{action,revision:data.household?.revision,...body},status);}
assert.equal((await get(null)).status,401);assert.equal((await get('alice')).status,403);
await post('alice',onboard,{action:'create',name:'House A'});await post('bob',onboard,{action:'create',name:'House B'});
const A=(await get('alice')).data,B=(await get('bob')).data;assert.notEqual(A.period.id,B.period.id);assert.equal(A.period.month,B.period.month);assert.notEqual(A.viewer.household_id,B.viewer.household_id);
// A sync check must authorize the current membership without reading ledger tables.
async function check(id){who(id);const r=await ledger.GET(new Request('https://meal.test/api/ledger?check=1&household_id='+B.viewer.household_id));return {status:r.status,cache:r.headers.get('cache-control'),data:await r.json()};}
assert.equal((await check(null)).status,401);
const sqlStart=preparedSQL.length,initialCheck=await check('alice');
assert.equal(initialCheck.status,200);assert.equal(initialCheck.data.revision,A.revision);assert.equal(initialCheck.data.viewer.household_id,A.viewer.household_id);
assert.equal(initialCheck.cache,'private, no-store');assert.equal(initialCheck.data.meals,undefined);
assert.ok(!preparedSQL.slice(sqlStart).some(sql=>/FROM (meals|deposits|expenses|periods|members|member_snapshots)\b/i.test(sql)));
await save('alice','member',{name:'Alice member'});await save('bob','member',{name:'Bob member'});
assert.ok((await check('alice')).data.revision>initialCheck.data.revision);
let a=(await get('alice')).data,b=(await get('bob')).data;const am=a.members[0].id,bm=b.members[0].id,date=a.period.month+'-01';
await save('alice','deposit',{member:am,date,amount:1000});await save('alice','expense',{date,item:'Rice',quantity:'5 kg',amount:200});await save('alice','roster',{date,rows:[{member:am,lunch:true,dinner:true}]});
for(const action of ['member-edit','member-remove','deposit'])await save('bob',action,{member:am,date,name:'Intruder',amount:10},409);
a=(await get('alice')).data;await save('bob','expense-edit',{id:a.expenses[0].id,date,item:'Changed',quantity:'1',amount:1},409);await save('bob','expense-remove',{id:a.expenses[0].id},409);
assert.equal((await get('bob',ledger,a.period.id)).status,404);assert.equal((await get('bob')).data.expenses.length,0);assert.equal((await get('alice')).data.deposits[0].amount,100000);
assert.throws(()=>sqlite.prepare('INSERT INTO deposits VALUES (?,?,?,?,?,?)').run('foreign',B.viewer.household_id,B.period.id,am,date,1),/FOREIGN KEY/);
const invite=await admin('alice','generate-code');assert.match(invite.code,/^[A-HJ-NP-Z2-9]{6}$/);await post('carol',onboard,{action:'join',code:invite.code.toLowerCase()});assert.equal((await get('carol')).data.viewer.role,'spectator');assert.equal((await get('carol')).data.members[0].id,am);
assert.equal((await check('carol')).data.viewer.role,'spectator');
const readOnlyInvite=await import(load('app/api/invite/route.ts')),readOnlyHistory=await import(load('app/api/history/route.ts'));assert.equal((await get('carol',readOnlyInvite)).status,403);assert.equal((await get('carol',readOnlyHistory)).status,200);await post('carol',settings,{action:'generate-code'},403);

for(const action of ['member','member-edit','member-remove','expense','expense-edit','expense-remove','deposit','roster','reset'])await save('carol',action,{},403);
assert.equal((await get('carol',settings)).status,403);await admin('alice','update',{user:'carol',role:'manager',member:am});assert.equal((await check('carol')).data.viewer.role,'manager');assert.equal((await check('carol')).data.viewer.member_id,am);await save('carol','member',{name:'Manager added'});
// Manager invite access and exact household-scoped audit snapshots.
const inviteAPI=await import(load('app/api/invite/route.ts')),historyAPI=await import(load('app/api/history/route.ts'));
const managerCode=await post('carol',settings,{action:'generate-code',revision:(await get('carol')).data.revision});invite.code=managerCode.code;
assert.equal((await get('carol',inviteAPI)).data.code,managerCode.code);
assert.equal((await get('alice',inviteAPI)).data.code,managerCode.code);
assert.equal((await get('bob',inviteAPI)).data.code,null);
const encryptedInvite=sqlite.prepare('SELECT encrypted_code FROM invite_codes WHERE household_id=?').get(A.viewer.household_id).encrypted_code;
assert.ok(!encryptedInvite.includes(managerCode.code));
const cryptoInvite=await import(load('lib/invite-secret.ts'));
await assert.rejects(()=>cryptoInvite.decryptInvite(encryptedInvite,B.viewer.household_id));
await save('carol','expense',{date,item:'Audit fixture',quantity:'1 kg',amount:25});
const fixtureExpense=(await get('carol')).data.expenses.find(x=>x.item==='Audit fixture');
await save('carol','expense-edit',{id:fixtureExpense.id,date,item:'Audit corrected',quantity:'2 kg',amount:35});
await save('carol','expense-remove',{id:fixtureExpense.id});
const logs=(await get('carol',historyAPI)).data.entries.filter(x=>x.record_id===fixtureExpense.id);
assert.deepEqual(logs.map(x=>x.action),['removed','updated','added']);assert.ok(logs.every(x=>x.actor_id==='carol'));
assert.equal(logs[0].before.amount,3500);assert.equal(logs[1].before.amount,2500);assert.equal(logs[1].after.amount,3500);
assert.ok(!JSON.stringify((await get('carol',historyAPI)).data).includes(managerCode.code));
assert.ok(!(await get('bob',historyAPI)).data.entries.some(x=>x.actor_id==='carol'));
const originalRevision=(await get('carol')).data.revision;
sqlite.exec("CREATE TEMP TRIGGER block_audit BEFORE INSERT ON audit_logs WHEN NEW.entity='expenses' BEGIN SELECT RAISE(ABORT,'test audit failure'); END");
await save('carol','expense',{date,item:'Must roll back',quantity:'1',amount:2},503);
sqlite.exec('DROP TRIGGER block_audit');
assert.equal((await get('carol')).data.revision,originalRevision);
assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM expenses WHERE item='Must roll back'").get().n,0);
assert.equal(sqlite.prepare('SELECT audit_actor_id FROM households WHERE id=?').get(A.viewer.household_id).audit_actor_id,null);
for(const action of ['revoke-code','update','remove'])await post('carol',settings,{action,user:'bob'},403);
await admin('alice','update',{user:'bob',role:'manager'},404);await admin('bob','update',{user:'alice',role:'manager'},404);await admin('alice','link-owner',{user:'alice',member:bm},400);await admin('alice','remove',{user:'alice'},400);await admin('alice','update',{user:'alice',role:'spectator'},400);
await admin('alice','link-owner',{user:'alice',member:am},400);await admin('alice','update',{user:'carol',role:'manager',member:''});await admin('alice','link-owner',{user:'alice',member:am});assert.equal((await get('alice')).data.viewer.member_id,am);
await admin('alice','remove',{user:'carol'});assert.equal((await check('carol')).status,403);assert.equal((await get('carol')).status,403);await post('carol',onboard,{action:'join',code:invite.code},403);
const rotated=await admin('alice','generate-code');await post('dave',onboard,{action:'join',code:invite.code},400);await admin('alice','revoke-code');await post('dave',onboard,{action:'join',code:rotated.code},400);
let fresh=await admin('alice','generate-code');sqlite.prepare('UPDATE invite_codes SET expires=0').run();await post('dave',onboard,{action:'join',code:fresh.code},400);
fresh=await admin('alice','generate-code');sqlite.prepare('UPDATE invite_codes SET uses=max_uses').run();await post('dave',onboard,{action:'join',code:fresh.code},400);await post('dave',onboard,{action:'join',code:'AAAAAA'},400);await post('dave',onboard,{action:'join',code:'AAAAAA'},429);
a=(await get('alice')).data;await post('alice',ledger,{action:'member',period:a.period.id,revision:a.revision,name:'Blocked'},403,'https://evil.test');await save('alice','member-edit',{member:am,name:'Updated',amount:900});await post('alice',ledger,{action:'member-edit',period:a.period.id,revision:a.revision,member:am,name:'Stale',amount:0},409);
await save('alice','reset',{month:'2099-01'});assert.equal((await get('bob')).data.archives.length,0);assert.equal((await get('bob',ledger,a.period.id)).status,404);assert.equal((await get('alice',ledger,a.period.id)).data.members.find(m=>m.id===am).name,'Updated');
assert.equal((await get('bob')).data.previousMealRate,null);
assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length,0);
// Exercise the OAuth start/callback/logout handlers with locally signed Google fixtures.
const oauthStart=await import(load('app/api/auth/google/route.ts')),oauthCallback=await import(load('app/api/auth/callback/route.ts')),logout=await import(load('app/api/auth/logout/route.ts'));
const start=await oauthStart.GET(new Request('https://meal.test/api/auth/google'));assert.equal(start.status,302);const googleURL=new URL(start.headers.get('location'));assert.equal(googleURL.hostname,'accounts.google.com');assert.equal(googleURL.searchParams.get('code_challenge_method'),'S256');
const state=googleURL.searchParams.get('state'),nonce=googleURL.searchParams.get('nonce');const oauthCookie='__Host-mm_oauth='+state;
const signing=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);const jwk=await crypto.subtle.exportKey('jwk',signing.publicKey);jwk.kid='fixture';const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const jwtBody=enc({alg:'RS256',kid:'fixture'})+'.'+enc({iss:'https://accounts.google.com',sub:'google-fixture',email:'new@gmail.com',email_verified:true,aud:'test-client',nonce,exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000)});const jwt=jwtBody+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signing.privateKey,new TextEncoder().encode(jwtBody))).toString('base64url');
let tokenToReturn=jwt;const realFetch=globalThis.fetch;globalThis.fetch=async(url,options)=>{if(url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[jwk]});assert.equal(url,'https://oauth2.googleapis.com/token');const params=new URLSearchParams(options.body);assert.equal(params.get('redirect_uri'),'https://meal.test/api/auth/callback');assert.equal(params.get('code_verifier').length,64);return Response.json({id_token:tokenToReturn});};
const invalid=await oauthCallback.GET(new Request('https://meal.test/api/auth/callback?state='+state+'&code=fixture',{headers:{cookie:'__Host-mm_oauth=wrong'}}));assert.equal(invalid.status,400);
const callbackRequest=()=>new Request('https://meal.test/api/auth/callback?state='+state+'&code=fixture',{headers:{cookie:oauthCookie}});const signed=await oauthCallback.GET(callbackRequest());assert.equal(signed.status,302);assert.equal(signed.headers.get('location'),'https://meal.test/onboarding');const sessionCookie=signed.headers.getSetCookie().find(s=>s.startsWith('__Host-mm_session='));assert.match(sessionCookie,/HttpOnly; Secure; SameSite=Lax/);assert.equal((await oauthCallback.GET(callbackRequest())).status,400);
const sessionToken=sessionCookie.split(';')[0];assert.equal((await logout.POST(new Request('https://meal.test/api/auth/logout',{method:'POST',headers:{origin:'https://evil.test',cookie:sessionToken}}))).status,403);const before=sqlite.prepare('SELECT COUNT(*) AS n FROM sessions').get().n;assert.equal((await logout.POST(new Request('https://meal.test/api/auth/logout',{method:'POST',headers:{origin:'https://meal.test',cookie:sessionToken}}))).status,303);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,before-1);
// A banned Google subject cannot obtain a fresh session even with a valid Google token.
const fixtureUser=sqlite.prepare("SELECT id FROM users WHERE google_sub='google-fixture'").get();
sqlite.prepare('INSERT INTO platform_bans VALUES (?,?,?,?)').run(fixtureUser.id,'Sign-in ban test',new Date().toISOString(),'alice');
const secondStart=await oauthStart.GET(new Request('https://meal.test/api/auth/google'));const secondURL=new URL(secondStart.headers.get('location')),secondState=secondURL.searchParams.get('state');
const bannedBody=enc({alg:'RS256',kid:'fixture'})+'.'+enc({iss:'https://accounts.google.com',sub:'google-fixture',email:'new@gmail.com',email_verified:true,aud:'test-client',nonce:secondURL.searchParams.get('nonce'),exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000)});
tokenToReturn=bannedBody+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signing.privateKey,new TextEncoder().encode(bannedBody))).toString('base64url');
const sessionsBeforeBan=sqlite.prepare('SELECT COUNT(*) AS n FROM sessions').get().n;
assert.equal((await oauthCallback.GET(new Request('https://meal.test/api/auth/callback?state='+secondState+'&code=fixture',{headers:{cookie:'__Host-mm_oauth='+secondState}}))).status,400);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,sessionsBeforeBan);
globalThis.fetch=realFetch;
console.log('PASS: tenant isolation, foreign keys, all role boundaries, invite rotation/expiry/use cap, removed-user denial, throttling, owner protection, profile links, origin checks, stale writes, archives.');
