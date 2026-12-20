import React, { useEffect, useState } from 'react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { DollarSign, TrendingUp, Archive } from 'lucide-react';
import { api, formatCurrency } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatCard, LoadingSpinner } from '../components/UI';

export default function Analytics() {
  const { user } = useAuth();
  const currency = user?.currency || 'USD';
  const [data, setData] = useState(null);
  const [deadDays, setDeadDays] = useState(user?.dead_stock_days || 30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/analytics?days=${deadDays}`)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [deadDays]);

  if (loading) return <LoadingSpinner text="Analyzing inventory & sales..." />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Advanced Analytics & Dead Stock</h2>
        <p className="text-sm text-slate-500">Sales velocity, product performance, stock movement, and slow-moving inventory</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Inventory Investment" value={formatCurrency(data.totals.total_inventory_investment, currency)} icon={DollarSign} color="blue" />
        <StatCard title="Realized Profit" value={formatCurrency(data.totals.realized_profit, currency)} icon={TrendingUp} color="green" />
        <StatCard title="Dead Stock Items" value={data.deadStock.length} subtitle={`No sales in ${deadDays}+ days`} icon={Archive} color="orange" />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Sales & Profit Trends</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.salesTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#2563EB" strokeWidth={2} />
                <Line type="monotone" dataKey="profit" name="Profit" stroke="#10B981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Stock Movement History</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.stockMovement}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="stock_in" name="Stock In" fill="#10B981" />
                <Bar dataKey="stock_out" name="Stock Out / Sales" fill="#F59E0B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Most & Least Selling */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Most-Selling Products</h3>
          <div className="divide-y divide-slate-100 text-sm">
            {data.mostSelling.map((p) => (
              <div key={p.id} className="py-2.5 flex justify-between">
                <span className="font-medium text-slate-800">{p.name}</span>
                <span className="font-semibold text-blue-600">{p.units_sold} sold</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Least-Selling Products</h3>
          <div className="divide-y divide-slate-100 text-sm">
            {data.leastSelling.map((p) => (
              <div key={p.id} className="py-2.5 flex justify-between">
                <span className="font-medium text-slate-800">{p.name}</span>
                <span className="text-slate-500">{p.units_sold} sold</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Dead Stock Detection */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Dead Stock Detection</h3>
            <p className="text-xs text-slate-500">Products with no sales for the selected period (excludes newly added products)</p>
          </div>
          <select
            value={deadDays}
            onChange={(e) => setDeadDays(Number(e.target.value))}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value={15}>15+ Days Without Sales</option>
            <option value={30}>30+ Days Without Sales</option>
            <option value={60}>60+ Days Without Sales</option>
            <option value={90}>90+ Days Without Sales</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b text-xs font-semibold text-slate-600 uppercase">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Current Stock</th>
                <th className="px-4 py-3">Last Sale Date</th>
                <th className="px-4 py-3">Days Without Sales</th>
                <th className="px-4 py-3 text-right">Stock Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.deadStock.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">No dead stock detected for {deadDays} days.</td>
                </tr>
              ) : (
                data.deadStock.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                    <td className="px-4 py-3">{d.current_stock}</td>
                    <td className="px-4 py-3 text-slate-500">{d.last_sale_date ? new Date(d.last_sale_date).toLocaleDateString() : 'Never sold'}</td>
                    <td className="px-4 py-3 font-semibold text-amber-600">{d.days_without_sales} days</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatCurrency(d.stock_value, currency)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
