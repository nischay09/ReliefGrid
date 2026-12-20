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
