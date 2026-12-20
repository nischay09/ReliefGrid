# Database architecture and normalization

## First normal form (1NF)
A hypothetical relief form initially contains columns RequestID, RequesterEmail, DisasterName, Resources (e.g. rice 10, water 20), WarehouseName, and Status. The repeating resource list violates atomicity. Split each resource into a request_items row: RequestID, ResourceID, Quantity. The UNIQUE(request_id, resource_id) constraint prevents duplicate lines. Donations and distributions also have separate item tables.

## Second normal form (2NF)
The conceptual request_items key is (request_id, resource_id), even though a surrogate id is used physically. Quantity depends on the complete key. Resource name and unit depend only on resource_id, so they belong to resources. Request priority and requester depend only on request_id, so they belong to resource_requests. Similarly, quantity in inventory depends on both warehouse and resource.

## Third normal form (3NF)
Do not store role name in users (user -> role_id -> role.name), category name in resources (resource -> category_id -> category.name), or organization name in warehouses. Store the identifiers as foreign keys. This avoids insertion, deletion and update anomalies. Disaster and camp relationships use separate areas/camps. Household codes are unique within an area, not globally; names alone cannot identify a household.

## Cardinalities and invariants
- Disaster 1:N areas, camps and requests; organizations 1:N warehouses and camps.
- Request 1:N request_items and distributions; distribution 1:N distribution_items. Link request items to distribution items to track cumulative allocated and delivered amounts.
- Warehouse M:N resources resolved by inventory; camp M:N resources by camp_inventory.
- Donor 1:N donations; donation M:N resources via donation_items.
- Volunteer M:N distributions through volunteer_assignments. Optional unique user_id models one account per volunteer.
- CHECK enforces nonnegative quantities and valid status, severity, dates and coordinates. Foreign keys protect referential integrity. Composite UNIQUE constraints enforce business keys. Triggers validate disaster/area/camp/beneficiary consistency on requests.
- Request lifecycle status and stored quantities are operational facts; fulfillment totals are calculated in a view rather than redundantly stored. Audit and transaction tables intentionally record historical events.

## Allocation transaction
The stored procedure locks one approved request (FOR UPDATE), then locks inventory rows in resource ID order. It determines remaining demand from historical allocation sums. LEAST(remaining, available) permits partial fulfillment; expired stock is excluded. A unique operation_key rejects replay, and request-row locking prevents concurrent allocation over the outstanding demand. Inventory CHECK is a final safeguard. The inventory trigger logs each delta and resulting balance. The API calls the procedure inside a Prisma transaction. An exception aborts the transaction. Delivery records delivered quantities and adds camp inventory; only fully delivered requests become Delivered.

ACID: atomicity = one transaction; consistency = constraints and procedure rules; isolation = request and inventory locks; durability = PostgreSQL WAL after commit. Indexes on request status/priority, disaster status, inventory resource, and distribution request accelerate filters and joins. Use EXPLAIN ANALYZE for observation.

## Design decisions and boundaries
- Quantities are aggregated per warehouse/resource and one expiry date, conservatively using the earlier date on transfers. A production system should use separate inventory lots with FEFO and movement references.
- Requests are assigned a single warehouse after the first allocation; repeated allocations from that warehouse are supported.
- Delivery confirms all items on a distribution; partial fulfillment is represented by smaller allocations, not a proof-of-delivery discrepancy workflow.
- Affected population and household counts are estimates; beneficiaries are fictional sample households. Avoid storing identity documents or clinical information.
- Monetary donations count only verified INR; resource counts sum units, not monetary equivalent. Stock utilization is outflow / historical stock-in, not capacity.
- The default deployment is a college demonstration, not a production incident-management service.
