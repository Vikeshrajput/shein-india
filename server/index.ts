import "dotenv/config";
import cors from "cors";
import express, { type Request, type Response } from "express";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { db } from "./db";

const app = express();
const port = Number(process.env.PORT ?? 4000);
const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";
const adminKey = process.env.ADMIN_KEY;
const demoOtpEnabled = process.env.DEMO_OTP_ENABLED === "true";
const demoOtp = "123456";

type AuthenticatedRequest = Request & { userId?: number };
type TwilioVerifyResult = {
  status?: string;
  code?: number;
};

type TwilioConfig = {
  accountSid: string;
  authToken: string;
  verifyServiceSid: string;
};

const getTwilioConfig = (): TwilioConfig | null => {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SERVICE_SID) return null;
  return {
    accountSid: TWILIO_ACCOUNT_SID,
    authToken: TWILIO_AUTH_TOKEN,
    verifyServiceSid: TWILIO_VERIFY_SERVICE_SID,
  };
};

const twilioVerifyRequest = (
  config: TwilioConfig,
  resource: "Verifications" | "VerificationCheck",
  fields: Record<string, string>,
) =>
  fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(config.verifyServiceSid)}/${resource}`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(fields),
    },
  );

app.use(cors({ origin: frontendUrl, credentials: true }));
app.use(express.json());

const hashPassword = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
};

const hashValue = (value: string) => createHash("sha256").update(value).digest("hex");

const matchesHash = (value: string, storedHash: string | null) => {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashValue(value), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const createSession = (userId: number) => {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    userId,
    expiresAt,
  );
  return token;
};

const getAuthUser = (userId: number) =>
  db.prepare("SELECT id, email, name, mobile, role, created_at FROM users WHERE id = ?").get(userId) as {
    id: number;
    email: string;
    name: string;
    mobile: string | null;
    role: string;
    created_at: string;
  };

const verifyPassword = (password: string, stored: string) => {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const expected = Buffer.from(key, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const getUserId = (req: AuthenticatedRequest) => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return undefined;
  const session = db.prepare("SELECT user_id, expires_at FROM sessions WHERE token = ?").get(token) as { user_id: number; expires_at: string } | undefined;
  if (!session || new Date(session.expires_at) <= new Date()) return undefined;
  return session.user_id;
};

const requireAuth = (req: AuthenticatedRequest, res: Response, next: () => void) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ error: "Authentication required" });
  req.userId = userId;
  next();
};

const requireAdmin = (req: Request, res: Response, next: () => void) => {
  if (!adminKey || req.headers["x-admin-key"] !== adminKey) return res.status(403).json({ error: "Admin access required" });
  next();
};

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "shein-api" }));

app.get("/api/categories", (_req, res) => {
  res.json(db.prepare("SELECT * FROM categories ORDER BY name").all());
});

app.get("/api/products", (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const search = typeof req.query.search === "string" ? `%${req.query.search}%` : "%";
  const minPrice = Number(req.query.minPrice ?? 0);
  const maxPrice = Number(req.query.maxPrice ?? 2147483647);
  const sort = req.query.sort === "price-asc" ? "products.price ASC" : req.query.sort === "price-desc" ? "products.price DESC" : "products.created_at DESC";
  const products = db.prepare(`SELECT products.*, categories.name AS category_name, categories.slug AS category_slug FROM products JOIN categories ON categories.id = products.category_id WHERE (? IS NULL OR categories.slug = ?) AND (products.name LIKE ? OR products.description LIKE ?) AND products.price BETWEEN ? AND ? ORDER BY ${sort}`).all(category ?? null, category ?? null, search, search, minPrice, maxPrice);
  res.json(products);
});

app.get("/api/products/:slug", (req, res) => {
  const product = db.prepare("SELECT products.*, categories.name AS category_name, categories.slug AS category_slug FROM products JOIN categories ON categories.id = products.category_id WHERE products.slug = ?").get(req.params.slug);
  if (!product) return res.status(404).json({ error: "Product not found" });
  res.json(product);
});

app.post("/api/auth/register", (req, res) => {
  const { email, password, name } = req.body as { email?: string; password?: string; name?: string };
  const normalizedEmail = email?.trim().toLowerCase();
  const normalizedName = name?.trim();
  if (
    !normalizedEmail ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    !normalizedName ||
    typeof password !== "string" ||
    password.length < 8
  ) {
    return res.status(400).json({ error: "Enter a valid name and email, and a password with at least 8 characters" });
  }
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail)) {
    return res.status(409).json({ error: "An account with that email already exists" });
  }

  const createAccount = db.transaction(() => {
    const result = db.prepare("INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)").run(
      normalizedEmail,
      hashPassword(password),
      normalizedName,
    );
    const userId = Number(result.lastInsertRowid);
    const token = createSession(userId);
    return { userId, token };
  });
  const { userId, token } = createAccount();
  res.status(201).json({
    token,
    user: { id: userId, email: normalizedEmail, name: normalizedName },
  });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  const normalizedEmail = email?.trim().toLowerCase();
  const user = normalizedEmail ? db.prepare("SELECT id, email, name, password_hash, mobile FROM users WHERE email = ?").get(normalizedEmail) as { id: number; email: string; name: string; password_hash: string; mobile: string | null } | undefined : undefined;
  if (!user || typeof password !== "string" || !verifyPassword(password, user.password_hash)) return res.status(401).json({ error: "Invalid email or password" });
  const token = createSession(user.id);
  res.json({ token, user: { id: user.id, email: user.email, name: user.name, mobile: user.mobile } });
});

app.post("/api/auth/phone/start", async (req, res) => {
  const { mobile } = req.body as { mobile?: string };
  const normalizedMobile = typeof mobile === "string" ? mobile.replace(/\D/g, "") : "";
  if (!normalizedMobile || normalizedMobile.length !== 10) return res.status(400).json({ error: "Enter a valid 10-digit mobile number" });

  const recentRequests = db.prepare(
    "SELECT COUNT(*) AS count FROM login_requests WHERE mobile = ? AND created_at >= datetime('now', '-15 minutes')",
  ).get(normalizedMobile) as { count: number };
  if (recentRequests.count >= 5) {
    return res.status(429).json({ error: "Too many code requests. Try again later." });
  }

  const twilio = getTwilioConfig();
  if (demoOtpEnabled) {
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const result = db.prepare(
      "INSERT INTO login_requests (mobile, status, otp_hash, expires_at) VALUES (?, 'pending', ?, ?)",
    ).run(normalizedMobile, hashValue(demoOtp), expiresAt);
    return res.status(201).json({
      requestId: Number(result.lastInsertRowid),
      expiresInSeconds: 600,
    });
  }
  if (!twilio) {
    return res.status(503).json({
      error: "SMS login is unavailable until Twilio Verify is configured.",
    });
  }

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const result = db.prepare(
    "INSERT INTO login_requests (mobile, status, expires_at) VALUES (?, 'sending', ?)",
  ).run(normalizedMobile, expiresAt);
  const requestId = Number(result.lastInsertRowid);

  try {
    const response = await twilioVerifyRequest(twilio, "Verifications", {
      To: `+91${normalizedMobile}`,
      Channel: "sms",
    });
    const twilioResult = (await response.json()) as TwilioVerifyResult;
    if (!response.ok || twilioResult.status !== "pending") {
      db.prepare("UPDATE login_requests SET status = 'failed' WHERE id = ?").run(requestId);
      console.error("Twilio Verify could not start a verification.", {
        requestId,
        status: response.status,
        code: twilioResult.code,
      });
      return res.status(502).json({ error: "Could not send an SMS code. Check the number and try again." });
    }

    db.prepare("UPDATE login_requests SET status = 'pending' WHERE id = ?").run(requestId);
    res.status(201).json({ requestId, expiresInSeconds: 600 });
  } catch (requestError) {
    db.prepare("UPDATE login_requests SET status = 'failed' WHERE id = ?").run(requestId);
    console.error("Twilio Verify request failed.", {
      requestId,
      error: requestError instanceof Error ? requestError.message : "Unknown provider error",
    });
    res.status(502).json({ error: "SMS delivery failed. Please try again." });
  }
});

app.post("/api/auth/phone/verify", async (req, res) => {
  const twilio = getTwilioConfig();
  if (!demoOtpEnabled && !twilio) {
    return res.status(503).json({
      error: "SMS login is unavailable until Twilio Verify is configured.",
    });
  }
  const { requestId, mobile, otp } = req.body as {
    requestId?: number;
    mobile?: string;
    otp?: string;
  };
  const normalizedMobile = typeof mobile === "string" ? mobile.replace(/\D/g, "") : "";
  if (
    !Number.isSafeInteger(requestId) ||
    !normalizedMobile ||
    normalizedMobile.length !== 10 ||
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  ) {
    return res.status(400).json({ error: "Enter the 10-digit number and 6-digit code." });
  }

  const request = db.prepare(
    "SELECT id, mobile, status, otp_hash, expires_at, attempts FROM login_requests WHERE id = ?",
  ).get(requestId) as {
    id: number;
    mobile: string;
    status: string;
    otp_hash: string | null;
    expires_at: string | null;
    attempts: number;
  } | undefined;
  if (!request || request.mobile !== normalizedMobile) {
    return res.status(404).json({ error: "Verification request not found. Request a new code." });
  }
  if (request.status === "locked") {
    return res.status(429).json({ error: "Too many incorrect codes. Request a new code." });
  }
  if (request.status !== "pending") {
    return res.status(409).json({ error: "This code has already been used. Request a new code." });
  }
  if (!request.expires_at || new Date(request.expires_at) <= new Date()) {
    db.prepare("UPDATE login_requests SET status = 'expired', otp_hash = NULL WHERE id = ?").run(request.id);
    return res.status(410).json({ error: "This code has expired. Request a new one." });
  }

  let approved = false;
  if (demoOtpEnabled) {
    approved = matchesHash(otp, request.otp_hash);
  } else if (twilio) {
    let response: globalThis.Response;
    let twilioResult: TwilioVerifyResult;
    try {
      response = await twilioVerifyRequest(twilio, "VerificationCheck", {
        To: `+91${normalizedMobile}`,
        Code: otp,
      });
      twilioResult = (await response.json()) as TwilioVerifyResult;
    } catch (requestError) {
      console.error("Twilio Verify check failed.", {
        requestId: request.id,
        error: requestError instanceof Error ? requestError.message : "Unknown provider error",
      });
      return res.status(502).json({ error: "Could not verify the code. Please try again." });
    }

    if (response.status === 404) {
      db.prepare("UPDATE login_requests SET status = 'expired' WHERE id = ?").run(request.id);
      return res.status(410).json({ error: "This code is invalid or expired. Request a new one." });
    }
    if (response.status === 429 || twilioResult.code === 60202) {
      db.prepare("UPDATE login_requests SET status = 'locked' WHERE id = ?").run(request.id);
      return res.status(429).json({ error: "Too many verification attempts. Request a new code later." });
    }
    if (!response.ok && response.status !== 400) {
      console.error("Twilio Verify rejected a code check.", {
        requestId: request.id,
        status: response.status,
        code: twilioResult.code,
      });
      return res.status(502).json({ error: "Could not verify the code. Please try again." });
    }

    approved = response.ok && twilioResult.status === "approved";
  }

  if (!approved) {
    const attempts = request.attempts + 1;
    db.prepare("UPDATE login_requests SET attempts = ?, status = ? WHERE id = ?").run(
      attempts,
      attempts >= 5 ? "locked" : "pending",
      request.id,
    );
    return res.status(attempts >= 5 ? 429 : 401).json({
      error: attempts >= 5 ? "Too many incorrect codes. Request a new code." : "That code is incorrect.",
    });
  }

  db.prepare(
    "UPDATE login_requests SET status = 'verified', verified_at = ? WHERE id = ?",
  ).run(new Date().toISOString(), request.id);

  const user = db.prepare("SELECT id, email, name, mobile FROM users WHERE mobile = ?").get(
    normalizedMobile,
  ) as { id: number; email: string; name: string; mobile: string } | undefined;
  if (user) {
    db.prepare("UPDATE login_requests SET status = 'complete' WHERE id = ?").run(request.id);
    return res.json({ token: createSession(user.id), user });
  }

  const registrationToken = randomBytes(32).toString("hex");
  db.prepare("UPDATE login_requests SET registration_token_hash = ? WHERE id = ?").run(
    hashValue(registrationToken),
    request.id,
  );
  res.json({ needsProfile: true, requestId: request.id, registrationToken });
});

app.post("/api/auth/phone/register", (req, res) => {
  const { requestId, registrationToken, name } = req.body as {
    requestId?: number;
    registrationToken?: string;
    name?: string;
  };
  const normalizedName = typeof name === "string" ? name.trim() : "";
  if (
    !Number.isSafeInteger(requestId) ||
    typeof registrationToken !== "string" ||
    !normalizedName ||
    normalizedName.length < 2 ||
    normalizedName.length > 80
  ) {
    return res.status(400).json({ error: "Enter your name to finish creating your account." });
  }

  const registration = db.prepare(
    "SELECT mobile, status, verified_at, registration_token_hash FROM login_requests WHERE id = ?",
  ).get(requestId) as {
    mobile: string;
    status: string;
    verified_at: string | null;
    registration_token_hash: string | null;
  } | undefined;
  if (
    !registration ||
    registration.status !== "verified" ||
    !registration.verified_at ||
    Date.now() - new Date(registration.verified_at).getTime() > 10 * 60 * 1000 ||
    !matchesHash(registrationToken, registration.registration_token_hash)
  ) {
    return res.status(410).json({ error: "Phone verification expired. Request a new code." });
  }

  const createPhoneAccount = db.transaction(() => {
    const currentRegistration = db.prepare(
      "SELECT mobile, status, verified_at, registration_token_hash FROM login_requests WHERE id = ?",
    ).get(requestId) as {
      mobile: string;
      status: string;
      verified_at: string | null;
      registration_token_hash: string | null;
    } | undefined;
    if (
      !currentRegistration ||
      currentRegistration.status !== "verified" ||
      !currentRegistration.verified_at ||
      Date.now() - new Date(currentRegistration.verified_at).getTime() > 10 * 60 * 1000 ||
      !matchesHash(registrationToken, currentRegistration.registration_token_hash)
    ) {
      return null;
    }

    const existing = db.prepare("SELECT id FROM users WHERE mobile = ?").get(currentRegistration.mobile) as
      | { id: number }
      | undefined;
    const userId = existing
      ? existing.id
      : Number(db.prepare(
          "INSERT INTO users (email, password_hash, name, mobile) VALUES (?, ?, ?, ?)",
        ).run(
          `mobile-${currentRegistration.mobile}@phone.shein.local`,
          hashPassword(randomBytes(32).toString("hex")),
          normalizedName,
          currentRegistration.mobile,
        ).lastInsertRowid);
    db.prepare(
      "UPDATE login_requests SET status = 'complete', registration_token_hash = NULL WHERE id = ?",
    ).run(requestId);
    const token = createSession(userId);
    return { token, user: getAuthUser(userId) };
  });
  const result = createPhoneAccount();
  if (!result) {
    return res.status(410).json({ error: "Phone verification expired. Request a new code." });
  }
  res.status(201).json(result);
});

app.get("/api/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(db.prepare("SELECT id, email, name, mobile, role, created_at FROM users WHERE id = ?").get(req.userId));
});

app.get("/api/admin/summary", requireAdmin, (_req, res) => {
  const revenue = db.prepare("SELECT COALESCE(SUM(total), 0) AS value FROM orders WHERE status != 'cancelled'").get() as { value: number };
  const summary = {
    revenue: revenue.value,
    orders: (db.prepare("SELECT COUNT(*) AS value FROM orders").get() as { value: number }).value,
    customers: (db.prepare("SELECT COUNT(*) AS value FROM users WHERE role = 'customer'").get() as { value: number }).value,
    products: (db.prepare("SELECT COUNT(*) AS value FROM products").get() as { value: number }).value,
    lowStock: (db.prepare("SELECT COUNT(*) AS value FROM products WHERE stock < 10").get() as { value: number }).value,
    recentOrders: db.prepare("SELECT orders.id, orders.status, orders.total, orders.created_at, users.name, users.email FROM orders JOIN users ON users.id = orders.user_id ORDER BY orders.created_at DESC LIMIT 8").all(),
    bestSellers: db.prepare("SELECT products.name, SUM(order_items.quantity) AS units FROM order_items JOIN products ON products.id = order_items.product_id GROUP BY products.id ORDER BY units DESC LIMIT 5").all(),
  };
  res.json(summary);
});

app.get("/api/admin/users", requireAdmin, (_req, res) => {
  res.json(db.prepare("SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC").all());
});

app.patch("/api/admin/users/:id", requireAdmin, (req, res) => {
  const { role } = req.body as { role?: string };
  if (!role || !["customer", "support", "editor", "admin"].includes(role)) return res.status(400).json({ error: "Invalid role" });
  const result = db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, req.params.id);
  if (!result.changes) return res.status(404).json({ error: "User not found" });
  res.json({ ok: true });
});

app.get("/api/cart", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(db.prepare("SELECT cart_items.quantity, cart_items.selected_size, cart_items.selected_color, products.source_product_id, products.name, products.description, products.price, products.image_url, categories.name AS category_name FROM cart_items JOIN products ON products.id = cart_items.product_id JOIN categories ON categories.id = products.category_id WHERE cart_items.user_id = ?").all(req.userId));
});

app.post("/api/cart", requireAuth, (req: AuthenticatedRequest, res) => {
  const { productId, quantity = 1 } = req.body as { productId?: number; quantity?: number };
  if (!productId || !Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ error: "A valid productId and quantity are required" });
  db.prepare("INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?) ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = quantity + excluded.quantity").run(req.userId, productId, quantity);
  res.status(201).json({ ok: true });
});

app.post("/api/cart/sync", requireAuth, (req: AuthenticatedRequest, res) => {
  const { items } = req.body as {
    items?: {
      productId?: string;
      name?: string;
      price?: number;
      imageUrl?: string;
      gender?: string;
      quantity?: number;
      size?: string;
      color?: string;
    }[];
  };
  if (
    !Array.isArray(items) ||
    items.length > 100 ||
    items.some((item) =>
      !item.productId ||
      !item.name ||
      !Number.isInteger(item.price) ||
      item.price === undefined ||
      item.price < 1 ||
      !item.imageUrl ||
      !Number.isInteger(item.quantity) ||
      item.quantity === undefined ||
      item.quantity < 1 ||
      !item.size ||
      !item.color
    )
  ) {
    return res.status(400).json({ error: "A complete product, size, color, and quantity are required for every cart item" });
  }

  const syncCart = db.transaction(() => {
    db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.userId);
    const getCategory = db.prepare("SELECT id FROM categories WHERE slug = ?");
    const fallbackCategory = db.prepare("SELECT id FROM categories ORDER BY id LIMIT 1").get() as { id: number } | undefined;
    const getProduct = db.prepare("SELECT id FROM products WHERE slug = ?");
    const insertProduct = db.prepare(
      "INSERT INTO products (category_id, name, slug, source_product_id, description, price, image_url, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    const updateProduct = db.prepare(
      "UPDATE products SET name = ?, source_product_id = ?, price = ?, image_url = ?, stock = MAX(stock, 999) WHERE id = ?",
    );
    const insertCartItem = db.prepare(
      "INSERT INTO cart_items (user_id, product_id, quantity, selected_size, selected_color) VALUES (?, ?, ?, ?, ?)",
    );

    for (const item of items) {
      const genderSlug = item.gender?.toLowerCase();
      const category = (genderSlug ? getCategory.get(genderSlug) : undefined) as { id: number } | undefined;
      const categoryId = category?.id ?? fallbackCategory?.id;
      if (!categoryId) throw new Error("No product category is configured");

      const safeVariant = [item.productId ?? "", item.size ?? "", item.color ?? ""]
        .map((value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-"))
        .join("-");
      const slug = `storefront-${safeVariant}`;
      const existing = getProduct.get(slug) as { id: number } | undefined;
      const productId = existing
        ? existing.id
        : Number(insertProduct.run(
          categoryId,
          item.name,
          slug,
          item.productId,
          `Size: ${item.size}; Color: ${item.color}`,
          item.price,
          item.imageUrl,
          999,
        ).lastInsertRowid);
      if (existing) updateProduct.run(item.name, item.productId, item.price, item.imageUrl, productId);
      insertCartItem.run(req.userId, productId, item.quantity, item.size, item.color);
    }

    return items.length;
  });

  res.json({ ok: true, items: syncCart() });
});

app.delete("/api/cart/:productId", requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?").run(req.userId, req.params.productId);
  res.status(204).send();
});

app.get("/api/wishlist", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(db.prepare("SELECT products.* FROM wishlist_items JOIN products ON products.id = wishlist_items.product_id WHERE wishlist_items.user_id = ? ORDER BY wishlist_items.created_at DESC").all(req.userId));
});

app.post("/api/wishlist/:productId", requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare("INSERT OR IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)").run(req.userId, req.params.productId);
  res.status(201).json({ ok: true });
});

app.delete("/api/wishlist/:productId", requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare("DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?").run(req.userId, req.params.productId);
  res.status(204).send();
});

app.get("/api/orders", requireAuth, (req: AuthenticatedRequest, res) => {
  const orders = db.prepare("SELECT id, status, total, payment_provider, payment_id, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC").all(req.userId) as { id: number; status: string; total: number; payment_provider: string; payment_id: string | null; created_at: string }[];
  const items = db.prepare("SELECT order_items.order_id, order_items.quantity, order_items.unit_price, order_items.selected_size, order_items.selected_color, products.name, products.image_url FROM order_items JOIN products ON products.id = order_items.product_id WHERE order_items.order_id IN (SELECT id FROM orders WHERE user_id = ?)").all(req.userId) as { order_id: number; quantity: number; unit_price: number; selected_size: string; selected_color: string; name: string; image_url: string }[];
  res.json(orders.map((order) => ({ ...order, items: items.filter((item) => item.order_id === order.id) })));
});

// Payment providers share this contract: create an intent, then confirm it server-side.
const createDemoPaymentIntent = (amount: number) => ({
  id: `demo_pi_${randomBytes(10).toString("hex")}`,
  provider: "demo",
  amount,
  currency: "INR",
  status: "requires_confirmation",
  testCards: { success: "4242 4242 4242 4242", failure: "4000 0000 0000 0002" },
});

app.post("/api/payments/intents", requireAuth, (req: AuthenticatedRequest, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isInteger(amount) || amount < 1) return res.status(400).json({ error: "A valid payment amount is required" });
  res.status(201).json(createDemoPaymentIntent(amount));
});

app.post("/api/payments/confirm", requireAuth, (req: AuthenticatedRequest, res) => {
  const { paymentId, cardNumber, amount } = req.body as { paymentId?: string; cardNumber?: string; amount?: number };
  if (!paymentId || !cardNumber || !Number.isInteger(amount) || amount === undefined || amount < 1) return res.status(400).json({ error: "Payment id, card number, and amount are required" });
  if (cardNumber.replace(/\s/g, "") === "4000000000000002") return res.status(402).json({ error: "The demo bank declined this card" });
  if (cardNumber.replace(/\s/g, "") !== "4242424242424242") return res.status(400).json({ error: "Use the demo success card 4242 4242 4242 4242" });

  const items = db.prepare("SELECT cart_items.product_id, cart_items.quantity, cart_items.selected_size, cart_items.selected_color, products.price, products.stock FROM cart_items JOIN products ON products.id = cart_items.product_id WHERE cart_items.user_id = ?").all(req.userId) as { product_id: number; quantity: number; selected_size: string; selected_color: string; price: number; stock: number }[];
  if (items.length === 0) return res.status(400).json({ error: "Your cart is empty" });
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (total !== amount) return res.status(409).json({ error: "Cart total changed. Refresh checkout and try again." });
  if (items.some((item) => item.quantity > item.stock)) return res.status(409).json({ error: "One or more products no longer have enough stock" });

  const createPaidOrder = db.transaction(() => {
    const order = db.prepare("INSERT INTO orders (user_id, status, total, payment_provider, payment_id) VALUES (?, 'paid', ?, 'demo', ?)").run(req.userId, total, paymentId);
    const insertItem = db.prepare("INSERT INTO order_items (order_id, product_id, quantity, unit_price, selected_size, selected_color) VALUES (?, ?, ?, ?, ?, ?)");
    const reduceStock = db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?");
    for (const item of items) {
      insertItem.run(order.lastInsertRowid, item.product_id, item.quantity, item.price, item.selected_size, item.selected_color);
      reduceStock.run(item.quantity, item.product_id);
    }
    db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.userId);
    return Number(order.lastInsertRowid);
  });
  res.status(201).json({ orderId: createPaidOrder(), paymentId, status: "succeeded", provider: "demo" });
});

app.post("/api/admin/categories", requireAdmin, (req, res) => {
  const { name, slug } = req.body as { name?: string; slug?: string };
  if (!name || !slug) return res.status(400).json({ error: "name and slug are required" });
  try {
    const result = db.prepare("INSERT INTO categories (name, slug) VALUES (?, ?)").run(name, slug);
    res.status(201).json({ id: result.lastInsertRowid, name, slug });
  } catch { res.status(409).json({ error: "Category already exists" }); }
});

app.delete("/api/admin/categories/:id", requireAdmin, (req, res) => {
  db.prepare("DELETE FROM categories WHERE id = ?").run(req.params.id);
  res.status(204).send();
});

app.post("/api/admin/products", requireAdmin, (req, res) => {
  const { categoryId, name, slug, description = "", price, imageUrl, stock = 0 } = req.body as { categoryId?: number; name?: string; slug?: string; description?: string; price?: number; imageUrl?: string; stock?: number };
  if (!categoryId || !name || !slug || !price || !imageUrl) return res.status(400).json({ error: "categoryId, name, slug, price, and imageUrl are required" });
  try {
    const result = db.prepare("INSERT INTO products (category_id, name, slug, description, price, image_url, stock) VALUES (?, ?, ?, ?, ?, ?, ?)").run(categoryId, name, slug, description, price, imageUrl, stock);
    res.status(201).json({ id: result.lastInsertRowid, name, slug });
  } catch { res.status(409).json({ error: "Product slug already exists or category is invalid" }); }
});

app.patch("/api/admin/products/:id", requireAdmin, (req, res) => {
  const { name, description, price, imageUrl, stock, categoryId } = req.body as { name?: string; description?: string; price?: number; imageUrl?: string; stock?: number; categoryId?: number };
  const result = db.prepare("UPDATE products SET name = COALESCE(?, name), description = COALESCE(?, description), price = COALESCE(?, price), image_url = COALESCE(?, image_url), stock = COALESCE(?, stock), category_id = COALESCE(?, category_id) WHERE id = ?").run(name, description, price, imageUrl, stock, categoryId, req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Product not found" });
  res.json({ ok: true });
});

app.delete("/api/admin/products/:id", requireAdmin, (req, res) => {
  db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
  res.status(204).send();
});

app.get("/api/admin/orders", requireAdmin, (_req, res) => {
  res.json(db.prepare("SELECT orders.*, users.email, users.name FROM orders JOIN users ON users.id = orders.user_id ORDER BY orders.created_at DESC").all());
});

app.patch("/api/admin/orders/:id", requireAdmin, (req, res) => {
  const { status } = req.body as { status?: string };
  if (!status || !["pending", "paid", "shipped", "delivered", "cancelled"].includes(status)) return res.status(400).json({ error: "Invalid order status" });
  const result = db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Order not found" });
  res.json({ ok: true });
});

app.post("/api/orders", requireAuth, (req: AuthenticatedRequest, res) => {
  const items = db.prepare("SELECT cart_items.product_id, cart_items.quantity, products.price FROM cart_items JOIN products ON products.id = cart_items.product_id WHERE cart_items.user_id = ?").all(req.userId) as { product_id: number; quantity: number; price: number }[];
  if (items.length === 0) return res.status(400).json({ error: "Your cart is empty" });
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const createOrder = db.transaction(() => {
    const order = db.prepare("INSERT INTO orders (user_id, total) VALUES (?, ?)").run(req.userId, total);
    const insertItem = db.prepare("INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)");
    for (const item of items) insertItem.run(order.lastInsertRowid, item.product_id, item.quantity, item.price);
    db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.userId);
    return Number(order.lastInsertRowid);
  });
  res.status(201).json({ orderId: createOrder(), total });
});

app.listen(port, () => console.log(`Shein API listening on http://localhost:${port}`));
