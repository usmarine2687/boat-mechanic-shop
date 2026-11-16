import React, { useState, useEffect } from 'react';
import { repairAPI } from '../api';

interface RepairStats {
  total_repairs: number;
  pending_repairs: number;
  completed_today: number;
  total_revenue: number;
}

export default function Dashboard() {
  const [stats, setStats] = useState<RepairStats>({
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
        
        const completed_today = repairs.filter((r: any) => 
          r.completed_at && new Date(r.completed_at).toDateString() === today
        ).length;
        
        const total_revenue = repairs.reduce((sum: number, r: any) => sum + (r.total || 0), 0);
        
        setStats({
          total_repairs: repairs.length,
          pending_repairs: repairs.filter((r: any) => r.status === 'pending').length,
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

  return (
    <div className="space-y-8">
      <h1 className="text-4xl font-bold text-primary">Dashboard</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((card, idx) => (
          <div key={idx} className={`${card.color} text-white rounded-lg shadow-lg p-6`}>
            <h3 className="text-gray-100 text-sm font-medium">{card.title}</h3>
            <p className="text-3xl font-bold mt-2">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow-lg p-6">
        <h2 className="text-2xl font-bold text-primary mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <a href="/customers" className="block p-4 bg-blue-50 hover:bg-blue-100 rounded-lg text-center">
            <p className="text-lg font-semibold text-primary">Add Customer</p>
          </a>
          <a href="/boats" className="block p-4 bg-green-50 hover:bg-green-100 rounded-lg text-center">
            <p className="text-lg font-semibold text-primary">Register Boat</p>
          </a>
          <a href="/repairs/new" className="block p-4 bg-purple-50 hover:bg-purple-100 rounded-lg text-center">
            <p className="text-lg font-semibold text-primary">Create Repair</p>
          </a>
        </div>
      </div>
    </div>
  );
}
