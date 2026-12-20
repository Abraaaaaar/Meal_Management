export function invitationLinks(email:string,origin:string){
 const subject='Invitation to our Mealhouse household';
 const body=`You’re invited to our Mealhouse household.\n\nOpen ${origin}/ and sign in with the ChatGPT account registered to ${email}.\n\nYou can view our shared meals, grocery expenses, and balances.`;
 const query=new URLSearchParams({view:'cm',fs:'1',to:email,su:subject,body});
 return {body,subject,gmail:'https://mail.google.com/mail/?'+query.toString(),mailto:'mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)};
}
