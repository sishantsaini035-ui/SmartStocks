import React, { useEffect, useState } from 'react';
import {
  Package, Boxes, DollarSign, AlertTriangle, XCircle, ShoppingBag, TrendingUp
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { Link } from 'react-router-dom';
import { api, formatCurrency } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatCard, LoadingSpinner, StockBadge } from '../components/UI';

const PIE_COLORS = ['#2563EB', '#0F172A', '#10B981', '#F59E0B', '#6366F1', '#EC4899'];

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard')
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner text="Loading dashboard..." />;
  if (!data) return null;

  const { summary, monthlySales, categoryDistribution, lowStockProducts, recentSales, recentInventoryUpdates } = data;
  const currency = user?.currency || 'USD';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dashboard Overview</h2>
          <p className="text-sm text-slate-500">Real-time inventory, sales, and reorder insights</p>
        </div>
        <div className="flex gap-2">
          <Link to="/sales" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
            + New Sale
          </Link>
          <Link to="/reorder" className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors">
            Reorder Plan
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Products" value={summary.total_products} icon={Package} color="blue" />
        <StatCard title="Total Stock Qty" value={summary.total_stock_quantity} icon={Boxes} color="navy" />
        <StatCard title="Inventory Value" value={formatCurrency(summary.total_inventory_value, currency)} icon={DollarSign} color="purple" />
        <StatCard title="Total Sales" value={formatCurrency(summary.total_sales_amount, currency)} subtitle={`${summary.total_sales_count} orders`} icon={ShoppingBag} color="green" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Estimated Profit" value={formatCurrency(summary.total_estimated_profit, currency)} icon={TrendingUp} color="green" />
        <StatCard title="Low Stock Products" value={summary.low_stock_count} icon={AlertTriangle} color="orange" />
        <StatCard title="Out-of-Stock Products" value={summary.out_of_stock_count} icon={XCircle} color="red" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Monthly Sales & Profit</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="revenue" name="Revenue" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Category Distribution</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryDistribution}
                  dataKey="total_stock"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {categoryDistribution.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Low Stock */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Low-Stock Alerts</h3>
            <Link to="/reorder" className="text-xs font-medium text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {lowStockProducts.length === 0 ? (
              <p className="text-sm text-slate-500">All products are well-stocked.</p>
            ) : (
              lowStockProducts.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500">SKU: {p.sku} · Min: {p.min_stock_level}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-900">{p.current_stock} left</p>
                    <StockBadge current={p.current_stock} min={p.min_stock_level} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Sales */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Recent Sales</h3>
            <Link to="/sales" className="text-xs font-medium text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {recentSales.length === 0 ? (
              <p className="text-sm text-slate-500">No sales recorded yet.</p>
            ) : (
              recentSales.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-slate-800 truncate">{s.invoice_number}</p>
                    <p className="text-xs text-slate-500 truncate">{s.customer_name} · {s.payment_method}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-900">{formatCurrency(s.total_amount, currency)}</p>
                    <p className="text-xs text-emerald-600">+{formatCurrency(s.total_profit, currency)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Inventory Updates */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Recent Stock Updates</h3>
            <Link to="/inventory" className="text-xs font-medium text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {recentInventoryUpdates.length === 0 ? (
              <p className="text-sm text-slate-500">No inventory updates yet.</p>
            ) : (
              recentInventoryUpdates.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-slate-800 truncate">{t.product_name}</p>
                    <p className="text-xs text-slate-500 truncate">{t.reason || t.transaction_type}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      t.transaction_type === 'STOCK_IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}>
                      {t.transaction_type === 'STOCK_IN' ? '+' : '-'}{t.quantity}
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">Bal: {t.new_stock}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
