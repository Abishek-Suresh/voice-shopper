import pg from "pg";

let pool;
let ready;

export function usingDatabase() {
  return Boolean(process.env.DATABASE_URL);
}

function getPool() {
  if (!pool) pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  return pool;
}

const schema = `
CREATE TABLE IF NOT EXISTS items (
  id text PRIMARY KEY,
  parent_id text,
  section text,
  aisle text,
  name text NOT NULL,
  doc jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS items_parent_idx ON items (parent_id);
CREATE INDEX IF NOT EXISTS items_place_idx ON items (section, aisle);
CREATE TABLE IF NOT EXISTS item_aliases (
  item_id text NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  alias text NOT NULL,
  PRIMARY KEY (item_id, alias)
);
CREATE INDEX IF NOT EXISTS item_aliases_alias_idx ON item_aliases (alias);
CREATE TABLE IF NOT EXISTS sales (
  id text PRIMARY KEY,
  item_id text NOT NULL,
  line_id text,
  quantity numeric NOT NULL,
  open_qty numeric NOT NULL,
  returns jsonb NOT NULL DEFAULT '[]',
  session_id text
);
CREATE UNIQUE INDEX IF NOT EXISTS sales_line_idx ON sales (line_id) WHERE line_id <> '';
CREATE TABLE IF NOT EXISTS shop_profile (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  upi_id text NOT NULL DEFAULT '',
  payee text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS owners (
  username text PRIMARY KEY,
  password_hash text NOT NULL,
  role text NOT NULL
);
`;

function ensure() {
  if (!ready) {
    ready = getPool().query(schema);
  }
  return ready;
}

export async function readBook() {
  await ensure();
  const items = await getPool().query("SELECT doc FROM items ORDER BY id");
  if (!items.rows.length) return null;
  const sales = await getPool().query("SELECT id, item_id, line_id, quantity, open_qty, returns, session_id FROM sales");
  const shop = await getPool().query("SELECT upi_id, payee FROM shop_profile WHERE id = true");
  return {
    items: items.rows.map((row) => row.doc),
    sales: sales.rows.map((row) => ({
      id: row.id,
      itemId: row.item_id,
      lineId: row.line_id || "",
      quantity: Number(row.quantity),
      open: Number(row.open_qty),
      returns: row.returns || [],
      sessionId: row.session_id || "",
    })),
    shop: {
      upiId: shop.rows[0]?.upi_id || "",
      payee: shop.rows[0]?.payee || "",
    },
  };
}

export async function writeBook(book) {
  await ensure();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM item_aliases");
    await client.query("DELETE FROM items");
    for (const item of book.items) {
      await client.query(
        "INSERT INTO items (id, parent_id, section, aisle, name, doc) VALUES ($1, $2, $3, $4, $5, $6)",
        [item.id, item.parentId || null, item.section || "", item.aisle || "", item.name, item],
      );
      for (const alias of item.aliases || []) {
        const key = String(alias).toLowerCase();
        if (!key) continue;
        await client.query(
          "INSERT INTO item_aliases (item_id, alias) VALUES ($1, $2) ON CONFLICT DO NOTHING",
          [item.id, key],
        );
      }
    }
    await client.query("DELETE FROM sales");
    for (const sale of book.sales) {
      await client.query(
        "INSERT INTO sales (id, item_id, line_id, quantity, open_qty, returns, session_id) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [sale.id, sale.itemId, sale.lineId || null, sale.quantity, sale.open, JSON.stringify(sale.returns || []), sale.sessionId || ""],
      );
    }
    await client.query(
      `INSERT INTO shop_profile (id, upi_id, payee) VALUES (true, $1, $2)
       ON CONFLICT (id) DO UPDATE SET upi_id = EXCLUDED.upi_id, payee = EXCLUDED.payee`,
      [book.shop?.upiId || "", book.shop?.payee || ""],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function readOwners() {
  await ensure();
  const result = await getPool().query("SELECT username, password_hash, role FROM owners ORDER BY username");
  return result.rows.map((row) => ({
    username: row.username,
    passwordHash: row.password_hash,
    role: row.role,
  }));
}

export async function writeOwners(rows) {
  await ensure();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM owners");
    for (const owner of rows) {
      await client.query(
        "INSERT INTO owners (username, password_hash, role) VALUES ($1, $2, $3)",
        [owner.username, owner.passwordHash, owner.role],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
