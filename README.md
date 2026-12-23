# Boat Mechanic Shop Management System

A desktop-first management system for boat mechanic shops, with customer, boat, engine, repair, parts, and financial management.

## Features

- **Asset Management**: Track boats and engines with movement history
- **Repair Management**: Log repairs, replacements, and maintenance
- **Parts Inventory**: Track stock and usage, edit parts, link similar parts, manage distributors, and set part taxability
- **Shop Expenses**: Record paid shop costs by category, distributor, and employee, with monthly and yearly reporting
- **Engine Stock**: Track supplier orders and existing engines, reserve them on repair tickets, and record customer sales
- **Staff and Payroll**: Manage employee pay types, clock hourly staff in and out, and review payroll in financial summaries
- **Repair Payments**: Record deposits, payments, refunds, and corrections; require full payment before completing a ticket
- **Local Document Scanning**: Review suggested data from supplier invoices, parts receipts, outsourced service bills, and shop expenses before importing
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

### Windows desktop app

Download the latest installer from the [GitHub Releases](https://github.com/usmarine2687/boat-mechanic-shop/releases) page. The installer includes the desktop app and backend. The optional local document scanner downloads its own Ollama runtime and model during setup; allow approximately 8 GB for that download and installation.

### Development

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

### Local document scanning

Use the settings gear to edit the shop profile, scanner and watch folder, billing defaults,
and invoice footer. Optionally archive approved watched documents to a `Processed`
subfolder. The Data & Updates tab can back up the installed app's SQLite database
and check for updates; settings and review queues are not included in the database backup.

In the Windows desktop app, open **Settings > AI & Scanner** and select **Start / Repair Ollama
Scanner**. The app downloads and starts its own local runtime and model; documents stay
on the local machine and extracted values are suggestions to review before import. No
terminal or separate installer is required. The initial download is approximately 8 GB
and requires sufficient disk space and memory. See the backend README for details.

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

**Desktop**: Electron
**Backend**: FastAPI, SQLAlchemy
**Frontend**: React, TypeScript, Vite
**PDF Generation**: ReportLab
**Database**: SQLite for the packaged desktop app; PostgreSQL by default for a separately configured backend

## Documentation

See individual README files in `backend/` and `frontend/` directories for detailed setup and development instructions.
