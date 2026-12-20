import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/', (req, res) => {
  const { search = '', category_id = '', sort = 'created_at', order = 'desc' } = req.query;

  const allowedSorts = {
    name: 'p.name',
    price: 'p.selling_price',
    quantity: 'p.current_stock',
    created_at: 'p.created_at'
  };
  const sortCol = allowedSorts[sort] || 'p.created_at';
  const sortDir = order.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  let query = `
    SELECT p.*, c.name as category_name, s.name as supplier_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    WHERE p.is_active = 1
  `;
  const params = [];

  if (search.trim()) {
    query += ` AND (p.name LIKE ? OR p.sku LIKE ?)`;
    params.push(`%${search.trim()}%`, `%${search.trim()}%`);
  }
  if (category_id) {
    query += ` AND p.category_id = ?`;
    params.push(Number(category_id));
  }

  query += ` ORDER BY ${sortCol} ${sortDir}`;

  const products = db.prepare(query).all(...params);
  res.json(products);
});

router.get('/:id', (req, res) => {
  const product = db.prepare(`
    SELECT p.*, c.name as category_name, s.name as supplier_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    WHERE p.id = ? AND p.is_active = 1
  `).get(req.params.id);

  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json(product);
});

router.post('/', (req, res) => {
  try {
    const {
      name, sku, category_id, supplier_id,
      purchase_price, selling_price, current_stock,
      min_stock_level, max_stock_level, description
    } = req.body;

    if (!name || !sku) {
      return res.status(400).json({ error: 'Product name and SKU are required.' });
    }
    if (Number(purchase_price) < 0 || Number(selling_price) < 0 || Number(current_stock) < 0) {
      return res.status(400).json({ error: 'Prices and stock cannot be negative.' });
    }
    if (Number(min_stock_level) > Number(max_stock_level)) {
      return res.status(400).json({ error: 'Minimum stock level cannot exceed maximum stock level.' });
    }

    const existingSku = db.prepare('SELECT id FROM products WHERE LOWER(sku) = LOWER(?)').get(sku.trim());
    if (existingSku) {
      return res.status(409).json({ error: `SKU "${sku.trim()}" already exists.` });
    }

    const createTx = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO products (
          name, sku, category_id, supplier_id,
          purchase_price, selling_price, current_stock,
          min_stock_level, max_stock_level, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        name.trim(),
        sku.trim().toUpperCase(),
        category_id || null,
        supplier_id || null,
        Number(purchase_price) || 0,
        Number(selling_price) || 0,
        Number(current_stock) || 0,
        Number(min_stock_level) || 10,
        Number(max_stock_level) || 100,
        (description || '').trim()
      );

      const productId = result.lastInsertRowid;
      const initialStock = Number(current_stock) || 0;
      if (initialStock > 0) {
        db.prepare(`
          INSERT INTO inventory_transactions (product_id, transaction_type, quantity, previous_stock, new_stock, reason, created_by)
          VALUES (?, 'STOCK_IN', ?, 0, ?, 'Initial product stock', ?)
        `).run(productId, initialStock, initialStock, req.user.id);
      }

      return db.prepare(`
        SELECT p.*, c.name as category_name, s.name as supplier_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.id = ?
      `).get(productId);
    });

    const product = createTx();
    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const {
      name, sku, category_id, supplier_id,
      purchase_price, selling_price,
      min_stock_level, max_stock_level, description
    } = req.body;

    if (!name || !sku) {
      return res.status(400).json({ error: 'Product name and SKU are required.' });
    }
    if (Number(purchase_price) < 0 || Number(selling_price) < 0) {
      return res.status(400).json({ error: 'Prices cannot be negative.' });
    }
    if (Number(min_stock_level) > Number(max_stock_level)) {
      return res.status(400).json({ error: 'Minimum stock level cannot exceed maximum stock level.' });
    }

    const existingSku = db.prepare('SELECT id FROM products WHERE LOWER(sku) = LOWER(?) AND id != ?').get(sku.trim(), req.params.id);
    if (existingSku) {
      return res.status(409).json({ error: `SKU "${sku.trim()}" is already used by another product.` });
    }

    const result = db.prepare(`
      UPDATE products
      SET name = ?, sku = ?, category_id = ?, supplier_id = ?,
          purchase_price = ?, selling_price = ?,
          min_stock_level = ?, max_stock_level = ?, description = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND is_active = 1
    `).run(
      name.trim(),
      sku.trim().toUpperCase(),
      category_id || null,
      supplier_id || null,
      Number(purchase_price) || 0,
      Number(selling_price) || 0,
      Number(min_stock_level) || 10,
      Number(max_stock_level) || 100,
      (description || '').trim(),
      req.params.id
    );

    if (result.changes === 0) return res.status(404).json({ error: 'Product not found.' });

    const product = db.prepare(`
      SELECT p.*, c.name as category_name, s.name as supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.id = ?
    `).get(req.params.id);

    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  const product = db.prepare('SELECT id FROM products WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  // Preserve historical records if product has sale_items or inventory_transactions
  const saleCount = db.prepare('SELECT COUNT(*) as count FROM sale_items WHERE product_id = ?').get(req.params.id).count;
  const txCount = db.prepare('SELECT COUNT(*) as count FROM inventory_transactions WHERE product_id = ?').get(req.params.id).count;

  if (saleCount > 0 || txCount > 0) {
    db.prepare('UPDATE products SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(req.params.id);
    return res.json({ message: 'Product archived (historical transaction records preserved).' });
  }

  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ message: 'Product deleted.' });
});

export default router;
