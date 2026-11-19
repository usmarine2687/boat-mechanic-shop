import React, { useState, useEffect } from 'react';
import { customerAPI } from '../api';

interface Customer {
  id: number;
  name: string;
  type: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  tax_id_number?: string;
}

const emptyForm = {
  name: '',
  type: 'INDIVIDUAL',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  zip_code: '',
  tax_id_number: '',
};

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    try {
      const res = await customerAPI.list();
      setCustomers(res.data);
    } catch (err) {
      console.error('Error loading customers:', err);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData(emptyForm);
    setEditingId(null);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const payload = {
      ...formData,
      tax_id_number: formData.type === 'BUSINESS' || formData.type === 'SHOP' ? formData.tax_id_number || null : null,
    };

    try {
      if (editingId !== null) {
        await customerAPI.update(editingId, payload);
      } else {
        await customerAPI.create(payload);
      }
      resetForm();
      setShowForm(false);
      await loadCustomers();
    } catch (err) {
      console.error('Error saving customer:', err);
      alert('Error saving customer');
    }
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (customer: Customer) => {
    setEditingId(customer.id);
    setFormData({
      name: customer.name,
      type: customer.type === 'SHOP' ? 'BUSINESS' : customer.type || 'INDIVIDUAL',
      email: customer.email || '',
      phone: customer.phone || '',
      address: customer.address || '',
      city: customer.city || '',
      state: customer.state || '',
      zip_code: customer.zip_code || '',
      tax_id_number: customer.tax_id_number || '',
    });
    setShowForm(true);
  };

  const formatCustomerType = (type?: string) => {
    if (type === 'SHOP' || type === 'BUSINESS') return 'Business';
    return 'Individual';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-bold text-primary">Customers</h1>
        <button
          onClick={openCreateForm}
          className="rounded-lg bg-primary px-6 py-2 text-white hover:bg-opacity-90"
        >
          {showForm ? 'Cancel' : 'Add Customer'}
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">{editingId ? 'Edit Customer' : 'New Customer'}</h2>
              <button
                type="button"
                onClick={() => { setShowForm(false); resetForm(); }}
                className="rounded-full border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:border-gray-500"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-1">
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Customer name</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="Name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Customer type</label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  >
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="BUSINESS">Business</option>
                  </select>
                </div>
                <input
                  type="email"
                  name="email"
                  placeholder="Email"
                  value={formData.email}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
                <input
                  type="tel"
                  name="phone"
                  placeholder="Phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
                <input
                  type="text"
                  name="address"
                  placeholder="Address"
                  value={formData.address}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 md:col-span-2"
                />
                <input
                  type="text"
                  name="city"
                  placeholder="City"
                  value={formData.city}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
                <input
                  type="text"
                  name="state"
                  placeholder="State"
                  value={formData.state}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
                <input
                  type="text"
                  name="zip_code"
                  placeholder="ZIP Code"
                  value={formData.zip_code}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                />
                {formData.type === 'BUSINESS' && (
                  <input
                    type="text"
                    name="tax_id_number"
                    placeholder="Tax ID Number"
                    value={formData.tax_id_number}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 md:col-span-2"
                  />
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowForm(false); resetForm(); }}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:border-gray-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-5 py-2 font-semibold text-white hover:bg-opacity-90"
                >
                  {editingId ? 'Save Customer' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg bg-white shadow-lg">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading customers...</p>
        ) : customers.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No customers yet</p>
        ) : (
          <table className="w-full">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-6 py-3 text-left">Name</th>
                <th className="px-6 py-3 text-left">Type</th>
                <th className="px-6 py-3 text-left">Email</th>
                <th className="px-6 py-3 text-left">Phone</th>
                <th className="px-6 py-3 text-left">City</th>
                <th className="px-6 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {customers.map(customer => (
                <tr key={customer.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3">{customer.name}</td>
                  <td className="px-6 py-3">{formatCustomerType(customer.type)}</td>
                  <td className="px-6 py-3">{customer.email || '-'}</td>
                  <td className="px-6 py-3">{customer.phone || '-'}</td>
                  <td className="px-6 py-3">{customer.city || '-'}</td>
                  <td className="px-6 py-3">
                    <button
                      type="button"
                      onClick={() => openEditForm(customer)}
                      className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm text-gray-700 hover:border-blue-500 hover:text-blue-600"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
