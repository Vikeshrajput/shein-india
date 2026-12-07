import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, type PoolClient } from "@neondatabase/serverless";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

type SqlValue = string | number | bigint | boolean | null | undefined | Uint8Array;
type SqlRow = Record<string, unknown>;
type RunResult = { changes: number; lastInsertRowid?: number };
type SqlConnection = {
  all<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  get<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T | undefined>;
  run(sql: string, params?: readonly SqlValue[]): Promise<RunResult>;
};
const databaseUrl = process.env.DATABASE_URL?.trim();
export const isPostgres = Boolean(databaseUrl);
const databasePath =
  process.env.DATABASE_PATH ??
  (process.env.VERCEL ? "/tmp/shein.db" : join(process.cwd(), "data", "shein.db"));
type SQLiteDatabase = import("better-sqlite3").Database;
type PgClient = PoolClient;

let pool: Pool | undefined;
let sqlite: SQLiteDatabase | undefined;
let initialization: Promise<void> | undefined;
let sqliteQueue = Promise.resolve();
const transactionContext = new AsyncLocalStorage<SqlConnection>();

const getPool = () => {
  if (!databaseUrl) throw new Error("DATABASE_URL is required for the Postgres database.");
  pool ??= new Pool({ connectionString: databaseUrl, max: 5 });
  return pool;
};

const getSQLite = async () => {
  if (!sqlite) {
    const { default: Database } = await import("better-sqlite3");
    mkdirSync(dirname(databasePath), { recursive: true });
    sqlite = new Database(databasePath);
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("busy_timeout = 5000");
  }
  return sqlite;
};

const withSQLiteLock = async <T>(work: () => Promise<T>): Promise<T> => {
  const previous = sqliteQueue;
  let release = () => {};
  sqliteQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await work();
  } finally {
    release();
  }
};

const postgresSql = (sql: string) => {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
};

const sqliteConnection = (database: SQLiteDatabase): SqlConnection => ({
  async all<T extends SqlRow = SqlRow>(sql: string, params: readonly SqlValue[] = []) {
    return database.prepare(sql).all(...params) as T[];
  },
  async get<T extends SqlRow = SqlRow>(sql: string, params: readonly SqlValue[] = []) {
    return database.prepare(sql).get(...params) as T | undefined;
  },
  async run(sql: string, params: readonly SqlValue[] = []) {
    const result = database.prepare(sql).run(...params.map((value) => value === undefined ? null : value));
    return { changes: result.changes, lastInsertRowid: Number(result.lastInsertRowid) };
  },
});

const postgresConnection = (client: Pool | PgClient): SqlConnection => ({
  async all<T extends SqlRow = SqlRow>(sql: string, params: readonly SqlValue[] = []) {
    const result = await client.query(postgresSql(sql), [...params]);
    return result.rows as T[];
  },
  async get<T extends SqlRow = SqlRow>(sql: string, params: readonly SqlValue[] = []) {
    const result = await client.query(postgresSql(sql), [...params]);
    return result.rows[0] as T | undefined;
  },
  async run(sql: string, params: readonly SqlValue[] = []) {
    const returnsId =
      /^\s*INSERT\s+INTO\s+(users|categories|products|login_requests|orders)\b/i.test(sql) &&
      !/\bRETURNING\b/i.test(sql);
    const query = returnsId ? `${sql} RETURNING id` : sql;
    const result = await client.query(postgresSql(query), [...params]);
    const id = result.rows[0]?.id;
    return {
      changes: result.rowCount ?? 0,
      ...(id === undefined ? {} : { lastInsertRowid: Number(id) }),
    };
  },
});

const rawTransaction = async <T>(work: (tx: SqlConnection) => Promise<T>): Promise<T> => {
  if (isPostgres) {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await work(postgresConnection(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  return withSQLiteLock(async () => {
    const database = await getSQLite();
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = await work(sqliteConnection(database));
      database.exec("COMMIT");
      return result;
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
};

const seedCatalog = async (connection: SqlConnection) => {
  const categories = [
    ["Women", "women"],
    ["Men", "men"],
    ["Trending", "trending"],
  ] as const;
  for (const [name, slug] of categories) {
    await connection.run(
      "INSERT INTO categories (name, slug) VALUES (?, ?) ON CONFLICT (slug) DO NOTHING",
      [name, slug],
    );
  }

  const productCount = await connection.get<{ count: number | string }>(
    "SELECT COUNT(*) AS count FROM products",
  );
  if (Number(productCount?.count ?? 0) > 0) return;

  const categoryRows = await connection.all<{ id: number; slug: string }>(
    "SELECT id, slug FROM categories",
  );
  const categoryIds = new Map(categoryRows.map((category) => [category.slug, category.id]));
  const products = [
    ["women", "Relaxed Satin Shirt", "relaxed-satin-shirt", "A polished everyday layer.", 549, "https://images.unsplash.com/photo-1596755389378-c31d21fd1273?auto=format&fit=crop&w=800&q=80", 40],
    ["women", "Minimal Knit Dress", "minimal-knit-dress", "Soft structure for the modern edit.", 899, "https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=800&q=80", 24],
    ["men", "Classic Overshirt", "classic-overshirt", "An easy layer with clean lines.", 749, "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=800&q=80", 18],
    ["trending", "Everyday Shoulder Bag", "everyday-shoulder-bag", "A compact finish for every look.", 499, "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=800&q=80", 35],
  ] as const;
  for (const [category, name, slug, description, price, imageUrl, stock] of products) {
    const categoryId = categoryIds.get(category);
    if (!categoryId) throw new Error(`Missing seeded product category: ${category}`);
    await connection.run(
      "INSERT INTO products (category_id, name, slug, description, price, image_url, stock) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (slug) DO NOTHING",
      [categoryId, name, slug, description, price, imageUrl, stock],
    );
  }
};

const initializeSQLite = async () => {
  const database = await getSQLite();
  database.exec(`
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

  const migrate = (table: string, column: string, definition: string) => {
    const columns = database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!columns.some((entry) => entry.name === column)) {
      database.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
    }
  };
  migrate("products", "source_product_id", "source_product_id TEXT");
  migrate("cart_items", "selected_size", "selected_size TEXT NOT NULL DEFAULT ''");
  migrate("cart_items", "selected_color", "selected_color TEXT NOT NULL DEFAULT ''");
  migrate("order_items", "selected_size", "selected_size TEXT NOT NULL DEFAULT ''");
  migrate("order_items", "selected_color", "selected_color TEXT NOT NULL DEFAULT ''");
  migrate("users", "role", "role TEXT NOT NULL DEFAULT 'customer'");
  migrate("users", "mobile", "mobile TEXT");
  migrate("login_requests", "otp_hash", "otp_hash TEXT");
  migrate("login_requests", "expires_at", "expires_at TEXT");
  migrate("login_requests", "attempts", "attempts INTEGER NOT NULL DEFAULT 0");
  migrate("login_requests", "verified_at", "verified_at TEXT");
  migrate("login_requests", "registration_token_hash", "registration_token_hash TEXT");
  migrate("orders", "payment_provider", "payment_provider TEXT NOT NULL DEFAULT 'demo'");
  migrate("orders", "payment_id", "payment_id TEXT");
  database.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile) WHERE mobile IS NOT NULL");
  await rawTransaction((connection) => seedCatalog(connection));
};

const initializePostgres = async () => {
  const schema = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      mobile TEXT,
      role TEXT NOT NULL DEFAULT 'customer',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE
    )`,
    `CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      source_product_id TEXT,
      description TEXT NOT NULL DEFAULT '',
      price INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS login_requests (
      id SERIAL PRIMARY KEY,
      mobile TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      otp_hash TEXT,
      expires_at TIMESTAMPTZ,
      attempts INTEGER NOT NULL DEFAULT 0,
      verified_at TIMESTAMPTZ,
      registration_token_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS cart_items (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      selected_size TEXT NOT NULL DEFAULT '',
      selected_color TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, product_id)
    )`,
    `CREATE TABLE IF NOT EXISTS wishlist_items (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, product_id)
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'pending',
      total INTEGER NOT NULL,
      payment_provider TEXT NOT NULL DEFAULT 'demo',
      payment_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS order_items (
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      unit_price INTEGER NOT NULL,
      selected_size TEXT NOT NULL DEFAULT '',
      selected_color TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (order_id, product_id)
    )`,
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile) WHERE mobile IS NOT NULL",
  ];
  const database = getPool();
  for (const statement of schema) await database.query(statement);
  await rawTransaction((connection) => seedCatalog(connection));
};

export const initializeDatabase = async () => {
  initialization ??= (isPostgres ? initializePostgres() : initializeSQLite()).catch((error: unknown) => {
    initialization = undefined;
    throw error;
  });
  await initialization;
};

const execute = async <T>(
  method: "all" | "get" | "run",
  sql: string,
  params: SqlValue[],
): Promise<T> => {
  const activeTransaction = transactionContext.getStore();
  if (activeTransaction) return activeTransaction[method](sql, params) as Promise<T>;

  await initializeDatabase();
  if (isPostgres) return postgresConnection(getPool())[method](sql, params) as Promise<T>;
  return withSQLiteLock(async () =>
    sqliteConnection(await getSQLite())[method](sql, params) as Promise<T>,
  );
};

export const db = {
  prepare(sql: string) {
    return {
      all: <T extends SqlRow = SqlRow>(...params: SqlValue[]) =>
        execute<T[]>("all", sql, params),
      get: <T extends SqlRow = SqlRow>(...params: SqlValue[]) =>
        execute<T | undefined>("get", sql, params),
      run: (...params: SqlValue[]) => execute<RunResult>("run", sql, params),
    };
  },
  transaction<T>(work: () => T | Promise<T>) {
    return async () => {
      await initializeDatabase();
      return rawTransaction((connection) =>
        transactionContext.run(connection, async () => await work()),
      );
    };
  },
};
