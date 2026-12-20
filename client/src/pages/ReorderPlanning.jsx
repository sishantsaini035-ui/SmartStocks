import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Sparkles, Info } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';
import { api, formatCurrency } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner, EmptyState, StockBadge } from '../components/UI';

export default function ReorderPlanning() {
  const { user } = useAuth();
  const currency = user?.currency || 'USD';
  const [tab, setTab] = useState('reorder');
  const [reorderData, setReorderData] = useState(null);
  const [predData, setPredData] = useState(null);
  const [lookbackDays, setLookbackDays] = useState(30);
  const [planningDays, setPlanningDays] = useState(14);
  const [loading, setLoading] = useState(true);

  const fetchReorder = async () => {
    setLoading(true);
    try {
      const data = await api.get('/reorder');
      setReorderData(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchPredictions = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/reorder/predictions?lookback_days=${lookbackDays}&planning_days=${planningDays}`);
      setPredData(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'reorder') fetchReorder();
    else fetchPredictions();
  }, [tab, lookbackDays, planningDays]);

  const downloadPurchasePDF = () => {
    if (!reorderData?.items?.length) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('SmartStock – Purchase Suggestion Report', 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()} | Total Est. Cost: ${formatCurrency(reorderData.totalEstimatedCost, currency)}`, 14, 26);

    autoTable(doc, {
      startY: 32,
      head: [['Product', 'SKU', 'Current', 'Min', 'Max', 'Reorder Qty', 'Supplier', 'Est. Cost']],
      body: reorderData.items.map((item) => [
        item.name,
        item.sku,
        item.current_stock,
        item.min_stock_level,
        item.max_stock_level,
        item.suggested_reorder_qty,
        item.supplier_name,
        formatCurrency(item.estimated_reorder_cost, currency)
      ])
    });
    doc.save('smartstock-purchase-suggestions.pdf');
    toast.success('Purchase suggestion PDF downloaded');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Smart Reorder Planning</h2>
          <p className="text-sm text-slate-500">Automated restock suggestions and velocity-based demand estimates</p>
        </div>
        {tab === 'reorder' && reorderData?.items?.length > 0 && (
          <button
            onClick={downloadPurchasePDF}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-sm font-medium rounded-lg"
          >
            <Download className="w-4 h-4" />
            Download Purchase Report (PDF)
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('reorder')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            tab === 'reorder' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <RefreshCw className="w-4 h-4" />
          Reorder Queue ({reorderData?.totalItems ?? '—'})
        </button>
        <button
          onClick={() => setTab('predictions')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            tab === 'predictions' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Smart Stock Prediction
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : tab === 'reorder' ? (
        reorderData?.items?.length === 0 ? (
          <EmptyState title="No products need reordering" description="All products are currently above their minimum stock levels." />
        ) : (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-blue-900">
                <strong>{reorderData.totalItems}</strong> products are at or below minimum stock level.
              </p>
              <p className="text-sm font-bold text-blue-900">
                Total Estimated Reorder Cost: {formatCurrency(reorderData.totalEstimatedCost, currency)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                      <th className="px-4 py-3.5">Product</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Current</th>
                      <th className="px-4 py-3.5">Min / Max</th>
                      <th className="px-4 py-3.5">Suggested Reorder</th>
                      <th className="px-4 py-3.5">Supplier</th>
                      <th className="px-4 py-3.5 text-right">Est. Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {reorderData.items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {item.name}
                          <div className="text-xs text-slate-400">{item.sku}</div>
                        </td>
                        <td className="px-4 py-3.5"><StockBadge current={item.current_stock} min={item.min_stock_level} /></td>
                        <td className="px-4 py-3.5 font-semibold">{item.current_stock}</td>
                        <td className="px-4 py-3.5 text-slate-600">{item.min_stock_level} / {item.max_stock_level}</td>
                        <td className="px-4 py-3.5 font-bold text-blue-600">{item.suggested_reorder_qty} units</td>
                        <td className="px-4 py-3.5 text-slate-700">{item.supplier_name}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                          {formatCurrency(item.estimated_reorder_cost, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900">
              <strong>Estimate Notice:</strong> {predData?.disclaimer}
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-4 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Historical Lookback (Days)</label>
              <select value={lookbackDays} onChange={(e) => setLookbackDays(Number(e.target.value))} className="px-3 py-1.5 text-sm border rounded-lg bg-white">
                <option value={14}>Last 14 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={60}>Last 60 Days</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Planning Period (Days)</label>
              <select value={planningDays} onChange={(e) => setPlanningDays(Number(e.target.value))} className="px-3 py-1.5 text-sm border rounded-lg bg-white">
                <option value={7}>Next 7 Days</option>
                <option value={14}>Next 14 Days</option>
                <option value={30}>Next 30 Days</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="px-4 py-3.5">Product</th>
                    <th className="px-4 py-3.5">Current Stock</th>
                    <th className="px-4 py-3.5">Avg Daily Sales (Est.)</th>
                    <th className="px-4 py-3.5">Projected Demand ({planningDays}d)</th>
                    <th className="px-4 py-3.5">Est. Days Left</th>
                    <th className="px-4 py-3.5">Suggested Reorder (Est.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {predData?.predictions?.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5 font-medium text-slate-900">{p.name}</td>
                      <td className="px-4 py-3.5">{p.current_stock}</td>
                      <td className="px-4 py-3.5">{p.avg_daily_sales} / day</td>
                      <td className="px-4 py-3.5 font-medium">{p.projected_demand} units</td>
                      <td className="px-4 py-3.5">
                        {p.days_of_stock_remaining !== null ? `${p.days_of_stock_remaining} days` : 'No recent sales'}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-blue-600">
                        {p.predicted_reorder_qty > 0 ? `${p.predicted_reorder_qty} units` : 'Sufficient'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
