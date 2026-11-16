import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { customerAPI } from '../api';
export default function Customers() {
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        type: 'INDIVIDUAL',
        email: '',
        phone: '',
        address: '',
        city: '',
        state: '',
        zip_code: '',
    });
    useEffect(() => {
        loadCustomers();
    }, []);
    const loadCustomers = async () => {
        try {
            const res = await customerAPI.list();
            setCustomers(res.data);
        }
        catch (err) {
            console.error('Error loading customers:', err);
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
            await customerAPI.create(formData);
            setFormData({
                name: '',
                type: 'INDIVIDUAL',
                email: '',
                phone: '',
                address: '',
                city: '',
                state: '',
                zip_code: '',
            });
            setShowForm(false);
            loadCustomers();
        }
        catch (err) {
            console.error('Error creating customer:', err);
            alert('Error creating customer');
        }
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: "Customers" }), _jsx("button", { onClick: () => setShowForm(!showForm), className: "bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90", children: showForm ? 'Cancel' : 'Add Customer' })] }), showForm && (_jsxs("div", { className: "bg-white rounded-lg shadow-lg p-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "New Customer" }), _jsxs("form", { onSubmit: handleSubmit, className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsx("input", { type: "text", name: "name", placeholder: "Name", value: formData.name, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { name: "type", value: formData.type, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "INDIVIDUAL", children: "Individual" }), _jsx("option", { value: "SHOP", children: "Shop" })] }), _jsx("input", { type: "email", name: "email", placeholder: "Email", value: formData.email, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "tel", name: "phone", placeholder: "Phone", value: formData.phone, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "address", placeholder: "Address", value: formData.address, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "city", placeholder: "City", value: formData.city, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "state", placeholder: "State", value: formData.state, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "zip_code", placeholder: "ZIP Code", value: formData.zip_code, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }), _jsx("button", { type: "submit", className: "w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Create Customer" })] })] })), _jsx("div", { className: "bg-white rounded-lg shadow-lg overflow-hidden", children: loading ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "Loading customers..." })) : customers.length === 0 ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "No customers yet" })) : (_jsxs("table", { className: "w-full", children: [_jsx("thead", { className: "bg-primary text-white", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left", children: "Name" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Type" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Email" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Phone" }), _jsx("th", { className: "px-6 py-3 text-left", children: "City" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-200", children: customers.map(customer => (_jsxs("tr", { className: "hover:bg-gray-50", children: [_jsx("td", { className: "px-6 py-3", children: customer.name }), _jsx("td", { className: "px-6 py-3", children: customer.type }), _jsx("td", { className: "px-6 py-3", children: customer.email || '-' }), _jsx("td", { className: "px-6 py-3", children: customer.phone || '-' }), _jsx("td", { className: "px-6 py-3", children: customer.city || '-' })] }, customer.id))) })] })) })] }));
}
