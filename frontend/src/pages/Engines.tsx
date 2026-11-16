import React, { useState, useEffect } from 'react';
import { engineAPI, boatAPI } from '../api';

interface Engine {
  id: number;
  serial_number: string;
  engine_type: string;
  make?: string;
  model?: string;
  horsepower?: number;
  current_boat_id?: number;
  status: string;
}

interface Boat {
  id: number;
  registration_number: string;
  name?: string;
}

export default function Engines() {
  const [engines, setEngines] = useState<Engine[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    serial_number: '',
    engine_type: 'INBOARD',
    make: '',
    model: '',
    horsepower: '',
    current_boat_id: '',
  });

  useEffect(() => {
    loadEngines();
    loadBoats();
  }, []);

  const loadEngines = async () => {
    try {
      const res = await engineAPI.list();
      setEngines(res.data);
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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await engineAPI.create({
        ...formData,
        current_boat_id: formData.current_boat_id ? parseInt(formData.current_boat_id as any) : null,
        horsepower: formData.horsepower ? parseInt(formData.horsepower as any) : null,
      });
      setFormData({
        serial_number: '',
        engine_type: 'INBOARD',
        make: '',
        model: '',
        horsepower: '',
        current_boat_id: '',
      });
      setShowForm(false);
      loadEngines();
    } catch (err) {
      console.error('Error creating engine:', err);
      alert('Error creating engine');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-4xl font-bold text-primary">Engines</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
        >
          {showForm ? 'Cancel' : 'Add Engine'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold mb-4">Register New Engine</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                name="serial_number"
                placeholder="Serial Number"
                value={formData.serial_number}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                name="engine_type"
                value={formData.engine_type}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="INBOARD">Inboard</option>
                <option value="OUTBOARD">Outboard</option>
                <option value="STERNDRIVE">Sterndrive</option>
                <option value="PWC">PWC</option>
              </select>
              <input
                type="text"
                name="make"
                placeholder="Make (e.g., Volvo, Mercruiser, Yamaha)"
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
                name="horsepower"
                placeholder="Horsepower"
                value={formData.horsepower}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                name="current_boat_id"
                value={formData.current_boat_id}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">Not installed (optional)</option>
                {boats.map(b => (
                  <option key={b.id} value={b.id}>{b.registration_number} - {b.name}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
            >
              Register Engine
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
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
                <th className="px-6 py-3 text-left">Make/Model</th>
                <th className="px-6 py-3 text-left">HP</th>
                <th className="px-6 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {engines.map(engine => (
                <tr key={engine.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{engine.serial_number}</td>
                  <td className="px-6 py-3">{engine.engine_type}</td>
                  <td className="px-6 py-3">{engine.make && engine.model ? `${engine.make} ${engine.model}` : '-'}</td>
                  <td className="px-6 py-3">{engine.horsepower || '-'}</td>
                  <td className="px-6 py-3">
                    <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                      engine.status === 'installed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {engine.status}
                    </span>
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
