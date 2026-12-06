import axios from 'axios';
import type {
  Boat,
  BoatCreate,
  Customer,
  CustomerCreate,
  Engine,
  EngineCreate,
  Mechanic,
  MechanicCreate,
  Part,
  PartCreate,
  Repair,
  RepairCreate,
  ShopInfo,
} from './types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

console.log('API_BASE_URL:', API_BASE_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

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

// Parts
export const partAPI = {
  create: (data: PartCreate) => api.post<Part>('/parts', data),
  get: (id: number) => api.get<Part>(`/parts/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get<Part[]>('/parts', { params: { skip, limit } }),
  update: (id: number, data: Partial<PartCreate>) => api.put<Part>(`/parts/${id}`, data),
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
  generateInvoice: (id: number, shopInfo: ShopInfo) => api.get(`/repairs/${id}/invoice`, {
    params: {
      shop_name: shopInfo.name,
      shop_address: shopInfo.address,
      shop_phone: shopInfo.phone,
      shop_email: shopInfo.email,
    },
    responseType: 'blob',
  }),
};

export default api;
