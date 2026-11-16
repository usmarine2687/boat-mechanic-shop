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

export default function Boats() {
  const [boats, setBoats] = useState<Boat[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    registration_number: '',
    name: '',
    make: '',
    model: '',
    year: new Date().getFullYear(),
    owner_id: '',
  });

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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value === 'year' ? parseInt(value) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await boatAPI.create({
        ...formData,
        owner_id: parseInt(formData.owner_id as any),
      });
      setFormData({
        registration_number: '',
        name: '',
        make: '',
        model: '',
        year: new Date().getFullYear(),
        owner_id: '',
      });
      setShowForm(false);
      loadBoats();
    } catch (err) {
      console.error('Error creating boat:', err);
      alert('Error creating boat');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-4xl font-bold text-primary">Boats</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
        >
          {showForm ? 'Cancel' : 'Register Boat'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold mb-4">Register New Boat</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                name="registration_number"
                placeholder="Registration Number"
                value={formData.registration_number}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                name="name"
                placeholder="Boat Name"
                value={formData.name}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                name="make"
                placeholder="Make"
                value={formData.make}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                name="model"
                placeholder="Model"
                value={formData.model}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                name="year"
                placeholder="Year"
                value={formData.year}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                name="owner_id"
                value={formData.owner_id}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">Select Owner</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
            >
              Register Boat
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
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
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {boats.map(boat => (
                <tr key={boat.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{boat.registration_number}</td>
                  <td className="px-6 py-3">{boat.name || '-'}</td>
                  <td className="px-6 py-3">{boat.make && boat.model ? `${boat.make} ${boat.model}` : '-'}</td>
                  <td className="px-6 py-3">{boat.year || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
