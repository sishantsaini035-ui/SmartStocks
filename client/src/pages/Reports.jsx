import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';
import { api } from '../services/api';
import { LoadingSpinner, EmptyState } from '../components/UI';

const reportTypes = [
  { id: 'inventory', label: 'Complete Inventory' },
  { id: 'low-stock', label: 'Low-Stock Products' },
  { id: 'out-of-stock', label: 'Out-of-Stock Products' },
  { id: 'sales', label: 'Sales History' },
  { id: 'profit', label: 'Profit Summary' },
  { id: 'suppliers', label: 'Supplier-Wise Products' },
  { id: 'transactions', label: 'Inventory Transactions' }
];

export default function Reports() {
  const [selected, setSelected] = useState('inventory');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/reports/${selected}`)
      .then(setReport)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [selected]);

  const columns = report?.rows?.length ? Object.keys(report.rows[0]) : [];

  const downloadPDF = () => {
    if (!report?.rows?.length) return;
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(15);
    doc.text(`SmartStock – ${report.title}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated on ${new Date().toLocaleString()}`, 14, 23);

    autoTable(doc, {
      startY: 28,
      head: [columns.map((c) => c.replace(/_/g, ' ').toUpperCase())],
      body: report.rows.map((r) => columns.map((c) => String(r[c] ?? '')))
    });
    doc.save(`smartstock-${selected}-report.pdf`);
    toast.success('PDF report downloaded');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Reports</h2>
          <p className="text-sm text-slate-500">Generate, print, and export PDF business reports</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
          <button
            onClick={downloadPDF}
            disabled={!report?.rows?.length}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
          >
            <Download className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 no-print">
        {reportTypes.map((rt) => (
          <button
            key={rt.id}
            onClick={() => setSelected(rt.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              selected === rt.id
                ? 'bg-navy-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : !report?.rows?.length ? (
        <EmptyState title="No data for this report" description="There are no matching records in the database." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-bold text-slate-900">{report.title}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-3">{col.replace(/_/g, ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-3 text-slate-700">{String(row[col] ?? '—')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
