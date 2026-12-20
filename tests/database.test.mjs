import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
let db;
const sql=n=>fs.readFileSync(new URL('../sql/'+n+'.sql',import.meta.url),'utf8');
before(async()=>{db=new PGlite();await db.exec(sql('schema')+sql('triggers')+sql('procedures')+sql('views'));await db.exec(sql('seed').replaceAll('__DEMO_HASH__','test-only'));});
after(async()=>{await db?.close();});
const q=async(s,p=[])=> (await db.query(s,p)).rows;
test('seed minimum counts and all 20 reports execute',async()=>{
 for(const [t,n] of Object.entries({disasters:10,affected_areas:20,relief_camps:15,warehouses:8,resources:30,beneficiaries:100,volunteers:40,organizations:10,resource_requests:50,distributions:30,donations:25}))assert.ok(Number((await q('SELECT count(*) n FROM '+t))[0].n)>=n,t);
 const reports=sql('queries').split(/\n(?=-- \d\d )/);assert.equal(reports.length,20);for(const report of reports)await db.query(report);
});
test('CHECK prevents negative inventory; rollback retains stock',async()=>{
 const initial=await q('SELECT quantity FROM inventory WHERE id=1');
 await assert.rejects(()=>db.exec('UPDATE inventory SET quantity=-1 WHERE id=1'));
 assert.deepEqual(await q('SELECT quantity FROM inventory WHERE id=1'),initial);
});
test('atomic partial allocation, duplicate key prevention and conservation',async()=>{
 const [r]=await q("INSERT INTO resource_requests(disaster_id,requester_id,area_id,priority,status) VALUES(1,2,1,'Urgent','Approved') RETURNING id");
 await q('INSERT INTO request_items(request_id,resource_id,quantity) VALUES($1,1,100000)',[r.id]);
 await db.exec('UPDATE inventory SET quantity=9,expiry_date=NULL WHERE warehouse_id=1 AND resource_id=1');
 await q('CALL allocate_resources($1,1,$2,2)',[r.id,'test-allocation']);
 assert.equal((await q('SELECT quantity FROM inventory WHERE warehouse_id=1 AND resource_id=1'))[0].quantity,0);
 assert.equal((await q('SELECT quantity FROM distribution_items di JOIN distributions d ON d.id=di.distribution_id WHERE d.operation_key=$1',['test-allocation']))[0].quantity,9);
 const [count]=await q('SELECT COUNT(*)::int n FROM distributions');
 await assert.rejects(()=>q('CALL allocate_resources($1,1,$2,2)',[r.id,'test-allocation']));
 await assert.rejects(()=>q('CALL allocate_resources($1,1,$2,2)',[r.id,'new-key-no-stock']));
 assert.equal((await q('SELECT COUNT(*)::int n FROM distributions'))[0].n,count.n);
 assert.equal((await q('SELECT status FROM resource_requests WHERE id=$1',[r.id]))[0].status,'Allocated');
});
test('donation verification is idempotent by rejection and logs stock',async()=>{
 const [d]=await q("SELECT id,warehouse_id FROM donations WHERE type='Material' AND status='Pending' ORDER BY id LIMIT 1");
 const [i]=await q('SELECT resource_id,quantity FROM donation_items WHERE donation_id=$1',[d.id]);
 const [before]=await q('SELECT quantity FROM inventory WHERE warehouse_id=$1 AND resource_id=$2',[d.warehouse_id,i.resource_id]);
 await q('CALL verify_donation($1,2)',[d.id]);
 assert.equal((await q('SELECT quantity FROM inventory WHERE warehouse_id=$1 AND resource_id=$2',[d.warehouse_id,i.resource_id]))[0].quantity,before.quantity+i.quantity);
 await assert.rejects(()=>q('CALL verify_donation($1,2)',[d.id]));
 assert.ok((await q("SELECT count(*)::int n FROM inventory_transactions WHERE reason='Verified material donation'"))[0].n>0);
});
test('inventory ledger matches all balances',async()=>{
 assert.equal((await q('SELECT count(*)::int n FROM inventory i WHERE i.quantity<>COALESCE((SELECT SUM(delta) FROM inventory_transactions t WHERE t.inventory_id=i.id),0)'))[0].n,0);
});
test('foreign keys reject invalid records',async()=>{await assert.rejects(()=>db.exec("INSERT INTO affected_areas(disaster_id,name,population) VALUES(999999,'Invalid',0)"));});
