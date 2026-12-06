import React, { useEffect, useState } from 'react';
import { boatAPI, customerAPI } from '../api';
import BoatFormModal from '../components/BoatFormModal';
import type { Boat, Customer } from '../types';

export default function Boats() {
  const [boats, setBoats] = useState<Boat[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingBoat, setEditingBoat] = useState<Boat | null>(null);

  useEffect(() => {
    loadBoats();
    loadCustomers();
  }, []);

  const loadBoats = async () => {
    try {
      const response = await boatAPI.list();
      setBoats(response.data);
    } catch (error) {
      console.error('Error loading boats:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadCustomers = async () => {
    try {
      const response = await customerAPI.list();
      setCustomers(response.data);
    } catch (error) {
      console.error('Error loading customers:', error);
    }
  };

  const openCreateForm = () => {
    setEditingBoat(null);
    setShowForm(true);
  };

  const openEditForm = (boat: Boat) => {
    setEditingBoat(boat);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingBoat(null);
  };

  const saveBoat = (savedBoat: Boat) => {
    setBoats(previous => {
      const existing = previous.some(boat => boat.id === savedBoat.id);
      return existing
        ? previous.map(boat => boat.id === savedBoat.id ? savedBoat : boat)
        : [...previous, savedBoat];
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-bold text-primary">Boats</h1>
        <button
          onClick={openCreateForm}
          className="rounded-lg bg-primary px-6 py-2 text-white hover:bg-opacity-90"
        >
          Register Boat
        </button>
      </div>

      {showForm && (
        <BoatFormModal
          boat={editingBoat}
          customers={customers}
          onClose={closeForm}
          onSaved={saveBoat}
        />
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
                <th className="px-6 py-3 text-left">Type</th>
                <th className="px-6 py-3 text-left">Make/Model</th>
                <th className="px-6 py-3 text-left">Colors</th>
                <th className="px-6 py-3 text-left">Customer</th>
                <th className="px-6 py-3 text-left">Year</th>
                <th className="px-6 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {boats.map(boat => (
                <tr key={boat.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{boat.registration_number}</td>
                  <td className="px-6 py-3">{boat.name || '-'}</td>
                  <td className="px-6 py-3">{boat.boat_type || '-'}</td>
                  <td className="px-6 py-3">{[boat.make, boat.model].filter(Boolean).join(' ') || '-'}</td>
                  <td className="px-6 py-3">
                    {[boat.primary_color, boat.secondary_color].filter(Boolean).join(' / ') || '-'}
                  </td>
                  <td className="px-6 py-3">
                    {customers.find(customer => customer.id === boat.owner_id)?.name || 'No customer (sold)'}
                  </td>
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
