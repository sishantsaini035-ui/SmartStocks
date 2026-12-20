import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/', (req, res) => {
  const productStats = db.prepare(`
    SELECT
      COUNT(*) as total_products,
      COALESCE(SUM(current_stock), 0) as total_stock_quantity,
      COALESCE(SUM(current_stock * purchase_price), 0) as total_inventory_value,
      COALESCE(SUM(CASE WHEN current_stock <= min_stock_level AND current_stock > 0 THEN 1 ELSE 0 END), 0) as low_stock_count,
      COALESCE(SUM(CASE WHEN current_stock = 0 THEN 1 ELSE 0 END), 0) as out_of_stock_count
    FROM products
    WHERE is_active = 1
  `).get();

  const salesStats = db.prepare(`
    SELECT
      COUNT(*) as total_sales_count,
      COALESCE(SUM(total_amount), 0) as total_sales_amount,
      COALESCE(SUM(total_profit), 0) as total_estimated_profit
    FROM sales
  `).get();

  const monthlySales = db.prepare(`
    SELECT
      strftime('%Y-%m', created_at) as month,
      COALESCE(SUM(total_amount), 0) as revenue,
      COALESCE(SUM(total_profit), 0) as profit,
      COUNT(*) as orders
    FROM sales
    GROUP BY strftime('%Y-%m', created_at)
    ORDER BY month ASC
    LIMIT 12
  `).all();

  const categoryDistribution = db.prepare(`
    SELECT
      COALESCE(c.name, 'Uncategorized') as name,
      COUNT(p.id) as product_count,
      COALESCE(SUM(p.current_stock), 0) as total_stock,
      COALESCE(SUM(p.current_stock * p.purchase_price), 0) as inventory_value
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.is_active = 1
    GROUP BY p.category_id
    ORDER BY total_stock DESC
  `).all();

  const lowStockProducts = db.prepare(`
    SELECT p.id, p.name, p.sku, p.current_stock, p.min_stock_level, p.max_stock_level, s.name as supplier_name
    FROM products p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    WHERE p.is_active = 1 AND p.current_stock <= p.min_stock_level
    ORDER BY p.current_stock ASC
    LIMIT 8
  `).all();

  const recentSales = db.prepare(`
    SELECT id, invoice_number, customer_name, total_amount, total_profit, payment_method, created_at
    FROM sales
    ORDER BY created_at DESC, id DESC
    LIMIT 6
  `).all();

  const recentInventoryUpdates = db.prepare(`
    SELECT t.id, t.transaction_type, t.quantity, t.previous_stock, t.new_stock, t.reason, t.created_at,
           p.name as product_name, p.sku
    FROM inventory_transactions t
    JOIN products p ON t.product_id = p.id
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT 6
  `).all();

  res.json({
    summary: {
      ...productStats,
      ...salesStats
    },
    monthlySales,
    categoryDistribution,
    lowStockProducts,
    recentSales,
    recentInventoryUpdates
  });
});

export default router;
