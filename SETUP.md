# Boat Mechanic Shop - Complete Setup Guide

This guide will help you set up and run the complete Boat Mechanic Shop management system.

## System Requirements

- **Python 3.9+** (for backend)
- **Node.js 16+** and **npm** (for frontend)
- **PostgreSQL 12+** (for database)
- **Git** (optional, for version control)

## Quick Start (5-10 minutes)

### 1. Database Setup

First, create a PostgreSQL database:

```bash
# On Windows (using psql)
psql -U postgres
CREATE DATABASE boat_mechanic_shop;
CREATE USER boat_user WITH PASSWORD 'your_secure_password';
ALTER ROLE boat_user SET client_encoding TO 'utf8';
ALTER ROLE boat_user SET default_transaction_isolation TO 'read committed';
ALTER ROLE boat_user SET default_transaction_deferrable TO on;
ALTER ROLE boat_user SET default_transaction_read_only TO off;
GRANT ALL PRIVILEGES ON DATABASE boat_mechanic_shop TO boat_user;
\q
```

### 2. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
venv\Scripts\activate  # On Windows
source venv/bin/activate  # On macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env

# Edit .env with your database credentials
# DATABASE_URL=postgresql://boat_user:your_secure_password@localhost/boat_mechanic_shop
```

Edit `.env`:
```
DATABASE_URL=postgresql://boat_user:your_password@localhost/boat_mechanic_shop
```

### 3. Initialize Database

The database tables will be created automatically when you start the server. To manually create them:

```bash
# Still in backend directory with venv activated
python -c "from main import Base, engine; Base.metadata.create_all(bind=engine)"
```

### 4. Start Backend Server

```bash
# From backend directory with venv activated
uvicorn main:app --reload
```

The API will be available at: `http://localhost:8000`

Access API documentation at: `http://localhost:8000/docs`

### 5. Frontend Setup

```bash
# In another terminal, navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The application will be available at: `http://localhost:5173`

## What's Included

### Backend (FastAPI + SQLAlchemy)

**Models:**
- `Customer` - Store customer information (individuals or shops)
- `Boat` - Registered boats with ownership
- `Engine` - Marine engines with specifications
- `Part` - Inventory parts catalog
- `Repair` - Repair jobs linking boats, customers, engines, and parts
- `EngineMovement` - Track engine transfers between boats
- `InventoryMovement` - Track parts in/out

**API Features:**
- RESTful API endpoints for all entities
- Automatic invoice PDF generation
- Tax calculation
- Parts inventory tracking
- Engine movement history

**Main Files:**
- `main.py` - FastAPI application and routes
- `models.py` - SQLAlchemy database models
- `schemas.py` - Pydantic validation schemas
- `database.py` - Database configuration
- `invoice_generator.py` - PDF invoice generation

### Frontend (React + TypeScript)

**Pages:**
- **Dashboard** - Overview with statistics and quick actions
- **Customers** - Manage customer information
- **Boats** - Register and track boats
- **Engines** - Manage marine engines
- **Parts** - Maintain parts inventory
- **Repairs** - Create and manage repair jobs
- **Repair Form** - Comprehensive repair job creation with live total calculations

**Features:**
- Responsive design (works on mobile and desktop)
- Real-time total calculation
- Parts selection from inventory
- PDF invoice generation and download
- Tailwind CSS styling

## Key Workflows

### Creating a Repair Job

1. **Navigate to Repairs** → "Create Repair"
2. **Select Customer** (or create new)
3. **Select Boat** (filtered to customer's boats)
4. **Select Engine** (optional)
5. **Choose Repair Type** (Engine repair, Electrical, etc.)
6. **Add Description** of work performed
7. **Add Parts** from inventory (multiple parts supported)
8. **Enter Labor** (hours and hourly rate)
9. **Set Tax Rate** (defaults to 8.5%)
10. **Review Totals** (auto-calculated)
11. **Submit** to create repair job
12. **Generate Invoice** - Creates professional PDF with all details

### Asset Tracking

- **Boats**: Track ownership and repair history
- **Engines**: Move engines between boats, track serial numbers and hours
- **Parts**: Track inventory levels and automatic reorder alerts

## Troubleshooting

### PostgreSQL Connection Issues

```bash
# Test connection
psql -U boat_user -d boat_mechanic_shop -c "SELECT 1"

# If you forgot the password, reset it
psql -U postgres
ALTER USER boat_user WITH PASSWORD 'new_password';
```

### Backend Won't Start

1. Verify Python 3.9+: `python --version`
2. Check virtual environment is activated
3. Verify all dependencies installed: `pip list`
4. Check `.env` file has correct DATABASE_URL
5. Verify PostgreSQL is running

### Frontend Won't Start

1. Verify Node 16+: `node --version`
2. Clear cache: `rm -rf node_modules package-lock.json`
3. Reinstall: `npm install`
4. Check port 5173 is not in use
5. Ensure backend API is running on 8000

### Database Already Exists

If you need to start fresh:

```bash
# Drop and recreate database
psql -U postgres -c "DROP DATABASE IF EXISTS boat_mechanic_shop;"
psql -U postgres -c "CREATE DATABASE boat_mechanic_shop;"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE boat_mechanic_shop TO boat_user;"
```

## Production Deployment

For production, you'll want to:

1. **Use a production ASGI server** instead of uvicorn's reload:
   ```bash
   gunicorn -w 4 -k uvicorn.workers.UvicornWorker main:app
   ```

2. **Build frontend for production**:
   ```bash
   npm run build
   # Serves static files from dist/ folder
   ```

3. **Use environment variables** for sensitive data (don't commit .env)

4. **Set up HTTPS** with SSL certificates

5. **Use a production database** (managed PostgreSQL service)

6. **Configure CORS** if frontend and backend are on different domains

7. **Set up backup strategy** for database

8. **Use environment-specific configurations**

## File Structure

```
boat-mechanic-shop/
├── backend/
│   ├── main.py                 # FastAPI app & routes
│   ├── models.py               # SQLAlchemy models
│   ├── schemas.py              # Pydantic schemas
│   ├── database.py             # Database config
│   ├── invoice_generator.py    # PDF generation
│   ├── requirements.txt        # Python dependencies
│   ├── .env.example            # Environment template
│   ├── .env                    # Environment (git ignored)
│   ├── .gitignore
│   └── README.md
│
├── frontend/
│   ├── src/
│   │   ├── main.tsx            # React entry point
│   │   ├── App.tsx             # Main app component
│   │   ├── api.ts              # API client
│   │   ├── index.css           # Global styles
│   │   └── pages/              # Page components
│   │       ├── Dashboard.tsx
│   │       ├── Customers.tsx
│   │       ├── Boats.tsx
│   │       ├── Engines.tsx
│   │       ├── Parts.tsx
│   │       ├── Repairs.tsx
│   │       └── RepairForm.tsx
│   ├── index.html
│   ├── package.json            # Node dependencies
│   ├── tsconfig.json           # TypeScript config
│   ├── vite.config.ts          # Vite config
│   ├── tailwind.config.js      # Tailwind config
│   ├── .gitignore
│   └── README.md
│
├── README.md                   # Main project readme
└── SETUP.md                    # This file
```

## API Documentation

When the backend is running, visit: `http://localhost:8000/docs`

This provides interactive Swagger UI documentation for all endpoints.

### Common API Examples

**Create Customer:**
```bash
curl -X POST http://localhost:8000/api/customers \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Smith",
    "type": "Individual",
    "email": "john@example.com",
    "phone": "555-1234"
  }'
```

**List All Repairs:**
```bash
curl http://localhost:8000/api/repairs
```

**Generate Invoice PDF:**
```bash
curl http://localhost:8000/api/repairs/1/invoice --output invoice_JOB001.pdf
```

## Next Steps

1. Add sample data through the UI
2. Create some repair jobs and test invoice generation
3. Explore the API documentation
4. Customize styling in `tailwind.config.js`
5. Add additional features as needed

## Support & Customization

To customize the system:

- **Add new fields**: Update models.py, schemas.py, and frontend components
- **Change colors**: Edit `tailwind.config.js` and CSS variables
- **Add new repair types**: Update the select options in RepairForm.tsx
- **Modify invoice format**: Edit `invoice_generator.py`
- **Add authentication**: Use FastAPI's security utilities

## Getting Help

- Check backend logs: `uvicorn main:app --reload` shows errors in terminal
- Check frontend logs: Open browser console (F12) for JavaScript errors
- Database issues: Use `psql` to check tables and data
- API issues: Use the Swagger UI at `/docs` to test endpoints

Enjoy using your Boat Mechanic Shop management system! 🚤⚙️
