import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { partAPI } from '../api';
export default function Parts() {
    const [parts, setParts] = useState([]);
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
        }
        catch (err) {
            console.error('Error loading parts:', err);
        }
        finally {
            setLoading(false);
        }
    };
    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            await partAPI.create({
                ...formData,
                unit_cost: parseFloat(formData.unit_cost),
                selling_price: parseFloat(formData.selling_price),
                quantity_in_stock: parseInt(formData.quantity_in_stock),
                reorder_level: parseInt(formData.reorder_level),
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
        }
        catch (err) {
            console.error('Error creating part:', err);
            alert('Error creating part');
        }
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: "Parts Inventory" }), _jsx("button", { onClick: () => setShowForm(!showForm), className: "bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90", children: showForm ? 'Cancel' : 'Add Part' })] }), showForm && (_jsxs("div", { className: "bg-white rounded-lg shadow-lg p-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Register New Part" }), _jsxs("form", { onSubmit: handleSubmit, className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsx("input", { type: "text", name: "part_number", placeholder: "Part Number", value: formData.part_number, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "name", placeholder: "Part Name", value: formData.name, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { name: "category", value: formData.category, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "Select Category" }), _jsx("option", { children: "Engine" }), _jsx("option", { children: "Electrical" }), _jsx("option", { children: "Steering" }), _jsx("option", { children: "Other" })] }), _jsx("input", { type: "number", step: "0.01", name: "unit_cost", placeholder: "Unit Cost", value: formData.unit_cost, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", step: "0.01", name: "selling_price", placeholder: "Selling Price", value: formData.selling_price, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", name: "quantity_in_stock", placeholder: "Quantity in Stock", value: formData.quantity_in_stock, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", name: "reorder_level", placeholder: "Reorder Level", value: formData.reorder_level, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }), _jsx("button", { type: "submit", className: "w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Register Part" })] })] })), _jsx("div", { className: "bg-white rounded-lg shadow-lg overflow-hidden", children: loading ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "Loading parts..." })) : parts.length === 0 ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "No parts registered yet" })) : (_jsxs("table", { className: "w-full", children: [_jsx("thead", { className: "bg-primary text-white", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left", children: "Part Number" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Name" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Category" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Unit Cost" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Selling Price" }), _jsx("th", { className: "px-6 py-3 text-center", children: "Stock" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-200", children: parts.map(part => (_jsxs("tr", { className: "hover:bg-gray-50", children: [_jsx("td", { className: "px-6 py-3 font-semibold", children: part.part_number }), _jsx("td", { className: "px-6 py-3", children: part.name }), _jsx("td", { className: "px-6 py-3", children: part.category || '-' }), _jsxs("td", { className: "px-6 py-3", children: ["$", part.unit_cost.toFixed(2)] }), _jsxs("td", { className: "px-6 py-3", children: ["$", part.selling_price.toFixed(2)] }), _jsx("td", { className: "px-6 py-3 text-center", children: _jsx("span", { className: part.quantity_in_stock < 5 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800', children: part.quantity_in_stock }) })] }, part.id))) })] })) })] }));
}
