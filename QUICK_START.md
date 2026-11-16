# Boat Mechanic Shop - Quick Reference Guide

## Starting the Application

### Terminal 1 - Backend
```bash
cd backend
venv\Scripts\activate  # Windows
pip install -r requirements.txt  # First time only
uvicorn main:app --reload
```
→ API runs at: http://localhost:8000
→ Docs at: http://localhost:8000/docs

### Terminal 2 - Frontend
```bash
cd frontend
npm install  # First time only
npm run dev
```
→ App runs at: http://localhost:5173

## Database Setup (One-time)

```bash
# Create PostgreSQL database
psql -U postgres
CREATE DATABASE boat_mechanic_shop;
CREATE USER boat_user WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE boat_mechanic_shop TO boat_user;
\q

# Update backend/.env
DATABASE_URL=postgresql://boat_user:your_password@localhost/boat_mechanic_shop
```

## Core Workflows

### 1. Add Customer
- Go to Customers → Add Customer
- Fill in name, contact info
- Choose type: Individual or Shop

### 2. Register Boat
- Go to Boats → Register Boat
- Registration number (required)
- Select owner (customer)
- Add make, model, year

### 3. Register Engine
- Go to Engines → Add Engine
- Serial number (required)
- Type: Inboard, Outboard, Sterndrive, PWC
- Make, model, horsepower
- Optionally assign to boat

### 4. Add Parts to Inventory
- Go to Parts → Add Part
- Part number (unique identifier)
- Name and category
- Unit cost and selling price
- Initial stock level

### 5. Create Repair Job ⭐ (Main Feature)
- Go to Repairs → Create Repair
- Enter job number (unique)
- Select customer
- Select boat (filtered by customer)
- Select engine (optional)
- Choose repair type
- Describe work performed
- **Add parts** from inventory (multiple selection)
- Enter labor hours and rate
- Set tax rate
- **Totals calculate automatically**
- **Save and generate PDF invoice**

## Key Features Summary

| Feature | Where | What It Does |
|---------|-------|-------------|
| **Customers** | Customers tab | Store client info, track history |
| **Boats** | Boats tab | Register vessels, track ownership |
| **Engines** | Engines tab | Manage marine engines, track installations |
| **Parts** | Parts tab | Maintain inventory with costs/prices |
| **Repairs** | Repairs tab | Create jobs, link all assets |
| **Invoices** | Repairs → Invoice button | Generate PDF with all details |
| **Dashboard** | Home tab | View statistics and quick actions |

## Database Schema Highlights

### Key Relationships
```
Customer
├── Boats (1:Many)
│   └── Repairs (1:Many)
│       └── Parts (Many:Many)
│       └── Engine (1:1)
│
Engine
├── Boats (1:Many) via current_boat_id
├── Repairs (1:Many)
└── EngineMovement (1:Many) - tracks transfers

Part
├── Repairs (Many:Many)
└── InventoryMovement (1:Many) - tracks stock
```

## API Endpoints Quick Reference

### Customers
- `GET /api/customers` - List all
- `POST /api/customers` - Create
- `GET /api/customers/{id}` - Get one
- `PUT /api/customers/{id}` - Update

### Boats
- `GET /api/boats` - List all
- `POST /api/boats` - Create
- `GET /api/boats/{id}` - Get one
- `PUT /api/boats/{id}` - Update

### Engines
- `GET /api/engines` - List all
- `POST /api/engines` - Create
- `GET /api/engines/{id}` - Get one
- `PUT /api/engines/{id}` - Update
- `POST /api/engine-movements` - Record transfer

### Parts
- `GET /api/parts` - List all
- `POST /api/parts` - Create
- `GET /api/parts/{id}` - Get one
- `PUT /api/parts/{id}` - Update

### Repairs ⭐
- `GET /api/repairs` - List all
- `POST /api/repairs` - Create
- `GET /api/repairs/{id}` - Get one
- `PUT /api/repairs/{id}` - Update
- `GET /api/repairs/{id}/invoice` - Download PDF

## File Locations

| Purpose | Location | Language |
|---------|----------|----------|
| API Routes | `backend/main.py` | Python |
| Database Models | `backend/models.py` | Python |
| Validation | `backend/schemas.py` | Python |
| Invoice PDF | `backend/invoice_generator.py` | Python |
| Frontend App | `frontend/src/App.tsx` | TypeScript |
| Repair Form | `frontend/src/pages/RepairForm.tsx` | TypeScript |
| Styling | `frontend/src/index.css` | CSS/Tailwind |
| Config | `frontend/tailwind.config.js` | JavaScript |

## Common Tasks

### Create a New Repair with Invoice
1. Click "Create Repair" button
2. Fill form with all details
3. Add parts from dropdown
4. Auto-calculated totals update
5. Click "Create Repair"
6. Go to Repairs, find job
7. Click "Invoice" to download PDF

### Track Engine Movement
1. Go to Engines
2. Create new engine OR select existing
3. Update the `current_boat_id` to move it
4. Backend automatically tracks history via `EngineMovement` table

### Monitor Parts Inventory
1. Go to Parts
2. Stock levels show with color coding:
   - 🟢 Green: Adequate stock
   - 🔴 Red: Below reorder level
3. Click "Add Part" to restock

### Generate Multiple Invoices
1. Go to Repairs
2. Click "Invoice" on any repair job
3. PDF downloads with job number as filename
4. Print directly or email to customer

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Backend won't start | Check DB connection in .env, activate venv, pip install -r requirements.txt |
| Frontend shows blank | Ensure backend is running, check console (F12) for errors |
| Invoice PDF blank | Verify repair has customer, boat, and parts data |
| Boat not showing in Repairs | Select customer first - boats filter by customer |
| Parts don't appear in dropdown | Create parts in Parts tab first |
| Database connection error | Verify PostgreSQL running, check DATABASE_URL in .env |

## Performance Tips

- Repair queries are optimized with relationships
- Use pagination (API defaults to 100 items)
- Parts inventory updates in real-time
- PDFs generate server-side (no browser delays)

## Production Checklist

- [ ] Use production PostgreSQL (managed service)
- [ ] Set strong database password
- [ ] Use environment variables for secrets
- [ ] Build frontend: `npm run build`
- [ ] Use Gunicorn or similar for backend
- [ ] Set up HTTPS/SSL certificates
- [ ] Configure CORS if needed
- [ ] Set up regular database backups
- [ ] Monitor error logs
- [ ] Test all workflows end-to-end

## Contact & Support

For issues or enhancements:
1. Check the detailed README.md files
2. Review SETUP.md for complete setup
3. Check API docs at http://localhost:8000/docs
4. Review database models in backend/models.py
