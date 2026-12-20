import React, { useEffect, useState } from 'react';
import { Plus, Eye, Printer, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, formatCurrency } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Modal, LoadingSpinner, EmptyState } from '../components/UI';

export default function Sales() {
  const { user } = useAuth();
  const currency = user?.currency || 'USD';
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [newSaleOpen, setNewSaleOpen] = useState(false);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [items, setItems] = useState([{ product_id: '', quantity: 1 }]);
  const [submitting, setSubmitting] = useState(false);

  const [receiptSale, setReceiptSale] = useState(null);

  const fetchData = async () => {
    try {
      const [salesData, prodData] = await Promise.all([api.get('/sales'), api.get('/products')]);
      setSales(salesData);
      setProducts(prodData.filter((p) => p.current_stock > 0));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const addItemRow = () => setItems([...items, { product_id: '', quantity: 1 }]);
  const removeItemRow = (idx) => setItems(items.filter((_, i) => i !== idx));

  const updateItem = (idx, field, val) => {
    const next = [...items];
    next[idx][field] = val;
    setItems(next);
  };

  const getProduct = (id) => products.find((p) => p.id === Number(id));

  const totalAmount = items.reduce((sum, it) => {
    const p = getProduct(it.product_id);
    return sum + (p ? p.selling_price * Number(it.quantity || 0) : 0);
  }, 0);

  const handleCreateSale = async (e) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.product_id && Number(i.quantity) > 0);
    if (validItems.length === 0) {
      toast.error('Please select at least one product');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/sales', {
        customer_name: customerName,
        payment_method: paymentMethod,
        items: validItems.map((i) => ({ product_id: Number(i.product_id), quantity: Number(i.quantity) }))
      });
      toast.success('Sale completed and inventory updated!');
      setNewSaleOpen(false);
      setItems([{ product_id: '', quantity: 1 }]);
      setCustomerName('Walk-in Customer');
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const viewReceipt = async (id) => {
    try {
      const data = await api.get(`/sales/${id}`);
      setReceiptSale(data);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Sales Management</h2>
          <p className="text-sm text-slate-500">Create sales transactions, track profit, and print receipts</p>
        </div>
        <button
          onClick={() => setNewSaleOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          New Sale
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : sales.length === 0 ? (
        <EmptyState title="No sales recorded" description="Create your first sale to start tracking revenue and profit." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  <th className="px-4 py-3.5">Invoice #</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Payment</th>
                  <th className="px-4 py-3.5">Total</th>
                  <th className="px-4 py-3.5">Profit</th>
                  <th className="px-4 py-3.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-blue-700">{s.invoice_number}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{new Date(s.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">{s.customer_name}</td>
                    <td className="px-4 py-3.5 text-slate-600">{s.payment_method}</td>
                    <td className="px-4 py-3.5 font-bold text-slate-900">{formatCurrency(s.total_amount, currency)}</td>
                    <td className="px-4 py-3.5 font-semibold text-emerald-600">+{formatCurrency(s.total_profit, currency)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        onClick={() => viewReceipt(s.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Sale Modal */}
      <Modal open={newSaleOpen} onClose={() => setNewSaleOpen(false)} title="Create New Sale" maxWidth="max-w-2xl">
        <form onSubmit={handleCreateSale} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Transfer">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 uppercase">Sale Items</label>
              <button type="button" onClick={addItemRow} className="text-xs font-semibold text-blue-600 hover:underline">
                + Add Item
              </button>
            </div>
            {items.map((item, idx) => {
              const prod = getProduct(item.product_id);
              return (
                <div key={idx} className="flex gap-2 items-center">
                  <select
                    required
                    value={item.product_id}
                    onChange={(e) => updateItem(idx, 'product_id', e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select Product</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.selling_price, currency)} · Stock: {p.current_stock})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    max={prod?.current_stock || 9999}
                    required
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                    className="w-20 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <span className="w-24 text-right text-sm font-semibold text-slate-700">
                    {prod ? formatCurrency(prod.selling_price * Number(item.quantity || 0), currency) : '—'}
                  </span>
                  {items.length > 1 && (
                    <button type="button" onClick={() => removeItemRow(idx)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">Total Amount</span>
            <span className="text-xl font-bold text-slate-900">{formatCurrency(totalAmount, currency)}</span>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setNewSaleOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={submitting} className="px-5 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg">
              {submitting ? 'Processing...' : 'Complete Sale'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receipt Modal */}
      <Modal open={Boolean(receiptSale)} onClose={() => setReceiptSale(null)} title="Sales Receipt" maxWidth="max-w-lg">
        {receiptSale && (
          <div className="space-y-4">
            <div className="text-center border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900">{user?.store_name || 'SmartStock Retail'}</h3>
              <p className="text-xs text-slate-500">Invoice: {receiptSale.invoice_number}</p>
              <p className="text-xs text-slate-500">{new Date(receiptSale.created_at).toLocaleString()}</p>
            </div>
            <div className="text-xs text-slate-600 flex justify-between">
              <span>Customer: <strong>{receiptSale.customer_name}</strong></span>
              <span>Payment: <strong>{receiptSale.payment_method}</strong></span>
            </div>
            <table className="w-full text-sm border-t border-b">
              <thead>
                <tr className="text-xs text-slate-500 border-b">
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {receiptSale.items?.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2">{it.product_name}</td>
                    <td className="py-2 text-center">{it.quantity}</td>
                    <td className="py-2 text-right">{formatCurrency(it.unit_price, currency)}</td>
                    <td className="py-2 text-right font-medium">{formatCurrency(it.subtotal, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between text-base font-bold text-slate-900">
              <span>Total Paid</span>
              <span>{formatCurrency(receiptSale.total_amount, currency)}</span>
            </div>
            <div className="flex justify-end gap-2 pt-2 no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 bg-navy-900 text-white text-sm rounded-lg">
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
