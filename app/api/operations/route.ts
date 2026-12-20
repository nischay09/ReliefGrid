import {db,json} from '@/lib/db';
import {user,coordinator,admin} from '@/lib/auth';
import {z} from 'zod';
import bcrypt from 'bcryptjs';
const int=z.coerce.number().int().positive();
const items=z.array(z.object({resource_id:int,quantity:int})).min(1).max(30).refine(a=>new Set(a.map(x=>x.resource_id)).size===a.length,'Duplicate resources');
export async function POST(req:Request){
 const u=await user();if(!u)return json({error:'Sign in required'},401);
 try{const b=await req.json();const action=z.string().parse(b.action);const id=()=>int.parse(b.id);
 const staff=coordinator(u);
 await db.$transaction(async tx=>{
 const audit=async(t:string,i:number)=>tx.$executeRaw`INSERT INTO audit_logs(actor_id,action,entity,entity_id) VALUES(${u.id},${action},${t},${i})`;
 if(action==='request' && (staff||['NGO Representative','Affected Citizen'].includes(u.role))){
 const x=z.object({disaster_id:int,area_id:int,camp_id:int.optional(),beneficiary_id:int.optional(),priority:z.enum(['Low','Normal','High','Urgent']),beneficiary_count:int,items}).parse(b);
 if(!staff && x.beneficiary_id){const valid=await tx.$queryRaw<{id:number}[]>`SELECT id FROM beneficiaries WHERE id=${x.beneficiary_id} AND user_id=${u.id}`;if(!valid.length)throw Error('Beneficiary not linked to your account');}
 const [r]=await tx.$queryRaw<{id:number}[]>`INSERT INTO resource_requests(disaster_id,area_id,camp_id,beneficiary_id,requester_id,priority,beneficiary_count) VALUES(${x.disaster_id},${x.area_id},${x.camp_id??null},${x.beneficiary_id??null},${u.id},${x.priority},${x.beneficiary_count}) RETURNING id`;
 for(const i of x.items)await tx.$executeRaw`INSERT INTO request_items(request_id,resource_id,quantity) VALUES(${r.id},${i.resource_id},${i.quantity})`;
 await audit('resource_requests',r.id);
 }else if(action==='review'&&staff){
 const status=z.enum(['Under Review','Approved','Rejected']).parse(b.status);
 const n=await tx.$executeRaw`UPDATE resource_requests SET status=${status} WHERE id=${id()} AND ((status='Submitted' AND ${status} IN ('Under Review','Rejected')) OR (status='Under Review' AND ${status} IN ('Approved','Rejected')))`;
 if(!n)throw Error('Invalid status transition');await audit('resource_requests',id());
 }else if(action==='allocate'&&staff){
 const warehouse=int.parse(b.warehouse_id),key=z.string().uuid().parse(b.key);
 await tx.$executeRaw`CALL allocate_resources(${id()}::int,${warehouse}::int,${key},${u.id}::int)`;
 }else if(action==='dispatch'&&staff){
 const transport=z.string().min(1).max(150).parse(b.transportation);
 const [dist]=await tx.$queryRaw<{request_id:number}[]>`SELECT request_id FROM distributions WHERE id=${id()}`;
 if(!dist)throw Error('Distribution not found');
 await tx.$queryRaw`SELECT id FROM resource_requests WHERE id=${dist.request_id} FOR UPDATE`;
 const n=await tx.$executeRaw`UPDATE distributions SET status='Dispatched',transportation=${transport} WHERE id=${id()} AND status='Allocated'`;if(!n)throw Error('Distribution must be allocated');
 await tx.$executeRaw`UPDATE resource_requests SET status='Dispatched' WHERE id=${dist.request_id} AND status='Allocated'`;await audit('distributions',id());
 }else if(action==='deliver'&&staff){await tx.$executeRaw`CALL deliver_distribution(${id()}::int,${u.id}::int)`;
 }else if(action==='stock'&&staff){
 const x=z.object({warehouse_id:int,resource_id:int,delta:z.coerce.number().int().refine(v=>v!==0),min_stock:z.coerce.number().int().nonnegative(),expiry_date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).parse(b);
 await tx.$queryRaw`SELECT set_config('app.actor',${String(u.id)},true),set_config('app.reason','Manual stock adjustment',true)`;
 if(x.delta>0)await tx.$executeRaw`INSERT INTO inventory(warehouse_id,resource_id,quantity,min_stock,expiry_date) VALUES(${x.warehouse_id},${x.resource_id},${x.delta},${x.min_stock},${x.expiry_date??null}::date) ON CONFLICT(warehouse_id,resource_id) DO UPDATE SET quantity=inventory.quantity+EXCLUDED.quantity,min_stock=EXCLUDED.min_stock,expiry_date=COALESCE(EXCLUDED.expiry_date,inventory.expiry_date)`;
 else {const n=await tx.$executeRaw`UPDATE inventory SET quantity=quantity+${x.delta} WHERE warehouse_id=${x.warehouse_id} AND resource_id=${x.resource_id} AND quantity>=${-x.delta}`;if(!n)throw Error('Insufficient inventory');}
 await audit('inventory',x.warehouse_id);
 }else if(action==='transfer'&&staff){
 const x=z.object({warehouse_id:int,destination_id:int,resource_id:int,quantity:int}).parse(b);
 if(x.warehouse_id===x.destination_id)throw Error('Choose a different destination');
 await tx.$queryRaw`SELECT id FROM warehouses WHERE id IN (${x.warehouse_id},${x.destination_id}) ORDER BY id FOR UPDATE`;
 await tx.$queryRaw`SELECT set_config('app.actor',${String(u.id)},true),set_config('app.reason','Warehouse transfer',true)`;
 const rows=await tx.$queryRaw<{expiry_date:Date|null}[]>`UPDATE inventory SET quantity=quantity-${x.quantity} WHERE warehouse_id=${x.warehouse_id} AND resource_id=${x.resource_id} AND quantity>=${x.quantity} RETURNING expiry_date`;if(!rows.length)throw Error('Insufficient stock');
 await tx.$executeRaw`INSERT INTO inventory(warehouse_id,resource_id,quantity,expiry_date) VALUES(${x.destination_id},${x.resource_id},${x.quantity},${rows[0].expiry_date}) ON CONFLICT(warehouse_id,resource_id) DO UPDATE SET quantity=inventory.quantity+EXCLUDED.quantity,expiry_date=LEAST(inventory.expiry_date,EXCLUDED.expiry_date)`;await audit('inventory',x.destination_id);
 }else if(action==='donation'&&(staff||u.role==='NGO Representative')){
 const x=z.object({donor_id:int,organization_id:int,warehouse_id:int.optional(),type:z.enum(['Material','Monetary']),amount:z.coerce.number().nonnegative(),items:items.optional()}).parse(b);
 if(!staff&&x.organization_id!==u.organization_id)throw Error('Wrong organization');
 if(x.type==='Material'){if(!x.items?.length||!x.warehouse_id)throw Error('Material donation requires items and warehouse');const rows=await tx.$queryRaw<{id:number}[]>`SELECT id FROM warehouses WHERE id=${x.warehouse_id} AND organization_id=${x.organization_id}`;if(!rows.length)throw Error('Warehouse belongs to another organization');}
 const [d]=await tx.$queryRaw<{id:number}[]>`INSERT INTO donations(donor_id,organization_id,warehouse_id,type,amount) VALUES(${x.donor_id},${x.organization_id},${x.warehouse_id??null},${x.type},${x.amount}) RETURNING id`;
 if(x.type==='Material')for(const i of x.items!)await tx.$executeRaw`INSERT INTO donation_items(donation_id,resource_id,quantity) VALUES(${d.id},${i.resource_id},${i.quantity})`;await audit('donations',d.id);
 }else if(action==='verify'&&staff){await tx.$executeRaw`CALL verify_donation(${id()}::int,${u.id}::int)`;
 }else if(action==='reject_donation'&&staff){const n=await tx.$executeRaw`UPDATE donations SET status='Rejected' WHERE id=${id()} AND status='Pending'`;if(!n)throw Error('Donation not pending');await audit('donations',id());
 }else if(action==='assign'&&staff){
 const x=z.object({volunteer_id:int,distribution_id:int,task:z.string().min(1).max(200)}).parse(b);
 const available=await tx.$queryRaw<{id:number}[]>`SELECT id FROM volunteers WHERE id=${x.volunteer_id} AND available FOR UPDATE`;if(!available.length)throw Error('Volunteer unavailable');
 await tx.$executeRaw`INSERT INTO volunteer_assignments(volunteer_id,distribution_id,task) VALUES(${x.volunteer_id},${x.distribution_id},${x.task})`;await audit('volunteer_assignments',x.volunteer_id);
 }else if(action==='task'&&(staff||u.role==='Volunteer')){
 const status=z.enum(['In Progress','Completed']).parse(b.status);
 const n=await tx.$executeRaw`UPDATE volunteer_assignments SET status=${status} WHERE id=${id()} AND (${staff} OR volunteer_id IN (SELECT id FROM volunteers WHERE user_id=${u.id})) AND ((status='Assigned' AND ${status}='In Progress') OR (status='In Progress' AND ${status}='Completed'))`;if(!n)throw Error('Invalid task transition');await audit('volunteer_assignments',id());
 }else if(action==='create_user'&&admin(u)){
 const x=z.object({name:z.string().min(2),email:z.string().email(),password:z.string().min(12).max(128),role_id:int,organization_id:int.optional()}).parse(b);
 const hash=await bcrypt.hash(x.password,12);
 const [r]=await tx.$queryRaw<{id:number}[]>`INSERT INTO users(name,email,password_hash,role_id,organization_id) VALUES(${x.name},${x.email.toLowerCase()},${hash},${x.role_id},${x.organization_id??null}) RETURNING id`;await audit('users',r.id);
 }else if(action==='update_user'&&admin(u)){
 const x=z.object({name:z.string().min(2),email:z.string().email(),password:z.string().min(12).max(128).optional(),role_id:int,organization_id:int.optional()}).parse(b);
 if(id()===u.id&&x.role_id!==1)throw Error('You cannot remove your own administrator role');
 const hash=x.password?await bcrypt.hash(x.password,12):null;
 const n=await tx.$executeRaw`UPDATE users SET name=${x.name},email=${x.email.toLowerCase()},role_id=${x.role_id},organization_id=${x.organization_id??null},password_hash=COALESCE(${hash},password_hash) WHERE id=${id()}`;if(!n)throw Error('Account not found');await audit('users',id());
 }else throw Error('Operation not permitted');
 },{timeout:20000});return json({ok:true});
 }catch(e){return json({error:e instanceof Error?e.message.slice(0,350):'Operation failed'},400);}
}
