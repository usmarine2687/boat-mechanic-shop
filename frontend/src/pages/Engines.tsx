import React, { useState, useEffect } from 'react';
import { engineAPI, boatAPI } from '../api';

interface Engine {
  id: number;
  serial_number?: string | null;
  engine_type: string;
  make?: string | null;
  model?: string | null;
  horsepower?: string | null;
  current_boat_id?: number | null;
  status: string;
  sold_customer_name?: string | null;
}

interface Boat {
  id: number;
  registration_number: string;
  name?: string | null;
  make?: string | null;
  model?: string | null;
}

const emptyForm = {
  serial_number: '',
  engine_type: 'INBOARD',
  make: '',
  model: '',
  horsepower: '',
  current_boat_id: '',
};

export default function Engines() {
  const [engines, setEngines] = useState<Engine[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    loadEngines();
    loadBoats();
  }, []);

  const loadEngines = async () => {
    try {
      const res = await engineAPI.list();
      setEngines(res.data.filter(engine =>
        !['ordered', 'in_stock', 'reserved'].includes(engine.status.toLowerCase())
      ));
    } catch (err) {
      console.error('Error loading engines:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadBoats = async () => {
    try {
      const res = await boatAPI.list();
      setBoats(res.data);
    } catch (err) {
      console.error('Error loading boats:', err);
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
    try {
      const payload = {
        ...formData,
        current_boat_id: formData.current_boat_id ? Number(formData.current_boat_id) : null,
        horsepower: formData.horsepower || null,
      };

      if (editingId !== null) {
        await engineAPI.update(editingId, payload);
      } else {
        await engineAPI.create(payload);
      }

      resetForm();
      setShowForm(false);
      await loadEngines();
    } catch (err) {
      console.error('Error saving engine:', err);
      alert('Error saving engine');
    }
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (engine: Engine) => {
    setEditingId(engine.id);
    setFormData({
      serial_number: engine.serial_number || '',
      engine_type: engine.engine_type,
      make: engine.make || '',
      model: engine.model || '',
      horsepower: engine.horsepower || '',
      current_boat_id: engine.current_boat_id ? String(engine.current_boat_id) : '',
    });
    setShowForm(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-bold text-primary">Engines</h1>
        <button
          onClick={openCreateForm}
          className="rounded-lg bg-primary px-6 py-2 text-white hover:bg-opacity-90"
        >
          {showForm ? 'Cancel' : 'Add Engine'}
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">{editingId ? 'Edit Engine' : 'Register New Engine'}</h2>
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
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Serial number (optional)</label>
                  <input
                    type="text"
                    name="serial_number"
                    placeholder="Serial Number"
                    value={formData.serial_number}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Engine type</label>
                  <select
                    name="engine_type"
                    value={formData.engine_type}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  >
                    <option value="INBOARD">Inboard</option>
                    <option value="OUTBOARD">Outboard</option>
                    <option value="STERNDRIVE">Sterndrive</option>
                    <option value="PWC">PWC</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Manufacturer</label>
                  <input
                    type="text"
                    name="make"
                    placeholder="Manufacturer"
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
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Horsepower</label>
                  <input
                    type="text"
                    name="horsepower"
                    placeholder="250 HO, 350 Mag MPI"
                    value={formData.horsepower}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-gray-700">Installed on boat</label>
                  <select
                    name="current_boat_id"
                    value={formData.current_boat_id}
                    onChange={handleInputChange}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                  >
                    <option value="">Not installed</option>
                    {boats.map(b => (
                      <option key={b.id} value={b.id}>
                        {[b.registration_number, [b.make, b.model].filter(Boolean).join(' ')].filter(Boolean).join(' - ')}
                      </option>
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
                  {editingId ? 'Save Engine' : 'Register Engine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg bg-white shadow-lg">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading engines...</p>
        ) : engines.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No engines registered yet</p>
        ) : (
          <table className="w-full">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-6 py-3 text-left">Serial Number</th>
                <th className="px-6 py-3 text-left">Type</th>
                <th className="px-6 py-3 text-left">Manufacturer / Model</th>
                <th className="px-6 py-3 text-left">HP</th>
                <th className="px-6 py-3 text-left">Attached Boat</th>
                <th className="px-6 py-3 text-left">Status</th>
                <th className="px-6 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {engines.map(engine => (
                <tr key={engine.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{engine.serial_number || 'N/A'}</td>
                  <td className="px-6 py-3">{engine.engine_type}</td>
                  <td className="px-6 py-3">{[engine.make, engine.model].filter(Boolean).join(' ') || '-'}</td>
                  <td className="px-6 py-3">{engine.horsepower || '-'}</td>
                  <td className="px-6 py-3">
                    {boats.find(boat => boat.id === engine.current_boat_id)?.registration_number || 'Not attached'}
                  </td>
                  <td className="px-6 py-3">
                    <span className={`rounded-full px-3 py-1 text-sm font-semibold ${
                      engine.status === 'installed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {engine.status}
                    </span>
                    {engine.sold_customer_name && <div className="mt-1 text-xs text-gray-300">Customer: {engine.sold_customer_name}</div>}
                  </td>
                  <td className="px-6 py-3">
                    <button
                      type="button"
                      disabled={engine.status.toLowerCase() === 'sold'}
                      onClick={() => openEditForm(engine)}
                      className="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm text-gray-700 hover:border-blue-500 hover:text-blue-600 disabled:opacity-40"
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
