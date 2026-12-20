import {DatabaseSync} from 'node:sqlite';
import {readFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';

const sqlite = new DatabaseSync(':memory:');
for (const name of ['0001_saas.sql', '0002_super_admin.sql']) sqlite.exec(readFileSync('migrations/' + name, 'utf8'));
sqlite.prepare('INSERT INTO users(id,google_sub,email,name,created) VALUES (?,?,?,?,?)').run('existing','sub-existing','existing@gmail.com','Existing user','2026-01-01');
sqlite.exec(readFileSync('migrations/0003_user_tutorial.sql','utf8'));sqlite.exec(readFileSync('migrations/0004_household_audit.sql','utf8'));
assert.deepEqual({...sqlite.prepare("SELECT name,has_completed_tutorial FROM users WHERE id='existing'").get()}, {name:'Existing user',has_completed_tutorial:0});
assert.throws(() => sqlite.prepare("UPDATE users SET has_completed_tutorial=2 WHERE id='existing'").run(), /CHECK/);
let revokeDuringWrite = false;
function prepare(sql, params = []) { return {
  sql, bind(...values) { return prepare(sql,values); },
  async first() { return sqlite.prepare(sql).get(...params) ?? null; },
  async run() {
    if (revokeDuringWrite && sql.startsWith('UPDATE users SET has_completed_tutorial')) {
      sqlite.prepare("UPDATE household_users SET status='removed' WHERE user_id='racy'").run(); revokeDuringWrite = false;
    }
    return {meta:{changes:Number(sqlite.prepare(sql).run(...params).changes)}};
  },
}; }
globalThis.testDB = {prepare};
const cache = new Map(), moduleURL = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const headersURL = moduleURL('export const headers=async()=>globalThis.testRequest.headers;');
function load(file) {
  file = path.resolve(file);
  if (!path.extname(file)) file = existsSync(file+'.ts') ? file+'.ts' : file+'/index.ts';
  if (cache.has(file)) return cache.get(file);
  let source = readFileSync(file,'utf8');
  if (file.endsWith('/db/index.ts')) source = 'export const database=()=>globalThis.testDB;';
  if (file.endsWith('/lib/runtime.ts')) source = "export const settings=()=>({origin:'https://meal.test'});";
  let code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  code = code.replace(/from\s+(['"])next\/headers\1/g,'from '+JSON.stringify(headersURL));
  code = code.replace(/from\s+(['"])(\.[^'"]+)\1/g, (_,q,relative) => 'from '+JSON.stringify(load(path.resolve(path.dirname(file),relative))));
  const url = moduleURL(code); cache.set(file,url); return url;
}
const api = await import(load('app/api/tutorial/route.ts'));
const {hash} = await import(load('lib/security.ts'));
const {tutorialSteps, householdPages, tabFromHash, hashForTab} = await import(load('lib/tutorial.ts'));
sqlite.prepare("INSERT INTO households(id,name) VALUES ('a','House A'),('b','House B')").run();
const tokens = {};
const users = ['existing','manager','spectator','other','nohouse','removed','banned','expired','racy'];
for (const [index, id] of users.entries()) {
  if (id !== 'existing') sqlite.prepare('INSERT INTO users(id,google_sub,email,name,created) VALUES (?,?,?,?,?)').run(id,'sub-'+id,id+'@gmail.com',id,'2026-10-01');
  tokens[id] = (index+1).toString(16).repeat(64);
  sqlite.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(await hash(tokens[id]),id,id==='nohouse'?null:id==='other'?'b':'a',id==='expired'?1:Date.now()+3600000);
  if (id !== 'nohouse') sqlite.prepare('INSERT INTO household_users(household_id,user_id,email,role,status,invited) VALUES (?,?,?,?,?,?)').run(id==='other'?'b':'a',id,id+'@gmail.com',id==='existing'||id==='other'?'owner':id==='manager'?'manager':'spectator',id==='removed'?'removed':'active','2026-10-01');
}
sqlite.prepare("INSERT INTO platform_bans VALUES ('banned','Test ban','2026-10-01','existing')").run();
async function call(id, method='GET', body={has_completed_tutorial:true}, options={}) {
  const headers = {'Content-Type':'application/json'};
  if (id) headers.cookie = '__Host-mm_session='+tokens[id];
  if (method==='POST' && options.origin !== null) headers.origin=options.origin??'https://meal.test';
  if (options.site) headers['sec-fetch-site']=options.site;
  globalThis.testRequest = new Request(options.url??'https://meal.test/api/tutorial?user_id=other',{method,headers,...(method==='POST'?{body:options.raw??JSON.stringify(body)}:{})});
  const response = await api[method](globalThis.testRequest);
  return {status:response.status, data:await response.json(), headers:response.headers};
}
for (const [id,status] of [[null,401],['nohouse',403],['removed',403],['banned',401],['expired',401]]) {
  assert.equal((await call(id)).status,status);
  assert.equal((await call(id,'POST')).status,status);
}
for (const id of ['existing','manager','spectator','other']) {
  const result = await call(id); assert.equal(result.status,200); assert.equal(result.data.has_completed_tutorial,false);
  assert.equal(result.headers.get('cache-control'),'private, no-store');
}
for (const options of [{origin:null},{origin:'https://evil.test'},{url:'https://evil.test/api/tutorial',origin:'https://evil.test'},{site:'cross-site'}]) {
  assert.equal((await call('existing','POST',undefined,options)).status,403);
}
for (const body of [{has_completed_tutorial:false},{has_completed_tutorial:1},{has_completed_tutorial:true,user_id:'other'},{},[],null]) {
  assert.equal((await call('existing','POST',body)).status,400);
}
assert.equal((await call('existing','POST',{}, {raw:'invalid json'})).status,400);
assert.equal((await call('existing','POST',{}, {raw:' '.repeat(1025)})).status,400);
// Skip and Get Started both use the same idempotent, self-only operation.
for (const id of ['existing','manager','spectator']) {
  assert.equal((await call(id,'POST')).data.has_completed_tutorial,true);
  assert.equal((await call(id)).data.has_completed_tutorial,true);
  assert.equal((await call(id,'POST')).status,200);
}
assert.equal((await call('other')).data.has_completed_tutorial,false,'Another household/account was not updated');
const oldToken=tokens.existing;tokens.existing='f'.repeat(64);
sqlite.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(await hash(tokens.existing),'existing','b',Date.now()+3600000);
sqlite.prepare("INSERT INTO household_users(household_id,user_id,email,role,invited) VALUES ('b','existing','existing@gmail.com','spectator','2026-10-01')").run();
assert.equal((await call('existing')).data.has_completed_tutorial,true,'Preference survives new sessions, devices and households');
tokens.existing=oldToken;
revokeDuringWrite=true;
assert.equal((await call('racy','POST')).status,403);
assert.equal(sqlite.prepare("SELECT has_completed_tutorial FROM users WHERE id='racy'").get().has_completed_tutorial,0);
for (const page of householdPages) assert.equal(tabFromHash(hashForTab(page.tab)),page.tab);
assert.equal(tabFromHash('#unknown'),'dashboard');
assert.deepEqual(tutorialSteps('owner').map(step=>step.tab), householdPages.map(page=>page.tab));
assert.equal(tutorialSteps('owner').length,6);
assert.match(tutorialSteps('owner')[5].body,/promote Sub-Admins/);
assert.doesNotMatch(tutorialSteps('manager')[5].body,/promote Sub-Admins/);
assert.doesNotMatch(tutorialSteps('spectator')[2].body,/Log daily/);
assert.doesNotMatch(tutorialSteps('spectator')[3].body,/check the boxes/);
assert.doesNotMatch(tutorialSteps('manager')[4].body,/reset the system/);
assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length,0);
console.log('PASS: tutorial migration preserves existing records, defaults false, authenticated household access for all roles, CSRF, self-only/idempotent completion, session and household persistence, revocation race, six real-page mappings and permission-aware copy.');
