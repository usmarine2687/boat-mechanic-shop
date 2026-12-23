import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { mechanicAPI, repairAPI } from '../api';
import { useNavigate } from 'react-router-dom';
import type { Mechanic, Repair, RepairCreate } from '../types';

type RepairQuickUpdate = Pick<Partial<RepairCreate>, 'status' | 'mechanic_name'>;

const STATUSES = [
  { label: 'Open', value: 'OPEN' },
  { label: 'In Progress', value: 'IN_PROGRESS' },
  { label: 'Awaiting Parts', value: 'AWAITING_PARTS' },
  { label: 'Awaiting Customer', value: 'AWAITING_CUSTOMER' },
  { label: 'Awaiting Welder', value: 'AWAITING_WELDER' },
  { label: 'Awaiting Payment', value: 'AWAITING_PAYMENT' },
  { label: 'Awaiting Pickup', value: 'AWAITING_PICKUP' },
  { label: 'Complete', value: 'COMPLETE' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

function formatRepairDate(value?: string | null): string {
  return value ? new Date(value).toLocaleDateString() : 'Not recorded';
}

async function getInvoiceErrorMessage(error: unknown): Promise<string> {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : String(error);
  }

  if (!error.response) {
    return `Could not connect to the repair server: ${error.message}`;
  }

  const data: unknown = error.response.data;
  let detail = error.message;
  if (data instanceof Blob) {
    const body = await data.text();
    if (body.trim()) {
      try {
        const parsed: unknown = JSON.parse(body);
        detail = typeof parsed === 'object' && parsed !== null && 'detail' in parsed
          ? String(parsed.detail)
          : body;
      } catch {
        detail = body;
      }
    }
  } else if (typeof data === 'string') {
    detail = data;
  } else if (typeof data === 'object' && data !== null && 'detail' in data) {
    detail = String(data.detail);
  }

  return `Invoice request failed (HTTP ${error.response.status}): ${detail.slice(0, 500)}`;
}

export default function Repairs() {
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [filteredRepairs, setFilteredRepairs] = useState<Repair[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(new Set());
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [mechanicLoadError, setMechanicLoadError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    loadRepairs();
    mechanicAPI.list()
      .then(response => setMechanics(response.data))
      .catch(error => {
        console.error('Error loading mechanics:', error);
        setMechanicLoadError(`Unable to load mechanic pay rates. ${error instanceof Error ? error.message : String(error)}`);
      });
  }, []);

  useEffect(() => {
    if (selectedStatuses.size === 0) {
      setFilteredRepairs(repairs);
    } else {
      setFilteredRepairs(
        repairs.filter(r => selectedStatuses.has(r.status.toUpperCase()))
      );
    }
  }, [selectedStatuses, repairs]);

  const loadRepairs = async () => {
    try {
      const res = await repairAPI.list(0, 100);
      setRepairs(res.data);
    } catch (err) {
      console.error('Error loading repairs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInvoice = async (repairId: number, jobNumber: string) => {
    try {
      const shopInfo = await window.appConfig?.getShopInfo?.();
      if (!shopInfo) {
        throw new Error('Shop information is unavailable. Save it in Settings before generating an invoice.');
      }
      if (!window.appConfig?.getBillingSettings) throw new Error('Billing settings are unavailable.');
      const billing = await window.appConfig.getBillingSettings();
      const response = await repairAPI.generateInvoice(repairId, shopInfo, billing.invoiceFooterNote);
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `invoice_${jobNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error generating invoice:', err);
      alert(`Error generating invoice: ${await getInvoiceErrorMessage(err)}`);
    }
  };

  const getStatusColor = (status: string) => {
    const statusLower = status.toLowerCase();
    switch (statusLower) {
      case 'open': return 'bg-yellow-100 text-yellow-800';
      case 'in progress': return 'bg-blue-100 text-blue-800';
      case 'awaiting parts': return 'bg-orange-100 text-orange-800';
      case 'awaiting customer': return 'bg-purple-100 text-purple-800';
      case 'awaiting welder': return 'bg-red-100 text-red-800';
      case 'awaiting payment': return 'bg-pink-100 text-pink-800';
      case 'awaiting pickup': return 'bg-indigo-100 text-indigo-800';
      case 'complete': return 'bg-green-100 text-green-800';
      case 'cancelled': return 'bg-gray-200 text-gray-700';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const updateRepairQuick = async (repairId: number, patch: RepairQuickUpdate) => {
    try {
      const response = await repairAPI.update(repairId, patch);
      setRepairs(prev => prev.map(repair => repair.id === repairId ? { ...repair, ...response.data, ...patch } : repair));
    } catch (err) {
      console.error('Error updating repair status:', err);
      const detail: unknown = axios.isAxiosError(err) ? err.response?.data?.detail : null;
      alert(typeof detail === 'string' ? detail : 'Error updating repair');
    }
  };

  const deleteRepair = async (repairId: number, jobNumber: string) => {
    if (!window.confirm(`Permanently delete ticket ${jobNumber}? This cannot be undone.`)) return;
    try {
      await repairAPI.delete(repairId);
      setRepairs(previous => previous.filter(repair => repair.id !== repairId));
    } catch (err) {
      console.error('Error deleting repair:', err);
      alert('Unable to delete this ticket. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-4xl font-bold text-primary">Repair Jobs</h1>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate('/repairs/intake')}
            className="bg-secondary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
          >
            Print Intake Sheet
          </button>
          <button
            onClick={() => navigate('/repairs/new')}
            className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
          >
            Create Repair
          </button>
        </div>
      </div>
      {mechanicLoadError && (
        <p className="rounded-lg bg-red-950 p-3 text-red-200" role="alert">{mechanicLoadError}</p>
      )}

      {/* Status Filter */}
      <div className="bg-white rounded-lg shadow-lg p-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Filter by Status (select multiple)</h3>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSelectedStatuses(new Set())}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition ${
              selectedStatuses.size === 0
                ? 'bg-primary text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            All
          </button>
          {STATUSES.map(status => {
            const isSelected = selectedStatuses.has(status.value);
            return (
              <button
                key={status.value}
                onClick={() => {
                  const newSelected = new Set(selectedStatuses);
                  if (isSelected) {
                    newSelected.delete(status.value);
                  } else {
                    newSelected.add(status.value);
                  }
                  setSelectedStatuses(newSelected);
                }}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition ${
                  isSelected
                    ? `${getStatusColor(status.label)} ring-2 ring-offset-2`
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {status.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-gray-500 mt-3">
          Showing {filteredRepairs.length} of {repairs.length} repairs
          {selectedStatuses.size > 0 && ` (${selectedStatuses.size} status${selectedStatuses.size !== 1 ? 'es' : ''} selected)`}
        </p>
      </div>

      {/* Repairs Table */}
      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
        {loading ? (
          <p className="p-6 text-center text-gray-500">Loading repairs...</p>
        ) : filteredRepairs.length === 0 ? (
          <p className="p-6 text-center text-gray-500">
            {selectedStatuses.size > 0 ? `No repairs with selected statuses` : 'No repairs yet'}
          </p>
        ) : (
          <table className="w-full">
            <thead className="bg-primary text-white">
              <tr>
                <th className="px-6 py-3 text-left">Customer</th>
                <th className="px-6 py-3 text-left">Boat</th>
                <th className="px-6 py-3 text-left">Description</th>
                <th className="px-6 py-3 text-left">Status</th>
                <th className="px-6 py-3 text-left">Mechanic</th>
                <th className="px-6 py-3 text-left">Total</th>
                <th className="px-6 py-3 text-left">Job #</th>
                <th className="px-6 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredRepairs.map(repair => (
                <tr key={repair.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 font-semibold">{repair.customer?.name || 'Unknown'}</td>
                  <td className="px-6 py-3">{repair.boat?.make || '-'}</td>
                  <td className="px-6 py-3 max-w-md truncate text-gray-200">{repair.description}</td>
                  <td className="px-6 py-3">
                    <select
                      value={repair.status || 'OPEN'}
                      onChange={async (event) => {
                        const nextStatus = event.target.value;
                        await updateRepairQuick(repair.id, { status: nextStatus });
                      }}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800"
                    >
                      {STATUSES.map(status => (
                        <option key={status.value} value={status.value}>{status.label}</option>
                      ))}
                    </select>
                    <div className="mt-1 text-xs text-gray-300">
                      <p>Added: {formatRepairDate(repair.created_at)}</p>
                      {repair.payment_ready_at && (
                        <p>Awaiting payment: {formatRepairDate(repair.payment_ready_at)}</p>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-3">
                    <input
                      type="text"
                      value={repair.mechanic_name || ''}
                      onChange={(event) => {
                        const value = event.target.value;
                        setRepairs(prev => prev.map(item => item.id === repair.id ? { ...item, mechanic_name: value } : item));
                      }}
                      onBlur={async () => {
                        await updateRepairQuick(repair.id, {
                          mechanic_name: repair.mechanic_name || null,
                        });
                      }}
                      className="w-32 rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800"
                      placeholder="Mechanic"
                      list="repair-mechanic-options"
                    />
                  </td>
                  <td className="px-6 py-3 font-semibold">${repair.total.toFixed(2)}
                    <div className="text-xs font-normal text-gray-300">{repair.payment_status} · Due ${(repair.balance_cents / 100).toFixed(2)}</div>
                  </td>
                  <td className="px-6 py-3 text-sm text-gray-600">{repair.job_number}</td>
                  <td className="px-6 py-3 space-x-2">
                    <button
                      onClick={() => navigate(`/repairs/${repair.id}`)}
                      className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleGenerateInvoice(repair.id, repair.job_number)}
                      className="px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
                    >
                      Invoice
                    </button>
                    <button
                      onClick={() => deleteRepair(repair.id, repair.job_number)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <datalist id="repair-mechanic-options">
          {mechanics.map(mechanic => <option key={mechanic.id} value={mechanic.name} />)}
        </datalist>
      </div>
    </div>
  );
}
