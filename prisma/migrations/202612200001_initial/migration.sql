CREATE TABLE roles (id serial PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE organizations (id serial PRIMARY KEY, name text NOT NULL UNIQUE, type text NOT NULL, contact_email text NOT NULL);
CREATE TABLE users (id serial PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, password_hash text NOT NULL, role_id int NOT NULL REFERENCES roles, organization_id int REFERENCES organizations);
CREATE TABLE disasters (id serial PRIMARY KEY, name text NOT NULL UNIQUE, type text NOT NULL CHECK(type IN ('Flood','Earthquake','Cyclone','Landslide','Wildfire','Drought','Tsunami')), location text NOT NULL, latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90), longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180), start_date date NOT NULL, end_date date, severity text NOT NULL CHECK(severity IN ('Low','Moderate','High','Critical')), affected_population int NOT NULL CHECK(affected_population>=0), displaced_households int NOT NULL CHECK(displaced_households>=0), status text NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Monitoring','Closed')), description text NOT NULL, CHECK(end_date IS NULL OR end_date>=start_date));
CREATE TABLE affected_areas (id serial PRIMARY KEY, disaster_id int NOT NULL REFERENCES disasters, name text NOT NULL, population int NOT NULL CHECK(population>=0), UNIQUE(disaster_id,name));
CREATE TABLE relief_camps (id serial PRIMARY KEY, disaster_id int NOT NULL REFERENCES disasters, organization_id int NOT NULL REFERENCES organizations, manager_id int REFERENCES users, name text NOT NULL UNIQUE, latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90), longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180), capacity int NOT NULL CHECK(capacity>0), occupancy int NOT NULL CHECK(occupancy>=0), status text NOT NULL DEFAULT 'Operational' CHECK(status IN ('Operational','Closed')));
CREATE TABLE beneficiaries (id serial PRIMARY KEY, name text NOT NULL, household_code text NOT NULL, household_size int NOT NULL CHECK(household_size>0), area_id int NOT NULL REFERENCES affected_areas, camp_id int REFERENCES relief_camps, user_id int REFERENCES users, requirements text NOT NULL, UNIQUE(area_id,household_code));
CREATE TABLE warehouses (id serial PRIMARY KEY, organization_id int NOT NULL REFERENCES organizations, name text NOT NULL UNIQUE, latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90), longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180), location text NOT NULL);
CREATE TABLE resource_categories (id serial PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE resources (id serial PRIMARY KEY, category_id int NOT NULL REFERENCES resource_categories, name text NOT NULL UNIQUE, unit text NOT NULL);
CREATE TABLE inventory (id serial PRIMARY KEY, warehouse_id int NOT NULL REFERENCES warehouses, resource_id int NOT NULL REFERENCES resources, quantity int NOT NULL DEFAULT 0 CHECK(quantity>=0), min_stock int NOT NULL DEFAULT 10 CHECK(min_stock>=0), expiry_date date, UNIQUE(warehouse_id,resource_id));
CREATE TABLE camp_inventory (id serial PRIMARY KEY, camp_id int NOT NULL REFERENCES relief_camps, resource_id int NOT NULL REFERENCES resources, quantity int NOT NULL DEFAULT 0 CHECK(quantity>=0), UNIQUE(camp_id,resource_id));
CREATE TABLE resource_requests (id serial PRIMARY KEY, disaster_id int NOT NULL REFERENCES disasters, requester_id int NOT NULL REFERENCES users, area_id int NOT NULL REFERENCES affected_areas, camp_id int REFERENCES relief_camps, beneficiary_id int REFERENCES beneficiaries, warehouse_id int REFERENCES warehouses, priority text NOT NULL CHECK(priority IN ('Low','Normal','High','Urgent')), beneficiary_count int NOT NULL DEFAULT 1 CHECK(beneficiary_count>0), status text NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted','Under Review','Approved','Allocated','Dispatched','Delivered','Rejected')), submitted_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz);
CREATE TABLE request_items (id serial PRIMARY KEY, request_id int NOT NULL REFERENCES resource_requests, resource_id int NOT NULL REFERENCES resources, quantity int NOT NULL CHECK(quantity>0), UNIQUE(request_id,resource_id));
CREATE TABLE distributions (id serial PRIMARY KEY, request_id int NOT NULL REFERENCES resource_requests, warehouse_id int NOT NULL REFERENCES warehouses, operation_key text NOT NULL UNIQUE, transportation text, status text NOT NULL DEFAULT 'Allocated' CHECK(status IN ('Allocated','Dispatched','Delivered')), created_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz);
CREATE TABLE distribution_items (id serial PRIMARY KEY, distribution_id int NOT NULL REFERENCES distributions, request_item_id int NOT NULL REFERENCES request_items, quantity int NOT NULL CHECK(quantity>0), delivered_quantity int NOT NULL DEFAULT 0 CHECK(delivered_quantity>=0 AND delivered_quantity<=quantity), UNIQUE(distribution_id,request_item_id));
CREATE TABLE donors (id serial PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE);
CREATE TABLE donations (id serial PRIMARY KEY, donor_id int NOT NULL REFERENCES donors, organization_id int NOT NULL REFERENCES organizations, warehouse_id int REFERENCES warehouses, type text NOT NULL CHECK(type IN ('Monetary','Material')), amount numeric(14,2) NOT NULL DEFAULT 0 CHECK(amount>=0), status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Verified','Rejected')), created_at timestamptz NOT NULL DEFAULT now(), CHECK((type='Monetary' AND amount>0) OR (type='Material' AND amount=0 AND warehouse_id IS NOT NULL)));
CREATE TABLE donation_items (id serial PRIMARY KEY, donation_id int NOT NULL REFERENCES donations, resource_id int NOT NULL REFERENCES resources, quantity int NOT NULL CHECK(quantity>0), UNIQUE(donation_id,resource_id));
CREATE TABLE volunteers (id serial PRIMARY KEY, user_id int REFERENCES users UNIQUE, name text NOT NULL, skills text NOT NULL, available boolean NOT NULL DEFAULT true);
CREATE TABLE volunteer_assignments (id serial PRIMARY KEY, volunteer_id int NOT NULL REFERENCES volunteers, distribution_id int NOT NULL REFERENCES distributions, task text NOT NULL, status text NOT NULL DEFAULT 'Assigned' CHECK(status IN ('Assigned','In Progress','Completed')), assigned_at timestamptz NOT NULL DEFAULT now(), UNIQUE(volunteer_id,distribution_id,task));
CREATE TABLE inventory_transactions (id serial PRIMARY KEY, inventory_id int NOT NULL REFERENCES inventory, delta int NOT NULL CHECK(delta<>0), balance_after int NOT NULL CHECK(balance_after>=0), reason text NOT NULL, actor_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_logs (id serial PRIMARY KEY, actor_id int REFERENCES users, action text NOT NULL, entity text NOT NULL, entity_id int, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX request_status_idx ON resource_requests(status,priority,submitted_at);
CREATE INDEX disasters_status_idx ON disasters(status);
CREATE INDEX inventory_resource_idx ON inventory(resource_id);
CREATE INDEX distribution_request_idx ON distributions(request_id);
CREATE INDEX transactions_inventory_idx ON inventory_transactions(inventory_id,created_at);
CREATE INDEX beneficiaries_area_idx ON beneficiaries(area_id);
CREATE FUNCTION log_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE change int;
BEGIN
  change := NEW.quantity - CASE WHEN TG_OP='INSERT' THEN 0 ELSE OLD.quantity END;
  IF change <> 0 THEN
    INSERT INTO inventory_transactions(inventory_id,delta,balance_after,reason,actor_id)
    VALUES(NEW.id,change,NEW.quantity,COALESCE(NULLIF(current_setting('app.reason',true),''),'Stock adjustment'),NULLIF(current_setting('app.actor',true),'')::int);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_movement AFTER INSERT OR UPDATE OF quantity ON inventory FOR EACH ROW EXECUTE FUNCTION log_stock();
CREATE FUNCTION check_request_area() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM affected_areas WHERE id=NEW.area_id AND disaster_id=NEW.disaster_id) THEN RAISE EXCEPTION 'Area does not belong to disaster'; END IF;
 IF NEW.camp_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM relief_camps WHERE id=NEW.camp_id AND disaster_id=NEW.disaster_id) THEN RAISE EXCEPTION 'Camp does not belong to disaster'; END IF;
 IF NEW.beneficiary_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM beneficiaries WHERE id=NEW.beneficiary_id AND area_id=NEW.area_id) THEN RAISE EXCEPTION 'Beneficiary does not belong to area'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER request_area_check BEFORE INSERT OR UPDATE ON resource_requests FOR EACH ROW EXECUTE FUNCTION check_request_area();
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
CREATE VIEW inventory_summary AS SELECT i.id,w.name warehouse,r.name resource,r.unit,i.quantity,i.min_stock,i.expiry_date,i.quantity<i.min_stock low_stock FROM inventory i JOIN warehouses w ON w.id=i.warehouse_id JOIN resources r ON r.id=i.resource_id;
CREATE VIEW disaster_summary AS SELECT d.id,d.name,d.type,d.severity,d.status,d.affected_population,(SELECT COUNT(*) FROM relief_camps c WHERE c.disaster_id=d.id) camps,(SELECT COUNT(*) FROM resource_requests r WHERE r.disaster_id=d.id) requests FROM disasters d;
CREATE VIEW request_fulfillment AS SELECT ri.id,ri.request_id,ri.resource_id,ri.quantity requested,COALESCE(SUM(di.quantity),0) allocated,COALESCE(SUM(di.delivered_quantity),0) delivered FROM request_items ri LEFT JOIN distribution_items di ON di.request_item_id=ri.id GROUP BY ri.id;
CREATE VIEW priority_queue AS SELECT rr.id,d.name disaster,rr.priority,rr.status,rr.beneficiary_count, (CASE d.severity WHEN 'Critical' THEN 40 WHEN 'High' THEN 30 WHEN 'Moderate' THEN 20 ELSE 10 END + CASE rr.priority WHEN 'Urgent' THEN 30 WHEN 'High' THEN 20 WHEN 'Normal' THEN 10 ELSE 0 END + LEAST(20,rr.beneficiary_count/10) + LEAST(10,GREATEST(0,extract(epoch FROM (now()-rr.submitted_at))/86400)) + CASE WHEN EXISTS(SELECT 1 FROM request_items ri WHERE ri.request_id=rr.id AND ri.quantity>COALESCE((SELECT SUM(i.quantity) FROM inventory i WHERE i.resource_id=ri.resource_id AND (rr.warehouse_id IS NULL OR rr.warehouse_id=i.warehouse_id) AND (i.expiry_date IS NULL OR i.expiry_date>=CURRENT_DATE)),0)) THEN 10 ELSE 0 END) score FROM resource_requests rr JOIN disasters d ON d.id=rr.disaster_id WHERE rr.status IN ('Submitted','Under Review','Approved','Allocated','Dispatched');
