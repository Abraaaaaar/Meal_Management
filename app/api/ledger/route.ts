import { previousMonth } from '../../../lib/meal-rate';
import { database } from '../../../db';
import { authorize, sameOrigin, json, failure, HttpError, commit } from '../../../lib/household';
export const dynamic='force-dynamic';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
async function init(){const db=database();await db.prepare('INSERT OR IGNORE INTO periods (id,month,slot,created) VALUES (?,?,1,?)').bind('initial',today().slice(0,7),new Date().toISOString()).run();return db;}
export async function GET(request:Request){try{
 const access=await authorize(),db=await init(),requested=new URL(request.url).searchParams.get('period');
 // A read batch sees a consistent ledger revision, including its household membership.
 const reads=await db.batch([db.prepare(requested?'SELECT * FROM periods WHERE id=?':'SELECT * FROM periods WHERE slot=1').bind(...(requested?[requested]:[])),db.prepare('SELECT * FROM households WHERE id=?').bind('mealhouse'),db.prepare('SELECT email,role,member_id FROM household_users WHERE user_id=?').bind(access.userId)]);
 const p:any=reads[0].results[0];if(!p)throw new HttpError('Month not found',404);
 const viewer=reads[2].results[0];if(!viewer)throw new HttpError('Your household access has been removed.',403);
 const results=await db.batch([db.prepare(p.closed?'SELECT s.member AS id,s.name FROM member_snapshots s WHERE s.period=? ORDER BY s.name':'SELECT id,name FROM members WHERE removed IS NULL ORDER BY created,id').bind(...(p.closed?[p.id]:[])),db.prepare('SELECT * FROM deposits WHERE period=? ORDER BY date DESC,rowid DESC').bind(p.id),db.prepare('SELECT * FROM expenses WHERE period=? ORDER BY date DESC,rowid DESC').bind(p.id),db.prepare('SELECT * FROM meals WHERE period=?').bind(p.id),db.prepare('SELECT * FROM periods WHERE closed IS NOT NULL ORDER BY closed DESC')]);
 const previous:any=await db.prepare('SELECT id,month,closed FROM periods WHERE month=? AND closed IS NOT NULL ORDER BY closed DESC LIMIT 1').bind(previousMonth(p.month)).first();
 let previousMealRate=null;
 if(previous){const historical=await db.batch([db.prepare('SELECT date,amount FROM expenses WHERE period=?').bind(previous.id),db.prepare('SELECT date,lunch,dinner FROM meals WHERE period=?').bind(previous.id)]);previousMealRate={period:previous,expenses:historical[0].results,meals:historical[1].results};}
 return json({previousMealRate,period:p,members:results[0].results,deposits:results[1].results,expenses:results[2].results,meals:results[3].results,archives:results[4].results,viewer,household:(reads[1].results[0] as any).name,revision:(reads[1].results[0] as any).revision});
 }catch(e){return failure(e)}}
export async function POST(request:Request){try{
 sameOrigin(request);const access=await authorize(true),b:any=await request.json();if(b.action==='reset'&&access.role!=='owner')throw new HttpError('Only the Main Admin can reset a month.',403);
 const db=await init(),p=await db.prepare('SELECT * FROM periods WHERE slot=1').first();if(!p||b.period!==p.id)throw new HttpError('The active month changed. Reload and try again.',409);
 const id=crypto.randomUUID(),now=new Date().toISOString();
 const validDate=(d:unknown)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d.slice(0,7)===p.month&&!isNaN(new Date(d+'T00:00:00Z').valueOf())&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const money=Math.round(Number(b.amount)*100);const validMoney=(zero=false)=>{if((typeof b.amount!=='number'&&typeof b.amount!=='string')||b.amount===''||!Number.isSafeInteger(money)||money<(zero?0:1)||money>10000000000)throw new HttpError('Enter a valid amount up to ৳100,000,000.')};
 const name=()=>{const v=String(b.name||'').trim();if(!v||v.length>80)throw new HttpError('Enter a name of up to 80 characters.');return v};
 const activeMember=async()=>{if(typeof b.member!=='string'||!await db.prepare('SELECT id FROM members WHERE id=? AND removed IS NULL').bind(b.member).first())throw new HttpError('Member no longer exists. Reload.',409)};
 let operations:(guard:string)=>any[];
 if(b.action==='member'){const n=name();operations=g=>[db.prepare(`INSERT INTO members(id,name,created) SELECT ?,?,? WHERE ${g}`).bind(id,n,now)];}
 else if(b.action==='member-edit'){
  await activeMember();const n=name();validMoney(true);
  const sum=await db.prepare('SELECT COALESCE(SUM(amount),0) AS amount FROM deposits WHERE period=? AND member=?').bind(p.id,b.member).first();const delta=money-Number(sum?.amount||0);
  operations=g=>[db.prepare(`UPDATE members SET name=? WHERE id=? AND removed IS NULL AND ${g}`).bind(n,b.member),...(delta?[db.prepare(`INSERT INTO deposits(id,period,member,date,amount) SELECT ?,?,?,?,? WHERE ${g}`).bind(id,p.id,b.member,today().slice(0,7)===p.month?today():p.month+'-01',delta)]:[])];
 }
 else if(b.action==='member-remove'){
  await activeMember();operations=g=>[db.prepare(`DELETE FROM meals WHERE period=? AND member=? AND ${g}`).bind(p.id,b.member),db.prepare(`DELETE FROM deposits WHERE period=? AND member=? AND ${g}`).bind(p.id,b.member),db.prepare(`UPDATE household_users SET member_id=NULL WHERE member_id=? AND ${g}`).bind(b.member),db.prepare(`UPDATE members SET removed=? WHERE id=? AND ${g}`).bind(now,b.member)];
 }
 else if(b.action==='deposit'||b.action==='expense'||b.action==='expense-edit'){
  if(!validDate(b.date))throw new HttpError('Choose a valid date in the active month.');validMoney();
  if(b.action==='deposit'){await activeMember();operations=g=>[db.prepare(`INSERT INTO deposits(id,period,member,date,amount) SELECT ?,?,?,?,? WHERE ${g}`).bind(id,p.id,b.member,b.date,money)];}
  else{const item=String(b.item||'').trim(),quantity=String(b.quantity||'').trim();if(!item||!quantity||item.length>120||quantity.length>60)throw new HttpError('Enter an item and quantity.');
   if(b.action==='expense-edit'){if(typeof b.id!=='string'||!await db.prepare('SELECT id FROM expenses WHERE id=? AND period=?').bind(b.id,p.id).first())throw new HttpError('Expense no longer exists.',409);operations=g=>[db.prepare(`UPDATE expenses SET date=?,item=?,quantity=?,amount=? WHERE id=? AND period=? AND ${g}`).bind(b.date,item,quantity,money,b.id,p.id)];}
   else operations=g=>[db.prepare(`INSERT INTO expenses(id,period,date,item,quantity,amount) SELECT ?,?,?,?,?,? WHERE ${g}`).bind(id,p.id,b.date,item,quantity,money)];
  }
 }
 else if(b.action==='expense-remove'){if(typeof b.id!=='string'||!await db.prepare('SELECT id FROM expenses WHERE id=? AND period=?').bind(b.id,p.id).first())throw new HttpError('Expense no longer exists.',409);operations=g=>[db.prepare(`DELETE FROM expenses WHERE id=? AND period=? AND ${g}`).bind(b.id,p.id)];}
 else if(b.action==='roster'){
  if(!validDate(b.date)||!Array.isArray(b.rows))throw new HttpError('Choose a valid roster date.');const all=await db.prepare('SELECT id FROM members WHERE removed IS NULL').all();const ids=new Set(all.results.map(x=>x.id));if(b.rows.length!==ids.size||new Set(b.rows.map((x:any)=>x.member)).size!==ids.size||b.rows.some((x:any)=>!ids.has(x.member)||typeof x.lunch!=='boolean'||typeof x.dinner!=='boolean'))throw new HttpError('Members changed. Reload the roster and try again.',409);
  operations=g=>b.rows.map((x:any)=>db.prepare(`INSERT INTO meals(id,period,member,date,lunch,dinner) SELECT ?,?,?,?,?,? WHERE ${g} ON CONFLICT(period,member,date) DO UPDATE SET lunch=excluded.lunch,dinner=excluded.dinner`).bind(crypto.randomUUID(),p.id,x.member,b.date,Number(x.lunch),Number(x.dinner)));
 }
 else if(b.action==='reset'){
  if(typeof b.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month)||b.month<=String(p.month))throw new HttpError('Choose a month after the active month.');
  operations=g=>[db.prepare(`INSERT INTO member_snapshots(id,period,member,name) SELECT ?||id,?,id,name FROM members WHERE removed IS NULL AND ${g}`).bind(id,p.id),db.prepare(`UPDATE periods SET slot=NULL,closed=? WHERE id=? AND slot=1 AND ${g}`).bind(now,p.id),db.prepare(`INSERT INTO periods(id,month,slot,created) SELECT ?,?,1,? WHERE ${g}`).bind(id,b.month,now)];
 }
 else throw new HttpError('Unknown action');
 await commit(access.userId,b.revision,b.action==='reset',operations);return json({ok:true});
 }catch(e){return failure(e)}}
