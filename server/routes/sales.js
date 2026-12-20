import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/', (req, res) => {
  const sales = db.prepare(`
    SELECT s.*, u.name as created_by_name,
      (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) as item_count
    FROM sales s
    LEFT JOIN users u ON s.created_by = u.id
    ORDER BY s.created_at DESC, s.id DESC
  `).all();
  res.json(sales);
});

router.get('/:id', (req, res) => {
  const sale = db.prepare(`
    SELECT s.*, u.name as created_by_name
    FROM sales s
    LEFT JOIN users u ON s.created_by = u.id
    WHERE s.id = ?
  `).get(req.params.id);

  if (!sale) return res.status(404).json({ error: 'Sale not found.' });

  const items = db.prepare(`
    SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC
  `).all(req.params.id);

  res.json({ ...sale, items });
});

router.post('/', (req, res) => {
  try {
    const { customer_name, payment_method, notes, items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one product item is required for a sale.' });
    }

    const createSaleTx = db.transaction(() => {
      let totalAmount = 0;
      let totalProfit = 0;
      const preparedItems = [];

      for (const item of items) {
        const qty = Number(item.quantity);
        if (!item.product_id || !Number.isInteger(qty) || qty <= 0) {
          throw new Error('INVALID_ITEM:Each item must have a valid product and positive integer quantity.');
        }

        const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(item.product_id);
        if (!product) {
          throw new Error(`PRODUCT_NOT_FOUND:${item.product_id}`);
        }
        if (product.current_stock < qty) {
          throw new Error(`INSUFFICIENT_STOCK:${product.name} (Available: ${product.current_stock}, Requested: ${qty})`);
        }

        const unitPrice = product.selling_price;
        const purchasePrice = product.purchase_price;
        const subtotal = Number((unitPrice * qty).toFixed(2));
        const profit = Number(((unitPrice - purchasePrice) * qty).toFixed(2));

        totalAmount += subtotal;
        totalProfit += profit;

        preparedItems.push({
          product,
          qty,
          unitPrice,
          purchasePrice,
          subtotal,
          profit
        });
      }

      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      const saleRes = db.prepare(`
        INSERT INTO sales (invoice_number, customer_name, total_amount, total_profit, payment_method, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        invoiceNumber,
        (customer_name || 'Walk-in Customer').trim(),
        Number(totalAmount.toFixed(2)),
        Number(totalProfit.toFixed(2)),
        payment_method || 'Cash',
        (notes || '').trim(),
        req.user.id
      );

      const saleId = saleRes.lastInsertRowid;

      const insertSaleItem = db.prepare(`
        INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, purchase_price, subtotal, profit)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const updateStock = db.prepare(`
        UPDATE products SET current_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `);
      const insertInvTx = db.prepare(`
        INSERT INTO inventory_transactions (product_id, transaction_type, quantity, previous_stock, new_stock, reason, reference_id, created_by)
        VALUES (?, 'SALE', ?, ?, ?, ?, ?, ?)
      `);

      for (const entry of preparedItems) {
        const { product, qty, unitPrice, purchasePrice, subtotal, profit } = entry;
        const newStock = product.current_stock - qty;

        insertSaleItem.run(
          saleId,
          product.id,
          product.name,
          product.sku,
          qty,
          unitPrice,
          purchasePrice,
          subtotal,
          profit
        );
        updateStock.run(newStock, product.id);
        insertInvTx.run(
          product.id,
          qty,
          product.current_stock,
          newStock,
          `Sale ${invoiceNumber}`,
          saleId,
          req.user.id
        );
      }

      return db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
    });

    const sale = createSaleTx();
    res.status(201).json(sale);
  } catch (err) {
    if (err.message.startsWith('INVALID_ITEM:') || err.message.startsWith('INSUFFICIENT_STOCK:')) {
      return res.status(400).json({ error: err.message.split(':').slice(1).join(':') });
    }
    if (err.message.startsWith('PRODUCT_NOT_FOUND:')) {
      return res.status(404).json({ error: 'One or more selected products were not found.' });
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
