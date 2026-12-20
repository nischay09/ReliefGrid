import {db,json} from '@/lib/db';
import {user,admin} from '@/lib/auth';
import {tables} from '@/lib/meta';
import {readFileSync} from 'node:fs';
import path from 'node:path';
const queries=()=>readFileSync(path.join(process.cwd(),'sql','queries.sql'),'utf8').trim().split(/\n(?=-- \d\d )/).map(x=>{const [label,...sql]=x.split('\n');return {label:label.replace(/^-- /,''),sql:sql.join('\n').trim()};});
export async function GET(req:Request){
 const u=await user();if(!u||!admin(u))return json({error:'Forbidden'},403);
 try{
 const p=new URL(req.url).searchParams,idx=p.get('query'),list=queries();
 if(idx!==null){const q=list[Number(idx)];if(!q||!/^(SELECT|WITH)\s/i.test(q.sql))return json({error:'Unknown predefined query'},400);
 const start=performance.now();const rows=await db.$transaction(async tx=>{await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '5s'");return tx.$queryRawUnsafe(q.sql);});return json({rows,ms:Math.round((performance.now()-start)*100)/100,sql:q.sql});}
 const counts=await Promise.all(Object.keys(tables).map(async t=>({table:t,count:(await db.$queryRawUnsafe<{n:number}[]>(`SELECT COUNT(*)::int n FROM "${t}"`))[0].n})));
 const columns=await db.$queryRaw`SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position`;
 const constraints=await db.$queryRaw`SELECT conrelid::regclass::text table_name,conname,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2`;
 const views=await db.$queryRaw`SELECT viewname,definition FROM pg_views WHERE schemaname='public'`;
 const triggers=await db.$queryRaw`SELECT event_object_table,trigger_name,action_statement FROM information_schema.triggers WHERE trigger_schema='public'`;
 return json({queries:list,counts,columns,constraints,views,triggers});
 }catch{return json({error:'Explorer query failed'},500);}
}
