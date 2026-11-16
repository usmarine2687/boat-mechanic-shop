import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { repairAPI, boatAPI, customerAPI, engineAPI, partAPI } from '../api';
import { useNavigate, useParams } from 'react-router-dom';
const LABOR_RATES = {
    'INBOARD': 120,
    'STERNDRIVE': 120,
    'PWC': 120,
    'OUTBOARD': 100,
};
export default function RepairForm() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(!!id);
    const [customers, setCustomers] = useState([]);
    const [boats, setBoats] = useState([]);
    const [engines, setEngines] = useState([]);
    const [parts, setParts] = useState([]);
    const [selectedParts, setSelectedParts] = useState([]);
    const [formData, setFormData] = useState({
        customer_id: '',
        boat_id: '',
        engine_id: '',
        description: '',
        status: 'OPEN',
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
    const [newCustomer, setNewCustomer] = useState({ name: '', type: 'INDIVIDUAL', contact_info: '' });
    const [newBoat, setNewBoat] = useState({ name: '', registration_number: '', owner_id: '', boat_type: '' });
    const [newEngine, setNewEngine] = useState({ serial_number: '', engine_type: 'INBOARD', horsepower: '', current_owner: '' });
    const [newPart, setNewPart] = useState({
        part_number: '',
        name: '',
        description: '',
        category: '',
        unit_cost: '',
        selling_price: '',
        quantity_in_stock: '0'
    });
    useEffect(() => {
        loadReferenceData();
        if (id) {
            loadRepair();
        }
    }, [id]);
    const loadReferenceData = async () => {
        try {
            const [customersRes, boatsRes, enginesRes, partsRes] = await Promise.all([
                customerAPI.list(),
                boatAPI.list(),
                engineAPI.list(),
                partAPI.list(),
            ]);
            setCustomers(customersRes.data);
            setBoats(boatsRes.data);
            setEngines(enginesRes.data);
            setParts(partsRes.data);
        }
        catch (err) {
            console.error('Error loading reference data:', err);
        }
    };
    const loadRepair = async () => {
        try {
            const res = await repairAPI.get(parseInt(id));
            const repair = res.data;
            setFormData({
                customer_id: repair.customer_id,
                boat_id: repair.boat_id,
                engine_id: repair.engine_id || '',
                description: repair.description,
                status: repair.status,
                labor_hours: repair.labor_hours || '',
                labor_rate: repair.labor_rate || '',
                tax_rate: repair.tax_rate,
                notes: repair.notes || '',
            });
            // Map parts to selected parts
            if (repair.parts && repair.parts.length > 0) {
                const selected = repair.parts.map((part) => ({
                    part_id: part.id,
                    quantity: 1,
                    unit_price: part.selling_price,
                }));
                setSelectedParts(selected);
            }
        }
        catch (err) {
            console.error('Error loading repair:', err);
            alert('Error loading repair');
        }
        finally {
            setLoading(false);
        }
    };
    const handleInputChange = (e) => {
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
            const res = await customerAPI.create(newCustomer);
            setCustomers([...customers, res.data]);
            setFormData(prev => ({ ...prev, customer_id: res.data.id }));
            setNewCustomer({ name: '', type: 'INDIVIDUAL', contact_info: '' });
            setShowCustomerModal(false);
        }
        catch (err) {
            alert('Error creating customer');
        }
    };
    const createBoat = async () => {
        try {
            const res = await boatAPI.create({
                ...newBoat,
                owner_id: parseInt(newBoat.owner_id),
            });
            setBoats([...boats, res.data]);
            setFormData(prev => ({ ...prev, boat_id: res.data.id }));
            setNewBoat({ name: '', registration_number: '', owner_id: '', boat_type: '' });
            setShowBoatModal(false);
        }
        catch (err) {
            alert('Error creating boat');
        }
    };
    const createEngine = async () => {
        try {
            const res = await engineAPI.create(newEngine);
            setEngines([...engines, res.data]);
            setFormData(prev => ({
                ...prev,
                engine_id: res.data.id,
                labor_rate: String(LABOR_RATES[res.data.engine_type] || 100)
            }));
            setNewEngine({ serial_number: '', engine_type: 'INBOARD', horsepower: '', current_owner: '' });
            setShowEngineModal(false);
        }
        catch (err) {
            alert('Error creating engine');
        }
    };
    const createPart = async () => {
        try {
            const res = await partAPI.create({
                part_number: newPart.part_number,
                name: newPart.name,
                description: newPart.description,
                category: newPart.category,
                unit_cost: parseFloat(newPart.unit_cost),
                selling_price: parseFloat(newPart.selling_price),
                quantity_in_stock: parseInt(newPart.quantity_in_stock),
                reorder_level: 5,
            });
            setParts([...parts, res.data]);
            addPart(String(res.data.id));
            setNewPart({ part_number: '', name: '', description: '', category: '', unit_cost: '', selling_price: '', quantity_in_stock: '0' });
            setShowPartModal(false);
        }
        catch (err) {
            console.error('Error creating part:', err);
            alert('Error creating part');
        }
    };
    const addPart = (partId) => {
        const part = parts.find(p => p.id === parseInt(partId));
        if (part && !selectedParts.find(sp => sp.part_id === part.id)) {
            setSelectedParts([...selectedParts, {
                    part_id: part.id,
                    quantity: 1,
                    unit_price: part.selling_price,
                }]);
        }
    };
    const removePart = (partId) => {
        setSelectedParts(selectedParts.filter(sp => sp.part_id !== partId));
    };
    const updatePartQuantity = (partId, quantity) => {
        setSelectedParts(selectedParts.map(sp => sp.part_id === partId ? { ...sp, quantity } : sp));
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
    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const repairData = {
                ...formData,
                customer_id: parseInt(formData.customer_id),
                boat_id: parseInt(formData.boat_id),
                engine_id: formData.engine_id ? parseInt(formData.engine_id) : null,
                labor_hours: formData.labor_hours ? parseFloat(formData.labor_hours) : null,
                labor_rate: formData.labor_rate ? parseFloat(formData.labor_rate) : null,
                tax_rate: parseFloat(formData.tax_rate),
                parts: selectedParts,
            };
            if (id) {
                await repairAPI.update(parseInt(id), repairData);
            }
            else {
                await repairAPI.create(repairData);
            }
            navigate('/repairs');
        }
        catch (err) {
            console.error('Error saving repair:', err);
            alert('Error saving repair');
        }
    };
    const totals = calculateTotals();
    const filteredBoats = boats.filter(b => b.owner_id === parseInt(formData.customer_id || '0'));
    if (loading)
        return _jsx("p", { children: "Loading..." });
    return (_jsxs("div", { className: "space-y-6", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: id ? 'Edit Repair' : 'Create New Repair' }), _jsx("div", { className: "bg-white rounded-lg shadow-lg p-6", children: _jsxs("form", { onSubmit: handleSubmit, className: "space-y-6", children: [_jsxs("div", { className: "border-b pb-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Job Details" }), _jsxs("div", { className: "mb-4", children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Customer" }), _jsxs("div", { className: "flex gap-2", children: [_jsxs("select", { name: "customer_id", value: formData.customer_id, onChange: handleInputChange, required: true, className: "flex-1 px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "Select Customer" }), customers.map(c => (_jsx("option", { value: c.id, children: c.name }, c.id)))] }), _jsx("button", { type: "button", onClick: () => setShowCustomerModal(true), className: "px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90", children: "+ New" })] })] }), _jsxs("div", { className: "mb-4", children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Boat" }), _jsxs("div", { className: "flex gap-2", children: [_jsxs("select", { name: "boat_id", value: formData.boat_id, onChange: handleInputChange, required: true, className: "flex-1 px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "Select Boat" }), filteredBoats.map(b => (_jsxs("option", { value: b.id, children: [b.registration_number, " - ", b.name] }, b.id)))] }), _jsx("button", { type: "button", onClick: () => setShowBoatModal(true), disabled: !formData.customer_id, className: "px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90 disabled:opacity-50 disabled:cursor-not-allowed", children: "+ New" })] })] }), _jsxs("div", { className: "mb-4", children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Engine (Optional)" }), _jsxs("div", { className: "flex gap-2", children: [_jsxs("select", { name: "engine_id", value: formData.engine_id, onChange: handleInputChange, className: "flex-1 px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "No Engine" }), engines.map(e => (_jsxs("option", { value: e.id, children: [e.serial_number, " - ", e.engine_type] }, e.id)))] }), _jsx("button", { type: "button", onClick: () => setShowEngineModal(true), className: "px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90", children: "+ New" })] })] }), _jsxs("div", { className: "mb-4", children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Status" }), _jsxs("select", { name: "status", value: formData.status, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "OPEN", children: "Open" }), _jsx("option", { value: "IN_PROGRESS", children: "In Progress" }), _jsx("option", { value: "AWAITING_PARTS", children: "Awaiting Parts" }), _jsx("option", { value: "AWAITING_CUSTOMER", children: "Awaiting Customer" }), _jsx("option", { value: "AWAITING_WELDER", children: "Awaiting Welder" }), _jsx("option", { value: "AWAITING_PAYMENT", children: "Awaiting Payment" }), _jsx("option", { value: "AWAITING_PICKUP", children: "Awaiting Pickup" }), _jsx("option", { value: "COMPLETE", children: "Complete" })] })] })] }), _jsxs("div", { className: "border-b pb-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Description" }), _jsx("textarea", { name: "description", placeholder: "Detailed repair description", value: formData.description, onChange: handleInputChange, required: true, rows: 4, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("textarea", { name: "notes", placeholder: "Additional notes (optional)", value: formData.notes, onChange: handleInputChange, rows: 2, className: "w-full px-3 py-2 border border-gray-300 rounded-lg mt-4" })] }), _jsxs("div", { className: "border-b pb-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Parts" }), _jsxs("div", { className: "mb-4 flex gap-2", children: [_jsxs("select", { onChange: (e) => {
                                                addPart(e.target.value);
                                                e.target.value = '';
                                            }, className: "flex-1 px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "", children: "Add Part to Job" }), parts.map(p => (_jsxs("option", { value: p.id, children: [p.name, " ($", p.selling_price.toFixed(2), ")"] }, p.id)))] }), _jsx("button", { type: "button", onClick: () => setShowPartModal(true), className: "px-3 py-2 bg-secondary text-white rounded-lg hover:bg-opacity-90", children: "+ New Part" })] }), selectedParts.length > 0 && (_jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b", children: [_jsx("th", { className: "text-left py-2", children: "Part" }), _jsx("th", { className: "text-center py-2", children: "Qty" }), _jsx("th", { className: "text-right py-2", children: "Price" }), _jsx("th", { className: "text-right py-2", children: "Total" }), _jsx("th", { className: "text-center py-2", children: "Remove" })] }) }), _jsx("tbody", { children: selectedParts.map(sp => {
                                                const part = parts.find(p => p.id === sp.part_id);
                                                return (_jsxs("tr", { className: "border-b", children: [_jsx("td", { className: "py-2", children: part?.name }), _jsx("td", { className: "text-center", children: _jsx("input", { type: "number", min: "1", value: sp.quantity, onChange: (e) => updatePartQuantity(sp.part_id, parseInt(e.target.value)), className: "w-12 px-2 py-1 border rounded" }) }), _jsxs("td", { className: "text-right", children: ["$", sp.unit_price.toFixed(2)] }), _jsxs("td", { className: "text-right", children: ["$", (sp.quantity * sp.unit_price).toFixed(2)] }), _jsx("td", { className: "text-center", children: _jsx("button", { type: "button", onClick: () => removePart(sp.part_id), className: "text-red-500 hover:text-red-700", children: "\u2715" }) })] }, sp.part_id));
                                            }) })] }))] }), _jsxs("div", { className: "border-b pb-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Labor" }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Hours" }), _jsx("input", { type: "number", step: "0.5", name: "labor_hours", placeholder: "Labor hours", value: formData.labor_hours, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Rate ($/hr)" }), _jsx("input", { type: "number", step: "0.01", name: "labor_rate", placeholder: "Labor rate", value: formData.labor_rate, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] })] })] }), _jsxs("div", { className: "border-b pb-6", children: [_jsx("h2", { className: "text-2xl font-bold mb-4", children: "Totals" }), _jsx("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-semibold mb-2", children: "Tax Rate (%)" }), _jsx("input", { type: "number", step: "0.1", name: "tax_rate", value: formData.tax_rate, onChange: handleInputChange, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }) }), _jsxs("div", { className: "mt-6 space-y-2 bg-gray-50 p-4 rounded-lg", children: [_jsxs("div", { className: "flex justify-between", children: [_jsx("span", { children: "Parts Subtotal:" }), _jsxs("span", { children: ["$", totals.partsSubtotal] })] }), _jsxs("div", { className: "flex justify-between", children: [_jsx("span", { children: "Labor Subtotal:" }), _jsxs("span", { children: ["$", totals.laborSubtotal] })] }), _jsxs("div", { className: "border-t pt-2 flex justify-between", children: [_jsx("span", { children: "Subtotal:" }), _jsxs("span", { children: ["$", totals.subtotal] })] }), _jsxs("div", { className: "flex justify-between", children: [_jsxs("span", { children: ["Tax (", formData.tax_rate, "%):"] }), _jsxs("span", { children: ["$", totals.tax] })] }), _jsxs("div", { className: "border-t pt-2 flex justify-between text-lg font-bold", children: [_jsx("span", { children: "TOTAL:" }), _jsxs("span", { children: ["$", totals.total] })] })] })] }), _jsxs("div", { className: "flex gap-4", children: [_jsx("button", { type: "submit", className: "flex-1 bg-primary text-white py-3 rounded-lg hover:bg-opacity-90 font-semibold", children: id ? 'Update Repair' : 'Create Repair' }), _jsx("button", { type: "button", onClick: () => navigate('/repairs'), className: "flex-1 bg-gray-300 text-gray-800 py-3 rounded-lg hover:bg-gray-400 font-semibold", children: "Cancel" })] })] }) }), showCustomerModal && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsxs("div", { className: "bg-white rounded-lg p-6 w-96", children: [_jsx("h3", { className: "text-xl font-bold mb-4", children: "Create New Customer" }), _jsxs("div", { className: "space-y-4", children: [_jsx("input", { type: "text", placeholder: "Customer Name", value: newCustomer.name, onChange: (e) => setNewCustomer({ ...newCustomer, name: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { value: newCustomer.type, onChange: (e) => setNewCustomer({ ...newCustomer, type: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "INDIVIDUAL", children: "Individual" }), _jsx("option", { value: "SHOP", children: "Shop" })] }), _jsx("input", { type: "text", placeholder: "Contact Info", value: newCustomer.contact_info, onChange: (e) => setNewCustomer({ ...newCustomer, contact_info: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }), _jsxs("div", { className: "flex gap-4 mt-6", children: [_jsx("button", { onClick: createCustomer, className: "flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Create" }), _jsx("button", { onClick: () => setShowCustomerModal(false), className: "flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400", children: "Cancel" })] })] }) })), showBoatModal && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsxs("div", { className: "bg-white rounded-lg p-6 w-96", children: [_jsx("h3", { className: "text-xl font-bold mb-4", children: "Create New Boat" }), _jsxs("div", { className: "space-y-4", children: [_jsx("input", { type: "text", placeholder: "Boat Name", value: newBoat.name, onChange: (e) => setNewBoat({ ...newBoat, name: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", placeholder: "Registration Number", value: newBoat.registration_number, onChange: (e) => setNewBoat({ ...newBoat, registration_number: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", placeholder: "Boat Type", value: newBoat.boat_type, onChange: (e) => setNewBoat({ ...newBoat, boat_type: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "hidden", value: formData.customer_id, onChange: (e) => setNewBoat({ ...newBoat, owner_id: e.target.value }) })] }), _jsxs("div", { className: "flex gap-4 mt-6", children: [_jsx("button", { onClick: createBoat, className: "flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Create" }), _jsx("button", { onClick: () => setShowBoatModal(false), className: "flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400", children: "Cancel" })] })] }) })), showEngineModal && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsxs("div", { className: "bg-white rounded-lg p-6 w-96", children: [_jsx("h3", { className: "text-xl font-bold mb-4", children: "Create New Engine" }), _jsxs("div", { className: "space-y-4", children: [_jsx("input", { type: "text", placeholder: "Serial Number", value: newEngine.serial_number, onChange: (e) => setNewEngine({ ...newEngine, serial_number: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsxs("select", { value: newEngine.engine_type, onChange: (e) => setNewEngine({ ...newEngine, engine_type: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg", children: [_jsx("option", { value: "INBOARD", children: "Inboard" }), _jsx("option", { value: "OUTBOARD", children: "Outboard" }), _jsx("option", { value: "STERNDRIVE", children: "Sterndrive" }), _jsx("option", { value: "PWC", children: "PWC" })] }), _jsx("input", { type: "number", placeholder: "Horsepower", value: newEngine.horsepower, onChange: (e) => setNewEngine({ ...newEngine, horsepower: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", placeholder: "Current Owner", value: newEngine.current_owner, onChange: (e) => setNewEngine({ ...newEngine, current_owner: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }), _jsxs("div", { className: "flex gap-4 mt-6", children: [_jsx("button", { onClick: createEngine, className: "flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Create" }), _jsx("button", { onClick: () => setShowEngineModal(false), className: "flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400", children: "Cancel" })] })] }) })), showPartModal && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsxs("div", { className: "bg-white rounded-lg p-6 w-96 max-h-96 overflow-y-auto", children: [_jsx("h3", { className: "text-xl font-bold mb-4", children: "Create New Part" }), _jsxs("div", { className: "space-y-4", children: [_jsx("input", { type: "text", placeholder: "Part Number", value: newPart.part_number, onChange: (e) => setNewPart({ ...newPart, part_number: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", placeholder: "Part Name", value: newPart.name, onChange: (e) => setNewPart({ ...newPart, name: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("textarea", { placeholder: "Description", value: newPart.description, onChange: (e) => setNewPart({ ...newPart, description: e.target.value }), rows: 2, className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "text", placeholder: "Category", value: newPart.category, onChange: (e) => setNewPart({ ...newPart, category: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", step: "0.01", placeholder: "Unit Cost", value: newPart.unit_cost, onChange: (e) => setNewPart({ ...newPart, unit_cost: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", step: "0.01", placeholder: "Selling Price", value: newPart.selling_price, onChange: (e) => setNewPart({ ...newPart, selling_price: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" }), _jsx("input", { type: "number", placeholder: "Quantity In Stock", value: newPart.quantity_in_stock, onChange: (e) => setNewPart({ ...newPart, quantity_in_stock: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg" })] }), _jsxs("div", { className: "flex gap-4 mt-6", children: [_jsx("button", { onClick: createPart, className: "flex-1 bg-primary text-white py-2 rounded-lg hover:bg-opacity-90", children: "Create" }), _jsx("button", { onClick: () => setShowPartModal(false), className: "flex-1 bg-gray-300 text-gray-800 py-2 rounded-lg hover:bg-gray-400", children: "Cancel" })] })] }) }))] }));
}
