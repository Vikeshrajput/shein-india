import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const databasePath = process.env.DATABASE_PATH ?? join(process.cwd(), "data", "shein.db");
mkdirSync(dirname(databasePath), { recursive: true });

export const db = new Database(databasePath);
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT,
    role TEXT NOT NULL DEFAULT 'customer',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    source_product_id TEXT,
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL,
    image_url TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS login_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    otp_hash TEXT,
    expires_at TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    verified_at TEXT,
    registration_token_hash TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS cart_items (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    selected_size TEXT NOT NULL DEFAULT '',
    selected_color TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE IF NOT EXISTS wishlist_items (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, product_id)
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'pending',
    total INTEGER NOT NULL,
    payment_provider TEXT NOT NULL DEFAULT 'demo',
    payment_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_items (
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit_price INTEGER NOT NULL,
    selected_size TEXT NOT NULL DEFAULT '',
    selected_color TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (order_id, product_id)
  );
`);

const productColumns = db.prepare("PRAGMA table_info(products)").all() as { name: string }[];
if (!productColumns.some((column) => column.name === "source_product_id")) {
  db.exec("ALTER TABLE products ADD COLUMN source_product_id TEXT");
}

const cartItemColumns = db.prepare("PRAGMA table_info(cart_items)").all() as { name: string }[];
if (!cartItemColumns.some((column) => column.name === "selected_size")) {
  db.exec("ALTER TABLE cart_items ADD COLUMN selected_size TEXT NOT NULL DEFAULT ''");
}
if (!cartItemColumns.some((column) => column.name === "selected_color")) {
  db.exec("ALTER TABLE cart_items ADD COLUMN selected_color TEXT NOT NULL DEFAULT ''");
}

const orderItemColumns = db.prepare("PRAGMA table_info(order_items)").all() as { name: string }[];
if (!orderItemColumns.some((column) => column.name === "selected_size")) {
  db.exec("ALTER TABLE order_items ADD COLUMN selected_size TEXT NOT NULL DEFAULT ''");
}
if (!orderItemColumns.some((column) => column.name === "selected_color")) {
  db.exec("ALTER TABLE order_items ADD COLUMN selected_color TEXT NOT NULL DEFAULT ''");
}

const userColumns = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
if (!userColumns.some((column) => column.name === "role")) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'");
}
if (!userColumns.some((column) => column.name === "mobile")) {
  db.exec("ALTER TABLE users ADD COLUMN mobile TEXT");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile) WHERE mobile IS NOT NULL");

const loginRequestColumns = db.prepare("PRAGMA table_info(login_requests)").all() as { name: string }[];
if (!loginRequestColumns.some((column) => column.name === "otp_hash")) {
  db.exec("ALTER TABLE login_requests ADD COLUMN otp_hash TEXT");
}
if (!loginRequestColumns.some((column) => column.name === "expires_at")) {
  db.exec("ALTER TABLE login_requests ADD COLUMN expires_at TEXT");
}
if (!loginRequestColumns.some((column) => column.name === "attempts")) {
  db.exec("ALTER TABLE login_requests ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
}
if (!loginRequestColumns.some((column) => column.name === "verified_at")) {
  db.exec("ALTER TABLE login_requests ADD COLUMN verified_at TEXT");
}
if (!loginRequestColumns.some((column) => column.name === "registration_token_hash")) {
  db.exec("ALTER TABLE login_requests ADD COLUMN registration_token_hash TEXT");
}

const orderColumns = db.prepare("PRAGMA table_info(orders)").all() as { name: string }[];
if (!orderColumns.some((column) => column.name === "payment_provider")) db.exec("ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'demo'");
if (!orderColumns.some((column) => column.name === "payment_id")) db.exec("ALTER TABLE orders ADD COLUMN payment_id TEXT");

const categoryCount = db.prepare("SELECT COUNT(*) AS count FROM categories").get() as { count: number };
if (categoryCount.count === 0) {
  const insertCategory = db.prepare("INSERT INTO categories (name, slug) VALUES (?, ?)");
  const insertProduct = db.prepare(
    "INSERT INTO products (category_id, name, slug, description, price, image_url, stock) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  const seed = db.transaction(() => {
    const categories = [
      ["Women", "women"],
      ["Men", "men"],
      ["Trending", "trending"],
    ];
    const categoryIds = new Map<string, number>();
    for (const [name, slug] of categories) {
      const result = insertCategory.run(name, slug);
      categoryIds.set(slug, Number(result.lastInsertRowid));
    }
    const products = [
      ["women", "Relaxed Satin Shirt", "relaxed-satin-shirt", "A polished everyday layer.", 549, "https://images.unsplash.com/photo-1596755389378-c31d21fd1273?auto=format&fit=crop&w=800&q=80", 40],
      ["women", "Minimal Knit Dress", "minimal-knit-dress", "Soft structure for the modern edit.", 899, "https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=800&q=80", 24],
      ["men", "Classic Overshirt", "classic-overshirt", "An easy layer with clean lines.", 749, "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=800&q=80", 18],
      ["trending", "Everyday Shoulder Bag", "everyday-shoulder-bag", "A compact finish for every look.", 499, "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=800&q=80", 35],
    ];
    for (const [category, name, slug, description, price, imageUrl, stock] of products) {
      insertProduct.run(categoryIds.get(category as string), name, slug, description, price, imageUrl, stock);
    }
  });
  seed();
}
