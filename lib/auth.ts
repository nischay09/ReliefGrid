import { SignJWT,jwtVerify } from 'jose';
import {cookies} from 'next/headers';
import {db} from './db';
export type User={id:number;name:string;email:string;role:string;organization_id:number|null};
function secret(){const s=process.env.AUTH_SECRET;if(!s||s.length<32)throw Error('Set AUTH_SECRET (32+ characters)');return new TextEncoder().encode(s);}
export async function token(id:number){return new SignJWT({}).setProtectedHeader({alg:'HS256'}).setSubject(String(id)).setIssuedAt().setExpirationTime('8h').sign(secret());}
export async function user():Promise<User|null>{try{const t=(await cookies()).get('relief_session')?.value;if(!t)return null;const {payload}=await jwtVerify(t,secret());const rows=await db.$queryRaw<User[]>`SELECT u.id,u.name,u.email,r.name role,u.organization_id FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=${Number(payload.sub)}`;return rows[0]??null;}catch{return null;}}
export const admin=(u:User)=>u.role==='Administrator';
export const coordinator=(u:User)=>admin(u)||u.role==='Relief Coordinator';
