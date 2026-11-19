import React, { useState, useEffect } from 'react';
import { boatAPI, customerAPI } from '../api';

interface Boat {
  id: number;
  registration_number: string;
  name?: string;
  make?: string;
  model?: string;
  year?: number;
  owner_id: number;
}

interface Customer {
  id: number;
  name: string;
}

const emptyForm = {
  registration_number: '',
  name: '',
  make: '',
  model: '',
  year: new Date().getFullYear(),
  owner_id: '',
};

export default function Boats() {
  const [boats, setBoats] = useState<Boat[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    loadBoats();
    loadCustomers();
  }, []);

  const loadBoats = async () => {
    try {
      const res = await boatAPI.list();
      setBoats(res.data);
    } catch (err) {
      console.error('Error loading boats:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadCustomers = async () => {
    try {
      const res = await customerAPI.list();
      setCustomers(res.data);
    } catch (err) {
      console.error('Error loading customers:', err);
    }
  };

  const resetForm = () => {
    setFormData(emptyForm);
    setEditingId(null);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: name === 'year' ? Number(value) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        owner_id: Number(formData.owner_id),
      };

      if (editingId !== null) {
        await boatAPI.update(editingId, payload);
      } else {
        await boatAPI.create(payload);
      }

      resetForm();
      setShowForm(false);
      await loadBoats();
    } catch (err) {
      console.error('Error saving boat:', err);
      alert('Error saving boat');
    }
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (boat: Boat) => {
    setEditingId(boat.id);
    setFormData({
      registration_number: boat.registration_number,
      name: boat.name || '',
      make: boat.make || '',
      model: boat.model || '',
      year: boat.year || new Date().getFullYear(),
      owner_id: String(boat.owner_id),
    });
    setShowForm(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-bold text-primary">Boats</h1>
        <button
          onClick={openCreateForm}
          className="rounded-lg bg-primary px-6 py-2 text-white hover:bg-opacity-90"
        >
          {showForm ? 'Cancel' : 'Register Boat'}
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">{editingId ? 'Edit Boat' : 'Register New Boat'}</h2>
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
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Registration number</label>
                  <input
                    type="text"
                    name="registration_number"
                    placeholder="Registration Number"
                    value={formData.registration_number}
                    onChange={handleInputChange}
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Boat name</label>
                  <input
                    type="text"
                    name="name"
                    placeholder="Boat Name"
                    value={formData.name}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Make</label>
                  <input
                    type="text"
                    name="make"
                    placeholder="Make"
                    value={formData.make}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Model</label>
                  <input
                    type="text"
                    name="model"
                    placeholder="Model"
                    value={formData.model}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Year</label>
                  <input
                    type="number"
                    name="year"
                    placeholder="Year"
                    value={formData.year}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Customer</label>
                  <select
                    name="owner_id"
                    value={formData.owner_id}
                    onChange={handleInputChange}
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  >
                    <option value="">Select Customer</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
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
                  {editingId ? 'Save Boat' : 'Register Boat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg bg-white shadow-lg">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading boats...</p>
        ) : boats.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No boats registered yet</p>
        ) : (
          <table className="w-full">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-6 py-3 text-left">Registration</th>
                <th className="px-6 py-3 text-left">Name</th>
                <th className="px-6 py-3 text-left">Make/Model</th>
                <th className="px-6 py-3 text-left">Year</th>
                <th className="px-6 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {boats.map(boat => (
                <tr key={boat.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{boat.registration_number}</td>
                  <td className="px-6 py-3">{boat.name || '-'}</td>
                  <td className="px-6 py-3">{boat.make && boat.model ? `${boat.make} ${boat.model}` : '-'}</td>
                  <td className="px-6 py-3">{boat.year || '-'}</td>
                  <td className="px-6 py-3">
                    <button
                      type="button"
                      onClick={() => openEditForm(boat)}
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
