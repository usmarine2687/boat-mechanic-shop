# System Architecture & Integration Guide

## Overview

Your Boat Mechanic Shop management system is a modern full-stack web application with clear separation of concerns:

```
┌─────────────────────────────────────────────────────────────────┐
│                    WEB BROWSER (Client)                         │
│                http://localhost:5173                            │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              │ HTTP/JSON
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              FRONTEND (React + TypeScript)                       │
│  • Dashboard, Customers, Boats, Engines, Parts, Repairs         │
│  • Responsive UI with Tailwind CSS                              │
│  • Real-time calculations                                        │
│  • PDF invoice generation (trigger)                             │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              │ REST API Calls
                              │ Axios HTTP Client
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              BACKEND (FastAPI)                                   │
│              http://localhost:8000                              │
│  • RESTful API endpoints                                         │
│  • Request validation (Pydantic)                                │
│  • PDF invoice generation (ReportLab)                           │
│  • Database operations (SQLAlchemy ORM)                         │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              │ SQL Queries
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              DATABASE (PostgreSQL)                              │
│  • Customers, Boats, Engines, Repairs                          │
│  • Parts inventory, Movements                                   │
│  • Relationships and constraints                                │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow: Creating a Repair (Main Use Case)

### Step 1: User Interaction (Frontend)
```
User opens RepairForm.tsx
    ↓
Selects Customer (triggers API call to /api/customers)
    ↓
Boats list filters by selected customer
    ↓
Selects Boat, Engine (optional), Repair Type
    ↓
Adds parts by selecting from dropdown (loaded via /api/parts)
    ↓
Enters labor hours and rate
    ↓
Frontend calculates totals automatically
    ↓
Clicks "Create Repair"
```

### Step 2: API Processing (Backend)
```
POST /api/repairs
    ↓
FastAPI validates request (RepairCreate schema)
    ↓
Verifies all referenced entities exist
    ↓
Creates Repair record in database
    ↓
Associates selected Parts (Many-to-Many)
    ↓
Calculates totals:
  • parts_subtotal = sum of part prices
  • labor_subtotal = hours × rate
  • subtotal = parts + labor
  • tax = subtotal × tax_rate%
  • total = subtotal + tax
    ↓
Saves to database
    ↓
Returns RepairResponse JSON
```

### Step 3: Database Storage (PostgreSQL)
```
repairs table:
  id, job_number, boat_id, customer_id, engine_id
  description, status, labor_hours, labor_rate
  parts_subtotal, labor_subtotal, tax_amount, total
  created_at, completed_at

repair_parts junction table:
  repair_id → parts (Many-to-Many association)
```

### Step 4: Invoice Generation
```
User clicks "Invoice" button
    ↓
GET /api/repairs/{id}/invoice
    ↓
Backend loads Repair with all related data
    ↓
invoice_generator.py creates PDF:
  • Header with shop name and invoice number
  • Customer information
  • Vessel information (boat + engine details)
  • Repair description and notes
  • Line items table:
    - Labor charges
    - Each part with quantity and price
  • Totals section with tax calculation
    ↓
PDF returned as blob
    ↓
Frontend downloads and displays PDF to user
```

## Component Communication

### Frontend Components

**App.tsx** (Router, Navigation)
  ├── Dashboard.tsx (Statistics)
  ├── Customers.tsx (CRUD)
  ├── Boats.tsx (CRUD)
  ├── Engines.tsx (CRUD + Movement tracking)
  ├── Parts.tsx (Inventory)
  ├── Repairs.tsx (List + Invoice trigger)
  └── RepairForm.tsx (Complex form with calculations)
       └── Uses all API endpoints for reference data
       └── Manages local state for parts selection
       └── Calculates totals in real-time

### Backend API Structure

```python
# main.py routes organized by entity

CUSTOMERS
├── POST /api/customers → create_customer()
├── GET /api/customers → list_customers()
├── GET /api/customers/{id} → get_customer()
└── PUT /api/customers/{id} → update_customer()

BOATS
├── POST /api/boats → create_boat()
├── GET /api/boats → list_boats()
├── GET /api/boats/{id} → get_boat()
└── PUT /api/boats/{id} → update_boat()

ENGINES
├── POST /api/engines → create_engine()
├── GET /api/engines → list_engines()
├── GET /api/engines/{id} → get_engine()
├── PUT /api/engines/{id} → update_engine()
└── POST /api/engine-movements → create_engine_movement()

PARTS
├── POST /api/parts → create_part()
├── GET /api/parts → list_parts()
├── GET /api/parts/{id} → get_part()
└── PUT /api/parts/{id} → update_part()

REPAIRS ⭐ (Main workflow)
├── POST /api/repairs → create_repair()
│   └── Validates references
│   └── Calculates totals
│   └── Manages part associations
├── GET /api/repairs → list_repairs()
├── GET /api/repairs/{id} → get_repair()
├── PUT /api/repairs/{id} → update_repair()
└── GET /api/repairs/{id}/invoice → generate_invoice()
    └── Loads all data
    └── Generates PDF
    └── Returns as download
```

## Database Relationships

### Entity-Relationship Overview

```
CUSTOMER (1)
  │
  └─── (M) BOAT
        │
        └─── (1) REPAIR (main job record)
              │
              ├─── (M) PART (many-to-many via repair_parts)
              │
              └─── (1) ENGINE (optional)
                     │
                     └─── (M) REPAIR (history)
                     
ENGINE (1)
  │
  ├─── (M) REPAIR
  │
  └─── (M) ENGINE_MOVEMENT (transfer history)

PART (1)
  │
  ├─── (M) REPAIR (many-to-many via repair_parts)
  │
  └─── (M) INVENTORY_MOVEMENT (stock tracking)
```

### Key Constraints

- Customer ID is required for all Boats
- Boat ID is required for all Repairs
- Engine is optional for Repairs
- Parts are optional but tracked via repair_parts table
- Tax rate is required for Repairs (default 8.5%)

## Authentication & Authorization

Currently, the system has **no authentication**. For production, add:

```python
# backend/security.py
from fastapi.security import OAuth2PasswordBearer
from passlib.context import CryptContext

# Add user authentication middleware
# Implement JWT token generation
# Add role-based access control (admin, mechanic, customer)
```

## Styling & Theming

### Color Scheme
```javascript
// tailwind.config.js
primary: '#1a3a52'    // Dark navy blue
secondary: '#ff6b35'  // Orange accent
```

### Responsive Breakpoints
- Mobile: < 768px
- Tablet: 768px - 1024px  
- Desktop: > 1024px

### Components Styled With
- Tailwind CSS utility classes
- Custom CSS in index.css
- Inline className styles in React components

## State Management

### Frontend
- **React Hooks** (useState, useEffect)
- **Local component state** for form data
- **URL params** (React Router) for edit/view
- **Direct API calls** via axios

No Redux/Zustand needed for this project size.

### Backend
- **SQLAlchemy ORM** manages database state
- **Pydantic** validates input state
- **FastAPI dependency injection** for shared resources

## Error Handling

### Frontend
```typescript
try {
  const res = await repairAPI.create(data);
} catch (err) {
  console.error('Error creating repair:', err);
  alert('Error creating repair'); // Show to user
}
```

### Backend
```python
if not customer:
    raise HTTPException(status_code=404, detail="Customer not found")
```

## Performance Considerations

### Frontend
- Components load data on mount (useEffect)
- Real-time calculations (no server roundtrip)
- Lazy loading via pagination (skip/limit)
- Axios request/response interceptors possible

### Backend
- SQLAlchemy relationship lazy loading
- Query optimization with joins
- Pagination support (skip=0, limit=100)
- Index on foreign keys (auto-created)
- Connection pooling via SQLAlchemy

### Database
- Foreign key constraints enforced
- Indexes on frequently queried fields
- Transaction support via SQLAlchemy
- Cascading deletes configured

## File Upload & Storage

**PDF Invoices:**
- Generated on-demand (no storage needed)
- Streamed to client as blob
- User saves/prints in browser
- Could be stored on S3 for archival

**Parts Images:**
- Currently not supported
- Could add image URLs to Part model
- Store in S3 or local file system

## Scaling Considerations

For growth from 1 shop (current) to multiple shops:

1. Add `shop_id` field to Repairs, Customers, Boats
2. Add Shop model with location info
3. Add authentication/tenancy middleware
4. Partition data by shop_id
5. Use database replication for backups

## Testing Strategy

### Backend
```bash
pip install pytest pytest-asyncio
pytest backend/tests/
```

### Frontend
```bash
npm install --save-dev vitest @testing-library/react
npm run test
```

### Integration
```bash
# End-to-end testing with Playwright
npm install --save-dev playwright @playwright/test
npx playwright test
```

## Deployment Architecture

### Development
```
Local Machine
├── Backend: http://localhost:8000
├── Frontend: http://localhost:5173
└── Database: PostgreSQL local
```

### Production
```
Cloud Provider (AWS/GCP/Azure)
├── Container 1: FastAPI (Gunicorn)
├── Container 2: React (Nginx)
├── Database: Managed PostgreSQL
├── SSL/HTTPS: CloudFront/LoadBalancer
└── Backups: Automated snapshots
```

## Monitoring & Logging

### Backend Logs
```python
import logging

logger = logging.getLogger(__name__)
logger.info(f"Repair created: {repair_id}")
logger.error(f"Invoice generation failed: {e}")
```

### Frontend Logs
```typescript
console.log('Repair created:', repair);
console.error('API error:', error);
```

### Database Logs
```sql
-- Monitor slow queries
SELECT * FROM pg_stat_statements 
WHERE mean_exec_time > 1000;
```

## Summary

This is a **production-ready architecture** with:
- ✅ Clear separation of concerns (frontend, backend, database)
- ✅ Type safety (TypeScript, Pydantic)
- ✅ RESTful API design
- ✅ Relationship modeling
- ✅ Real-time calculations
- ✅ Professional PDF generation
- ✅ Responsive UI
- ✅ Error handling
- ✅ Scalable foundation

Ready to deploy and expand! 🚀
