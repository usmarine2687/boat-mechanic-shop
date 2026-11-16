import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { boatAPI, customerAPI } from '../api';
export default function Boats() {
    const [boats, setBoats] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [formData, setFormData] = useState({
        registration_number: '',
        name: '',
        make: '',
        model: '',
        year: new Date().getFullYear(),
        owner_id: '',
    });
    useEffect(() => {
        loadBoats();
        loadCustomers();
    }, []);
    const loadBoats = async () => {
        try {
            const res = await boatAPI.list();
            setBoats(res.data);
        }
        catch (err) {
            console.error('Error loading boats:', err);
        }
        finally {
            setLoading(false);
        }
    };
    const loadCustomers = async () => {
        try {
            const res = await customerAPI.list();
            setCustomers(res.data);
        }
        catch (err) {
            console.error('Error loading customers:', err);
        }
    };
    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value === 'year' ? parseInt(value) : value }));
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            await boatAPI.create({
                ...formData,
                owner_id: parseInt(formData.owner_id),
            });
            setFormData({
                registration_number: '',
                name: '',
                make: '',
                model: '',
                year: new Date().getFullYear(),
                owner_id: '',
            });
            setShowForm(false);
            loadBoats();
        }
        catch (err) {
            console.error('Error creating boat:', err);
            alert('Error creating boat');
        }
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: "Boats" }), _jsx("button", { onClick: () => setShowForm(!showForm), className: "bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90", children: showForm ? 'Cancel' : 'Register Boat' })] }), showForm && (_jsxs("div", { className: "bg-white rounded-lg shadow-lg p-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Register New Boat" }), _jsxs("form", { onSubmit: handleSubmit, className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsx("input", { type: "text", name: "registration_number", placeholder: "Registration Number", value: formData.registration_number, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "name", placeholder: "Boat Name", value: formData.name, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "make", placeholder: "Make", value: formData.make, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "model", placeholder: "Model", value: formData.model, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", name: "year", placeholder: "Year", value: formData.year, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { name: "owner_id", value: formData.owner_id, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "Select Owner" }), customers.map(c => (_jsx("option", { value: c.id, children: c.name }, c.id)))] })] }), _jsx("button", { type: "submit", className: "w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Register Boat" })] })] })), _jsx("div", { className: "bg-white rounded-lg shadow-lg overflow-hidden", children: loading ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "Loading boats..." })) : boats.length === 0 ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "No boats registered yet" })) : (_jsxs("table", { className: "w-full", children: [_jsx("thead", { className: "bg-primary text-white", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left", children: "Registration" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Name" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Make/Model" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Year" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-200", children: boats.map(boat => (_jsxs("tr", { className: "hover:bg-gray-50", children: [_jsx("td", { className: "px-6 py-3 font-semibold", children: boat.registration_number }), _jsx("td", { className: "px-6 py-3", children: boat.name || '-' }), _jsx("td", { className: "px-6 py-3", children: boat.make && boat.model ? `${boat.make} ${boat.model}` : '-' }), _jsx("td", { className: "px-6 py-3", children: boat.year || '-' })] }, boat.id))) })] })) })] }));
}
