# Entity-relationship diagram

Each relationship below is derived from the actual database schema. Foreign key columns are listed in the entity definitions. Nullable foreign keys are optional; UNIQUE foreign keys represent one-to-one links.

```mermaid
erDiagram
  roles {
    int id PK
    text name UK
  }
  organizations {
    int id PK
    text name UK
    text type
    text contact_email
  }
  users {
    int id PK
    text name
    text email UK
    text password_hash
    int role_id FK
    int organization_id FK
  }
  disasters {
    int id PK
    text name UK
    text type
    text location
    float latitude
    float longitude
    date start_date
    date end_date
    text severity
    int affected_population
    int displaced_households
    text status
    text description
  }
  affected_areas {
    int id PK
    int disaster_id FK
    text name
    int population
  }
  relief_camps {
    int id PK
    int disaster_id FK
    int organization_id FK
    int manager_id FK
    text name UK
    float latitude
    float longitude
    int capacity
    int occupancy
    text status
  }
  beneficiaries {
    int id PK
    text name
    text household_code
    int household_size
    int area_id FK
    int camp_id FK
    int user_id FK
    text requirements
  }
  warehouses {
    int id PK
    int organization_id FK
    text name UK
    float latitude
    float longitude
    text location
  }
  resource_categories {
    int id PK
    text name UK
  }
  resources {
    int id PK
    int category_id FK
    text name UK
    text unit
  }
  inventory {
    int id PK
    int warehouse_id FK
    int resource_id FK
    int quantity
    int min_stock
    date expiry_date
  }
  camp_inventory {
    int id PK
    int camp_id FK
    int resource_id FK
    int quantity
  }
  resource_requests {
    int id PK
    int disaster_id FK
    int requester_id FK
    int area_id FK
    int camp_id FK
    int beneficiary_id FK
    int warehouse_id FK
    text priority
    int beneficiary_count
    text status
    timestamptz submitted_at
    timestamptz completed_at
  }
  request_items {
    int id PK
    int request_id FK
    int resource_id FK
    int quantity
  }
  distributions {
    int id PK
    int request_id FK
    int warehouse_id FK
    text operation_key UK
    text transportation
    text status
    timestamptz created_at
    timestamptz delivered_at
  }
  distribution_items {
    int id PK
    int distribution_id FK
    int request_item_id FK
    int quantity
    int delivered_quantity
  }
  donors {
    int id PK
    text name
    text email UK
  }
  donations {
    int id PK
    int donor_id FK
    int organization_id FK
    int warehouse_id FK
    text type
    decimal amount
    text status
    timestamptz created_at
  }
  donation_items {
    int id PK
    int donation_id FK
    int resource_id FK
    int quantity
  }
  volunteers {
    int id PK
    int user_id FK
    text name
    text skills
    boolean available
  }
  volunteer_assignments {
    int id PK
    int volunteer_id FK
    int distribution_id FK
    text task
    text status
    timestamptz assigned_at
  }
  inventory_transactions {
    int id PK
    int inventory_id FK
    int delta
    int balance_after
    text reason
    int actor_id FK
    timestamptz created_at
  }
  audit_logs {
    int id PK
    int actor_id FK
    text action
    text entity
    int entity_id
    timestamptz created_at
  }
  roles ||--o{ users : role_id
  organizations |o--o{ users : organization_id
  disasters ||--o{ affected_areas : disaster_id
  disasters ||--o{ relief_camps : disaster_id
  organizations ||--o{ relief_camps : organization_id
  users |o--o{ relief_camps : manager_id
  affected_areas ||--o{ beneficiaries : area_id
  relief_camps |o--o{ beneficiaries : camp_id
  users |o--o{ beneficiaries : user_id
  organizations ||--o{ warehouses : organization_id
  resource_categories ||--o{ resources : category_id
  warehouses ||--o{ inventory : warehouse_id
  resources ||--o{ inventory : resource_id
  relief_camps ||--o{ camp_inventory : camp_id
  resources ||--o{ camp_inventory : resource_id
  disasters ||--o{ resource_requests : disaster_id
  users ||--o{ resource_requests : requester_id
  affected_areas ||--o{ resource_requests : area_id
  relief_camps |o--o{ resource_requests : camp_id
  beneficiaries |o--o{ resource_requests : beneficiary_id
  warehouses |o--o{ resource_requests : warehouse_id
  resource_requests ||--o{ request_items : request_id
  resources ||--o{ request_items : resource_id
  resource_requests ||--o{ distributions : request_id
  warehouses ||--o{ distributions : warehouse_id
  distributions ||--o{ distribution_items : distribution_id
  request_items ||--o{ distribution_items : request_item_id
  donors ||--o{ donations : donor_id
  organizations ||--o{ donations : organization_id
  warehouses |o--o{ donations : warehouse_id
  donations ||--o{ donation_items : donation_id
  resources ||--o{ donation_items : resource_id
  users |o--o| volunteers : user_id
  volunteers ||--o{ volunteer_assignments : volunteer_id
  distributions ||--o{ volunteer_assignments : distribution_id
  inventory ||--o{ inventory_transactions : inventory_id
  users |o--o{ inventory_transactions : actor_id
  users |o--o{ audit_logs : actor_id
```

The web Database Explorer renders the relationship graph without needing Mermaid.
