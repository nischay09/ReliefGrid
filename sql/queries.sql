-- 01 Active disasters
SELECT id,name,type,location,severity FROM disasters WHERE status='Active' ORDER BY affected_population DESC;
-- 02 Affected population by type
SELECT type,SUM(affected_population) population FROM disasters GROUP BY type ORDER BY population DESC;
-- 03 Low stock
SELECT * FROM inventory_summary WHERE low_stock ORDER BY quantity;
-- 04 Camps above 90% capacity
SELECT name,occupancy,capacity,ROUND(100.0*occupancy/capacity,1) occupancy_pct FROM relief_camps WHERE occupancy>0.9*capacity;
-- 05 Urgent pending requests
SELECT * FROM priority_queue WHERE priority IN ('Urgent','High') AND status IN ('Submitted','Under Review') ORDER BY score DESC;
-- 06 Donations by organization
SELECT o.name,COUNT(d.id) donations,COALESCE(SUM(d.amount) FILTER(WHERE d.status='Verified'),0) verified_inr FROM organizations o LEFT JOIN donations d ON d.organization_id=o.id GROUP BY o.id;
-- 07 Most requested resource
SELECT r.name,SUM(ri.quantity) requested FROM resources r INNER JOIN request_items ri ON ri.resource_id=r.id GROUP BY r.id ORDER BY requested DESC;
-- 08 Delivered per affected area and resource
SELECT a.name area,r.name resource,SUM(di.delivered_quantity) delivered FROM distribution_items di JOIN request_items ri ON ri.id=di.request_item_id JOIN resources r ON r.id=ri.resource_id JOIN resource_requests req ON req.id=ri.request_id JOIN affected_areas a ON a.id=req.area_id GROUP BY a.id,r.id;
-- 09 Partially fulfilled requests
SELECT request_id,SUM(requested) requested,SUM(delivered) delivered FROM request_fulfillment GROUP BY request_id HAVING SUM(delivered)>0 AND SUM(delivered)<SUM(requested);
-- 10 Volunteer assignment history
SELECT v.name,a.task,a.status,a.assigned_at FROM volunteer_assignments a RIGHT JOIN volunteers v ON v.id=a.volunteer_id ORDER BY v.name;
-- 11 Approaching expiry
SELECT * FROM inventory_summary WHERE expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE+30 ORDER BY expiry_date;
-- 12 Monthly distributions
SELECT date_trunc('month',created_at) AS report_month,COUNT(*) distributions,COUNT(*) FILTER(WHERE status='Delivered') delivered FROM distributions GROUP BY 1 ORDER BY 1;
-- 13 Least-served disasters
SELECT d.name,COALESCE(SUM(di.delivered_quantity),0) delivered FROM disasters d LEFT JOIN resource_requests rr ON rr.disaster_id=d.id LEFT JOIN request_items ri ON ri.request_id=rr.id LEFT JOIN distribution_items di ON di.request_item_id=ri.id GROUP BY d.id ORDER BY delivered;
-- 14 Requested vs delivered
SELECT r.name,COALESCE(SUM(f.requested),0) requested,COALESCE(SUM(f.delivered),0) delivered FROM resources r FULL OUTER JOIN request_fulfillment f ON f.resource_id=r.id GROUP BY r.name ORDER BY requested DESC;
-- 15 Warehouse stock range and utilization proxy (outflow / stock-in)
SELECT w.name,SUM(i.quantity) stock,MIN(i.quantity) min_stock,MAX(i.quantity) max_stock,ROUND(100.0*COALESCE((SELECT SUM(-t.delta) FROM inventory_transactions t JOIN inventory x ON x.id=t.inventory_id WHERE x.warehouse_id=w.id AND t.delta<0),0)/NULLIF((SELECT SUM(t.delta) FROM inventory_transactions t JOIN inventory x ON x.id=t.inventory_id WHERE x.warehouse_id=w.id AND t.delta>0),0),1) outflow_pct FROM warehouses w JOIN inventory i ON i.warehouse_id=w.id GROUP BY w.id;
-- 16 Beneficiaries without assistance
SELECT b.id,b.name,b.household_code FROM beneficiaries b WHERE NOT EXISTS(SELECT 1 FROM resource_requests rr JOIN request_items ri ON ri.request_id=rr.id JOIN distribution_items di ON di.request_item_id=ri.id WHERE rr.beneficiary_id=b.id AND di.delivered_quantity>0);
-- 17 Warehouse ranking
SELECT w.name,SUM(i.quantity) stock,DENSE_RANK() OVER(ORDER BY SUM(i.quantity) DESC) rank FROM warehouses w JOIN inventory i ON i.warehouse_id=w.id GROUP BY w.id;
-- 18 Organizations serving multiple disasters
SELECT o.name,COUNT(DISTINCT c.disaster_id) disasters FROM organizations o JOIN relief_camps c ON c.organization_id=o.id GROUP BY o.id HAVING COUNT(DISTINCT c.disaster_id)>1;
-- 19 Average request fulfillment hours
SELECT AVG(EXTRACT(EPOCH FROM (completed_at-submitted_at))/3600) average_hours,COUNT(*) completed FROM resource_requests WHERE completed_at IS NOT NULL;
-- 20 Overall relief summary
SELECT * FROM disaster_summary ORDER BY affected_population DESC;
