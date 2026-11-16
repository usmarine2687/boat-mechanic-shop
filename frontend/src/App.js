import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';
// Pages
import Dashboard from './pages/Dashboard';
import Customers from './pages/Customers';
import Boats from './pages/Boats';
import Engines from './pages/Engines';
import Parts from './pages/Parts';
import Repairs from './pages/Repairs';
import RepairForm from './pages/RepairForm';
function App() {
    return (_jsx(Router, { future: { v7_startTransition: true, v7_relativeSplatPath: true }, children: _jsxs("div", { className: "min-h-screen bg-gray-100", children: [_jsx("nav", { className: "bg-primary text-white shadow-lg", children: _jsx("div", { className: "container mx-auto px-4 py-4", children: _jsxs("div", { className: "flex items-center justify-between", children: [_jsx(Link, { to: "/", className: "text-2xl font-bold", children: "\u2699\uFE0F Boat Mechanic Shop" }), _jsxs("ul", { className: "flex space-x-6", children: [_jsx("li", { children: _jsx(Link, { to: "/", className: "hover:text-gray-300", children: "Dashboard" }) }), _jsx("li", { children: _jsx(Link, { to: "/customers", className: "hover:text-gray-300", children: "Customers" }) }), _jsx("li", { children: _jsx(Link, { to: "/boats", className: "hover:text-gray-300", children: "Boats" }) }), _jsx("li", { children: _jsx(Link, { to: "/engines", className: "hover:text-gray-300", children: "Engines" }) }), _jsx("li", { children: _jsx(Link, { to: "/parts", className: "hover:text-gray-300", children: "Parts" }) }), _jsx("li", { children: _jsx(Link, { to: "/repairs", className: "hover:text-gray-300", children: "Repairs" }) })] })] }) }) }), _jsx("main", { className: "container mx-auto px-4 py-8", children: _jsxs(Routes, { children: [_jsx(Route, { path: "/", element: _jsx(Dashboard, {}) }), _jsx(Route, { path: "/customers", element: _jsx(Customers, {}) }), _jsx(Route, { path: "/boats", element: _jsx(Boats, {}) }), _jsx(Route, { path: "/engines", element: _jsx(Engines, {}) }), _jsx(Route, { path: "/parts", element: _jsx(Parts, {}) }), _jsx(Route, { path: "/repairs", element: _jsx(Repairs, {}) }), _jsx(Route, { path: "/repairs/new", element: _jsx(RepairForm, {}) }), _jsx(Route, { path: "/repairs/:id", element: _jsx(RepairForm, {}) })] }) })] }) }));
}
export default App;
