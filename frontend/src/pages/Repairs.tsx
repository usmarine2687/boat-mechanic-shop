import React, { useState, useEffect } from 'react';
import { repairAPI, boatAPI, customerAPI, engineAPI } from '../api';
import { useNavigate, useParams } from 'react-router-dom';

interface RepairJob {
  id: number;
  job_number: string;
  boat_id: number;
  customer_id: number;
  status: string;
  mechanic_name?: string | null;
  description: string;
  total: number;
  created_at: string;
  boat?: {
    id: number;
    name: string;
  };
  customer?: {
    id: number;
    name: string;
  };
}

const STATUSES = [
  { label: 'Open', value: 'OPEN' },
  { label: 'In Progress', value: 'IN_PROGRESS' },
  { label: 'Awaiting Parts', value: 'AWAITING_PARTS' },
  { label: 'Awaiting Customer', value: 'AWAITING_CUSTOMER' },
  { label: 'Awaiting Welder', value: 'AWAITING_WELDER' },
  { label: 'Awaiting Payment', value: 'AWAITING_PAYMENT' },
  { label: 'Awaiting Pickup', value: 'AWAITING_PICKUP' },
  { label: 'Complete', value: 'COMPLETE' },
];

export default function Repairs() {
  const [repairs, setRepairs] = useState<RepairJob[]>([]);
  const [filteredRepairs, setFilteredRepairs] = useState<RepairJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(new Set());
  const navigate = useNavigate();

  useEffect(() => {
    loadRepairs();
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
      const response = await repairAPI.generateInvoice(repairId);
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
      alert('Error generating invoice');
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
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const updateRepairQuick = async (repairId: number, patch: Partial<RepairJob>) => {
    try {
      const response = await repairAPI.update(repairId, patch);
      setRepairs(prev => prev.map(repair => repair.id === repairId ? { ...repair, ...response.data, ...patch } : repair));
    } catch (err) {
      console.error('Error updating repair status:', err);
      alert('Error updating repair');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-4xl font-bold text-primary">Repair Jobs</h1>
        <button
          onClick={() => navigate('/repairs/new')}
          className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90"
        >
          Create Repair
        </button>
      </div>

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
                  <td className="px-6 py-3">{repair.boat?.name || 'Unknown'}</td>
                  <td className="px-6 py-3 max-w-md truncate text-gray-700">{repair.description}</td>
                  <td className="px-6 py-3">
                    <select
                      value={repair.status || 'OPEN'}
                      onChange={async (event) => {
                        const nextStatus = event.target.value;
                        setRepairs(prev => prev.map(item => item.id === repair.id ? { ...item, status: nextStatus } : item));
                        await updateRepairQuick(repair.id, { status: nextStatus });
                      }}
                      className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800"
                    >
                      {STATUSES.map(status => (
                        <option key={status.value} value={status.value}>{status.label}</option>
                      ))}
                    </select>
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
                    />
                  </td>
                  <td className="px-6 py-3 font-semibold">${repair.total.toFixed(2)}</td>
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
