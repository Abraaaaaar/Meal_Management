import Mealhouse from './mealhouse-client';
import { Utensils, ShieldCheck, LockKeyhole } from 'lucide-react';
import { getChatGPTUser, chatGPTSignInPath, chatGPTSignOutPath } from './chatgpt-auth';
import { membership } from '../lib/household';
export const dynamic = 'force-dynamic';
export default async function Page(){
 const user=await getChatGPTUser();
 if(user){const access=await membership(user);if(access)return <Mealhouse/>;}
 return <main className="login-screen"><section className="login-experience" aria-label="Meal Management sign in"><div className="login-brand-panel"><div className="login-wordmark"><span className="login-mini-logo"><Utensils size={21}/></span><span>Meal Management</span></div><div className="login-brand-center"><div className="login-logo-halo"><span className="login-main-logo"><Utensils size={68} strokeWidth={1.5}/></span></div><div className="login-brand-title">Meal<br/>Management<span>.</span></div><p>Every meal. Every taka.</p></div><div className="login-private"><ShieldCheck size={18}/><span>Your household’s private space</span></div></div><div className="login-form-panel"><span className="login-welcome">{user?'HOUSEHOLD ACCESS':'WELCOME HOME'}</span><h1>{user?'Invitation required':'Your household, together.'}</h1><p className="login-description">{user?`Signed in as ${user.email}. Ask the Main Admin to invite this email to the household.`:'Your meals, deposits, and balances — all in one place. Sign in to see your household.'}</p><a className="primary login-signin" href={user?chatGPTSignOutPath():chatGPTSignInPath('/')} target="_top">{user?'Switch account':'Sign in with ChatGPT'}</a><div className="login-access-note"><LockKeyhole size={18}/><p>Only invited accounts can access household records. Use the ChatGPT account with your invited email.</p></div></div></section></main>;
}
