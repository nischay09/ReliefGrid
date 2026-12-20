-- Requests are serialized first; inventory locks are acquired in resource order.
CREATE PROCEDURE allocate_resources(p_request int,p_warehouse int,p_key text,p_actor int)
LANGUAGE plpgsql AS $$
DECLARE req resource_requests%ROWTYPE; item record; available int; take int; dist int;
BEGIN
 SELECT * INTO req FROM resource_requests WHERE id=p_request FOR UPDATE;
 IF NOT FOUND OR req.status NOT IN ('Approved','Allocated','Dispatched') THEN RAISE EXCEPTION 'Request is not eligible for allocation'; END IF;
 IF EXISTS(SELECT 1 FROM distributions WHERE operation_key=p_key) THEN RAISE EXCEPTION 'Duplicate allocation key'; END IF;
 IF req.warehouse_id IS NOT NULL AND req.warehouse_id<>p_warehouse THEN RAISE EXCEPTION 'Request assigned to another warehouse'; END IF;
 PERFORM set_config('app.reason','Resource allocation',true),set_config('app.actor',p_actor::text,true);
 FOR item IN SELECT ri.id,ri.resource_id,ri.quantity-COALESCE((SELECT SUM(di.quantity) FROM distribution_items di WHERE di.request_item_id=ri.id),0) remaining FROM request_items ri WHERE ri.request_id=p_request ORDER BY ri.resource_id LOOP
   SELECT quantity INTO available FROM inventory WHERE warehouse_id=p_warehouse AND resource_id=item.resource_id AND (expiry_date IS NULL OR expiry_date>=CURRENT_DATE) FOR UPDATE;
   take := LEAST(item.remaining,COALESCE(available,0));
   IF take>0 THEN
     IF dist IS NULL THEN INSERT INTO distributions(request_id,warehouse_id,operation_key) VALUES(p_request,p_warehouse,p_key) RETURNING id INTO dist; END IF;
     INSERT INTO distribution_items(distribution_id,request_item_id,quantity) VALUES(dist,item.id,take);
     UPDATE inventory SET quantity=quantity-take WHERE warehouse_id=p_warehouse AND resource_id=item.resource_id;
   END IF;
 END LOOP;
 IF dist IS NULL THEN RAISE EXCEPTION 'No unallocated demand or available stock'; END IF;
 UPDATE resource_requests SET warehouse_id=p_warehouse,status='Allocated' WHERE id=p_request;
 INSERT INTO audit_logs(actor_id,action,entity,entity_id) VALUES(p_actor,'Allocate','distributions',dist);
END $$;
CREATE PROCEDURE deliver_distribution(p_id int,p_actor int)
LANGUAGE plpgsql AS $$
DECLARE d distributions%ROWTYPE; r resource_requests%ROWTYPE; rid int; item record;
BEGIN
 SELECT request_id INTO rid FROM distributions WHERE id=p_id;
 SELECT * INTO r FROM resource_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO d FROM distributions WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR d.status<>'Dispatched' THEN RAISE EXCEPTION 'Distribution must be dispatched'; END IF;
 UPDATE distribution_items SET delivered_quantity=quantity WHERE distribution_id=p_id;
 IF r.camp_id IS NOT NULL THEN
  FOR item IN SELECT ri.resource_id,di.quantity FROM distribution_items di JOIN request_items ri ON ri.id=di.request_item_id WHERE di.distribution_id=p_id LOOP
   INSERT INTO camp_inventory(camp_id,resource_id,quantity) VALUES(r.camp_id,item.resource_id,item.quantity) ON CONFLICT(camp_id,resource_id) DO UPDATE SET quantity=camp_inventory.quantity+EXCLUDED.quantity;
  END LOOP;
 END IF;
 UPDATE distributions SET status='Delivered',delivered_at=now() WHERE id=p_id;
 IF NOT EXISTS(SELECT 1 FROM request_items ri WHERE request_id=rid AND quantity>COALESCE((SELECT SUM(delivered_quantity) FROM distribution_items WHERE request_item_id=ri.id),0)) THEN
  UPDATE resource_requests SET status='Delivered',completed_at=now() WHERE id=rid;
 END IF;
 INSERT INTO audit_logs(actor_id,action,entity,entity_id) VALUES(p_actor,'Deliver','distributions',p_id);
END $$;
CREATE PROCEDURE verify_donation(p_id int,p_actor int)
LANGUAGE plpgsql AS $$
DECLARE d donations%ROWTYPE; item record;
BEGIN
 SELECT * INTO d FROM donations WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR d.status<>'Pending' THEN RAISE EXCEPTION 'Donation not pending'; END IF;
 PERFORM set_config('app.reason','Verified material donation',true),set_config('app.actor',p_actor::text,true);
 IF d.type='Material' THEN
  IF NOT EXISTS(SELECT 1 FROM donation_items WHERE donation_id=p_id) THEN RAISE EXCEPTION 'No donation items'; END IF;
  FOR item IN SELECT * FROM donation_items WHERE donation_id=p_id ORDER BY resource_id LOOP
   INSERT INTO inventory(warehouse_id,resource_id,quantity) VALUES(d.warehouse_id,item.resource_id,item.quantity) ON CONFLICT(warehouse_id,resource_id) DO UPDATE SET quantity=inventory.quantity+EXCLUDED.quantity;
  END LOOP;
 END IF;
 UPDATE donations SET status='Verified' WHERE id=p_id;
 INSERT INTO audit_logs(actor_id,action,entity,entity_id) VALUES(p_actor,'Verify','donations',p_id);
END $$;
