import {database} from '../../../db';
import {authorize,json,failure} from '../../../lib/household';
import {decryptInvite} from '../../../lib/invite-secret';
export {POST} from '../household/route';
export const dynamic='force-dynamic';
export async function GET(){try{const access=await authorize(true),db=database();const [household,invite]=await Promise.all([db.prepare('SELECT revision FROM households WHERE id=?').bind(access.household_id).first(),db.prepare('SELECT encrypted_code,expires,uses,max_uses FROM invite_codes WHERE household_id=? AND expires>? AND uses<max_uses').bind(access.household_id,Date.now()).first()]);return json({revision:household?.revision,code:invite?.encrypted_code?await decryptInvite(String(invite.encrypted_code),access.household_id):null,legacyCode:!!invite&&!invite.encrypted_code,expires:invite?.expires??null,uses:invite?.uses??0});}catch(e){return failure(e);}}
