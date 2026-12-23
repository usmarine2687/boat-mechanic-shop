export interface ShopInfo {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export interface AppUpdateState {
  availableVersion: string | null;
  downloading: boolean;
  downloadProgress: number;
  error: string | null;
}

export interface Customer {
  id: number;
  name: string;
  type: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip_code?: string | null;
  tax_id_number?: string | null;
}

export interface CustomerCreate {
  name: string;
  type: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip_code?: string | null;
  tax_id_number?: string | null;
}

export interface Boat {
  id: number;
  registration_number: string;
  name?: string | null;
  boat_type?: string | null;
  make?: string | null;
  model?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  year?: number | null;
  owner_id?: number | null;
}

export interface BoatCreate {
  registration_number: string;
  owner_id?: number | null;
  name?: string | null;
  boat_type?: string | null;
  make?: string | null;
  model?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  year?: number | null;
}

export interface Engine {
  id: number;
  serial_number?: string | null;
  engine_type: string;
  make?: string | null;
  model?: string | null;
  hours?: number | null;
  horsepower?: string | null;
  condition?: 'New' | 'Used' | null;
  year?: number | null;
  selling_price?: number | null;
  current_boat_id?: number | null;
  status: string;
  order_line_id?: number | null;
  sold_customer_id?: number | null;
  sold_customer_name?: string | null;
  stock_managed?: boolean;
}

export interface EngineCreate {
  serial_number?: string | null;
  engine_type: string;
  make?: string | null;
  model?: string | null;
  hours?: number | null;
  horsepower?: string | null;
  condition?: 'New' | 'Used' | null;
  year?: number | null;
  selling_price?: number | null;
  current_boat_id?: number | null;
  status?: string;
}

export interface EngineStockCreate {
  serial_numbers: string[];
  engine_type: string;
  make: string;
  model: string;
  horsepower?: string | null;
  condition?: 'New' | 'Used' | null;
  year?: number | null;
  selling_price?: number | null;
}

export interface EngineOrderLineCreate {
  item_number?: string | null;
  model: string;
  description?: string | null;
  horsepower?: string | null;
  quantity_ordered: number;
  unit_cost: number;
  serial_numbers: string[];
  vision_amounts?: import('./utils/visionInvoice').VisionLineAmounts;
}

export interface EngineOrderCreate {
  supplier: string;
  engine_make?: string | null;
  invoice_number?: string | null;
  invoice_date?: string | null;
  work_order?: string | null;
  purchase_order?: string | null;
  terms?: string | null;
  invoice_total?: number | null;
  line_items: EngineOrderLineCreate[];
}

export interface EngineOrderLine {
  id: number;
  order_id: number;
  item_number?: string | null;
  model: string;
  description?: string | null;
  horsepower?: string | null;
  quantity_ordered: number;
  unit_cost: number;
  engines: Engine[];
}

export interface EngineOrder {
  id: number;
  supplier: string;
  invoice_number?: string | null;
  invoice_date?: string | null;
  work_order?: string | null;
  purchase_order?: string | null;
  terms?: string | null;
  invoice_total?: number | null;
  created_at: string;
  line_items: EngineOrderLine[];
}

export interface Expense {
  id: number;
  expense_date: string;
  category: string;
  description: string;
  vendor?: string | null;
  amount: number;
  notes?: string | null;
  distributor_id?: number | null;
  distributor_name?: string | null;
  employee_id?: number | null;
  staff_id?: number | null;
  employee_name?: string | null;
  employee_number?: string | null;
  created_at: string;
}

export interface ExpenseCreate {
  expense_date: string;
  category: string;
  description: string;
  vendor?: string | null;
  amount: number;
  notes?: string | null;
  distributor_id?: number | null;
  employee_id?: number | null;
  staff_id?: number | null;
}

export interface Part {
  id: number;
  part_number: string;
  name: string;
  description?: string | null;
  category?: string | null;
  unit_cost: number;
  selling_price: number;
  quantity_in_stock: number;
  reorder_level: number;
  is_taxable: boolean;
  is_stockable: boolean;
  distributor_id?: number | null;
}

export interface PartCreate {
  part_number: string;
  name: string;
  description?: string | null;
  category?: string | null;
  unit_cost: number;
  selling_price: number;
  quantity_in_stock: number;
  reorder_level: number;
  is_taxable: boolean;
  is_stockable?: boolean;
  distributor_id?: number | null;
}

export interface ShopEmployee {
  id: number;
  employee_number?: string | null;
  name: string;
  created_at: string;
}

export interface Distributor {
  id: number;
  name: string;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface DistributorCreate {
  name: string;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface RepairPartItem {
  part_id: number;
  quantity: number;
  unit_price: number;
}

export interface RepairPartResponse extends RepairPartItem {
  part: Part;
}

export interface Mechanic {
  id: number;
  name: string;
  pay_rate: number;
  created_at: string;
}

export interface MechanicCreate {
  name: string;
  pay_rate: number;
}

export type PayType = 'owner_draw' | 'weekly_salary' | 'billable_hour' | 'hourly_clock';

export interface StaffInput {
  name: string;
  emp_number: string | null;
  is_mechanic: boolean;
  pay_type: PayType;
  pay_rate: number;
}

export interface Staff extends StaffInput {
  id: number;
  created_at: string;
}

export interface TimeEntry {
  id: number;
  staff_id: number;
  clock_in: string;
  clock_out: string | null;
  notes: string | null;
}

export interface RepairEngineSaleInput {
  engine_id: number;
  price_cents: number;
  old_engine_id?: number | null;
  old_engine_disposition?: 'none' | 'customer' | 'trade' | 'scrap' | null;
  trade_in_cents?: number;
}

export interface RepairEngineSale extends RepairEngineSaleInput {
  id: number;
  active: boolean;
  sold: boolean;
  disposition_applied: boolean;
  engine: Engine;
  old_engine: Engine | null;
}

export interface RepairFinancialAdjustment {
  id: number;
  adjustment_date: string;
  recognition_labor_cents: number;
  recognition_parts_cents: number;
  recognition_engine_cents: number;
  recognition_tax_cents: number;
}

export interface RepairPayment {
  id: number;
  kind: 'payment' | 'refund';
  amount_cents: number;
  payment_date: string;
  notes: string | null;
  idempotency_key: string;
  reversal_of_id: number | null;
  settlement: boolean;
  recognition_labor_cents: number;
  recognition_parts_cents: number;
  recognition_engine_cents: number;
  recognition_tax_cents: number;
}

export interface Repair {
  id: number;
  job_number: string;
  boat_id: number;
  customer_id: number;
  engine_id?: number | null;
  description: string;
  status: string;
  mechanic_name?: string | null;
  mechanic_pay_rate?: number | null;
  labor_hours?: number | null;
  labor_rate?: number | null;
  labor_description?: string | null;
  tax_rate: number;
  notes?: string | null;
  parts: Part[];
  part_items: RepairPartResponse[];
  engine_sales: RepairEngineSale[];
  engine_subtotal: number;
  trade_in_total: number;
  payments: RepairPayment[];
  financial_adjustments: RepairFinancialAdjustment[];
  paid_cents: number;
  balance_cents: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
  parts_subtotal: number;
  labor_subtotal: number;
  tax_amount: number;
  total: number;
  created_at: string;
  payment_ready_at?: string | null;
  completed_at?: string | null;
  invoiced_at?: string | null;
  boat?: Boat | null;
  customer?: Customer | null;
  engine?: Engine | null;
}

export interface RepairCreate {
  boat_id: number;
  customer_id: number;
  engine_id?: number | null;
  description: string;
  status?: string;
  mechanic_name?: string | null;
  labor_hours?: number | null;
  labor_rate?: number | null;
  labor_description?: string | null;
  tax_rate?: number;
  notes?: string | null;
  parts?: RepairPartItem[];
  engine_sales?: RepairEngineSaleInput[];
}
