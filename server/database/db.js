import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcrypt';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'smartstock.db');
const db = new DatabaseSync(dbPath);

// Enable foreign keys and WAL mode for better concurrency
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// Add better-sqlite3 compatible transaction helper
db.transaction = (fn) => {
  return (...args) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
};

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      store_name TEXT NOT NULL DEFAULT 'SmartStock Retail',
      currency TEXT NOT NULL DEFAULT 'USD',
      dead_stock_days INTEGER NOT NULL DEFAULT 30,
      planning_days INTEGER NOT NULL DEFAULT 14,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      purchase_price REAL NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
      selling_price REAL NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
      current_stock INTEGER NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
      min_stock_level INTEGER NOT NULL DEFAULT 10 CHECK (min_stock_level >= 0),
      max_stock_level INTEGER NOT NULL DEFAULT 100 CHECK (max_stock_level >= 0),
      description TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      customer_name TEXT DEFAULT 'Walk-in Customer',
      total_amount REAL NOT NULL DEFAULT 0,
      total_profit REAL NOT NULL DEFAULT 0,
      payment_method TEXT DEFAULT 'Cash',
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL,
      purchase_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      profit REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      transaction_type TEXT NOT NULL CHECK (transaction_type IN ('STOCK_IN', 'STOCK_OUT', 'SALE', 'ADJUSTMENT')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      previous_stock INTEGER NOT NULL,
      new_stock INTEGER NOT NULL CHECK (new_stock >= 0),
      reason TEXT DEFAULT '',
      reference_id INTEGER,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
    CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at);
    CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);
    CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON sale_items(product_id);
    CREATE INDEX IF NOT EXISTS idx_inv_tx_product_id ON inventory_transactions(product_id);
    CREATE INDEX IF NOT EXISTS idx_inv_tx_created_at ON inventory_transactions(created_at);
  `);

  seedDemoData();
}

function seedDemoData() {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount > 0) return;

  const seedTx = db.transaction(() => {
    const passwordHash = bcrypt.hashSync('admin123', 10);
    const adminResult = db.prepare(`
      INSERT INTO users (name, email, password_hash, role, store_name, currency)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('Store Admin', 'admin@smartstock.local', passwordHash, 'admin', 'SmartStock Market', 'USD');
    const adminId = adminResult.lastInsertRowid;

    const categories = [
      ['Beverages', 'Soft drinks, juices, coffee, and tea'],
      ['Snacks', 'Chips, biscuits, nuts, and confectionery'],
      ['Dairy & Eggs', 'Milk, cheese, yogurt, and farm eggs'],
      ['Pantry Staples', 'Rice, pasta, flour, oils, and spices'],
      ['Personal Care', 'Soaps, shampoos, and daily hygiene'],
      ['Household', 'Cleaning supplies and paper goods']
    ];
    const insertCat = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
    const catIds = {};
    for (const [name, desc] of categories) {
      catIds[name] = insertCat.run(name, desc).lastInsertRowid;
    }

    const suppliers = [
      ['FreshDirect Distributors', 'Marcus Vance', '+1-555-0101', 'orders@freshdirect.example', '420 Market St, Suite 100'],
      ['Metro Wholesale Co.', 'Elena Rostova', '+1-555-0142', 'supply@metrowholesale.example', '880 Industrial Pkwy'],
      ['Pacific Beverage Group', 'David Chen', '+1-555-0188', 'sales@pacificbev.example', '150 Harbor Blvd'],
      ['PureCare Essentials', 'Sarah Jenkins', '+1-555-0199', 'b2b@purecare.example', '75 Oakridge Ave']
    ];
    const insertSup = db.prepare('INSERT INTO suppliers (name, contact_person, phone, email, address) VALUES (?, ?, ?, ?, ?)');
    const supIds = [];
    for (const s of suppliers) {
      supIds.push(insertSup.run(...s).lastInsertRowid);
    }

    const products = [
      ['Organic Arabica Coffee 500g', 'BEV-1001', catIds['Beverages'], supIds[2], 7.50, 12.99, 8, 15, 60, 'Whole bean medium roast coffee', 45],
      ['Sparkling Mineral Water 12pk', 'BEV-1002', catIds['Beverages'], supIds[2], 4.20, 7.49, 42, 20, 100, 'Natural spring sparkling water', 30],
      ['Green Tea Matcha Box', 'BEV-1003', catIds['Beverages'], supIds[2], 5.00, 9.50, 0, 12, 50, '20 individually wrapped tea bags', 40],
      ['Sea Salt Kettle Chips 150g', 'SNK-2001', catIds['Snacks'], supIds[1], 1.40, 2.99, 65, 25, 120, 'Crispy kettle-cooked potato chips', 25],
      ['Dark Chocolate Almonds 200g', 'SNK-2002', catIds['Snacks'], supIds[1], 3.10, 5.99, 9, 15, 70, '70% cocoa roasted almonds', 50],
      ['Whole Milk 1L', 'DRY-3001', catIds['Dairy & Eggs'], supIds[0], 1.20, 2.29, 28, 20, 80, 'Pasteurized farm fresh whole milk', 20],
      ['Free-Range Eggs 12ct', 'DRY-3002', catIds['Dairy & Eggs'], supIds[0], 2.40, 4.49, 11, 15, 60, 'Large brown free-range eggs', 20],
      ['Greek Yogurt 500g', 'DRY-3003', catIds['Dairy & Eggs'], supIds[0], 2.10, 3.99, 0, 10, 45, 'Plain strained Greek yogurt', 35],
      ['Basmati Rice 5kg', 'PNT-4001', catIds['Pantry Staples'], supIds[1], 6.80, 11.99, 34, 12, 60, 'Aged long-grain aromatic rice', 60],
      ['Extra Virgin Olive Oil 750ml', 'PNT-4002', catIds['Pantry Staples'], supIds[0], 8.50, 14.99, 18, 10, 40, 'Cold-pressed Mediterranean olive oil', 55],
      ['Artisan Pasta Fusilli 500g', 'PNT-4003', catIds['Pantry Staples'], supIds[1], 1.10, 2.49, 50, 20, 100, 'Bronze-die durum wheat pasta', 45],
      ['Botanical Hand Soap 300ml', 'PER-5001', catIds['Personal Care'], supIds[3], 2.80, 5.49, 22, 10, 50, 'Lavender & aloe moisturizing soap', 60],
      ['Eco Dishwashing Liquid 750ml', 'HSH-6001', catIds['Household'], supIds[3], 1.90, 3.79, 5, 12, 60, 'Plant-based grease-cutting formula', 40],
      ['Bamboo Paper Towels 6pk', 'HSH-6002', catIds['Household'], supIds[3], 4.50, 8.49, 19, 10, 45, '2-ply unbleached bamboo rolls', 50]
    ];

    const insertProd = db.prepare(`
      INSERT INTO products (name, sku, category_id, supplier_id, purchase_price, selling_price, current_stock, min_stock_level, max_stock_level, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '-' || ? || ' days'))
    `);
    const insertTx = db.prepare(`
      INSERT INTO inventory_transactions (product_id, transaction_type, quantity, previous_stock, new_stock, reason, created_by, created_at)
      VALUES (?, 'STOCK_IN', ?, 0, ?, 'Initial demo stock', ?, datetime('now', '-' || ? || ' days'))
    `);

    const prodRecords = [];
    for (const p of products) {
      const daysAgo = p[10];
      const res = insertProd.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], daysAgo);
      const pid = res.lastInsertRowid;
      if (p[6] > 0) {
        insertTx.run(pid, p[6], p[6], adminId, daysAgo);
      }
      prodRecords.push({ id: pid, name: p[0], sku: p[1], purchase_price: p[4], selling_price: p[5] });
    }

    // Create sample sales over the past 45 days (skipping Bamboo Paper Towels & Botanical Hand Soap so they appear in Dead Stock!)
    const sampleSales = [
      { daysAgo: 2, customer: 'Alice Morgan', method: 'Card', items: [[0, 2], [3, 4], [5, 3]] },
      { daysAgo: 4, customer: 'Walk-in Customer', method: 'Cash', items: [[1, 3], [6, 2], [10, 5]] },
      { daysAgo: 7, customer: 'Bistro Café', method: 'Transfer', items: [[0, 4], [5, 6], [9, 2]] },
      { daysAgo: 11, customer: 'Walk-in Customer', method: 'Cash', items: [[3, 6], [4, 3], [8, 2]] },
      { daysAgo: 15, customer: 'Liam Patel', method: 'Card', items: [[1, 5], [6, 3], [12, 2]] },
      { daysAgo: 21, customer: 'Walk-in Customer', method: 'Cash', items: [[3, 8], [10, 4], [5, 4]] },
      { daysAgo: 28, customer: 'Green Grocer', method: 'Card', items: [[8, 4], [9, 3], [1, 6]] },
      { daysAgo: 35, customer: 'Walk-in Customer', method: 'Cash', items: [[0, 3], [4, 2], [6, 4]] }
    ];

    const insertSale = db.prepare(`
      INSERT INTO sales (invoice_number, customer_name, total_amount, total_profit, payment_method, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-' || ? || ' days'))
    `);
    const insertSaleItem = db.prepare(`
      INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, purchase_price, subtotal, profit)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    sampleSales.forEach((s, idx) => {
      let totalAmount = 0;
      let totalProfit = 0;
      const computedItems = s.items.map(([pIdx, qty]) => {
        const prod = prodRecords[pIdx];
        const subtotal = Number((prod.selling_price * qty).toFixed(2));
        const profit = Number(((prod.selling_price - prod.purchase_price) * qty).toFixed(2));
        totalAmount += subtotal;
        totalProfit += profit;
        return { prod, qty, subtotal, profit };
      });

      const invNum = `INV-DEMO-${1001 + idx}`;
      const saleRes = insertSale.run(
        invNum,
        s.customer,
        Number(totalAmount.toFixed(2)),
        Number(totalProfit.toFixed(2)),
        s.method,
        adminId,
        s.daysAgo
      );
      const saleId = saleRes.lastInsertRowid;

      for (const item of computedItems) {
        insertSaleItem.run(
          saleId,
          item.prod.id,
          item.prod.name,
          item.prod.sku,
          item.qty,
          item.prod.selling_price,
          item.prod.purchase_price,
          item.subtotal,
          item.profit
        );
      }
    });
  });

  seedTx();
}

export default db;
