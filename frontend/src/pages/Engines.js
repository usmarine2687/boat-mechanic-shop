import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { engineAPI, boatAPI } from '../api';
export default function Engines() {
    const [engines, setEngines] = useState([]);
    const [boats, setBoats] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [formData, setFormData] = useState({
        serial_number: '',
        engine_type: 'INBOARD',
        make: '',
        model: '',
        horsepower: '',
        current_boat_id: '',
    });
    useEffect(() => {
        loadEngines();
        loadBoats();
    }, []);
    const loadEngines = async () => {
        try {
            const res = await engineAPI.list();
            setEngines(res.data);
        }
        catch (err) {
            console.error('Error loading engines:', err);
        }
        finally {
            setLoading(false);
        }
    };
    const loadBoats = async () => {
        try {
            const res = await boatAPI.list();
            setBoats(res.data);
        }
        catch (err) {
            console.error('Error loading boats:', err);
        }
    };
    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            await engineAPI.create({
                ...formData,
                current_boat_id: formData.current_boat_id ? parseInt(formData.current_boat_id) : null,
                horsepower: formData.horsepower ? parseInt(formData.horsepower) : null,
            });
            setFormData({
                serial_number: '',
                engine_type: 'INBOARD',
                make: '',
                model: '',
                horsepower: '',
                current_boat_id: '',
            });
            setShowForm(false);
            loadEngines();
        }
        catch (err) {
            console.error('Error creating engine:', err);
            alert('Error creating engine');
        }
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex justify-between items-center", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: "Engines" }), _jsx("button", { onClick: () => setShowForm(!showForm), className: "bg-primary text-white px-6 py-2 rounded-lg hover:bg-opacity-90", children: showForm ? 'Cancel' : 'Add Engine' })] }), showForm && (_jsxs("div", { className: "bg-white rounded-lg shadow-lg p-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Register New Engine" }), _jsxs("form", { onSubmit: handleSubmit, className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsx("input", { type: "text", name: "serial_number", placeholder: "Serial Number", value: formData.serial_number, onChange: handleInputChange, required: true, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { name: "engine_type", value: formData.engine_type, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "INBOARD", children: "Inboard" }), _jsx("option", { value: "OUTBOARD", children: "Outboard" }), _jsx("option", { value: "STERNDRIVE", children: "Sterndrive" }), _jsx("option", { value: "PWC", children: "PWC" })] }), _jsx("input", { type: "text", name: "make", placeholder: "Make (e.g., Volvo, Mercruiser, Yamaha)", value: formData.make, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", name: "model", placeholder: "Model", value: formData.model, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", name: "horsepower", placeholder: "Horsepower", value: formData.horsepower, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { name: "current_boat_id", value: formData.current_boat_id, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "Not installed (optional)" }), boats.map(b => (_jsxs("option", { value: b.id, children: [b.registration_number, " - ", b.name] }, b.id)))] })] }), _jsx("button", { type: "submit", className: "w-full bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Register Engine" })] })] })), _jsx("div", { className: "bg-white rounded-lg shadow-lg overflow-hidden", children: loading ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "Loading engines..." })) : engines.length === 0 ? (_jsx("p", { className: "p-6 text-center text-gray-500", children: "No engines registered yet" })) : (_jsxs("table", { className: "w-full", children: [_jsx("thead", { className: "bg-primary text-white", children: _jsxs("tr", { children: [_jsx("th", { className: "px-6 py-3 text-left", children: "Serial Number" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Type" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Make/Model" }), _jsx("th", { className: "px-6 py-3 text-left", children: "HP" }), _jsx("th", { className: "px-6 py-3 text-left", children: "Status" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-200", children: engines.map(engine => (_jsxs("tr", { className: "hover:bg-gray-50", children: [_jsx("td", { className: "px-6 py-3 font-semibold", children: engine.serial_number }), _jsx("td", { className: "px-6 py-3", children: engine.engine_type }), _jsx("td", { className: "px-6 py-3", children: engine.make && engine.model ? `${engine.make} ${engine.model}` : '-' }), _jsx("td", { className: "px-6 py-3", children: engine.horsepower || '-' }), _jsx("td", { className: "px-6 py-3", children: _jsx("span", { className: `px-3 py-1 rounded-full text-sm font-semibold ${engine.status === 'installed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`, children: engine.status }) })] }, engine.id))) })] })) })] }));
}
