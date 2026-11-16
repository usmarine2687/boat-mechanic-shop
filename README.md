# Boat Mechanic Shop Management System

A comprehensive management system for boat mechanic shops, handling customers, boats, engines, repairs, and parts inventory with PDF invoice generation.

## Features

- **Asset Management**: Track boats and engines with movement history
- **Repair Management**: Log repairs, replacements, and maintenance
- **Parts Inventory**: Track parts stock and usage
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

## Technology Stack

**Backend**: FastAPI, SQLAlchemy, PostgreSQL
**Frontend**: React, TypeScript, Vite
**PDF Generation**: ReportLab (Python) or similar
**Database**: PostgreSQL

## Documentation

See individual README files in `backend/` and `frontend/` directories for detailed setup and development instructions.
