import {db,json} from '@/lib/db';
import {token,user} from '@/lib/auth';
import {cookies} from 'next/headers';
import bcrypt from 'bcryptjs';
import {z} from 'zod';
export async function GET(){const u=await user();return u?json(u):json({error:'Sign in required'},401);}
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){
 const {action}=await params;
 if(action==='logout'){(await cookies()).delete('relief_session');return json({ok:true});}
 if(action!=='login')return json({error:'Not found'},404);
 try{const {email,password}=z.object({email:z.string().email(),password:z.string().min(1).max(128)}).parse(await req.json());
 const rows=await db.$queryRaw<{id:number;password_hash:string}[]>`SELECT id,password_hash FROM users WHERE lower(email)=${email.toLowerCase()}`;
 if(!rows[0]||!await bcrypt.compare(password,rows[0].password_hash))return json({error:'Invalid credentials'},401);
 (await cookies()).set('relief_session',await token(rows[0].id),{httpOnly:true,sameSite:'strict',secure:process.env.COOKIE_SECURE==='true',path:'/',maxAge:28800});
 return json({ok:true});}catch{return json({error:'Invalid login or database unavailable'},400);}
}
