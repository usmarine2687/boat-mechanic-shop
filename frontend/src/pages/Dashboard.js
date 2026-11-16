import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { repairAPI } from '../api';
export default function Dashboard() {
    const [stats, setStats] = useState({
        total_repairs: 0,
        pending_repairs: 0,
        completed_today: 0,
        total_revenue: 0,
    });
    useEffect(() => {
        // Load recent repairs to calculate stats
        repairAPI.list(0, 1000)
            .then(res => {
            const repairs = res.data;
            const today = new Date().toDateString();
            const completed_today = repairs.filter((r) => r.completed_at && new Date(r.completed_at).toDateString() === today).length;
            const total_revenue = repairs.reduce((sum, r) => sum + (r.total || 0), 0);
            setStats({
                total_repairs: repairs.length,
                pending_repairs: repairs.filter((r) => r.status === 'pending').length,
                completed_today,
                total_revenue,
            });
        })
            .catch(err => console.error('Error loading repairs:', err));
    }, []);
    const statCards = [
        {
            title: 'Total Repairs',
            value: stats.total_repairs,
            color: 'bg-blue-500',
        },
        {
            title: 'Pending',
            value: stats.pending_repairs,
            color: 'bg-yellow-500',
        },
        {
            title: 'Completed Today',
            value: stats.completed_today,
            color: 'bg-green-500',
        },
        {
            title: 'Total Revenue',
            value: `$${stats.total_revenue.toFixed(2)}`,
            color: 'bg-purple-500',
        },
    ];
    return (_jsxs("div", { className: "space-y-8", children: [_jsx("h1", { className: "text-4xl font-bold text-primary", children: "Dashboard" }), _jsx("div", { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6", children: statCards.map((card, idx) => (_jsxs("div", { className: `${card.color} text-white rounded-lg shadow-lg p-6`, children: [_jsx("h3", { className: "text-gray-100 text-sm font-medium", children: card.title }), _jsx("p", { className: "text-3xl font-bold mt-2", children: card.value })] }, idx))) }), _jsxs("div", { className: "bg-white rounded-lg shadow-lg p-6", children: [_jsx("h2", { className: "text-2xl font-bold text-primary mb-4", children: "Quick Actions" }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-3 gap-4", children: [_jsx("a", { href: "/customers", className: "block p-4 bg-blue-50 hover:bg-blue-100 rounded-lg text-center", children: _jsx("p", { className: "text-lg font-semibold text-primary", children: "Add Customer" }) }), _jsx("a", { href: "/boats", className: "block p-4 bg-green-50 hover:bg-green-100 rounded-lg text-center", children: _jsx("p", { className: "text-lg font-semibold text-primary", children: "Register Boat" }) }), _jsx("a", { href: "/repairs/new", className: "block p-4 bg-purple-50 hover:bg-purple-100 rounded-lg text-center", children: _jsx("p", { className: "text-lg font-semibold text-primary", children: "Create Repair" }) })] })] })] }));
}
