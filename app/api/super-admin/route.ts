import {database} from '../../../db';
import {HttpError} from '../../../lib/household';
import {requireSuperAdmin,masterEmails,adminJson,adminFailure,audit} from '../../../lib/super-admin';
import {rateLimit} from '../../../lib/rate-limit';
export const dynamic='force-dynamic';
const n=(r:any)=>Number(r?.n||0);
export async function GET(request:Request){try{
 const actor=await requireSuperAdmin(),db=database(),params=new URL(request.url).searchParams,view=params.get('view')||'overview';
 const page=Number(params.get('page')||0),q=(params.get('q')||'').trim();if(!Number.isInteger(page)||page<0||page>10000||q.length>80)throw new HttpError('Invalid page or search.');
 const like='%'+q.replace(/[\\%_]/g,x=>'\\'+x)+'%',limit=25,offset=page*limit;
 if(view==='overview'){
  const now=Date.now(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
  const start=new Date(date+'T00:00:00+06:00').toISOString(),end=new Date(now).toISOString();
  const r=await db.batch([
   db.prepare('SELECT COUNT(*) AS n FROM users'),
   db.prepare('SELECT COUNT(DISTINCT s.user_id) AS n FROM sessions s WHERE s.expires>? AND NOT EXISTS(SELECT 1 FROM platform_bans b WHERE b.user_id=s.user_id)').bind(now),
   db.prepare('SELECT COUNT(*) AS n FROM users WHERE created>=? AND created<=?').bind(start,end),
   db.prepare('SELECT COUNT(*) AS n FROM households'),
   db.prepare("SELECT COUNT(DISTINCT s.household_id) AS n FROM sessions s JOIN household_users h ON h.household_id=s.household_id AND h.user_id=s.user_id AND h.status='active' WHERE s.expires>? AND NOT EXISTS(SELECT 1 FROM platform_bans b WHERE b.user_id=s.user_id)").bind(now),
   db.prepare('SELECT COUNT(*) AS n FROM platform_bans'),
   db.prepare("SELECT COUNT(*) AS n FROM platform_audit WHERE action='delete-household'"),
   db.prepare('SELECT id,actor_email,action,target_id,details,created FROM platform_audit ORDER BY created DESC,id DESC LIMIT 8')
  ]);
  return adminJson({actor:actor.email,updatedAt:end,metrics:{signups:n(r[0].results[0]),activeUsers:n(r[1].results[0]),newToday:n(r[2].results[0]),households:n(r[3].results[0]),activeHouseholds:n(r[4].results[0]),banned:n(r[5].results[0]),householdsCreated:n(r[3].results[0])+n(r[6].results[0])},audit:r[7].results});
 }
 if(view==='users'){
  const where="(u.email LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\')";
  const r=await db.batch([db.prepare(`SELECT u.id,u.email,u.name,u.created,b.reason AS ban_reason,b.created AS banned_at,(SELECT COUNT(*) FROM household_users h WHERE h.user_id=u.id AND h.status='active') AS households FROM users u LEFT JOIN platform_bans b ON b.user_id=u.id WHERE ${where} ORDER BY u.created DESC,u.id LIMIT ? OFFSET ?`).bind(like,like,limit,offset),db.prepare(`SELECT COUNT(*) AS n FROM users u WHERE ${where}`).bind(like,like)]);
  return adminJson({rows:r[0].results,total:n(r[1].results[0]),page,limit,protectedEmails:masterEmails()});
 }
 if(view==='households'){
  const where="(h.name LIKE ? ESCAPE '\\' OR h.id LIKE ? ESCAPE '\\')";
  const r=await db.batch([db.prepare(`SELECT h.id,h.name,h.revision,(SELECT MIN(p.created) FROM periods p WHERE p.household_id=h.id) AS created,(SELECT email FROM household_users hu WHERE hu.household_id=h.id AND hu.role='owner' AND hu.status='active') AS owner,(SELECT COUNT(*) FROM household_users hu WHERE hu.household_id=h.id AND hu.status='active') AS accounts,(SELECT COUNT(*) FROM members m WHERE m.household_id=h.id AND m.removed IS NULL) AS profiles FROM households h WHERE ${where} ORDER BY h.name,h.id LIMIT ? OFFSET ?`).bind(like,like,limit,offset),db.prepare(`SELECT COUNT(*) AS n FROM households h WHERE ${where}`).bind(like,like)]);
  return adminJson({rows:r[0].results,total:n(r[1].results[0]),page,limit});
 }
 if(view==='schema'){const r=await db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND sql IS NOT NULL ORDER BY tbl_name,type,name").all();return adminJson({schema:r.results});}
 if(view==='audit'){const r=await db.batch([db.prepare('SELECT * FROM platform_audit ORDER BY created DESC,id DESC LIMIT ? OFFSET ?').bind(limit,offset),db.prepare('SELECT COUNT(*) AS n FROM platform_audit')]);return adminJson({rows:r[0].results,total:n(r[1].results[0]),page,limit});}
 throw new HttpError('Unknown admin view.',404);
 }catch(e){return adminFailure(e);}}
export async function POST(request:Request){try{
 const actor=await requireSuperAdmin(request,true);await rateLimit('super-write:'+actor.userId,20,60000);
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw new HttpError('Use JSON.');
 const b:any=await request.json(),db=database(),id=String(b.id||'');if(!id||id.length>100)throw new HttpError('Invalid target.');
 if(b.action==='ban'||b.action==='unban'){
  const target=await db.prepare('SELECT id,email FROM users WHERE id=?').bind(id).first();if(!target)throw new HttpError('Account not found.',404);
  if(masterEmails().includes(String(target.email).toLowerCase())||id===actor.userId)throw new HttpError('Master accounts cannot be banned.',403);
  if(b.confirm!==target.email)throw new HttpError('Type the exact account email to confirm.');
  const reason=String(b.reason||'').trim();if(reason.length<5||reason.length>300)throw new HttpError('Enter a reason of 5–300 characters.');
  await db.batch([b.action==='ban'?db.prepare('INSERT INTO platform_bans(user_id,reason,created,actor_id) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET reason=excluded.reason,created=excluded.created,actor_id=excluded.actor_id').bind(id,reason,new Date().toISOString(),actor.userId):db.prepare('DELETE FROM platform_bans WHERE user_id=?').bind(id),db.prepare('DELETE FROM sessions WHERE user_id=?').bind(id),audit(actor,b.action,id,{email:target.email,reason})]);return adminJson({ok:true});
 }
 if(b.action==='delete-household'){
  if(b.backedUp!==true)throw new HttpError('Confirm a recent backup before deletion.');
  if(!Number.isSafeInteger(b.revision))throw new HttpError('Reload the household list.',409);
  const target=await db.prepare('SELECT id,name,revision FROM households WHERE id=?').bind(id).first();if(!target)throw new HttpError('Household not found.',404);
  if(b.confirm!==target.name)throw new HttpError('Type the exact household name to confirm.');
  const event=crypto.randomUUID(),guard='EXISTS(SELECT 1 FROM platform_audit WHERE id=?)';
  const statements=[db.prepare("INSERT INTO platform_audit(id,actor_id,actor_email,action,target_id,details,created) SELECT ?,?,?,'delete-household',id,?,? FROM households WHERE id=? AND name=? AND revision=?").bind(event,actor.userId,actor.email,JSON.stringify({name:target.name}),new Date().toISOString(),id,b.confirm,b.revision),db.prepare(`UPDATE sessions SET household_id=NULL WHERE household_id=? AND ${guard}`).bind(id,event),...['legacy_claims','invite_codes','meals','deposits','expenses','member_snapshots','household_users','members','periods','audit_logs'].map(table=>db.prepare(`DELETE FROM ${table} WHERE household_id=? AND ${guard}`).bind(id,event)),db.prepare(`DELETE FROM households WHERE id=? AND ${guard}`).bind(id,event)];
  const result=await db.batch(statements);if(!result[0].meta.changes)throw new HttpError('Household changed. Reload before deleting.',409);return adminJson({ok:true});
 }
 throw new HttpError('Unknown admin action.');
 }catch(e){return adminFailure(e);}}
