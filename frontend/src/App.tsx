import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';
import { ErrorBoundary } from './components/ErrorBoundary';

// Pages
import Dashboard from './pages/Dashboard';
import Customers from './pages/Customers';
import Boats from './pages/Boats';
import Engines from './pages/Engines';
import Parts from './pages/Parts';
import Repairs from './pages/Repairs';
import RepairForm from './pages/RepairForm';

function App() {
  return (
    <ErrorBoundary>
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <div className="min-h-screen bg-gray-100">
          {/* Navigation */}
          <nav className="bg-primary text-white shadow-lg">
            <div className="container mx-auto px-4 py-4">
              <div className="flex items-center justify-between">
                <Link to="/" className="text-2xl font-bold">
                  ⚙️ Boat Mechanic Shop
                </Link>
                <ul className="flex space-x-6">
                  <li><Link to="/" className="hover:text-gray-300">Dashboard</Link></li>
                  <li><Link to="/customers" className="hover:text-gray-300">Customers</Link></li>
                  <li><Link to="/boats" className="hover:text-gray-300">Boats</Link></li>
                  <li><Link to="/engines" className="hover:text-gray-300">Engines</Link></li>
                  <li><Link to="/parts" className="hover:text-gray-300">Parts</Link></li>
                  <li><Link to="/repairs" className="hover:text-gray-300">Repairs</Link></li>
                </ul>
              </div>
            </div>
          </nav>

          {/* Routes */}
          <main className="container mx-auto px-4 py-8">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/boats" element={<Boats />} />
              <Route path="/engines" element={<Engines />} />
              <Route path="/parts" element={<Parts />} />
              <Route path="/repairs" element={<Repairs />} />
              <Route path="/repairs/new" element={<RepairForm />} />
              <Route path="/repairs/:id" element={<RepairForm />} />
            </Routes>
          </main>
        </div>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
