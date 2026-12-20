import React, { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';
import { Modal, LoadingSpinner, EmptyState } from '../components/UI';

export default function Inventory() {
  const [transactions, setTransactions] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ product_id: '', transaction_type: 'STOCK_IN', quantity: '', reason: '' });

  const fetchData = async () => {
    try {
      const params = typeFilter ? `?type=${typeFilter}` : '';
      const [txs, prods] = await Promise.all([
        api.get(`/inventory/transactions${params}`),
        api.get('/products')
      ]);
      setTransactions(txs);
      setProducts(prods);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [typeFilter]);

  const handleAdjust = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory/adjust', {
        ...form,
        product_id: Number(form.product_id),
        quantity: Number(form.quantity)
      });
      toast.success('Inventory updated successfully');
      setModalOpen(false);
      setForm({ product_id: '', transaction_type: 'STOCK_IN', quantity: '', reason: '' });
      fetchData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openModal = (type) => {
    setForm({ product_id: products[0]?.id || '', transaction_type: type, quantity: '', reason: '' });
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Inventory Management</h2>
          <p className="text-sm text-slate-500">Record stock-in, stock-out, and view full audit history</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => openModal('STOCK_IN')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg"
          >
            <ArrowDownCircle className="w-4 h-4" />
            Stock In
          </button>
          <button
            onClick={() => openModal('STOCK_OUT')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-lg"
          >
            <ArrowUpCircle className="w-4 h-4" />
            Stock Out
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">Filter by Transaction Type</span>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Transactions</option>
          <option value="STOCK_IN">Stock In</option>
          <option value="STOCK_OUT">Stock Out</option>
          <option value="SALE">Sale</option>
          <option value="ADJUSTMENT">Adjustment</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : transactions.length === 0 ? (
        <EmptyState title="No inventory transactions" description="Stock movements will appear here." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Product</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Qty</th>
                  <th className="px-4 py-3.5">Previous</th>
                  <th className="px-4 py-3.5">New Stock</th>
                  <th className="px-4 py-3.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-500 text-xs">{new Date(t.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {t.product_name} <span className="text-xs text-slate-400">({t.sku})</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        t.transaction_type === 'STOCK_IN' ? 'bg-emerald-100 text-emerald-700' :
                        t.transaction_type === 'SALE' ? 'bg-blue-100 text-blue-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                        {t.transaction_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{t.quantity}</td>
                    <td className="px-4 py-3 text-slate-500">{t.previous_stock}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{t.new_stock}</td>
                    <td className="px-4 py-3 text-slate-600">{t.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.transaction_type === 'STOCK_IN' ? 'Record Stock In' : 'Record Stock Out'}
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
            <select
              required
              value={form.product_id}
              onChange={(e) => setForm({ ...form, product_id: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Select Product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Current: {p.current_stock})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
            <input
              type="number"
              min="1"
              required
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason / Reference</label>
            <input
              type="text"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g., Supplier delivery #402, Damaged goods"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg">
              Confirm Update
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
