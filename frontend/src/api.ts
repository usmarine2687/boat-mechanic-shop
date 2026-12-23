import axios from 'axios';
import type {
  Boat,
  BoatCreate,
  Customer,
  CustomerCreate,
  Distributor,
  DistributorCreate,
  Engine,
  EngineCreate,
  EngineOrder,
  EngineOrderCreate,
  EngineStockCreate,
  Expense,
  ExpenseCreate,
  ShopEmployee,
  Mechanic,
  MechanicCreate,
  Part,
  PartCreate,
  Repair,
  RepairCreate,
  ShopInfo,
  Staff,
  StaffInput,
  TimeEntry,
} from './types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

console.log('API_BASE_URL:', API_BASE_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const invoiceVisionAPI = {
  extract: (file: File) => api.post<import('./utils/visionInvoice').VisionInvoice>(
    '/invoice-vision/extract', file, {
      headers: { 'Content-Type': 'application/octet-stream' },
      timeout: 0,
    },
  ),
  validate: (lines: import('./utils/visionInvoice').VisionLineAmounts[]) =>
    api.post<Array<'match' | 'mismatch' | 'missing'>>(
      '/invoice-vision/validate',
      lines.map(({ qty, unit_price, line_total }) => ({ qty, unit_price, line_total })),
    ),
};

// Add request logging
api.interceptors.request.use(
  (config) => {
    console.log('API Request:', config.method?.toUpperCase(), config.url);
    return config;
  },
  (error) => {
    console.error('API Request Error:', error);
    return Promise.reject(error);
  }
);

// Add response logging
api.interceptors.response.use(
  (response) => {
    console.log('API Response:', response.status, response.config.url);
    return response;
  },
  (error) => {
    console.error('API Response Error:', error.message, error.config?.url);
    return Promise.reject(error);
  }
);

// Customers
export const customerAPI = {
  create: (data: CustomerCreate) => api.post<Customer>('/customers', data),
  get: (id: number) => api.get<Customer>(`/customers/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get<Customer[]>('/customers', { params: { skip, limit } }),
  update: (id: number, data: Partial<CustomerCreate>) => api.put<Customer>(`/customers/${id}`, data),
};

// Boats
export const boatAPI = {
  create: (data: BoatCreate) => api.post<Boat>('/boats', data),
  get: (id: number) => api.get<Boat>(`/boats/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get<Boat[]>('/boats', { params: { skip, limit } }),
  update: (id: number, data: Partial<BoatCreate>) => api.put<Boat>(`/boats/${id}`, data),
};

// Engines
export const engineAPI = {
  create: (data: EngineCreate) => api.post<Engine>('/engines', data),
  get: (id: number) => api.get<Engine>(`/engines/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get<Engine[]>('/engines', { params: { skip, limit } }),
  update: (id: number, data: Partial<EngineCreate>) => api.put<Engine>(`/engines/${id}`, data),
  recordMovement: (data: { engine_id: number; from_boat_id?: number | null; to_boat_id?: number | null; movement_type: string; notes?: string | null }) =>
    api.post('/engine-movements', data),
};

export const engineStockAPI = {
  create: (data: EngineStockCreate) => api.post<Engine[]>('/engine-stock', data),
  receive: (id: number) => api.post<Engine>(`/engine-stock/${id}/receive`),
};

export const engineOrderAPI = {
  create: (data: EngineOrderCreate) => api.post<EngineOrder>('/engine-orders', data),
  list: (skip: number = 0, limit: number = 100) =>
    api.get<EngineOrder[]>('/engine-orders', { params: { skip, limit } }),
};

export const expenseAPI = {
  create: (data: ExpenseCreate) => api.post<Expense>('/expenses', data),
  import: (data: {
    items: Array<ExpenseCreate & {
      distributor_name?: string | null;
      employee_number?: string | null;
      employee_name?: string | null;
    }>;
  }) => api.post<Expense[]>('/expenses/import', data),
  list: (skip: number = 0, limit: number = 1000) =>
    api.get<Expense[]>('/expenses', { params: { skip, limit } }),
};

export const employeeAPI = {
  list: () => api.get<ShopEmployee[]>('/employees'),
};

export const staffAPI = {
  list: () => api.get<Staff[]>('/staff'),
  create: (data: StaffInput) => api.post<Staff>('/staff', data),
  update: (id: number, data: StaffInput) => api.put<Staff>(`/staff/${id}`, data),
};

export const timeclockAPI = {
  list: (start?: string, end?: string) => api.get<TimeEntry[]>('/time-entries', { params: { start, end } }),
  clockIn: (staff_id: number) => api.post<TimeEntry>('/time-entries/clock-in', { staff_id }),
  clockOut: (staff_id: number) => api.post<TimeEntry>('/time-entries/clock-out', { staff_id }),
};

// Parts
export const partAPI = {
  create: (data: PartCreate) => api.post<Part>('/parts', data),
  get: (id: number) => api.get<Part>(`/parts/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get<Part[]>('/parts', { params: { skip, limit } }),
  update: (id: number, data: Partial<PartCreate>) => api.put<Part>(`/parts/${id}`, data),
  linked: (id: number) => api.get<Part[]>(`/parts/${id}/links`),
  link: (id: number, linkedPartId: number) => api.post(`/parts/${id}/links/${linkedPartId}`),
  unlink: (id: number, linkedPartId: number) => api.delete(`/parts/${id}/links/${linkedPartId}`),
  importReceipt: (data: {
    distributor_name: string;
    invoice_number?: string | null;
    invoice_date?: string | null;
    shipping_amount?: number;
    handling_amount?: number;
    lcd_amount?: number;
    tax_amount?: number;
    line_items: Array<{
      part_number: string;
      name: string;
      description?: string | null;
      category?: string | null;
      quantity: number;
      unit_cost: number;
      selling_price: number;
      is_taxable: boolean;
      is_stockable: boolean;
      repair_id?: number | null;
    }>;
  }) => api.post<{ distributor: { id: number; name: string }; imported_part_ids: number[] }>('/parts/import', data),
};

export const distributorAPI = {
  create: (data: DistributorCreate) => api.post<Distributor>('/distributors', data),
  list: () => api.get<Distributor[]>('/distributors'),
  update: (id: number, data: Partial<DistributorCreate>) => api.put<Distributor>(`/distributors/${id}`, data),
};

// Mechanics
export const mechanicAPI = {
  create: (data: MechanicCreate) => api.post<Mechanic>('/mechanics', data),
  list: (skip: number = 0, limit: number = 100) =>
    api.get<Mechanic[]>('/mechanics', { params: { skip, limit } }),
  update: (id: number, data: Pick<MechanicCreate, 'pay_rate'>) => api.put<Mechanic>(`/mechanics/${id}`, data),
};

// Repairs
export const repairAPI = {
  create: (data: RepairCreate) => api.post<Repair>('/repairs', data),
  get: (id: number) => api.get<Repair>(`/repairs/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get<Repair[]>('/repairs', { params: { skip, limit } }),
  update: (id: number, data: Partial<RepairCreate>) => api.put<Repair>(`/repairs/${id}`, data),
  payment: (id: number, data: { kind: 'payment' | 'refund'; amount_cents: number; payment_date: string; notes: string | null; idempotency_key: string }) =>
    api.post<Repair>(`/repairs/${id}/payments`, data),
  voidPayment: (id: number, paymentId: number, data: { payment_date: string; notes: string; idempotency_key: string }) =>
    api.post<Repair>(`/repairs/${id}/payments/${paymentId}/void`, data),
  delete: (id: number) => api.delete(`/repairs/${id}`),
  generateInvoice: (id: number, shopInfo: ShopInfo, footerNote = '') => api.get(`/repairs/${id}/invoice`, {
    params: {
      shop_name: shopInfo.name,
      shop_address: shopInfo.address,
      shop_phone: shopInfo.phone,
      shop_email: shopInfo.email,
      invoice_footer_note: footerNote,
    },
    responseType: 'blob',
  }),
};

export default api;
