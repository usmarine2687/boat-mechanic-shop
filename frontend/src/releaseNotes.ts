// Add an entry for each release; the version must match package.json.
export const releaseNotes: Record<string, string[]> = {
  '0.0.3': [
    'Sublet imports explain when a repair ticket cannot accept new charges',
    'Receipt import repair-ticket choices show the customer and boat and engine makes',
    'Engine sales can record old engines kept by customers, traded in, or sent to scrap, with pre-tax trade-in credits',
    'Local AI document scanning: supplier invoices, parts receipts, outsourced service bills and shop expenses are read by a local Ollama vision model and reviewed before import',
    'One-click AI scanner setup, watched-folder scanning and optional archiving in Settings > AI & Scanner',
    'More forgiving invoice scanning; previously failing documents no longer fail on minor formatting issues',
    'New Engine Stock page: supplier engine orders, receiving by serial number, existing stock, and reserving or selling engines on repair tickets',
    'Engine serial numbers are optional, including when adding an engine to a boat',
    'Multiple engines can use N/A or Unreadable as their serial number while actual serial numbers remain unique',
    'Repair form engine list only shows engines for the selected boat or customer',
    'Scanned documents waiting for review are reachable from a Dashboard button, and engine order review opens in a pop-up',
    'Parts inventory upgrades: part editing, linked similar parts, distributors, taxability and receipt import',
    'Sublet services with configurable markup, assigned to repair tickets',
    'Financials: shop expenses by category, distributor and employee, plus monthly and yearly reports',
    'Staff pay types with clock in/out and payroll in the profit summary',
    'Repair payments: deposits, payments, refunds and corrections, with full payment required before completing a ticket',
    'Database backup and update checks in Settings > Data & Updates',
  ],
  '0.0.4': [
    'Watched document scan progress remains visible when returning to Engine Stock',
    'Keep manual scans visible across pages and save results for review',
    'Close the bundled backend cleanly so it does not block restarts and updates',
    'Allow restarting the local scanner when it reports ready',
  ],
};
