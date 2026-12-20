import {db,json} from '@/lib/db';
import {user} from '@/lib/auth';
import {tables,canRead,canWrite,scope} from '@/lib/meta';
import {z} from 'zod';
export async function GET(req:Request){
 const u=await user();if(!u)return json({error:'Sign in required'},401);
 const p=new URL(req.url).searchParams,t=p.get('table')??'',meta=tables[t];if(!meta||!canRead(u,t))return json({error:'Forbidden'},403);
 const fields=Object.keys(meta.fields).filter(k=>k!=='password_hash'),sort=fields.includes(p.get('sort')??'')?p.get('sort'):'id';
 const q=p.get('q')??'',page=Math.max(1,Number(p.get('page'))||1),limit=20;
 const filterColumn=['status','severity','priority','type'].find(k=>fields.includes(k)&&meta.fields[k].choices.length);const filter=p.get('filter')??'';
 const where=`(${scope(u,t)}) AND ${filterColumn?`($2='' OR "${filterColumn}"=$2)`:"($2::text IS NOT NULL)"} AND (${fields.map(f=>`COALESCE("${f}"::text,'') ILIKE $1`).join(' OR ')})`;
 try{const rows=await db.$queryRawUnsafe(`SELECT ${fields.map(x=>'"'+x+'"').join(',')} FROM "${t}" WHERE ${where} ORDER BY "${sort}" ${p.get('dir')==='asc'?'ASC':'DESC'} LIMIT ${limit} OFFSET $3`,'%'+q+'%',filter,(page-1)*limit);
 const total=await db.$queryRawUnsafe<{n:number}[]>(`SELECT COUNT(*)::int n FROM "${t}" WHERE ${where}`,'%'+q+'%',filter);return json({rows,total:total[0].n,canWrite:canWrite(u,t)});}catch{return json({error:'Unable to load records'},500);}
}
export async function POST(req:Request){
 const u=await user();if(!u)return json({error:'Sign in required'},401);
 try{const {table:t,action,id,values}=z.object({table:z.string(),action:z.enum(['create','edit','delete']),id:z.number().int().positive().optional(),values:z.record(z.string(), z.unknown()).optional()}).parse(await req.json());
 if(!tables[t]||!canWrite(u,t))return json({error:'Forbidden'},403);
 await db.$transaction(async tx=>{
 let entityId=id;
 if(action==='delete'){if(!id)throw Error('ID required');await tx.$executeRawUnsafe(`DELETE FROM "${t}" WHERE id=$1`,id);}
 else {const fs=tables[t].fields,keys=Object.keys(fs).filter(k=>k!=='id'&&k!=='password_hash'&&(action==='create'||k in (values??{})));
 const vals=keys.map(k=>{const f=fs[k];let v=values?.[k];if(v===''||v===undefined||v===null){if(f.default&&action==='create'){v=f.default.replace(/^'|'$/g,'');}else if(!f.required)return null;else throw Error(k+' is required');}
 if(f.choices.length)return z.enum(f.choices as [string,...string[]]).parse(v);
 if(['int','serial'].includes(f.type))return z.coerce.number().int().parse(v);
 if(['double precision','numeric(14,2)'].includes(f.type))return z.coerce.number().finite().parse(v);
 if(f.type==='boolean')return v===true||v==='true';
 if(f.type==='date')return z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(v);
 return z.string().min(1).max(2000).parse(v);});
 const ph=keys.map((k,i)=>'$'+(i+1)+'::'+fs[k].type.replace('serial','int'));
 if(action==='create'){const rows=await tx.$queryRawUnsafe<{id:number}[]>(`INSERT INTO "${t}"(${keys.join(',')}) VALUES(${ph.join(',')}) RETURNING id`,...vals);entityId=rows[0].id;}
 else{if(!id)throw Error('ID required');await tx.$executeRawUnsafe(`UPDATE "${t}" SET ${keys.map((k,i)=>k+'='+ph[i]).join(',')} WHERE id=$${keys.length+1}`,...vals,id);}}
 await tx.$executeRaw`INSERT INTO audit_logs(actor_id,action,entity,entity_id) VALUES(${u.id},${action},${t},${entityId??null})`;
 });return json({ok:true});
 }catch(e){return json({error:e instanceof Error?e.message.slice(0,350):'Operation rejected'},400);}
}
