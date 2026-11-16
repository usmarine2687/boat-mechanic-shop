# Backend - Boat Mechanic Shop API

FastAPI application for the boat mechanic shop management system.

## Setup

### Prerequisites

- Python 3.9+
- PostgreSQL (or configure DATABASE_URL for another database)

### Installation

1. Create a virtual environment:
```bash
python -m venv venv
venv\Scripts\activate  # On Windows
source venv/bin/activate  # On macOS/Linux
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Configure your database:
```bash
cp .env.example .env
# Edit .env and update DATABASE_URL with your actual database credentials
```

4. Run the application:
```bash
uvicorn main:app --reload
```

The API will be available at `http://localhost:8000`

## API Documentation

Once the server is running, access the interactive documentation:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## Project Structure

- `main.py` - FastAPI application and all route handlers
- `models.py` - SQLAlchemy database models
- `schemas.py` - Pydantic request/response schemas
- `database.py` - Database configuration and session management
- `invoice_generator.py` - PDF invoice generation using ReportLab

## Database Models

### Core Entities

- **Customer** - Shop customers (individuals or other shops)
- **Boat** - Vessels owned by customers
- **Engine** - Marine engines (Inboard, Outboard, Sterndrive, PWC)
- **Part** - Inventory parts for repairs
- **Repair** - Repair jobs linking boats, customers, and parts

### Tracking

- **EngineMovement** - Track engine movements between boats
- **InventoryMovement** - Track parts inventory in/out

## Key Features

1. **Asset Management**
   - Track boats with registration numbers and ownership history
   - Manage engines with serial numbers and types
   - Record engine movements between boats

2. **Repair Management**
   - Create repair jobs with descriptions and work details
   - Link repairs to specific boats and engines
   - Track labor hours and rates
   - Associate multiple parts with repairs

3. **Parts Inventory**
   - Maintain parts catalog with costs and prices
   - Track stock levels
   - Record inventory movements

4. **Invoice Generation**
   - Generate professional PDF invoices
   - Include customer, boat, engine, repair, and parts information
   - Automatic calculation of totals with tax

## API Endpoints

### Customers
- `POST /api/customers` - Create customer
- `GET /api/customers/{id}` - Get customer
- `GET /api/customers` - List customers
- `PUT /api/customers/{id}` - Update customer

### Boats
- `POST /api/boats` - Create boat
- `GET /api/boats/{id}` - Get boat
- `GET /api/boats` - List boats
- `PUT /api/boats/{id}` - Update boat

### Engines
- `POST /api/engines` - Create engine
- `GET /api/engines/{id}` - Get engine
- `GET /api/engines` - List engines
- `PUT /api/engines/{id}` - Update engine
- `POST /api/engine-movements` - Record engine movement

### Parts
- `POST /api/parts` - Create part
- `GET /api/parts/{id}` - Get part
- `GET /api/parts` - List parts
- `PUT /api/parts/{id}` - Update part

### Repairs
- `POST /api/repairs` - Create repair
- `GET /api/repairs/{id}` - Get repair
- `GET /api/repairs` - List repairs
- `PUT /api/repairs/{id}` - Update repair
- `GET /api/repairs/{id}/invoice` - Generate PDF invoice

## Development Notes

- All monetary values are stored as floats (consider using Decimal for production)
- Tax calculations use the tax_rate percentage from the repair record
- PDF generation uses ReportLab for professional formatting
- The system automatically calculates totals when repairs are created or updated
