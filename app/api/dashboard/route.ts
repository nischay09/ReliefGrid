import {db,json} from '@/lib/db';
import {user,coordinator} from '@/lib/auth';
export async function GET(){
 const u=await user();if(!u)return json({error:'Unauthorized'},401);
 const staff=coordinator(u);
 try{
 const [kpi]=await db.$queryRaw<Record<string,number>[]>`SELECT (SELECT COUNT(*) FROM disasters WHERE status='Active') active,(SELECT COALESCE(SUM(affected_population),0) FROM disasters WHERE status='Active') affected,(SELECT COUNT(*) FROM relief_camps WHERE status='Operational') camps,(SELECT COALESCE(SUM(quantity),0) FROM inventory) stock,(SELECT COUNT(*) FROM resource_requests WHERE status IN ('Submitted','Under Review','Approved')) pending,(SELECT COUNT(*) FROM distributions WHERE status='Delivered') delivered,(SELECT COUNT(*) FROM volunteers) volunteers,(SELECT COALESCE(SUM(amount),0)::float FROM donations WHERE status='Verified') donations`;
 const [demand,activity,categories,requests,disasters,camps,warehouses,queue]=await Promise.all([
 db.$queryRaw`SELECT r.name,SUM(f.requested-f.allocated)::int demand,(SELECT COALESCE(SUM(quantity),0)::int FROM inventory WHERE resource_id=r.id AND (expiry_date IS NULL OR expiry_date>=CURRENT_DATE)) available FROM resources r JOIN request_fulfillment f ON f.resource_id=r.id GROUP BY r.id ORDER BY demand DESC LIMIT 7`,
 db.$queryRaw`SELECT to_char(g.day,'DD Mon') AS day,COALESCE(COUNT(d.id),0)::int count FROM generate_series(CURRENT_DATE-29,CURRENT_DATE,interval '1 day') AS g(day) LEFT JOIN distributions d ON d.created_at::date=g.day::date GROUP BY g.day ORDER BY g.day`,
 db.$queryRaw`SELECT c.name,COALESCE(SUM(i.quantity),0)::int value FROM resource_categories c JOIN resources r ON r.category_id=c.id JOIN inventory i ON i.resource_id=r.id GROUP BY c.id`,
 db.$queryRaw`SELECT d.name,COUNT(r.id) FILTER(WHERE r.status IN ('Approved','Allocated','Dispatched'))::int approved,COUNT(r.id) FILTER(WHERE r.status IN ('Submitted','Under Review'))::int pending,COUNT(r.id) FILTER(WHERE r.status='Delivered')::int completed FROM disasters d LEFT JOIN resource_requests r ON r.disaster_id=d.id GROUP BY d.id ORDER BY d.id`,
 db.$queryRaw`SELECT id,name,latitude,longitude,severity,status,location,affected_population FROM disasters ORDER BY affected_population DESC`,
 db.$queryRaw`SELECT id,name,latitude,longitude,capacity,occupancy FROM relief_camps`,
 db.$queryRaw`SELECT id,name,latitude,longitude,location FROM warehouses`,
 u.role==='Volunteer'?db.$queryRaw`SELECT a.id,a.task disaster,a.status,'Normal' priority FROM volunteer_assignments a JOIN volunteers v ON v.id=a.volunteer_id WHERE v.user_id=${u.id} ORDER BY a.id DESC LIMIT 8`:staff?db.$queryRaw`SELECT * FROM priority_queue ORDER BY score DESC LIMIT 8`:db.$queryRaw`SELECT id,status,priority FROM resource_requests WHERE requester_id=${u.id} ORDER BY id DESC LIMIT 8`
 ]);
 return json({kpi,demand,activity,categories,requests,disasters,camps,warehouses,queue});
 }catch{return json({error:'Database unavailable. Check setup.'},500);}
}
