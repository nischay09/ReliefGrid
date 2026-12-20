// Run against a disposable, seeded database with npm start/dev already running.
import assert from 'node:assert/strict';
const base=process.env.SMOKE_URL??'http://127.0.0.1:3000';
const login=async role=>{const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:role+'@example.test',password:'ReliefDemo123!'})});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
async function call(cookie,path,body,expected=200){const r=await fetch(base+path,{headers:{cookie,'content-type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})});const d=await r.json();assert.equal(r.status,expected,JSON.stringify(d));return d;}
const a=await login('admin');const c=await login('citizen');const v=await login('volunteer');const n=await login('ngo');const coordinator=await login('coordinator');
const dash=await call(a,'/api/dashboard');assert.ok(dash.kpi.active>0);assert.ok(dash.activity.length===30);
const filtered=await call(a,'/api/data?table=disasters&filter=Active');assert.ok(filtered.rows.every(x=>x.status==='Active'));
for(let i=0;i<20;i++){const r=await call(a,'/api/explorer?query='+i);assert.ok(Array.isArray(r.rows));}
await call(c,'/api/explorer',undefined,403);await call(v,'/api/data?table=users',undefined,403);
const cr=await call(c,'/api/data?table=resource_requests');assert.ok(cr.rows.every(x=>x.requester_id===5));
const ng=await call(n,'/api/data?table=inventory');assert.ok(ng.rows.every(x=>x.warehouse_id===2));
const tasks=await call(v,'/api/data?table=volunteer_assignments');assert.ok(tasks.rows.every(x=>x.volunteer_id===1));
await call(c,'/api/operations',{action:'stock',warehouse_id:1,resource_id:1,delta:100,min_stock:1},400);
await call(c,'/api/operations',{action:'request',disaster_id:1,area_id:1,priority:'Urgent',beneficiary_count:3,items:[{resource_id:1,quantity:1}]});
const rows=await call(c,'/api/data?table=resource_requests');const id=rows.rows[0].id;
await call(coordinator,'/api/operations',{action:'review',id,status:'Under Review'});
await call(coordinator,'/api/operations',{action:'review',id,status:'Approved'});
const key=crypto.randomUUID();
await call(coordinator,'/api/operations',{action:'allocate',id,warehouse_id:1,key});
await call(coordinator,'/api/operations',{action:'allocate',id,warehouse_id:1,key},400);
const dist=await call(c,'/api/data?table=distributions');const found=dist.rows.find(d=>d.request_id===id);assert.ok(found);
await call(coordinator,'/api/operations',{action:'dispatch',id:found.id,transportation:'Test van'});
await call(coordinator,'/api/operations',{action:'deliver',id:found.id});
const delivered=await call(c,'/api/data?table=resource_requests');assert.equal(delivered.rows.find(r=>r.id===id).status,'Delivered');
console.log('HTTP smoke passed: 5 logins, 20 reports, dashboard, filters, role scopes, request lifecycle and duplicate allocation.');
