import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { repairAPI, boatAPI, customerAPI, engineAPI, mechanicAPI, partAPI } from '../api';
import { useNavigate, useParams } from 'react-router-dom';
import type { Boat, Customer, Engine, Mechanic, Part, Repair } from '../types';
import BoatFormModal from '../components/BoatFormModal';
import TicketPayments from '../components/TicketPayments';
import { formatPhoneInput } from '../format';
import type { BillingSettings } from '../../electron/types';

interface RepairPart {
  part_id: number;
  quantity: number;
  unit_price: number;
}

interface EngineSaleDraft {
  engine_id: number;
  price: string;
  old_engine_id: string;
  disposition: '' | 'none' | 'customer' | 'trade' | 'scrap';
  trade_in: string;
}

function saleDrafts(repair: Repair): EngineSaleDraft[] {
  return repair.engine_sales.map(sale => ({
    engine_id: sale.engine_id, price: (sale.price_cents / 100).toFixed(2),
    old_engine_id: sale.old_engine_id ? String(sale.old_engine_id) : '',
    disposition: sale.old_engine_disposition || '',
    trade_in: ((sale.trade_in_cents || 0) / 100).toFixed(2),
  }));
}

function engineLabel(engine: Engine): string {
  return [
    engine.condition || 'Condition unknown', engine.year || 'Year unknown',
    engine.make || 'Make unknown', engine.model || 'Model unknown',
    engine.horsepower ? `${engine.horsepower} HP` : 'HP unknown',
    `Serial # ${engine.serial_number || 'not recorded'}`,
  ].join(' · ');
}

async function loadEngines(): Promise<Engine[]> {
  const result: Engine[] = [];
  for (;;) {
    const response = await engineAPI.list(result.length, 500);
    result.push(...response.data);
    if (response.data.length < 500) return result;
  }
}

const DEFAULT_BILLING: BillingSettings = {
  outboardLaborRate: 100, inboardLaborRate: 120, salesTaxRate: 9.75, subletMarkupPercent: 35,
  invoiceFooterNote: '', autoArchiveScans: false,
};
const laborRate = (type: string, settings: BillingSettings) =>
  type === 'OUTBOARD' ? settings.outboardLaborRate : settings.inboardLaborRate;

function formatTicketDate(value?: string | null): string {
  return value ? new Date(value).toLocaleDateString() : 'Not recorded';
}

export default function RepairForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [billing, setBilling] = useState<BillingSettings>(DEFAULT_BILLING);
  
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [engines, setEngines] = useState<Engine[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [selectedParts, setSelectedParts] = useState<RepairPart[]>([]);
  const [engineSales, setEngineSales] = useState<EngineSaleDraft[]>([]);
  const [savedRepair, setSavedRepair] = useState<Repair | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState('');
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
    labor_description: '',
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
    quantity_in_stock: '0',
    is_taxable: true,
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
        loadEngines().catch((err: unknown) => {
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
      setEngines(enginesRes);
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
      const loadedForm = {
        customer_id: String(repair.customer_id),
        boat_id: String(repair.boat_id),
        engine_id: repair.engine_id ? String(repair.engine_id) : '',
        description: repair.description,
        status: repair.status,
        mechanic_name: repair.mechanic_name || '',
        labor_hours: repair.labor_hours ? String(repair.labor_hours) : '',
        labor_rate: repair.labor_rate ? String(repair.labor_rate) : '',
        labor_description: repair.labor_description || '',
        tax_rate: String(repair.tax_rate),
        notes: repair.notes || '',
      };
      setFormData(loadedForm);
      setSavedRepair(repair);
      setEngines(previous => {
        const known = new Set(previous.map(engine => engine.id));
        return [...previous, ...repair.engine_sales.map(sale => sale.engine).filter(engine => !known.has(engine.id))];
      });
      const loadedSales = saleDrafts(repair);
      setEngineSales(loadedSales);
      setTicketDates({
        createdAt: repair.created_at,
        paymentReadyAt: repair.payment_ready_at || null,
      });
      
      // Map parts to selected parts
      let loadedParts: RepairPart[] = [];
      if (repair.part_items?.length) {
        setParts(previous => {
          const known = new Set(previous.map(part => part.id));
          return [...previous, ...repair.part_items.map(item => item.part).filter(part => !known.has(part.id))];
        });
        loadedParts = repair.part_items.map(item => ({
          part_id: item.part_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
        }));
      } else if (repair.parts?.length) {
        loadedParts = repair.parts.map(part => ({
          part_id: part.id,
          quantity: 1,
          unit_price: part.selling_price,
        }));
      }
      setSelectedParts(loadedParts);
      setSavedSnapshot(JSON.stringify({ form: loadedForm, parts: loadedParts, sales: loadedSales }));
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
        if (window.appConfig?.getBillingSettings) {
          const settings = await window.appConfig.getBillingSettings();
          setBilling(settings);
          if (!id) setFormData(previous => ({ ...previous, labor_rate: String(settings.outboardLaborRate), tax_rate: String(settings.salesTaxRate) }));
        }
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
    if (!id && name === 'engine_id' && value) {
      const selectedEngine = engines.find(e => e.id === parseInt(value));
      if (selectedEngine) {
        setFormData(prev => ({ ...prev, labor_rate: String(laborRate(selectedEngine.engine_type, billing)) }));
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
        labor_rate: id ? prev.labor_rate : String(laborRate(res.data.engine_type, billing))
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
        is_taxable: newPart.is_taxable,
      });
      setParts([...parts, res.data]);
      addPart(String(res.data.id));
      setNewPart({ part_number: '', name: '', description: '', unit_cost: '', selling_price: '', quantity_in_stock: '0', is_taxable: true });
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
    const taxablePartsSubtotal = selectedParts.reduce((sum, sp) => {
      const part = parts.find(item => item.id === sp.part_id);
      return sum + (part?.is_taxable ? sp.quantity * sp.unit_price : 0);
    }, 0);
    const laborSubtotal = (parseFloat(formData.labor_hours) || 0) * (parseFloat(formData.labor_rate) || 0);
    const grossEngineSubtotal = engineSales.reduce((sum, sale) => sum + (Number(sale.price) || 0), 0);
    const tradeIn = engineSales.reduce((sum, sale) => sum + (sale.disposition === 'trade' ? Number(sale.trade_in) || 0 : 0), 0);
    const engineSubtotal = grossEngineSubtotal - tradeIn;
    const subtotal = partsSubtotal + laborSubtotal + engineSubtotal;
    const tax = (taxablePartsSubtotal + laborSubtotal + engineSubtotal) * (parseFloat(formData.tax_rate) || 0) / 100;
    const total = subtotal + tax;

    return {
      partsSubtotal: partsSubtotal.toFixed(2),
      laborSubtotal: laborSubtotal.toFixed(2),
      engineSubtotal: grossEngineSubtotal.toFixed(2),
      tradeIn: tradeIn.toFixed(2),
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
        labor_description: formData.labor_description || null,
        tax_rate: parseFloat(formData.tax_rate),
        parts: selectedParts,
        engine_sales: engineSales.map(sale => ({
          engine_id: sale.engine_id, price_cents: Math.round(Number(sale.price) * 100),
          old_engine_id: sale.old_engine_id ? Number(sale.old_engine_id) : null,
          old_engine_disposition: sale.disposition || null,
          trade_in_cents: sale.disposition === 'trade' ? Math.round(Number(sale.trade_in) * 100) : 0,
        })),
      };

      if (id) {
        await repairAPI.update(parseInt(id, 10), repairData);
      } else {
        await repairAPI.create(repairData);
      }
      
      navigate('/repairs');
    } catch (err) {
      console.error('Error saving repair:', err);
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : null;
      alert(typeof detail === 'string' ? detail : 'Error saving repair');
    }
  };

  const totals = calculateTotals();
  const dirty = savedSnapshot !== JSON.stringify({ form: formData, parts: selectedParts, sales: engineSales });
  const handlePaymentUpdated = (repair: Repair) => {
    setSavedRepair(repair);
    if (!dirty) {
      const sales = saleDrafts(repair);
      setEngineSales(sales);
      setSavedSnapshot(JSON.stringify({ form: formData, parts: selectedParts, sales }));
      const changed = repair.engine_sales.flatMap(sale => sale.old_engine ? [sale.engine, sale.old_engine] : [sale.engine]);
      setEngines(previous => previous.map(engine => changed.find(item => item.id === engine.id) || engine));
    }
  };
  const filteredBoats = boats.filter(b => b.owner_id === parseInt(formData.customer_id || '0') || b.owner_id == null);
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
                  {engines.filter(engine => engine.status.toLowerCase() !== 'ordered' && (
                    String(engine.id) === formData.engine_id
                    || (formData.boat_id && engine.current_boat_id === Number(formData.boat_id))
                    || (formData.customer_id && (
                      engine.sold_customer_id === Number(formData.customer_id)
                      || boats.some(boat => boat.id === engine.current_boat_id && boat.owner_id === Number(formData.customer_id))
                    ))
                  )).map(e => (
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
                <option value="CANCELLED">Cancelled</option>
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

          <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-5 text-white">
            <h2 className="text-2xl font-bold">Engine Sale</h2>
            <label className="block text-sm">Add an available engine
              <select value="" className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2" onChange={event => {
                const engine = engines.find(item => item.id === Number(event.target.value));
                if (engine && !engineSales.some(sale => sale.engine_id === engine.id)) {
                  setEngineSales(previous => [...previous, {
                    engine_id: engine.id, price: engine.selling_price == null ? '' : engine.selling_price.toFixed(2),
                    old_engine_id: '', disposition: '', trade_in: '',
                  }]);
                }
              }}>
                <option value="">Select engine from stock</option>
                {engines.filter(engine => engine.status.toLowerCase() === 'in_stock' && engine.stock_managed
                  && !engineSales.some(sale => sale.engine_id === engine.id)).map(engine => (
                  <option key={engine.id} value={engine.id}>{engineLabel(engine)} · {engine.selling_price == null ? 'Price not set' : `$${engine.selling_price.toFixed(2)}`}</option>
                ))}
              </select>
            </label>
            {engineSales.map(sale => {
              const engine = engines.find(item => item.id === sale.engine_id);
              const savedSale = savedRepair?.engine_sales.find(item => item.engine_id === sale.engine_id);
              const sold = savedSale?.sold ?? false;
              const applied = savedSale?.disposition_applied ?? false;
              const oldEngines = engines.filter(item => item.current_boat_id === Number(formData.boat_id) && item.id !== sale.engine_id);
              const oldEngine = savedSale?.old_engine;
              return <div key={sale.engine_id} className="flex flex-wrap items-end gap-3 border-t border-slate-700 pt-3">
                <div className="min-w-0 flex-1 text-sm">{engine ? engineLabel(engine) : `Engine #${sale.engine_id}`}{sold && ' · Sold'}</div>
                <label className="text-sm">Selling price
                  <input type="number" min="0" step="0.01" required disabled={sold} value={sale.price}
                    onChange={event => setEngineSales(previous => previous.map(item => item.engine_id === sale.engine_id ? { ...item, price: event.target.value } : item))}
                    className="mt-1 block w-32 rounded border border-slate-600 bg-slate-800 px-2 py-1" />
                </label>
                <button type="button" disabled={sold} onClick={() => setEngineSales(previous => previous.filter(item => item.engine_id !== sale.engine_id))}
                  className="rounded border border-slate-600 px-3 py-1 text-sm disabled:opacity-40">Remove</button>
                <div className="grid w-full gap-3 md:grid-cols-2">
                  <label className="text-sm">Old engine being replaced
                    <select disabled={applied} value={sale.disposition === 'none' ? 'none' : sale.old_engine_id}
                      onChange={event => setEngineSales(previous => previous.map(item => item.engine_id === sale.engine_id
                        ? { ...item, old_engine_id: event.target.value === 'none' ? '' : event.target.value,
                          disposition: event.target.value === 'none' ? 'none' : '' } : item))}
                      className="mt-1 block w-full rounded border border-slate-600 bg-slate-800 px-2 py-2">
                      <option value="">Choose an engine</option>
                      <option value="none">No old engine being replaced</option>
                      {oldEngines.map(item => <option key={item.id} value={item.id}>{engineLabel(item)}</option>)}
                      {oldEngine && !oldEngines.some(item => item.id === oldEngine.id) &&
                        <option value={oldEngine.id}>{engineLabel(oldEngine)}</option>}
                    </select>
                  </label>
                  {sale.old_engine_id && <label className="text-sm">What happens to the old engine?
                    <select disabled={applied} value={sale.disposition}
                      onChange={event => {
                        const disposition = event.target.value as EngineSaleDraft['disposition'];
                        setEngineSales(previous => previous.map(item => item.engine_id === sale.engine_id ? { ...item, disposition } : item));
                      }} className="mt-1 block w-full rounded border border-slate-600 bg-slate-800 px-2 py-2">
                      <option value="">Choose an outcome</option>
                      <option value="customer">Customer keeps it</option>
                      <option value="trade">Trade in for credit</option>
                      <option value="scrap">Send to metal / scrap</option>
                    </select>
                  </label>}
                  {sale.disposition === 'trade' && <label className="text-sm">Trade-in value (before tax)
                    <input type="number" min="0" max={sale.price || undefined} step="0.01" required disabled={applied}
                      value={sale.trade_in} onChange={event => setEngineSales(previous => previous.map(item =>
                        item.engine_id === sale.engine_id ? { ...item, trade_in: event.target.value } : item))}
                      className="mt-1 block w-full rounded border border-slate-600 bg-slate-800 px-2 py-2" />
                  </label>}
                </div>
                {!applied && <p className="w-full text-xs text-slate-300">The old-engine outcome and boat attachment take effect when the ticket is fully paid.</p>}
              </div>;
            })}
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
                {parts.filter(p => p.is_stockable || !p.part_number.startsWith('SUBLET-')).map(p => (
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

            {[false, true].map(isSublet => {
              const items = selectedParts.filter(item => {
                const part = parts.find(candidate => candidate.id === item.part_id);
                return isSublet ? part?.is_stockable === false : part?.is_stockable !== false;
              });
              if (!items.length) return null;
              return <div key={String(isSublet)} className="mb-4">
              {isSublet && <h3 className="text-xl font-bold mb-3">Sublet / Outsourced Services</h3>}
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
                  {items.map(sp => {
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
              </div>;
            })}
          </div>

          {/* Labor */}
          <div className="border-b pb-6">
            <h2 className="text-2xl font-bold mb-4">Labor</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-semibold mb-2">Labor description</label>
                <textarea
                  name="labor_description"
                  placeholder="Describe the labor performed"
                  value={formData.labor_description}
                  onChange={handleInputChange}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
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
              <div className="flex justify-between">
                <span>Engine Sales:</span>
                <span>${totals.engineSubtotal}</span>
              </div>
              {Number(totals.tradeIn) > 0 && <div className="flex justify-between">
                <span>Trade-in credit:</span><span>-${totals.tradeIn}</span>
              </div>}
              {savedRepair && savedRepair.paid_cents > Math.round(Number(totals.total) * 100) &&
                <p className="text-sm text-red-700">A refund of approximately ${((savedRepair.paid_cents - Math.round(Number(totals.total) * 100)) / 100).toFixed(2)} is needed before saving this credit. If the ticket is complete, first move it to Awaiting Payment and save.</p>}
              <div className="border-t pt-2 flex justify-between">
                <span>Subtotal:</span>
                <span>${totals.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax ({formData.tax_rate}%):</span>
                <span>${totals.tax}</span>
              </div>
              <p className="text-xs text-gray-500">Tax applies to taxable parts, labor, and engine sales.</p>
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

      {savedRepair && <TicketPayments repair={savedRepair} dirty={dirty} onUpdated={handlePaymentUpdated} />}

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
                onChange={(e) => setNewCustomer({...newCustomer, phone: formatPhoneInput(e.target.value)})}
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
              <p className="text-sm text-gray-500">Leave blank if the engine has no serial number.</p>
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
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={newPart.is_taxable}
                  onChange={(e) => setNewPart({...newPart, is_taxable: e.target.checked})}
                />
                Taxable part
              </label>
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
