import axios from 'axios';
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});
// Customers
export const customerAPI = {
    create: (data) => api.post('/customers', data),
    get: (id) => api.get(`/customers/${id}`),
    list: (skip = 0, limit = 100) => api.get('/customers', { params: { skip, limit } }),
    update: (id, data) => api.put(`/customers/${id}`, data),
};
// Boats
export const boatAPI = {
    create: (data) => api.post('/boats', data),
    get: (id) => api.get(`/boats/${id}`),
    list: (skip = 0, limit = 100) => api.get('/boats', { params: { skip, limit } }),
    update: (id, data) => api.put(`/boats/${id}`, data),
};
// Engines
export const engineAPI = {
    create: (data) => api.post('/engines', data),
    get: (id) => api.get(`/engines/${id}`),
    list: (skip = 0, limit = 100) => api.get('/engines', { params: { skip, limit } }),
    update: (id, data) => api.put(`/engines/${id}`, data),
    recordMovement: (data) => api.post('/engine-movements', data),
};
// Parts
export const partAPI = {
    create: (data) => api.post('/parts', data),
    get: (id) => api.get(`/parts/${id}`),
    list: (skip = 0, limit = 100) => api.get('/parts', { params: { skip, limit } }),
    update: (id, data) => api.put(`/parts/${id}`, data),
};
// Repairs
export const repairAPI = {
    create: (data) => api.post('/repairs', data),
    get: (id) => api.get(`/repairs/${id}`),
    list: (skip = 0, limit = 100) => api.get('/repairs', { params: { skip, limit } }),
    update: (id, data) => api.put(`/repairs/${id}`, data),
    generateInvoice: (id) => api.get(`/repairs/${id}/invoice`, {
        responseType: 'blob',
    }),
};
export default api;
