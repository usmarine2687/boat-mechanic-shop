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

## Local supplier invoice extraction

In the Windows x64 desktop app, open **Settings > AI & Scanner** and select **Start / Repair Ollama
Scanner**. The one-time setup downloads the verified Ollama runtime and
`qwen2.5vl:7b` model (approximately 8 GB total), displays progress, and starts the
service automatically. Allow additional disk space for unpacking and sufficient
memory for inference. The runtime and model are stored in the `ai-scanner` folder
inside the app's user-data directory in AppData; they are not included in the
GitHub installer and do not modify an existing Ollama installation. The app starts
its managed service again on subsequent launches. When the scanner is ready,
**Restart / Check Ollama Scanner** restarts it without deleting the model; this
interrupts any active scans.

The desktop installer includes the Python dependencies. For a separately run
backend or non-Windows development, install the requirements above and run a local
Ollama service with `qwen2.5vl:7b`; automatic setup is Windows x64 only.

The scanner accepts PDFs up to 10 pages and documents up to 25 MB, plus JPEG,
PNG, WebP and BMP images. Every accepted PDF page is rendered at 300 DPI in
memory and sent to an Ollama service on the local loopback interface. Documents
are not sent to a cloud service. Extraction can take several minutes; model outputs are suggestions, not
guaranteed facts. Review all fields and any highlighted exact line-total mismatch
before importing. Missing amounts remain flagged; enter zero explicitly when
appropriate. Existing drafts from the former OCR workflow remain available.

For uniform invoices with employee subtotals, review each employee and shop fee
separately. Repeated breakdown charges should not be imported twice. Enter the
printed invoice total; the reviewed expenses must add up to it before approval.
Approval matches staff by employee number or name and creates missing staff.

Existing employees, mechanic rates and expense links migrate into staff records
on startup; legacy records are retained. The timeclock stores UTC timestamps and
rejects multiple open shifts for one staff member. Payroll summaries use current staff rates,
while existing repair pay-rate snapshots remain unchanged.

If setup fails, check internet access and disk space, then select **Start / Repair Ollama
Scanner** again. If inference fails or times out, check available memory and try a
shorter document. Ambiguous document types are not automatically imported.

Engine Stock lets you record each unit's condition, year, and selling price. These
fields are optional; existing units retain unknown values until edited.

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
- **EngineOrder / EngineOrderLine** - Supplier invoices and the ordered engine units on each line
- **Expense** - Shop expenses recorded by date and category
- **ShopEmployee** - Employees created or matched from allocated uniform expenses
- **Part** - Inventory parts for repairs
- **Distributor** - Parts supplier contact information
- **Repair** - Repair jobs linking boats, customers, and parts

### Tracking

- **EngineMovement** - Track engine movements between boats
- **InventoryMovement** - Track parts inventory in/out

## Key Features

1. **Asset Management**
   - Track boats with registration numbers and ownership history
   - Manage engines with optional serial numbers and types
   - Record engine movements between boats

2. **Repair Management**
   - Create repair jobs with descriptions and work details
   - Link repairs to specific boats and engines
   - Track labor descriptions, hours, and rates
   - Associate multiple parts and quantities with repairs
   - Mark repairs complete or cancelled, and delete test tickets
3. **Parts Inventory**
   - Maintain and edit parts with costs, prices, and taxability
   - Link similar parts and manage distributor contact information
   - Track stock levels
   - Record inventory movements

4. **Engine Stock and Expenses**
   - Save supplier orders separately from existing boat engines
   - Track each engine as ordered or in stock, with serial numbers attached to its model
   - Record shop expenses independently from repair revenue

5. **Invoice Generation**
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
- `POST /api/engine-orders` - Save a reviewed supplier order
- `GET /api/engine-orders` - List supplier orders and their engine units
- `POST /api/engine-stock` - Add pre-existing engines to in-stock inventory
- `POST /api/engine-stock/{id}/receive` - Receive one ordered engine

### Financials
- `POST /api/expenses` - Record a shop expense
- `POST /api/expenses/import` - Import reviewed expenses and employee allocations
- `GET /api/expenses` - List expenses
- `GET /api/employees` - List shop employees

### Parts
- `POST /api/parts` - Create part
- `GET /api/parts/{id}` - Get part
- `GET /api/parts` - List parts
- `PUT /api/parts/{id}` - Update part
- `GET /api/parts/{id}/links` - List linked parts
- `POST /api/parts/{id}/links/{linked_id}` - Link similar parts
- `DELETE /api/parts/{id}/links/{linked_id}` - Unlink parts

### Distributors
- `POST /api/distributors` - Add distributor
- `GET /api/distributors` - List distributors
- `PUT /api/distributors/{id}` - Update distributor

### Repairs
- `POST /api/repairs` - Create repair
- `GET /api/repairs/{id}` - Get repair
- `GET /api/repairs` - List repairs
- `PUT /api/repairs/{id}` - Update repair
- `DELETE /api/repairs/{id}` - Permanently delete repair and its part associations
- `GET /api/repairs/{id}/invoice` - Generate PDF invoice

## Development Notes

- All monetary values are stored as floats (consider using Decimal for production)
- Engine orders and expenses use additive tables; existing engine and repair records are retained
- Distributor and employee links on expenses are optional; imported invoices create missing distributors and employee records as needed
- Tax calculations use the repair tax rate for labor and taxable parts; non-taxable parts are excluded
- PDF generation uses ReportLab for professional formatting
- The system automatically calculates totals when repairs are created or updated
