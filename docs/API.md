# API reference

All endpoints are same-origin JSON. Session cookie is HTTP-only and SameSite=Strict. Protected endpoints look up the authenticated role on each request. Errors return an error string; status 401 unauthenticated, 403 forbidden, 400 invalid operations.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/login | email, password |
| GET | /api/auth/me | account metadata |
| POST | /api/auth/logout | delete session |
| GET | /api/dashboard | live summaries and map points |
| GET | /api/data?table=disasters&q=flood&page=1&sort=id&dir=desc | allowlisted table, scoped records, counts |
| POST | /api/data | {table,action:create/edit/delete,id?,values?}; authorized master data |
| POST | /api/operations | controlled business actions in transactions |
| GET | /api/explorer | schema, constraints, counts, views and triggers (admin) |
| GET | /api/explorer?query=0 | execute predefined SQL index 0–19 (admin only) |

## Operations request bodies
Include action and the listed parameters; id refers to the relevant row. IDs and quantities can be numeric strings (Zod coerces them).
- request: disaster_id, area_id, camp_id?, beneficiary_id?, priority, beneficiary_count, items:[{resource_id,quantity}]
- review: id, status (Under Review, Approved, Rejected)
- allocate: id, warehouse_id, key (UUID, reuse key to prevent duplicate retry)
- dispatch: id, transportation
- deliver: id
- stock: warehouse_id, resource_id, delta (signed nonzero integer), min_stock, expiry_date?
- transfer: warehouse_id, destination_id, resource_id, quantity
- donation: donor_id, organization_id, warehouse_id?, type, amount, items? (material requires items + warehouse)
- verify / reject_donation: id
- assign: volunteer_id, distribution_id, task
- task: id, status (In Progress or Completed)
- create_user: name, email, password (12+ characters), role_id, organization_id?

Authorization: admin and coordinator perform relief operations; NGO and citizens submit and view own requests; NGO sees own organization inventory/donations; volunteer updates own assigned tasks. Admin creates users and executes predefined reports. Read-only historical tables are deliberately protected from generic editing.
- update_user: id, name, email, password? (replaces password if supplied), role_id, organization_id? (administrator only; cannot remove own admin role).
