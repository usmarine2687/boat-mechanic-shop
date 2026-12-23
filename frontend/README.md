# Frontend - Boat Mechanic Shop Application

React + TypeScript frontend for the boat mechanic shop management system.

## Prerequisites

- Node.js 16+ and npm
- Backend API running on http://localhost:8000

## Installation

1. Install dependencies:
```bash
npm install
```

2. Configure environment (optional - defaults to localhost):
```bash
# Create .env.local if you need to change the API URL
# VITE_REACT_APP_API_URL=http://your-api-url:8000/api
```

## Development

Run the development server:
```bash
npm run dev
```

The application will be available at `http://localhost:5173`

Run focused supplier-parser regression tests with:
```bash
npm run test:parsers
```

## Build for Production

```bash
npm run build
```

Output will be in the `dist` directory.

## Project Structure

```
src/
├── main.tsx          # Entry point
├── App.tsx           # Main app component with routing
├── api.ts            # API client using axios
├── index.css         # Global styles (Tailwind CSS)
└── pages/
    ├── Dashboard.tsx      # Dashboard with statistics
    ├── Customers.tsx      # Customer management
    ├── Boats.tsx          # Boat registration and management
    ├── Engines.tsx        # Engine management
    ├── EngineStock.tsx   # Bulk engine orders and new stock
    ├── Parts.tsx          # Parts inventory management
    ├── Repairs.tsx        # Repair job listing
    └── RepairForm.tsx     # Create/edit repair jobs with invoice preview
```

## Features

### Dashboard
- Quick statistics (total repairs, pending, completed today, revenue)
- Quick action links to main functions

### Customer Management
- Add new customers (individuals or shops)
- Store contact information
- View customer list

### Boat Management
- Register boats with registration numbers
- Track boat details (make, model, year)
- Link boats to customers

### Engine Management
- Register marine engines (Inboard, Outboard, Sterndrive, PWC)
- Track engine specifications (serial number, horsepower)
- Record current boat installation

### New Engine Stock
- Scan supplier engine order PDFs and common image formats using a local Ollama vision model
- Watch a selected local folder for newly added documents while the desktop app is running; detected files are queued for review and are not imported automatically
- Watched-folder settings and pending document references persist across app restarts; only new files placed directly in the folder are detected
- Review and correct supplier, invoice, cost, and engine-line fields before saving an order; purchase costs are recorded as distributor expenses
- Receive ordered engines individually and group stock by model and serial number
- Add pre-existing new engines to in-stock inventory manually
- On Windows, select **Set Up Local AI Scanner** in **Settings > AI & Scanner**; the app downloads its own runtime and model with progress. Configure the watch folder and optional archive there. Invoice images are sent only to the app-managed local service. Review all extracted suggestions and highlighted line-total discrepancies before importing.

### Financials
- Record dated shop expenses by category, distributor, and employee, including taxes, shipping, parts, motor purchases, and uniform cleaning
- Scan and review Cintas and surcharge invoices; employee numbers/names are created or matched during import, and unassigned costs remain shop costs
- Review expense totals by distributor and category for the selected month or year, separately from repair revenue
- Manage staff pay types and clock hourly staff in or out. Payroll uses current rates; weekly salary is prorated by calendar days divided by seven. The summary includes payroll in expenses and net profit, and shows staff-linked expenses separately without adding them twice.

### Parts Inventory
- Maintain parts catalog with costs and selling prices
- Scan different supplier layouts; review dealer costs, taxability, shipping, handling, LCD, distributor, and received quantities before import
- Printed list or retail prices are suggested as selling prices. For prepaid invoices without a gross total, the review estimates the total from the extracted items and charges; verify missing values before import.
- Record receipt costs as distributor expenses; tax paid to suppliers marks customer parts non-taxable
- Review sublet services with a configurable markup in **Settings > Billing & Invoices** (35% by default), assign them to a repair ticket, and see their costs under **Sublet Expenses**. Engine-only freight and surcharge invoices are reviewed as shop expenses.
- Track inventory levels
- Categorize parts (Engine, Electrical, Steering, etc.)

### Repair Management
- Create repair jobs linking customers, boats, and engines
- Add labor hours and rates
- Select multiple parts for a job
- Automatic total calculation with tax
- Generate professional PDF invoices with:
  - Customer information
  - Vessel details
  - Repair description
  - Parts list with pricing
  - Labor charges
  - Tax calculation
  - Total amount due

## API Integration

The frontend communicates with the FastAPI backend via:
- Base URL: `http://localhost:8000/api`
- All data is JSON
- Requests use axios with automatic error handling

### Available API Endpoints

- **Customers**: GET/POST/PUT `/api/customers`
- **Boats**: GET/POST/PUT `/api/boats`
- **Engines**: GET/POST/PUT `/api/engines`, POST `/api/engine-movements`, GET/POST `/api/engine-orders`, POST `/api/engine-stock`
- **Financials**: GET/POST `/api/expenses`
- **Parts**: GET/POST/PUT `/api/parts`
- **Repairs**: GET/POST/PUT `/api/repairs`, GET `/api/repairs/{id}/invoice`

## Technologies

- **React 18** - UI framework
- **TypeScript** - Type safety
- **React Router v6** - Navigation
- **Axios** - HTTP client
- **Tailwind CSS** - Styling
- **Vite** - Build tool

## Development Tips

### Local API Development
The `vite.config.ts` includes a proxy configuration that forwards `/api` requests to `http://localhost:8000`, so you don't need CORS headers in development.

### Adding New Pages
1. Create a new file in `src/pages/`
2. Import and add route in `App.tsx`
3. Add navigation link in the navbar

### Styling
- Uses Tailwind CSS utility classes
- Color scheme: `primary: '#1a3a52'`, `secondary: '#ff6b35'`
- Responsive design with grid/flex layouts

## Troubleshooting

### API Connection Issues
- Ensure backend is running on `http://localhost:8000`
- Check CORS settings if running on different domains
- Verify database connection on backend

### Build Issues
- Clear `node_modules` and run `npm install` again
- Ensure TypeScript 5.2+ is installed
- Check for TypeScript compilation errors: `npm run build`

### Port Already in Use
- Change Vite dev server port: `npm run dev -- --port 3000`
