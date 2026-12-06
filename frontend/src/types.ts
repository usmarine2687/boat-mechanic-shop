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
  serial_number: string;
  engine_type: string;
  make?: string | null;
  model?: string | null;
  hours?: number | null;
  horsepower?: string | null;
  current_boat_id?: number | null;
  status: string;
}

export interface EngineCreate {
  serial_number: string;
  engine_type: string;
  make?: string | null;
  model?: string | null;
  hours?: number | null;
  horsepower?: string | null;
  current_boat_id?: number | null;
  status?: string;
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

export interface RepairPartItem {
  part_id: number;
  quantity: number;
  unit_price: number;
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
  tax_rate: number;
  notes?: string | null;
  parts: Part[];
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
  tax_rate?: number;
  notes?: string | null;
  parts?: RepairPartItem[];
}
