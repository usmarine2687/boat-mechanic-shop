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

### Parts Inventory
- Maintain parts catalog with costs and selling prices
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
- **Engines**: GET/POST/PUT `/api/engines`, POST `/api/engine-movements`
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
