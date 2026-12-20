import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/', (req, res) => {
  const reorderItems = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.sku,
      p.current_stock,
      p.min_stock_level,
      p.max_stock_level,
      p.purchase_price,
      (p.max_stock_level - p.current_stock) as suggested_reorder_qty,
      ROUND((p.max_stock_level - p.current_stock) * p.purchase_price, 2) as estimated_reorder_cost,
      s.id as supplier_id,
      COALESCE(s.name, 'Unassigned') as supplier_name,
      s.email as supplier_email,
      s.phone as supplier_phone,
      c.name as category_name
    FROM products p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.is_active = 1 AND p.current_stock <= p.min_stock_level
    ORDER BY (p.current_stock = 0) DESC, (p.min_stock_level - p.current_stock) DESC
  `).all();

  const totalEstimatedCost = reorderItems.reduce((sum, item) => sum + (item.estimated_reorder_cost || 0), 0);

  res.json({
    items: reorderItems,
    totalItems: reorderItems.length,
    totalEstimatedCost: Number(totalEstimatedCost.toFixed(2))
  });
});

// Smart Stock Prediction (Rule-based estimate)
router.get('/predictions', (req, res) => {
  const lookbackDays = Math.max(1, Number(req.query.lookback_days) || 30);
  const planningDays = Math.max(1, Number(req.query.planning_days) || 14);

  const products = db.prepare(`
    SELECT
      p.id, p.name, p.sku, p.current_stock, p.min_stock_level, p.max_stock_level, p.purchase_price,
      COALESCE(s.name, 'Unassigned') as supplier_name,
      COALESCE(SUM(CASE WHEN sa.created_at >= datetime('now', '-' || ? || ' days') THEN si.quantity ELSE 0 END), 0) as units_sold
    FROM products p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN sale_items si ON si.product_id = p.id
    LEFT JOIN sales sa ON si.sale_id = sa.id
    WHERE p.is_active = 1
    GROUP BY p.id
    ORDER BY units_sold DESC
  `).all(lookbackDays);

  const predictions = products.map((p) => {
    const avgDailySales = Number((p.units_sold / lookbackDays).toFixed(2));
    const projectedDemand = Math.ceil(avgDailySales * planningDays);
    const daysOfStockRemaining = avgDailySales > 0 ? Number((p.current_stock / avgDailySales).toFixed(1)) : null;

    // Suggested reorder considers current stock, projected demand, min & max stock levels
    const targetStock = Math.min(p.max_stock_level, Math.max(p.min_stock_level, projectedDemand));
    const predictedReorderQty = Math.max(0, targetStock - p.current_stock);

    return {
      ...p,
      lookback_days: lookbackDays,
      planning_days: planningDays,
      avg_daily_sales: avgDailySales,
      projected_demand: projectedDemand,
      days_of_stock_remaining: daysOfStockRemaining,
      predicted_reorder_qty: predictedReorderQty,
      estimated_cost: Number((predictedReorderQty * p.purchase_price).toFixed(2)),
      is_estimate: true
    };
  });

  res.json({
    lookbackDays,
    planningDays,
    disclaimer: 'These figures are rule-based estimates derived from historical sales velocity, not guaranteed predictions.',
    predictions
  });
});

export default router;
