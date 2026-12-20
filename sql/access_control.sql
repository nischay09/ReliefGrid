-- Optional exercise: run as the database owner with CREATEROLE, not from browser.
-- Read/report role has no access to users, donors, beneficiaries or raw audit logs.
CREATE ROLE relief_reporting NOLOGIN;
GRANT USAGE ON SCHEMA public TO relief_reporting;
GRANT SELECT ON disaster_summary,inventory_summary,request_fulfillment,priority_queue TO relief_reporting;
-- Test by connecting as owner and running SET ROLE relief_reporting.
-- SELECT * FROM disaster_summary; -- permitted
-- DELETE FROM inventory;          -- rejected
-- RESET ROLE;
-- In deployment, migration credentials should be separate from application credentials.
CREATE ROLE relief_app NOLOGIN;
GRANT USAGE ON SCHEMA public TO relief_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO relief_app;
GRANT INSERT, UPDATE, DELETE ON organizations,users,disasters,affected_areas,relief_camps,beneficiaries,warehouses,resource_categories,resources,inventory,camp_inventory,resource_requests,request_items,distributions,distribution_items,donors,donations,donation_items,volunteers,volunteer_assignments TO relief_app;
GRANT INSERT ON inventory_transactions,audit_logs TO relief_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO relief_app;
REVOKE EXECUTE ON PROCEDURE allocate_resources(int,int,text,int),deliver_distribution(int,int),verify_donation(int,int) FROM PUBLIC;
GRANT EXECUTE ON PROCEDURE allocate_resources(int,int,text,int),deliver_distribution(int,int),verify_donation(int,int) TO relief_app;
