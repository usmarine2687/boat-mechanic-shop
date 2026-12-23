import React, { useState, useEffect } from 'react';
import { boatAPI, customerAPI, engineAPI } from '../api';
import { formatPhoneInput, formatPhoneNumber } from '../format';

interface Customer {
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

interface CustomerBoat {
  id: number;
  registration_number: string;
  name?: string | null;
  make?: string | null;
  model?: string | null;
  primary_color?: string | null;
  secondary_color?: string | null;
  owner_id?: number | null;
}

interface CustomerEngine {
  id: number;
  serial_number?: string | null;
  make?: string | null;
  model?: string | null;
  horsepower?: string | null;
  engine_type: string;
  current_boat_id?: number | null;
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
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'phone'>('name');
  const [assetsCustomer, setAssetsCustomer] = useState<Customer | null>(null);
  const [customerBoats, setCustomerBoats] = useState<CustomerBoat[]>([]);
  const [customerEngines, setCustomerEngines] = useState<CustomerEngine[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [assetsError, setAssetsError] = useState<string | null>(null);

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

  const viewAssets = async (customer: Customer) => {
    setAssetsCustomer(customer);
    setAssetsLoading(true);
    setAssetsError(null);
    try {
      const [boatsResponse, enginesResponse] = await Promise.all([
        boatAPI.list(),
        engineAPI.list(),
      ]);
      setCustomerBoats(boatsResponse.data);
      setCustomerEngines(enginesResponse.data);
    } catch (err) {
      console.error('Error loading customer assets:', err);
      setAssetsError("Unable to load this customer's boats and engines. Please try again.");
    } finally {
      setAssetsLoading(false);
    }
  };

  const ownedBoats = customerBoats.filter(boat => boat.owner_id === assetsCustomer?.id);
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchDigits = searchQuery.replace(/\D/g, '');
  const visibleCustomers = customers
    .filter(customer =>
      customer.name.toLowerCase().includes(normalizedSearch)
      || (searchDigits.length > 0 && (customer.phone || '').replace(/\D/g, '').includes(searchDigits))
    )
    .sort((left, right) => {
      if (sortBy === 'phone') {
        return (left.phone || '').replace(/\D/g, '').localeCompare((right.phone || '').replace(/\D/g, ''))
          || left.name.localeCompare(right.name);
      }
      return left.name.localeCompare(right.name);
    });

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
                  onChange={(event) => setFormData(prev => ({ ...prev, phone: formatPhoneInput(event.target.value) }))}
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

      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-4 shadow-lg">
        <input
          type="search"
          value={searchQuery}
          onChange={event => setSearchQuery(event.target.value)}
          placeholder="Search by name or phone"
          aria-label="Search customers by name or phone"
          className="min-w-[220px] flex-1 rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
        />
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
          Sort by
          <select
            value={sortBy}
            onChange={event => setSortBy(event.target.value as 'name' | 'phone')}
            className="rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
          >
            <option value="name">Name</option>
            <option value="phone">Phone</option>
          </select>
        </label>
      </div>

      <div className="overflow-hidden rounded-lg bg-white shadow-lg">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading customers...</p>
        ) : customers.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No customers yet</p>
        ) : visibleCustomers.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No customers match your search</p>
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
              {visibleCustomers.map(customer => (
                <tr key={customer.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3">{customer.name}</td>
                  <td className="px-6 py-3">{formatCustomerType(customer.type)}</td>
                  <td className="px-6 py-3">{customer.email || '-'}</td>
                  <td className="px-6 py-3">{formatPhoneNumber(customer.phone) || '-'}</td>
                  <td className="px-6 py-3">{customer.city || '-'}</td>
                  <td className="px-6 py-3">
                    <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => viewAssets(customer)}
                      className="rounded-md border border-blue-300 bg-white px-3 py-1 text-sm text-blue-700 hover:border-blue-500 hover:text-blue-600"
                    >
                      Assets
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(customer)}
                      className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm text-gray-700 hover:border-blue-500 hover:text-blue-600"
                    >
                      Edit
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {assetsCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-white">{assetsCustomer.name} - Current Assets</h2>
              <button
                type="button"
                onClick={() => setAssetsCustomer(null)}
                className="rounded-full border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:border-gray-500"
              >
                Close
              </button>
            </div>
            {assetsLoading ? (
              <p className="py-6 text-center text-gray-300">Loading customer assets...</p>
            ) : assetsError ? (
              <p className="py-6 text-center text-red-400" role="alert">{assetsError}</p>
            ) : ownedBoats.length === 0 ? (
              <p className="py-6 text-center text-gray-300">No boats are currently attached to this customer.</p>
            ) : (
              <div className="space-y-4">
                {ownedBoats.map(boat => {
                  const attachedEngines = customerEngines.filter(engine => engine.current_boat_id === boat.id);
                  const boatDescription = [
                    boat.registration_number,
                    [boat.make, boat.model].filter(Boolean).join(' '),
                    [boat.primary_color, boat.secondary_color].filter(Boolean).join(' / '),
                  ].filter(Boolean);
                  return (
                    <section key={boat.id} className="rounded-lg border border-gray-700 p-4">
                      <h3 className="font-semibold text-white">{boatDescription.join(' - ')}</h3>
                      {attachedEngines.length > 0 ? (
                        <ul className="mt-2 space-y-1 text-sm text-gray-300">
                          {attachedEngines.map(engine => (
                            <li key={engine.id}>
                              Engine: {[engine.make || 'Unknown make', engine.horsepower ? `${engine.horsepower} HP` : null, engine.engine_type].filter(Boolean).join(' - ')}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-gray-400">No engines currently attached.</p>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
