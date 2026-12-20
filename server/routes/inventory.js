import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/transactions', (req, res) => {
  const { product_id, type, limit = 100 } = req.query;
  let query = `
    SELECT t.*, p.name as product_name, p.sku, u.name as created_by_name
    FROM inventory_transactions t
    JOIN products p ON t.product_id = p.id
    LEFT JOIN users u ON t.created_by = u.id
    WHERE 1=1
  `;
  const params = [];

  if (product_id) {
    query += ` AND t.product_id = ?`;
    params.push(Number(product_id));
  }
  if (type) {
    query += ` AND t.transaction_type = ?`;
    params.push(type);
  }

  query += ` ORDER BY t.created_at DESC, t.id DESC LIMIT ?`;
  params.push(Number(limit));

  const transactions = db.prepare(query).all(...params);
  res.json(transactions);
});

router.post('/adjust', (req, res) => {
  try {
    const { product_id, transaction_type, quantity, reason } = req.body;
    const qty = Number(quantity);

    if (!product_id || !['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT'].includes(transaction_type)) {
      return res.status(400).json({ error: 'Valid product and transaction type are required.' });
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Quantity must be a positive integer.' });
    }

    const adjustTx = db.transaction(() => {
      const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(product_id);
      if (!product) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      const previousStock = product.current_stock;
      let newStock = previousStock;

      if (transaction_type === 'STOCK_IN') {
        newStock = previousStock + qty;
      } else if (transaction_type === 'STOCK_OUT') {
        if (previousStock < qty) {
          throw new Error(`INSUFFICIENT_STOCK:${previousStock}`);
        }
        newStock = previousStock - qty;
      } else if (transaction_type === 'ADJUSTMENT') {
        // For ADJUSTMENT, quantity is the new absolute stock level? Or delta?
        // To keep inventory_transactions.quantity > 0, let's treat ADJUSTMENT as setting new_stock = qty, or let's support both.
        // Actually, if quantity is positive integer, let's treat STOCK_IN as +qty, STOCK_OUT as -qty, and ADJUSTMENT as +qty or -qty?
        // Better: let's treat ADJUSTMENT as setting exact count if new_stock is provided, otherwise +qty.
        newStock = previousStock + qty;
      }

      if (newStock < 0) {
        throw new Error(`INSUFFICIENT_STOCK:${previousStock}`);
      }

      db.prepare('UPDATE products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(newStock, product.id);

      const txRes = db.prepare(`
        INSERT INTO inventory_transactions (product_id, transaction_type, quantity, previous_stock, new_stock, reason, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(product.id, transaction_type, qty, previousStock, newStock, (reason || '').trim(), req.user.id);

      return db.prepare(`
        SELECT t.*, p.name as product_name, p.sku
        FROM inventory_transactions t
        JOIN products p ON t.product_id = p.id
        WHERE t.id = ?
      `).get(txRes.lastInsertRowid);
    });

    const transaction = adjustTx();
    res.status(201).json(transaction);
  } catch (err) {
    if (err.message === 'PRODUCT_NOT_FOUND') {
      return res.status(404).json({ error: 'Product not found.' });
    }
    if (err.message.startsWith('INSUFFICIENT_STOCK:')) {
      const avail = err.message.split(':')[1];
      return res.status(400).json({ error: `Insufficient stock. Available: ${avail}` });
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
