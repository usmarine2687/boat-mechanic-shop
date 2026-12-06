import React, { useState, useEffect, useCallback } from 'react';
import { repairAPI, boatAPI, customerAPI, engineAPI, mechanicAPI, partAPI } from '../api';
import { useNavigate, useParams } from 'react-router-dom';
import type { Boat, Customer, Engine, Mechanic, Part } from '../types';
import BoatFormModal from '../components/BoatFormModal';

interface RepairPart {
  part_id: number;
  quantity: number;
  unit_price: number;
}

const LABOR_RATES: { [key: string]: number } = {
  'INBOARD': 120,
  'STERNDRIVE': 120,
  'PWC': 120,
  'OUTBOARD': 100,
};

function formatTicketDate(value?: string | null): string {
  return value ? new Date(value).toLocaleDateString() : 'Not recorded';
}

export default function RepairForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [engines, setEngines] = useState<Engine[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [selectedParts, setSelectedParts] = useState<RepairPart[]>([]);
  const [ticketDates, setTicketDates] = useState<{ createdAt: string | null; paymentReadyAt: string | null }>({
    createdAt: null,
    paymentReadyAt: null,
  });
  
  const [formData, setFormData] = useState({
    customer_id: '',
    boat_id: '',
    engine_id: '',
    description: '',
    status: 'OPEN',
    mechanic_name: '',
    labor_hours: '',
    labor_rate: '100',
    tax_rate: '9.75',
    notes: '',
  });

  // Modal states for creating new items
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showBoatModal, setShowBoatModal] = useState(false);
  const [showEngineModal, setShowEngineModal] = useState(false);
  const [showPartModal, setShowPartModal] = useState(false);

  const [newCustomer, setNewCustomer] = useState({ name: '', type: 'INDIVIDUAL', phone: '' });
  const [newEngine, setNewEngine] = useState({ serial_number: '', engine_type: 'INBOARD', make: '', model: '', horsepower: '', current_boat_id: '' });
  const [newPart, setNewPart] = useState({ 
    part_number: '', 
    name: '', 
    description: '', 
    unit_cost: '', 
    selling_price: '',
    quantity_in_stock: '0'
  });

  const loadReferenceData = useCallback(async () => {
    try {
      console.log('Loading reference data...');
      const [customersRes, boatsRes, enginesRes, mechanicsRes, partsRes] = await Promise.all([
        customerAPI.list().catch((err: unknown) => {
          console.error('Failed to load customers:', err);
          throw new Error(`Failed to load customers: ${err instanceof Error ? err.message : String(err)}`);
        }),
        boatAPI.list().catch((err: unknown) => {
          console.error('Failed to load boats:', err);
          throw new Error(`Failed to load boats: ${err instanceof Error ? err.message : String(err)}`);
        }),
        engineAPI.list().catch((err: unknown) => {
          console.error('Failed to load engines:', err);
          throw new Error(`Failed to load engines: ${err instanceof Error ? err.message : String(err)}`);
        }),
        mechanicAPI.list().catch((err: unknown) => {
          console.error('Failed to load mechanics:', err);
          throw new Error(`Failed to load mechanics: ${err instanceof Error ? err.message : String(err)}`);
        }),
        partAPI.list().catch((err: unknown) => {
          console.error('Failed to load parts:', err);
          throw new Error(`Failed to load parts: ${err instanceof Error ? err.message : String(err)}`);
        }),
      ]);
      console.log('Successfully loaded reference data');
      setCustomers(customersRes.data);
      setBoats(boatsRes.data);
      setEngines(enginesRes.data);
      setMechanics(mechanicsRes.data);
      setParts(partsRes.data);
    } catch (err) {
      console.error('Error loading reference data:', err);
      throw err;
    }
  }, []);

  const loadRepair = useCallback(async () => {
    if (!id) return;
    try {
      const res = await repairAPI.get(parseInt(id, 10));
      const repair = res.data;
      setFormData({
        customer_id: String(repair.customer_id),
        boat_id: String(repair.boat_id),
        engine_id: repair.engine_id ? String(repair.engine_id) : '',
        description: repair.description,
        status: repair.status,
        mechanic_name: repair.mechanic_name || '',
        labor_hours: repair.labor_hours ? String(repair.labor_hours) : '',
        labor_rate: repair.labor_rate ? String(repair.labor_rate) : '',
        tax_rate: String(repair.tax_rate),
        notes: repair.notes || '',
      });
      setTicketDates({
        createdAt: repair.created_at,
        paymentReadyAt: repair.payment_ready_at || null,
      });
      
      // Map parts to selected parts
      if (repair.parts && repair.parts.length > 0) {
        const selected = repair.parts.map(part => ({
          part_id: part.id,
          quantity: 1,
          unit_price: part.selling_price,
        }));
        setSelectedParts(selected);
      }
    } catch (err) {
      console.error('Error loading repair:', err);
      throw err;
    }
  }, [id]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setError(null);
        await loadReferenceData();
        if (id) {
          await loadRepair();
        }
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Failed to load form data';
        setError(errorMsg);
        console.error('Error loading form:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [id, loadReferenceData, loadRepair]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // Auto-set labor rate based on engine type
    if (name === 'engine_id' && value) {
      const selectedEngine = engines.find(e => e.id === parseInt(value));
      if (selectedEngine && LABOR_RATES[selectedEngine.engine_type]) {
        setFormData(prev => ({ ...prev, labor_rate: String(LABOR_RATES[selectedEngine.engine_type]) }));
      }
    }
  };

  const createCustomer = async () => {
    try {
      const customerPayload = {
        ...newCustomer,
        phone: newCustomer.phone || null,
      };

      const res = await customerAPI.create(customerPayload);
      setCustomers([...customers, res.data]);
      setFormData(prev => ({ ...prev, customer_id: String(res.data.id) }));
      setNewCustomer({ name: '', type: 'INDIVIDUAL', phone: '' });
      setShowCustomerModal(false);
    } catch (err) {
      alert('Error creating customer');
    }
  };

  const handleBoatSaved = (savedBoat: Boat) => {
    setBoats(previous => {
      const exists = previous.some(boat => boat.id === savedBoat.id);
      return exists
        ? previous.map(boat => boat.id === savedBoat.id ? savedBoat : boat)
        : [...previous, savedBoat];
    });
    setFormData(previous => ({ ...previous, boat_id: String(savedBoat.id) }));
  };

  const handleEngineChanged = (changedEngine: Engine) => {
    setEngines(previous => {
      const exists = previous.some(engine => engine.id === changedEngine.id);
      return exists
        ? previous.map(engine => engine.id === changedEngine.id ? changedEngine : engine)
        : [...previous, changedEngine];
    });
  };

  const createEngine = async () => {
    try {
      const payload = {
        ...newEngine,
        current_boat_id: newEngine.current_boat_id ? Number(newEngine.current_boat_id) : null,
        horsepower: newEngine.horsepower || null,
      };

      const res = await engineAPI.create(payload);
      setEngines([...engines, res.data]);
      setFormData(prev => ({ 
        ...prev, 
        engine_id: String(res.data.id),
        labor_rate: String(LABOR_RATES[res.data.engine_type] || 100)
      }));
      setNewEngine({ serial_number: '', engine_type: 'INBOARD', make: '', model: '', horsepower: '', current_boat_id: '' });
      setShowEngineModal(false);
    } catch (err) {
      alert('Error creating engine');
    }
  };

  const createPart = async () => {
    try {
      const res = await partAPI.create({
        part_number: newPart.part_number,
        name: newPart.name,
        description: newPart.description,
        unit_cost: parseFloat(newPart.unit_cost),
        selling_price: parseFloat(newPart.selling_price),
        quantity_in_stock: parseInt(newPart.quantity_in_stock),
        reorder_level: 5,
      });
      setParts([...parts, res.data]);
      addPart(String(res.data.id));
      setNewPart({ part_number: '', name: '', description: '', unit_cost: '', selling_price: '', quantity_in_stock: '0' });
      setShowPartModal(false);
    } catch (err) {
      console.error('Error creating part:', err);
      alert('Error creating part');
    }
  };

  const addPart = (partId: string) => {
    const part = parts.find(p => p.id === parseInt(partId));
    if (part && !selectedParts.find(sp => sp.part_id === part.id)) {
      setSelectedParts([...selectedParts, {
        part_id: part.id,
        quantity: 1,
        unit_price: part.selling_price,
      }]);
    }
  };

  const removePart = (partId: number) => {
    setSelectedParts(selectedParts.filter(sp => sp.part_id !== partId));
  };

  const updatePartQuantity = (partId: number, quantity: number) => {
    setSelectedParts(selectedParts.map(sp =>
      sp.part_id === partId ? { ...sp, quantity } : sp
    ));
  };

  const calculateTotals = () => {
    const partsSubtotal = selectedParts.reduce((sum, sp) => sum + (sp.quantity * sp.unit_price), 0);
    const laborSubtotal = (parseFloat(formData.labor_hours) || 0) * (parseFloat(formData.labor_rate) || 0);
    const subtotal = partsSubtotal + laborSubtotal;
    const tax = subtotal * (parseFloat(formData.tax_rate) || 0) / 100;
    const total = subtotal + tax;

    return {
      partsSubtotal: partsSubtotal.toFixed(2),
      laborSubtotal: laborSubtotal.toFixed(2),
      subtotal: subtotal.toFixed(2),
      tax: tax.toFixed(2),
      total: total.toFixed(2),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const repairData = {
        ...formData,
        customer_id: parseInt(formData.customer_id, 10),
        boat_id: parseInt(formData.boat_id, 10),
        engine_id: formData.engine_id ? parseInt(formData.engine_id, 10) : null,
        mechanic_name: formData.mechanic_name || null,
        labor_hours: formData.labor_hours ? parseFloat(formData.labor_hours) : null,
        labor_rate: formData.labor_rate ? parseFloat(formData.labor_rate) : null,
        tax_rate: parseFloat(formData.tax_rate),
        parts: selectedParts,
      };

      if (id) {
        await repairAPI.update(parseInt(id, 10), repairData);
      } else {
        await repairAPI.create(repairData);
      }
      
      navigate('/repairs');
    } catch (err) {
      console.error('Error saving repair:', err);
      alert('Error saving repair');
    }
  };

  const totals = calculateTotals();
  const filteredBoats = boats.filter(b => b.owner_id === parseInt(formData.customer_id || '0') || b.owner_id == null);
  const selectedMechanic = mechanics.find(mechanic =>
    mechanic.name.toLowerCase() === formData.mechanic_name.trim().toLowerCase()
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-lg font-semibold text-gray-700">Loading form data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center bg-red-50 border border-red-200 rounded-lg p-6">
          <p className="text-lg font-semibold text-red-700 mb-2">Error Loading Form</p>
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-bold text-primary">{id ? 'Edit Repair' : 'Create New Repair'}</h1>

      <div className="bg-white rounded-lg shadow-lg p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Job Details */}
          <div className="border-b pb-6">
            <h2 className="text-2xl font-bold mb-4">Job Details</h2>
            
            {/* Customer Section */}
            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2">Customer</label>
              <div className="flex gap-2">
                <select
                  name="customer_id"
                  value={formData.customer_id}
                  onChange={handleInputChange}
                  required
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Select Customer</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowCustomerModal(true)}
                  className="px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90"
                >
                  + New
                </button>
              </div>
            </div>

            {/* Boat Section */}
            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2">Boat</label>
              <div className="flex gap-2">
                <select
                  name="boat_id"
                  value={formData.boat_id}
                  onChange={handleInputChange}
                  required
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Select Boat</option>
                  {filteredBoats.map(b => {
                    const boatDetails = [
                      b.registration_number,
                      [b.make, b.model].filter(Boolean).join(' '),
                      [b.primary_color, b.secondary_color].filter(Boolean).join(' / '),
                    ].filter(Boolean);
                    return <option key={b.id} value={b.id}>{boatDetails.join(' - ')}</option>;
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => setShowBoatModal(true)}
                  disabled={!formData.customer_id}
                  className="px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  + New
                </button>
              </div>
            </div>

            {/* Engine Section */}
            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2">Engine (Optional)</label>
              <div className="flex gap-2">
                <select
                  name="engine_id"
                  value={formData.engine_id}
                  onChange={handleInputChange}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">No Engine</option>
                  {engines.map(e => (
                    <option key={e.id} value={e.id}>
                      {[e.make || 'Unknown make', e.horsepower ? `${e.horsepower} HP` : 'HP not listed', e.engine_type].join(' - ')}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowEngineModal(true)}
                  className="px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90"
                >
                  + New
                </button>
              </div>
            </div>

            {/* Status */}
            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2">Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="AWAITING_PARTS">Awaiting Parts</option>
                <option value="AWAITING_CUSTOMER">Awaiting Customer</option>
                <option value="AWAITING_WELDER">Awaiting Welder</option>
                <option value="AWAITING_PAYMENT">Awaiting Payment</option>
                <option value="AWAITING_PICKUP">Awaiting Pickup</option>
                <option value="COMPLETE">Complete</option>
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2">Mechanic</label>
              <input
                type="text"
                name="mechanic_name"
                value={formData.mechanic_name}
                onChange={handleInputChange}
                placeholder="Mechanic name"
                list="mechanic-name-options"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <datalist id="mechanic-name-options">
                {mechanics.map(mechanic => <option key={mechanic.id} value={mechanic.name} />)}
              </datalist>
              <p className="mt-1 text-xs text-gray-300">
                {selectedMechanic
                  ? `Configured mechanic pay: $${selectedMechanic.pay_rate.toFixed(2)} per billable hour (separate from customer labor rate).`
                  : 'Configure mechanic pay rates in Financials to include them in mechanic output.'}
              </p>
            </div>

            {id && (
              <div className="mb-4 rounded-lg border border-gray-700 bg-gray-900 p-3 text-sm text-gray-200">
                <p>Date added: {formatTicketDate(ticketDates.createdAt)}</p>
                <p>
                  Awaiting payment date:{' '}
                  {ticketDates.paymentReadyAt
                    ? formatTicketDate(ticketDates.paymentReadyAt)
                    : 'Recorded when this ticket reaches awaiting payment, pickup, or complete.'}
                </p>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="border-b pb-6">
            <h2 className="text-2xl font-bold mb-4">Description</h2>
            <textarea
              name="description"
              placeholder="Detailed repair description"
              value={formData.description}
              onChange={handleInputChange}
              required
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <textarea
              name="notes"
              placeholder="Additional notes (optional)"
              value={formData.notes}
              onChange={handleInputChange}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg mt-4"
            />
          </div>

          {/* Parts */}
          <div className="border-b pb-6">
            <h2 className="text-2xl font-bold mb-4">Parts</h2>
            <div className="mb-4 flex gap-2">
              <select
                onChange={(e) => {
                  addPart(e.target.value);
                  e.target.value = '';
                }}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">Add Part to Job</option>
                {parts.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} (${p.selling_price.toFixed(2)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowPartModal(true)}
                className="px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90"
              >
                + New Part
              </button>
            </div>

            {selectedParts.length > 0 && (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">Part</th>
                    <th className="text-center py-2">Qty</th>
                    <th className="text-right py-2">Price</th>
                    <th className="text-right py-2">Total</th>
                    <th className="text-center py-2">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedParts.map(sp => {
                    const part = parts.find(p => p.id === sp.part_id);
                    return (
                      <tr key={sp.part_id} className="border-b">
                        <td className="py-2">{part?.name}</td>
                        <td className="text-center">
                          <input
                            type="number"
                            min="1"
                            value={sp.quantity}
                            onChange={(e) => updatePartQuantity(sp.part_id, parseInt(e.target.value))}
                            className="w-12 px-2 py-1 border rounded"
                          />
                        </td>
                        <td className="text-right">${sp.unit_price.toFixed(2)}</td>
                        <td className="text-right">${(sp.quantity * sp.unit_price).toFixed(2)}</td>
                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => removePart(sp.part_id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Labor */}
          <div className="border-b pb-6">
            <h2 className="text-2xl font-bold mb-4">Labor</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold mb-2">Hours</label>
                <input
                  type="number"
                  step="0.5"
                  name="labor_hours"
                  placeholder="Labor hours"
                  value={formData.labor_hours}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Rate ($/hr)</label>
                <input
                  type="number"
                  step="0.01"
                  name="labor_rate"
                  placeholder="Labor rate"
                  value={formData.labor_rate}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Tax & Totals */}
          <div className="border-b pb-6">
            <h2 className="text-2xl font-bold mb-4">Totals</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold mb-2">Tax Rate (%)</label>
                <input
                  type="number"
                  step="0.1"
                  name="tax_rate"
                  value={formData.tax_rate}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>

            <div className="mt-6 space-y-2 bg-gray-50 p-4 rounded-lg">
              <div className="flex justify-between">
                <span>Parts Subtotal:</span>
                <span>${totals.partsSubtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Labor Subtotal:</span>
                <span>${totals.laborSubtotal}</span>
              </div>
              <div className="border-t pt-2 flex justify-between">
                <span>Subtotal:</span>
                <span>${totals.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax ({formData.tax_rate}%):</span>
                <span>${totals.tax}</span>
              </div>
              <div className="border-t pt-2 flex justify-between text-lg font-bold">
                <span>TOTAL:</span>
                <span>${totals.total}</span>
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="flex gap-4">
            <button
              type="submit"
              className="flex-1 bg-primary text-white py-3 rounded-lg hover:bg-opacity-90 font-semibold"
            >
              {id ? 'Update Repair' : 'Create Repair'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/repairs')}
              className="flex-1 bg-gray-300 text-gray-800 py-3 rounded-lg hover:bg-gray-400 font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>

      {/* Customer Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-96">
            <h3 className="text-xl font-bold mb-4">Create New Customer</h3>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Customer Name"
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({...newCustomer, name: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                value={newCustomer.type}
                onChange={(e) => setNewCustomer({...newCustomer, type: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="INDIVIDUAL">Individual</option>
                <option value="BUSINESS">Business</option>
              </select>
              <input
                type="tel"
                placeholder="Phone Number"
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer({...newCustomer, phone: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div className="flex gap-4 mt-6">
              <button
                onClick={createCustomer}
                className="flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
              >
                Create
              </button>
              <button
                onClick={() => setShowCustomerModal(false)}
                className="flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showBoatModal && (
        <BoatFormModal
          customers={customers}
          defaultOwnerId={formData.customer_id ? Number(formData.customer_id) : null}
          onClose={() => setShowBoatModal(false)}
          onSaved={handleBoatSaved}
          onEngineChanged={handleEngineChanged}
        />
      )}

      {/* Engine Modal */}
      {showEngineModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-96">
            <h3 className="text-xl font-bold mb-4">Create New Engine</h3>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Serial Number"
                value={newEngine.serial_number}
                onChange={(e) => setNewEngine({...newEngine, serial_number: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                value={newEngine.engine_type}
                onChange={(e) => setNewEngine({...newEngine, engine_type: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="INBOARD">Inboard</option>
                <option value="OUTBOARD">Outboard</option>
                <option value="STERNDRIVE">Sterndrive</option>
                <option value="PWC">PWC</option>
              </select>
              <input
                type="text"
                placeholder="Manufacturer"
                value={newEngine.make}
                onChange={(e) => setNewEngine({...newEngine, make: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Model"
                value={newEngine.model}
                onChange={(e) => setNewEngine({...newEngine, model: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Horsepower (250 HO, 350 Mag MPI)"
                value={newEngine.horsepower}
                onChange={(e) => setNewEngine({...newEngine, horsepower: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <select
                value={newEngine.current_boat_id}
                onChange={(e) => setNewEngine({...newEngine, current_boat_id: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="">Not installed</option>
                {boats.map(boat => (
                  <option key={boat.id} value={String(boat.id)}>
                    {[boat.registration_number, [boat.make, boat.model].filter(Boolean).join(' ')].filter(Boolean).join(' - ')}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-4 mt-6">
              <button
                onClick={createEngine}
                className="flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
              >
                Create
              </button>
              <button
                onClick={() => setShowEngineModal(false)}
                className="flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Part Modal */}
      {showPartModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-96 max-h-96 overflow-y-auto">
            <h3 className="text-xl font-bold mb-4">Create New Part</h3>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Part Number"
                value={newPart.part_number}
                onChange={(e) => setNewPart({...newPart, part_number: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Part Name"
                value={newPart.name}
                onChange={(e) => setNewPart({...newPart, name: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <textarea
                placeholder="Description"
                value={newPart.description}
                onChange={(e) => setNewPart({...newPart, description: e.target.value})}
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Unit Cost"
                value={newPart.unit_cost}
                onChange={(e) => setNewPart({...newPart, unit_cost: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Selling Price"
                value={newPart.selling_price}
                onChange={(e) => setNewPart({...newPart, selling_price: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <div>
                <label htmlFor="new-part-quantity-in-stock" className="mb-1 block text-sm font-semibold">
                  Quantity in Stock
                </label>
                <input
                  type="number"
                  id="new-part-quantity-in-stock"
                  placeholder="Starting quantity"
                  value={newPart.quantity_in_stock}
                  onChange={(e) => setNewPart({...newPart, quantity_in_stock: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex gap-4 mt-6">
              <button
                onClick={createPart}
                className="flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90"
              >
                Create
              </button>
              <button
                onClick={() => setShowPartModal(false)}
                className="flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
