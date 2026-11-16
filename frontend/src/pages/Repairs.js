import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { repairAPI } from '../api';
import { useNavigate } from 'react-router-dom';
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
    const [repairs, setRepairs] = useState([]);
    const [filteredRepairs, setFilteredRepairs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedStatuses, setSelectedStatuses] = useState(new Set());
    const navigate = useNavigate();
    useEffect(() => {
        loadRepairs();
    }, []);
    useEffect(() => {
        if (selectedStatuses.size === 0) {
            setFilteredRepairs(repairs);
        }
        else {
            setFilteredRepairs(repairs.filter(r => selectedStatuses.has(r.status.toUpperCase())));
        }
    }, [selectedStatuses, repairs]);
    const loadRepairs = async () => {
        try {
            const res = await repairAPI.list(0, 100);
            setRepairs(res.data);
        }
        catch (err) {
            console.error('Error loading repairs:', err);
        }
        finally {
            setLoading(false);
        }
    };
    const handleGenerateInvoice = async (repairId, jobNumber) => {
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
        }
        catch (err) {
            console.error('Error generating invoice:', err);
            alert('Error generating invoice');
        }
    };
    const getStatusColor = (status) => {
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
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: "Repair Jobs" }), _jsx("button", { onClick: () => navigate('/repairs/new'), className: "bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90", children: "Create Repair" })] }), _jsxs("div", { className: "bg-white rounded-lg shadow-lg p-4", children: [_jsx("h3", { className: "text-sm font-semibold text-gray-700 mb-3", children: "Filter by Status (select multiple)" }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { onClick: () => setSelectedStatuses(new Set()), className: `px-4 py-2 rounded-full text-sm font-semibold transition ${selectedStatuses.size === 0
                                    ? 'bg-primary text-white'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`, children: "All" }), STATUSES.map(status => {
                                const isSelected = selectedStatuses.has(status.value);
                                return (_jsx("button", { onClick: () => {
                                        const newSelected = new Set(selectedStatuses);
                                        if (isSelected) {
                                            newSelected.delete(status.value);
                                        }
                                        else {
                                            newSelected.add(status.value);
                                        }
                                        setSelectedStatuses(newSelected);
                                    }, className: `px-4 py-2 rounded-full text-sm font-semibold transition ${isSelected
                                        ? `${getStatusColor(status.label)} ring-2 ring-offset-2`
                                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`, children: status.label }, status.value));
                            })] }), _jsxs("p", { className: "text-xs text-gray-500 mt-3", children: ["Showing ", filteredRepairs.length, " of ", repairs.length, " repairs", selectedStatuses.size > 0 && ` (${selectedStatuses.size} status${selectedStatuses.size !== 1 ? 'es' : ''} selected)`] })] }), _jsx("div", { className: "bg-white rounded-lg shadow-lg overflow-hidden", children: loading ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "Loading repairs..." })) : filteredRepairs.length === 0 ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: selectedStatuses.size > 0 ? `No repairs with selected statuses` : 'No repairs yet' })) : (_jsxs("table", { className: "w-full", children: [_jsx("thead", { className: "bg-primary text-white", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left", children: "Customer" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Boat" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Description" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Status" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Total" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Job #" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Actions" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-200", children: filteredRepairs.map(repair => (_jsxs("tr", { className: "hover:bg-gray-50", children: [_jsx("td", { className: "px-6 py-3 font-semibold", children: repair.customer?.name || 'Unknown' }), _jsx("td", { className: "px-6 py-3", children: repair.boat?.name || 'Unknown' }), _jsx("td", { className: "px-6 py-3 max-w-md truncate text-gray-700", children: repair.description }), _jsx("td", { className: "px-6 py-3", children: _jsx("span", { className: `px-3 py-1 rounded-full text-sm font-semibold ${getStatusColor(repair.status)}`, children: repair.status }) }), _jsxs("td", { className: "px-6 py-3 font-semibold", children: ["$", repair.total.toFixed(2)] }), _jsx("td", { className: "px-6 py-3 text-sm text-gray-600", children: repair.job_number }), _jsxs("td", { className: "px-6 py-3 space-x-2", children: [_jsx("button", { onClick: () => navigate(`/repairs/${repair.id}`), className: "px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm", children: "Edit" }), _jsx("button", { onClick: () => handleGenerateInvoice(repair.id, repair.job_number), className: "px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 text-sm", children: "Invoice" })] })] }, repair.id))) })] })) })] }));
}
