import express from 'express';
import db from '../database/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

router.get('/', (req, res) => {
  const suppliers = db.prepare(`
    SELECT s.*, COUNT(p.id) as product_count
    FROM suppliers s
    LEFT JOIN products p ON p.supplier_id = s.id AND p.is_active = 1
    WHERE s.is_active = 1
    GROUP BY s.id
    ORDER BY s.name ASC
  `).all();
  res.json(suppliers);
});

router.get('/:id', (req, res) => {
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!supplier) return res.status(404).json({ error: 'Supplier not found.' });
  const products = db.prepare(`
    SELECT p.*, c.name as category_name
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.supplier_id = ? AND p.is_active = 1
    ORDER BY p.name ASC
  `).all(req.params.id);
  res.json({ ...supplier, products });
});

router.post('/', (req, res) => {
  try {
    const { name, contact_person, phone, email, address } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Supplier name is required.' });
    }
    const result = db.prepare(`
      INSERT INTO suppliers (name, contact_person, phone, email, address)
      VALUES (?, ?, ?, ?, ?)
    `).run(name.trim(), (contact_person || '').trim(), (phone || '').trim(), (email || '').trim(), (address || '').trim());

    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(supplier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { name, contact_person, phone, email, address } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Supplier name is required.' });
    }
    const result = db.prepare(`
      UPDATE suppliers
      SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND is_active = 1
    `).run(name.trim(), (contact_person || '').trim(), (phone || '').trim(), (email || '').trim(), (address || '').trim(), req.params.id);

    if (result.changes === 0) return res.status(404).json({ error: 'Supplier not found.' });
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    res.json(supplier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  const hasProducts = db.prepare('SELECT COUNT(*) as count FROM products WHERE supplier_id = ? AND is_active = 1').get(req.params.id).count;
  if (hasProducts > 0) {
    db.prepare('UPDATE suppliers SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(req.params.id);
  } else {
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(req.params.id);
  }
  res.json({ message: 'Supplier deleted.' });
});

export default router;
