import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/', (req, res) => {
  const deadStockDays = Math.max(1, Number(req.query.days) || 30);

  const salesTrends = db.prepare(`
    SELECT
      date(created_at) as date,
      COALESCE(SUM(total_amount), 0) as revenue,
      COALESCE(SUM(total_profit), 0) as profit,
      COUNT(*) as orders
    FROM sales
    WHERE created_at >= datetime('now', '-60 days')
    GROUP BY date(created_at)
    ORDER BY date ASC
  `).all();

  const mostSelling = db.prepare(`
    SELECT
      p.id, p.name, p.sku,
      COALESCE(SUM(si.quantity), 0) as units_sold,
      COALESCE(SUM(si.subtotal), 0) as revenue,
      COALESCE(SUM(si.profit), 0) as profit
    FROM products p
    LEFT JOIN sale_items si ON si.product_id = p.id
    WHERE p.is_active = 1
    GROUP BY p.id
    ORDER BY units_sold DESC
    LIMIT 7
  `).all();

  const leastSelling = db.prepare(`
    SELECT
      p.id, p.name, p.sku,
      COALESCE(SUM(si.quantity), 0) as units_sold,
      COALESCE(SUM(si.subtotal), 0) as revenue
    FROM products p
    LEFT JOIN sale_items si ON si.product_id = p.id
    WHERE p.is_active = 1
    GROUP BY p.id
    ORDER BY units_sold ASC, p.name ASC
    LIMIT 7
  `).all();

  const categoryInventory = db.prepare(`
    SELECT
      COALESCE(c.name, 'Uncategorized') as category,
      COUNT(p.id) as product_count,
      COALESCE(SUM(p.current_stock), 0) as total_units,
      ROUND(COALESCE(SUM(p.current_stock * p.purchase_price), 0), 2) as investment_value,
      ROUND(COALESCE(SUM(p.current_stock * p.selling_price), 0), 2) as retail_value
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.is_active = 1
    GROUP BY p.category_id
    ORDER BY investment_value DESC
  `).all();

  const totals = db.prepare(`
    SELECT
      ROUND(COALESCE(SUM(current_stock * purchase_price), 0), 2) as total_inventory_investment,
      ROUND(COALESCE(SUM(current_stock * (selling_price - purchase_price)), 0), 2) as potential_profit
    FROM products
    WHERE is_active = 1
  `).get();

  const realizedProfit = db.prepare(`
    SELECT ROUND(COALESCE(SUM(total_profit), 0), 2) as realized_profit,
           ROUND(COALESCE(SUM(total_amount), 0), 2) as total_revenue
    FROM sales
  `).get();

  const stockMovement = db.prepare(`
    SELECT
      date(created_at) as date,
      COALESCE(SUM(CASE WHEN transaction_type = 'STOCK_IN' THEN quantity ELSE 0 END), 0) as stock_in,
      COALESCE(SUM(CASE WHEN transaction_type IN ('STOCK_OUT', 'SALE') THEN quantity ELSE 0 END), 0) as stock_out
    FROM inventory_transactions
    WHERE created_at >= datetime('now', '-30 days')
    GROUP BY date(created_at)
    ORDER BY date ASC
  `).all();

  // Dead stock: products with stock > 0, created at least `deadStockDays` ago,
  // and with no sales in the last `deadStockDays` days.
  const deadStock = db.prepare(`
    SELECT
      p.id, p.name, p.sku, p.current_stock, p.purchase_price, p.created_at,
      ROUND(p.current_stock * p.purchase_price, 2) as stock_value,
      MAX(sa.created_at) as last_sale_date,
      CAST(
        julianday('now') - julianday(COALESCE(MAX(sa.created_at), p.created_at))
        AS INTEGER
      ) as days_without_sales
    FROM products p
    LEFT JOIN sale_items si ON si.product_id = p.id
    LEFT JOIN sales sa ON si.sale_id = sa.id
    WHERE p.is_active = 1
      AND p.current_stock > 0
      AND p.created_at <= datetime('now', '-' || ? || ' days')
    GROUP BY p.id
    HAVING MAX(sa.created_at) IS NULL OR MAX(sa.created_at) <= datetime('now', '-' || ? || ' days')
    ORDER BY days_without_sales DESC
  `).all(deadStockDays, deadStockDays);

  res.json({
    salesTrends,
    mostSelling,
    leastSelling,
    categoryInventory,
    totals: {
      ...totals,
      ...realizedProfit
    },
    stockMovement,
    deadStock,
    deadStockDays
  });
});

export default router;
