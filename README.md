# Boat Mechanic Shop Management System

A comprehensive management system for boat mechanic shops, handling customers, boats, engines, repairs, and parts inventory with PDF invoice generation.

## Features

- **Asset Management**: Track boats and engines with movement history
- **Repair Management**: Log repairs, replacements, and maintenance
- **Parts Inventory**: Track stock and usage, edit parts, link similar parts, manage distributors, and set part taxability
- **Shop Expenses**: Record paid shop costs by category, distributor, and employee, with monthly and yearly reporting
- **Engine Stock**: Track supplier orders and existing engines, reserve them on repair tickets, and record customer sales
- **Local Document Scanning**: Classify supplier invoices, parts receipts, outsourced service bills, and shop expenses for review using a locally installed Ollama vision model
- **Customer Management**: Store customer information and repair history
- **PDF Invoices**: Generate professional invoices with repairs, parts, taxes, and totals
- **Multi-engine Support**: Manage inboard, outboard, sterndrive, and PWC engines
- **Service Types**: Engine repairs/replacements, electrical, steering, outdrives, lower units

## Project Structure

```
boat-mechanic-shop/
├── backend/          # FastAPI application
├── frontend/         # React + TypeScript application
└── README.md         # This file
```

## Getting Started

### Backend Setup
```bash
cd backend
python -m venv venv
venv\Scripts\activate  # On Windows
pip install -r requirements.txt
uvicorn main:app --reload
```

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

### Local invoice scanning

Use the settings gear to edit the shop profile, scanner and watch folder, billing defaults,
and invoice footer. Optionally archive approved watched documents to a `Processed`
subfolder. The Data & Updates tab can back up the installed app's SQLite database
and check for updates; settings and review queues are not included in the database backup.

In the Windows desktop app, open **Settings > AI & Scanner** and select **Set Up Local AI
Scanner**. The app downloads and starts its own local runtime and model; no terminal
or separate installer is required. The initial download is approximately 8 GB and
requires sufficient disk space and memory. See the backend README for details.

### Repair tickets and payments

Select an available engine in the ticket's **Engine Sale** section and enter its selling
price. Saving reserves it; removing it or cancelling the ticket releases an unsold
reservation. Full payment marks the engine sold and assigns it to the ticket customer.

Record deposits, payments, refunds, and corrections on the ticket. A ticket must be paid
in full before it can be marked Complete, but payment does not automatically complete it.
Settled ticket charges cannot be edited. To refund or correct a completed ticket in a way
that leaves a balance due, first move it to Awaiting Payment. Refunds do not automatically
return engines to stock.

Financials keeps deposits separate until the ticket is fully paid, then recognizes revenue
in the final payment period; refunds and repayments are recorded in their respective periods.
Mechanic billable-hour payroll is based on the ticket reaching Awaiting Payment or later,
independently of customer payments.

## Technology Stack

**Backend**: FastAPI, SQLAlchemy, PostgreSQL
**Frontend**: React, TypeScript, Vite
**PDF Generation**: ReportLab (Python) or similar
**Database**: PostgreSQL

## Documentation

See individual README files in `backend/` and `frontend/` directories for detailed setup and development instructions.
