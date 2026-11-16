import React, { useState, useEffect } from 'react';
import { partAPI } from '../api';

interface Part {
  id: number;
  part_number: string;
  name: string;
  category?: string;
  unit_cost: number;
  selling_price: number;
  quantity_in_stock: number;
}

export default function Parts() {
  const [parts, setParts] = useState<Part[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    part_number: '',
    name: '',
    category: '',
    unit_cost: '',
    selling_price: '',
    quantity_in_stock: '0',
    reorder_level: '5',
  });

  useEffect(() => {
    loadParts();
  }, []);

  const loadParts = async () => {
    try {
      const res = await partAPI.list();
      setParts(res.data);
    } catch (err) {
      console.error('Error loading parts:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await partAPI.create({
        ...formData,
        unit_cost: parseFloat(formData.unit_cost as any),
        selling_price: parseFloat(formData.selling_price as any),
        quantity_in_stock: parseInt(formData.quantity_in_stock as any),
        reorder_level: parseInt(formData.reorder_level as any),
      });
      setFormData({
        part_number: '',
        name: '',
        category: '',
        unit_cost: '',
        selling_price: '',
        quantity_in_stock: '0',
        reorder_level: '5',
      });
      setShowForm(false);
      loadParts();
    } catch (err) {
      console.error('Error creating part:', err);
      alert('Error creating part');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-4xl font-bold text-primary">Parts Inventory</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
        >
          {showForm ? 'Cancel' : 'Add Part'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold mb-4">Register New Part</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                name="part_number"
                placeholder="Part Number"
                value={formData.part_number}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                name="name"
                placeholder="Part Name"
                value={formData.name}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                name="category"
                value={formData.category}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">Select Category</option>
                <option>Engine</option>
                <option>Electrical</option>
                <option>Steering</option>
                <option>Other</option>
              </select>
              <input
                type="number"
                step="0.01"
                name="unit_cost"
                placeholder="Unit Cost"
                value={formData.unit_cost}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                name="selling_price"
                placeholder="Selling Price"
                value={formData.selling_price}
                onChange={handleInputChange}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                name="quantity_in_stock"
                placeholder="Quantity in Stock"
                value={formData.quantity_in_stock}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                name="reorder_level"
                placeholder="Reorder Level"
                value={formData.reorder_level}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
            >
              Register Part
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading parts...</p>
        ) : parts.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No parts registered yet</p>
        ) : (
          <table className="w-full">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-6 py-3 text-left">Part Number</th>
                <th className="px-6 py-3 text-left">Name</th>
                <th className="px-6 py-3 text-left">Category</th>
                <th className="px-6 py-3 text-left">Unit Cost</th>
                <th className="px-6 py-3 text-left">Selling Price</th>
                <th className="px-6 py-3 text-center">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {parts.map(part => (
                <tr key={part.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{part.part_number}</td>
                  <td className="px-6 py-3">{part.name}</td>
                  <td className="px-6 py-3">{part.category || '-'}</td>
                  <td className="px-6 py-3">${part.unit_cost.toFixed(2)}</td>
                  <td className="px-6 py-3">${part.selling_price.toFixed(2)}</td>
                  <td className="px-6 py-3 text-center">
                    <span className={part.quantity_in_stock < 5 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}>
                      {part.quantity_in_stock}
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
