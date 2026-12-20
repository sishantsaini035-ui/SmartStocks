import React, { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Eye, Phone, Mail, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';
import { Modal, ConfirmDialog, LoadingSpinner, EmptyState } from '../components/UI';

const emptySupplier = { name: '', contact_person: '', phone: '', email: '', address: '' };

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptySupplier);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [detailModal, setDetailModal] = useState(null);

  const fetchSuppliers = async () => {
    try {
      const data = await api.get('/suppliers');
      setSuppliers(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(emptySupplier);
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name,
      contact_person: s.contact_person || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || ''
    });
    setModalOpen(true);
  };

  const viewDetails = async (id) => {
    try {
      const data = await api.get(`/suppliers/${id}`);
      setDetailModal(data);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/suppliers/${editing.id}`, form);
        toast.success('Supplier updated');
      } else {
        await api.post('/suppliers', form);
        toast.success('Supplier added');
      }
      setModalOpen(false);
      fetchSuppliers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/suppliers/${deleteTarget.id}`);
      toast.success('Supplier deleted');
      fetchSuppliers();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Suppliers</h2>
          <p className="text-sm text-slate-500">Manage vendor contacts and supplied products</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : suppliers.length === 0 ? (
        <EmptyState title="No suppliers yet" description="Add suppliers to associate them with your products." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {suppliers.map((s) => (
            <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{s.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{s.contact_person || 'No contact person'}</p>
                  </div>
                  <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-full">
                    {s.product_count} products
                  </span>
                </div>
                <div className="mt-4 space-y-2 text-xs text-slate-600">
                  <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-slate-400" /> {s.phone || '—'}</p>
                  <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-slate-400" /> {s.email || '—'}</p>
                  <p className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-slate-400" /> {s.address || '—'}</p>
                </div>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button onClick={() => viewDetails(s.id)} className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="View Products">
                  <Eye className="w-4 h-4" />
                </button>
                <button onClick={() => openEdit(s)} className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="Edit">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => setDeleteTarget(s)} className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg" title="Delete">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Name *</label>
            <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
            <input type="text" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg">Save</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detailModal)} onClose={() => setDetailModal(null)} title={detailModal?.name || 'Supplier Details'} maxWidth="max-w-xl">
        {detailModal && (
          <div className="space-y-4">
            <div className="text-sm text-slate-600 space-y-1">
              <p><strong>Contact:</strong> {detailModal.contact_person || '—'}</p>
              <p><strong>Phone:</strong> {detailModal.phone || '—'} · <strong>Email:</strong> {detailModal.email || '—'}</p>
              <p><strong>Address:</strong> {detailModal.address || '—'}</p>
            </div>
            <h4 className="text-xs font-semibold uppercase text-slate-500 pt-2">Supplied Products ({detailModal.products?.length || 0})</h4>
            {detailModal.products?.length ? (
              <div className="border rounded-lg divide-y">
                {detailModal.products.map((p) => (
                  <div key={p.id} className="px-3 py-2 flex justify-between text-sm">
                    <span>{p.name} <span className="text-xs text-slate-400">({p.sku})</span></span>
                    <span className="font-semibold">Stock: {p.current_stock}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No products linked to this supplier.</p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Supplier"
        message={`Delete "${deleteTarget?.name}"?`}
      />
    </div>
  );
}
