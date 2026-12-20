import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/:type', (req, res) => {
  const { type } = req.params;

  switch (type) {
    case 'inventory': {
      const rows = db.prepare(`
        SELECT p.id, p.name, p.sku, COALESCE(c.name, 'Uncategorized') as category,
               COALESCE(s.name, 'Unassigned') as supplier,
               p.purchase_price, p.selling_price, p.current_stock, p.min_stock_level, p.max_stock_level,
               ROUND(p.current_stock * p.purchase_price, 2) as stock_value
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.is_active = 1
        ORDER BY p.name ASC
      `).all();
      return res.json({ title: 'Complete Inventory Report', rows });
    }
    case 'low-stock': {
      const rows = db.prepare(`
        SELECT p.id, p.name, p.sku, COALESCE(c.name, 'Uncategorized') as category,
               COALESCE(s.name, 'Unassigned') as supplier,
               p.current_stock, p.min_stock_level, p.max_stock_level,
               (p.max_stock_level - p.current_stock) as suggested_reorder,
               ROUND((p.max_stock_level - p.current_stock) * p.purchase_price, 2) as estimated_cost
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.is_active = 1 AND p.current_stock <= p.min_stock_level AND p.current_stock > 0
        ORDER BY p.current_stock ASC
      `).all();
      return res.json({ title: 'Low-Stock Products Report', rows });
    }
    case 'out-of-stock': {
      const rows = db.prepare(`
        SELECT p.id, p.name, p.sku, COALESCE(c.name, 'Uncategorized') as category,
               COALESCE(s.name, 'Unassigned') as supplier,
               p.min_stock_level, p.max_stock_level,
               p.max_stock_level as suggested_reorder,
               ROUND(p.max_stock_level * p.purchase_price, 2) as estimated_cost
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.is_active = 1 AND p.current_stock = 0
        ORDER BY p.name ASC
      `).all();
      return res.json({ title: 'Out-of-Stock Products Report', rows });
    }
    case 'sales': {
      const rows = db.prepare(`
        SELECT s.id, s.invoice_number, s.customer_name, s.payment_method,
               s.total_amount, s.total_profit, s.created_at
        FROM sales s
        ORDER BY s.created_at DESC
      `).all();
      return res.json({ title: 'Sales History Report', rows });
    }
    case 'profit': {
      const rows = db.prepare(`
        SELECT p.name, p.sku,
               COALESCE(SUM(si.quantity), 0) as units_sold,
               ROUND(COALESCE(SUM(si.subtotal), 0), 2) as total_revenue,
               ROUND(COALESCE(SUM(si.profit), 0), 2) as total_profit
        FROM products p
        LEFT JOIN sale_items si ON si.product_id = p.id
        WHERE p.is_active = 1
        GROUP BY p.id
        ORDER BY total_profit DESC
      `).all();
      return res.json({ title: 'Profit Summary Report', rows });
    }
    case 'suppliers': {
      const rows = db.prepare(`
        SELECT COALESCE(s.name, 'Unassigned') as supplier_name,
               s.contact_person, s.phone,
               p.name as product_name, p.sku, p.current_stock, p.purchase_price
        FROM products p
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.is_active = 1
        ORDER BY supplier_name ASC, p.name ASC
      `).all();
      return res.json({ title: 'Supplier-Wise Products Report', rows });
    }
    case 'transactions': {
      const rows = db.prepare(`
        SELECT t.id, t.created_at, p.name as product_name, p.sku,
               t.transaction_type, t.quantity, t.previous_stock, t.new_stock, t.reason
        FROM inventory_transactions t
        JOIN products p ON t.product_id = p.id
        ORDER BY t.created_at DESC
        LIMIT 200
      `).all();
      return res.json({ title: 'Inventory Transactions Report', rows });
    }
    default:
      return res.status(400).json({ error: 'Unknown report type.' });
  }
});

export default router;
