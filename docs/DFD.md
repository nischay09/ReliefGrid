# Data flow diagrams

## Level 0 — context
```mermaid
flowchart LR
 A[Administrator] -->|Manage master data| S((ReliefGrid))
 C[Coordinator] -->|Review and allocate| S
 N[NGO] -->|Donations and requests| S
 V[Volunteer] -->|Task status| S
 B[Citizen] -->|Assistance request| S
 S -->|Reports and status| A & C & N & V & B
 S <--> D[(PostgreSQL)]
```

## Level 1 — resource distribution
```mermaid
flowchart TD
 U[Requester] --> R[Validate and submit request]
 R --> Q[(Requests and items)]
 Q --> C[Coordinator review]
 C -->|Reject| Q
 C -->|Approve| P[Allocation procedure]
 I[(Warehouse inventory)] <-->|Lock and deduct| P
 P --> D[(Distribution and items)]
 I --> T[Inventory trigger]
 T --> L[(Inventory ledger)]
 P --> Q
 D --> S[Dispatch and delivery]
 V[Volunteer] --> S
 S --> Q
 S --> D
 S --> K[(Camp stock)]
 S --> A[(Audit log)]
```
