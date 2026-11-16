import axios from 'axios';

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
  create: (data: any) => api.post('/customers', data),
  get: (id: number) => api.get(`/customers/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get('/customers', { params: { skip, limit } }),
  update: (id: number, data: any) => api.put(`/customers/${id}`, data),
};

// Boats
export const boatAPI = {
  create: (data: any) => api.post('/boats', data),
  get: (id: number) => api.get(`/boats/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get('/boats', { params: { skip, limit } }),
  update: (id: number, data: any) => api.put(`/boats/${id}`, data),
};

// Engines
export const engineAPI = {
  create: (data: any) => api.post('/engines', data),
  get: (id: number) => api.get(`/engines/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get('/engines', { params: { skip, limit } }),
  update: (id: number, data: any) => api.put(`/engines/${id}`, data),
  recordMovement: (data: any) => api.post('/engine-movements', data),
};

// Parts
export const partAPI = {
  create: (data: any) => api.post('/parts', data),
  get: (id: number) => api.get(`/parts/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get('/parts', { params: { skip, limit } }),
  update: (id: number, data: any) => api.put(`/parts/${id}`, data),
};

// Repairs
export const repairAPI = {
  create: (data: any) => api.post('/repairs', data),
  get: (id: number) => api.get(`/repairs/${id}`),
  list: (skip: number = 0, limit: number = 100) => 
    api.get('/repairs', { params: { skip, limit } }),
  update: (id: number, data: any) => api.put(`/repairs/${id}`, data),
  generateInvoice: (id: number) => api.get(`/repairs/${id}/invoice`, {
    responseType: 'blob',
  }),
};

export default api;
