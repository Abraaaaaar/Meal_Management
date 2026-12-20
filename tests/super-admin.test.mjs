import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';
const sqlite=new DatabaseSync(':memory:');
for(const file of ['0001_saas.sql','0002_super_admin.sql','0003_user_tutorial.sql','0004_household_audit.sql'])sqlite.exec(readFileSync('migrations/'+file,'utf8'));
const queries=[];
function prepare(sql,params=[]){return {sql,bind(...p){return prepare(sql,p)},async run(){queries.push(sql);const r=sqlite.prepare(sql).run(...params);return {meta:{changes:Number(r.changes)}}},async first(){queries.push(sql);return sqlite.prepare(sql).get(...params)||null},async all(){queries.push(sql);return {results:sqlite.prepare(sql).all(...params)}}};}
globalThis.testDB={prepare,batch:async statements=>{sqlite.exec('BEGIN');try{const out=[];for(const s of statements)out.push(/^\s*SELECT/i.test(s.sql)?await s.all():await s.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
globalThis.adminEnv={superAdminEmails:'master@gmail.com'};
const cache=new Map(),moduleURL=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const headerModule=moduleURL('export const headers=async()=>globalThis.testRequest.headers;');
function load(file){file=path.resolve(file);if(!path.extname(file))file=existsSync(file+'.ts')?file+'.ts':file+'/index.ts';if(cache.has(file))return cache.get(file);let source=readFileSync(file,'utf8');
 if(file.endsWith('/db/index.ts'))source='export const database=()=>globalThis.testDB;';
 else if(file.endsWith('/lib/runtime.ts'))source="export const settings=()=>({origin:'https://meal.test',pepper:'a-secure-test-secret-over-32-characters',clientId:'test-client',clientSecret:'test-secret',...globalThis.adminEnv});";
 let code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 code=code.replace(/from\s+(['"])next\/headers\1/g,'from '+JSON.stringify(headerModule));
 code=code.replace(/from\s+(['"])(\.[^'"]+)\1/g,(_,q,relative)=>'from '+JSON.stringify(load(path.resolve(path.dirname(file),relative))));const url=moduleURL(code);cache.set(file,url);return url;}
const admin=await import(load('app/api/super-admin/route.ts')),backup=await import(load('app/api/super-admin/backup/route.ts')),infra=await import(load('app/api/super-admin/infrastructure/route.ts')),ledger=await import(load('app/api/ledger/route.ts')),auth=await import(load('lib/auth.ts'));
sqlite.prepare('INSERT INTO households(id,name) VALUES (?,?)').run('house-a','House A');
sqlite.prepare('INSERT INTO households(id,name) VALUES (?,?)').run('house-b','House B');
const tokens={};for(const [index,id] of ['master','owner','viewer','banned','nohouse'].entries()){tokens[id]=String(index+1).repeat(64);sqlite.prepare('INSERT INTO users(id,google_sub,email,name,created) VALUES (?,?,?,?,?)').run(id,'sub-'+id,id+'@gmail.com',id,new Date().toISOString());const {hash}=await import(load('lib/security.ts'));sqlite.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(await hash(tokens[id]),id,id==='master'||id==='nohouse'?null:'house-a',Date.now()+3600000);}
sqlite.prepare("INSERT INTO household_users(household_id,user_id,email,role,invited) VALUES ('house-a','owner','owner@gmail.com','owner',?)").run(new Date().toISOString());
sqlite.prepare("INSERT INTO household_users(household_id,user_id,email,role,invited) VALUES ('house-a','viewer','viewer@gmail.com','spectator',?)").run(new Date().toISOString());
sqlite.prepare("INSERT INTO platform_bans VALUES ('banned','Initial test ban',?,'master')").run(new Date().toISOString());
for(const id of ['a','b']){sqlite.prepare('INSERT INTO periods(id,household_id,month,slot,created) VALUES (?,?,?,1,?)').run('period-'+id,'house-'+id,'2026-10',new Date().toISOString());sqlite.prepare('INSERT INTO members(id,household_id,name,created) VALUES (?,?,?,?)').run('member-'+id,'house-'+id,'Member '+id,new Date().toISOString());sqlite.prepare('INSERT INTO deposits VALUES (?,?,?,?,?,?)').run('deposit-'+id,'house-'+id,'period-'+id,'member-'+id,'2026-10-01',50000);sqlite.prepare('INSERT INTO expenses VALUES (?,?,?,?,?,?,?)').run('expense-'+id,'house-'+id,'period-'+id,'2026-10-01','Rice','1 kg',5000);sqlite.prepare('INSERT INTO meals VALUES (?,?,?,?,?,?,?)').run('meal-'+id,'house-'+id,'period-'+id,'member-'+id,'2026-10-01',1,1);}
sqlite.prepare("INSERT INTO member_snapshots VALUES ('snap','house-a','period-a','member-a','Member a')").run();
sqlite.prepare("INSERT INTO legacy_claims(household_id,email,role,member_id,invited) VALUES ('house-a','old@gmail.com','spectator','member-a','2026-01-01')").run();
sqlite.prepare("INSERT INTO invite_codes(code_hash,household_id,expires) VALUES ('code','house-a',?)").run(Date.now()+3600000);
function request(id,method='GET',suffix='',body,origin='https://meal.test'){const headers={'Content-Type':'application/json'};if(id)headers.cookie='__Host-mm_session='+tokens[id];if(method!=='GET'&&origin)headers.origin=origin;const r=new Request('https://meal.test/api/super-admin'+suffix,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});globalThis.testRequest=r;return r;}
async function call(api,id,method='GET',suffix='',body,origin){const r=await api[method](request(id,method,suffix,body,origin));return {status:r.status,headers:r.headers,data:await r.json()};}
for(const id of [null,'owner','viewer','nohouse','banned']){
 const expected=!id||id==='banned'?401:403;
 for(const view of ['overview','users','households','schema','audit'])assert.equal((await call(admin,id,'GET','?view='+view)).status,expected);
 assert.equal((await call(backup,id,'POST','/backup',{})).status,expected);
 assert.equal((await call(infra,id)).status,expected);
 assert.equal((await call(admin,id,'POST','',{action:'ban',id:'master',email:'master@gmail.com'})).status,expected);
}
assert.ok(!queries.some(q=>q.startsWith('SELECT COUNT(*) AS n FROM users')),'Unauthorized callers did not run global metrics');
for(const config of ['', 'other@gmail.com', 'master@gmail.com,invalid']){globalThis.adminEnv.superAdminEmails=config;assert.equal((await call(admin,'master')).status,403);}globalThis.adminEnv.superAdminEmails=' MASTER@gmail.com ';
const overview=await call(admin,'master');assert.equal(overview.status,200);assert.equal(overview.data.metrics.signups,5);assert.equal(overview.data.metrics.newToday,5);assert.equal(overview.data.metrics.activeUsers,4);assert.equal(overview.data.metrics.activeHouseholds,1);assert.equal(overview.data.metrics.households,2);assert.equal(overview.headers.get('cache-control'),'private, no-store, max-age=0');
assert.equal((await call(admin,'master','GET','?view=users&q=%27%20OR%201%3D1--')).data.total,0);
assert.equal((await call(admin,'master','GET','?view=users&q=%25')).data.total,0);
assert.equal((await call(admin,'master','GET','?view=users&page=-1')).status,400);
assert.equal((await call(admin,'master','GET','?view=households')).data.total,2);
assert.ok((await call(admin,'master','GET','?view=schema')).data.schema.some(x=>x.name==='platform_bans'));
for(const origin of [null,'https://evil.test']){
 assert.equal((await call(admin,'master','POST','',{action:'ban',id:'viewer'},origin)).status,403);
 assert.equal((await call(backup,'master','POST','/backup',{},origin)).status,403);
}
assert.equal((await call(admin,'master','POST','',{action:'ban',id:'master',confirm:'master@gmail.com',reason:'Protect own access'})).status,403);
const ban={action:'ban',id:'viewer',confirm:'viewer@gmail.com',reason:'Repeated malicious activity'};
assert.equal((await call(admin,'master','POST','',{...ban,confirm:'wrong'})).status,400);
assert.equal((await call(admin,'master','POST','',ban)).status,200);
request('viewer');assert.equal(await auth.getGoogleUser(),null);assert.equal((await call(ledger,'viewer')).status,401);assert.equal((await call(admin,'master')).data.metrics.banned,2);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id='viewer'").get().n,0);
assert.equal((await call(admin,'master','POST','',{...ban,action:'unban',reason:'Reviewed and restored'})).status,200);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM platform_bans WHERE user_id='viewer'").get().n,0);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM household_users WHERE user_id='viewer'").get().n,1);
const exported=await call(backup,'master','POST','/backup',{});assert.equal(exported.status,200);assert.equal(exported.data.format,'mealmanagement-logical-backup-v1');
for(const table of ['users','households','expenses','deposits','meals','sessions','platform_bans','platform_audit','legacy_claims'])assert.ok(Array.isArray(exported.data.tables[table]),table);
// Reconstruct a fresh SQLite database using the exported schema and all rows.
const restored=new DatabaseSync(':memory:');restored.exec('PRAGMA foreign_keys=OFF');for(const s of exported.data.schema.filter(s=>s.type==='table'))restored.exec(s.sql);
for(const [table,rows] of Object.entries(exported.data.tables))for(const row of rows){const columns=Object.keys(row);restored.prepare('INSERT INTO "'+table+'" ('+columns.map(x=>'"'+x+'"').join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')').run(...columns.map(c=>row[c]));}
for(const s of exported.data.schema.filter(s=>s.type==='index'))restored.exec(s.sql);assert.equal(restored.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal(restored.prepare('SELECT COUNT(*) AS n FROM users').get().n,5);
const cryptoModule=await import(load('lib/private-backup.ts')),pass='private-test-passphrase-very-long';
const encrypted=await cryptoModule.encryptBackup(exported.data,pass);assert.ok(!JSON.stringify(encrypted).includes('owner@gmail.com'));assert.deepEqual(await cryptoModule.decryptBackup(encrypted,pass),exported.data);
await assert.rejects(()=>cryptoModule.decryptBackup(encrypted,'wrong-long-passphrase'),/Incorrect passphrase/);
const tampered={...encrypted,ciphertext:(encrypted.ciphertext[0]==='A'?'B':'A')+encrypted.ciphertext.slice(1)};await assert.rejects(()=>cryptoModule.decryptBackup(tampered,pass),/damaged backup/);
const second=await cryptoModule.encryptBackup(exported.data,pass);assert.notEqual(second.salt,encrypted.salt);assert.notEqual(second.iv,encrypted.iv);
assert.equal((await call(backup,'master','POST','/backup',{})).status,200);assert.equal((await call(backup,'master','POST','/backup',{})).status,429);
const deletion={action:'delete-household',id:'house-a',confirm:'House A',backedUp:true,revision:0};
assert.equal((await call(admin,'master','POST','',{...deletion,backedUp:false})).status,400);
assert.equal((await call(admin,'master','POST','',{...deletion,revision:999})).status,409);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM households WHERE id='house-a'").get().n,1);
assert.equal((await call(admin,'master','POST','',deletion)).status,200);
for(const table of ['household_users','periods','members','expenses','meals','deposits','legacy_claims','invite_codes','member_snapshots'])assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM '+table+" WHERE household_id='house-a'").get().n,0,table);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM users WHERE id='owner'").get().n,1);assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM households WHERE id='house-b'").get().n,1);assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length,0);
assert.equal((await call(admin,'master')).data.metrics.householdsCreated,2);assert.equal((await call(admin,'master')).data.metrics.households,1);
assert.equal((await call(infra,'master')).data.configured,false);
const realFetch=globalThis.fetch,secret='fixture-token-not-real';globalThis.adminEnv.cloudflareToken=secret;globalThis.adminEnv.cloudflareZoneId='a'.repeat(32);let fetched=0;
globalThis.fetch=async(url,opts)=>{fetched++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(opts.headers.Authorization,'Bearer '+secret);const payload=JSON.parse(opts.body);assert.equal(payload.variables.zone,'a'.repeat(32));return Response.json({data:{viewer:{zones:[payload.query.includes('firewallEventsAdaptiveGroups')?{events:[{count:3,dimensions:{action:'block'}}]}:{traffic:[{count:100,sum:{edgeResponseBytes:1000}}],hits:[{count:60}]}]}}});};
const monitoring=await call(infra,'master');assert.equal(monitoring.data.traffic.requests,100);assert.equal(monitoring.data.security[0].count,3);assert.ok(!JSON.stringify(monitoring.data).includes(secret));await call(infra,'master');assert.equal(fetched,2,'Cached analytics reused after authorization');
assert.equal((await call(infra,'owner')).status,403);assert.equal(fetched,2);
globalThis.adminEnv.cloudflareToken='different-secret';globalThis.fetch=async()=>Response.json({errors:[{message:'private error different-secret'}]},{status:403});const unavailable=await call(infra,'master');assert.equal(unavailable.data.traffic,null);assert.equal(unavailable.data.security,null);assert.equal(unavailable.data.notices.length,2);assert.ok(!JSON.stringify(unavailable.data).includes('different-secret'));globalThis.fetch=realFetch;
console.log('PASS: fail-closed allowlist, real cookie sessions, every privileged endpoint, CSRF/origin checks, role separation, ban/session revocation, transactional deletion, audit, backup reconstruction, encryption/tamper/wrong-password checks, analytics permissions and caching.');
