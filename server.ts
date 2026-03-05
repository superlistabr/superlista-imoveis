import express from "express";
import { createServer as createViteServer } from "vite";
import axios from "axios";
import Database from "better-sqlite3";
import path from "path";
import pg from "pg";

// Database Abstraction
let db: any;
const isPostgres = !!process.env.DATABASE_URL;

if (isPostgres) {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  db = {
    prepare: (sql: string) => ({
      all: async (...args: any[]) => (await pool.query(sql.replace(/\?/g, (_, i) => `$${i + 1}`), args)).rows,
      get: async (...args: any[]) => (await pool.query(sql.replace(/\?/g, (_, i) => `$${i + 1}`), args)).rows[0],
      run: async (...args: any[]) => {
        const res = await pool.query(sql.replace(/\?/g, (_, i) => `$${i + 1}`), args);
        return { lastInsertRowid: (res as any).rows[0]?.id || null };
      }
    }),
    exec: (sql: string) => pool.query(sql)
  };
} else {
  const sqlite = new Database("properties.db");
  db = {
    prepare: (sql: string) => ({
      all: (...args: any[]) => sqlite.prepare(sql).all(...args),
      get: (...args: any[]) => sqlite.prepare(sql).get(...args),
      run: (...args: any[]) => sqlite.prepare(sql).run(...args)
    }),
    exec: (sql: string) => sqlite.exec(sql)
  };
}

// Initialize database with user_id for multi-tenancy
async function initDb() {
  const schema = `
    CREATE TABLE IF NOT EXISTS properties (
      id ${isPostgres ? 'SERIAL' : 'INTEGER'} PRIMARY KEY ${isPostgres ? '' : 'AUTOINCREMENT'},
      user_id TEXT NOT NULL,
      neighborhood TEXT,
      city TEXT,
      state TEXT,
      price TEXT,
      condo_fee TEXT,
      tax TEXT,
      type TEXT,
      bedrooms INTEGER,
      bathrooms INTEGER,
      parking_spots INTEGER,
      area TEXT,
      description TEXT,
      images TEXT,
      url TEXT,
      source TEXT,
      operation_type TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS broker_profile (
      user_id TEXT PRIMARY KEY,
      name TEXT,
      phone TEXT,
      creci TEXT,
      photo TEXT
    );

    CREATE TABLE IF NOT EXISTS shared_lists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      client_name TEXT,
      property_ids TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;
  
  if (isPostgres) {
    await db.exec(schema);
  } else {
    db.exec(schema);
  }
}

initDb();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Middleware to get user_id from headers
  const getUserId = (req: express.Request) => req.headers['x-broker-id'] as string || 'default_user';

  // API Routes
  app.get("/api/properties", async (req, res) => {
    try {
      const userId = getUserId(req);
      const properties = await db.prepare("SELECT * FROM properties WHERE user_id = ? ORDER BY created_at DESC").all(userId);
      res.json(properties.map((p: any) => ({
          ...p,
          images: JSON.parse(p.images || "[]")
      })));
    } catch (error) {
      console.error("Error fetching properties:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/properties", async (req, res) => {
    try {
      const userId = getUserId(req);
      const { neighborhood, city, state, price, condo_fee, tax, type, bedrooms, bathrooms, parking_spots, area, description, images, url, source, operation_type } = req.body;
      
      const sql = `
        INSERT INTO properties (user_id, neighborhood, city, state, price, condo_fee, tax, type, bedrooms, bathrooms, parking_spots, area, description, images, url, source, operation_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ${isPostgres ? 'RETURNING id' : ''}
      `;
      
      const info = await db.prepare(sql).run(
        userId, neighborhood, city, state, price, condo_fee, tax, type, bedrooms, bathrooms, parking_spots, area, description, JSON.stringify(images), url, source, operation_type
      );
      
      res.json({ id: info.lastInsertRowid });
    } catch (error) {
      console.error("Error saving property:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.delete("/api/properties/:id", async (req, res) => {
    const userId = getUserId(req);
    await db.prepare("DELETE FROM properties WHERE id = ? AND user_id = ?").run(req.params.id, userId);
    res.json({ success: true });
  });

  // Broker Profile Routes
  app.get("/api/broker", async (req, res) => {
    const userId = getUserId(req);
    let profile = await db.prepare("SELECT * FROM broker_profile WHERE user_id = ?").get(userId);
    
    if (!profile) {
      // Create default profile for new user
      await db.prepare("INSERT INTO broker_profile (user_id, name, phone, creci, photo) VALUES (?, ?, ?, ?, ?)")
        .run(userId, 'Seu Nome', '(00) 00000-0000', '000.000-F', '');
      profile = await db.prepare("SELECT * FROM broker_profile WHERE user_id = ?").get(userId);
    }
    
    res.json(profile);
  });

  app.post("/api/broker", async (req, res) => {
    const userId = getUserId(req);
    const { name, phone, creci, photo } = req.body;
    
    const existing = await db.prepare("SELECT user_id FROM broker_profile WHERE user_id = ?").get(userId);
    if (existing) {
      await db.prepare("UPDATE broker_profile SET name = ?, phone = ?, creci = ?, photo = ? WHERE user_id = ?")
        .run(name, phone, creci, photo, userId);
    } else {
      await db.prepare("INSERT INTO broker_profile (user_id, name, phone, creci, photo) VALUES (?, ?, ?, ?, ?)")
        .run(userId, name, phone, creci, photo);
    }
    res.json({ success: true });
  });

  // Shared Lists Routes
  app.get("/api/shared-lists", async (req, res) => {
    try {
      const userId = getUserId(req);
      const lists = await db.prepare("SELECT * FROM shared_lists WHERE user_id = ? ORDER BY created_at DESC").all(userId);
      res.json(lists.map((l: any) => ({
        ...l,
        property_ids: JSON.parse(l.property_ids)
      })));
    } catch (error) {
      console.error("Error fetching shared lists:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/shared-lists", async (req, res) => {
    const userId = getUserId(req);
    const { client_name, property_ids } = req.body;
    const id = Math.random().toString(36).substring(2, 15);
    await db.prepare("INSERT INTO shared_lists (id, user_id, client_name, property_ids) VALUES (?, ?, ?, ?)")
      .run(id, userId, client_name, JSON.stringify(property_ids));
    res.json({ id });
  });

  app.put("/api/shared-lists/:id", async (req, res) => {
    try {
      const userId = getUserId(req);
      const { client_name, property_ids } = req.body;
      await db.prepare("UPDATE shared_lists SET client_name = ?, property_ids = ? WHERE id = ? AND user_id = ?")
        .run(client_name, JSON.stringify(property_ids), req.params.id, userId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating shared list:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.delete("/api/shared-lists/:id", async (req, res) => {
    try {
      const userId = getUserId(req);
      await db.prepare("DELETE FROM shared_lists WHERE id = ? AND user_id = ?").run(req.params.id, userId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting shared list:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/shared-lists/:id", async (req, res) => {
    const list = await db.prepare("SELECT * FROM shared_lists WHERE id = ?").get(req.params.id) as any;
    if (!list) return res.status(404).json({ error: "List not found" });
    
    const propertyIds = JSON.parse(list.property_ids);
    const placeholders = propertyIds.map((_: any, i: number) => isPostgres ? `$${i + 1}` : "?").join(",");
    const properties = await db.prepare(`SELECT * FROM properties WHERE id IN (${placeholders})`).all(...propertyIds);
    
    const broker = await db.prepare("SELECT * FROM broker_profile WHERE user_id = ?").get(list.user_id);
    
    res.json({
      client_name: list.client_name,
      properties: properties.map((p: any) => ({
        ...p,
        images: JSON.parse(p.images || "[]")
      })),
      broker
    });
  });

    // Proxy to fetch URL content for Gemini parsing
    app.post("/api/proxy-fetch", async (req, res) => {
      const { url } = req.body;
      const apifyKey = process.env.APIFY_API_KEY;
  
      try {
        // Special handling for QuintoAndar if Apify key is provided
        if (url.includes("quintoandar.com.br") && apifyKey && apifyKey !== "MY_APIFY_API_KEY" && apifyKey.trim() !== "") {
        console.log("Using Apify for QuintoAndar scraping...");
        try {
          // This is a simplified call to Apify's QuintoAndar scraper
          // Based on: https://apify.com/brasil-scrapers/quinto-andar-api
          const apifyResponse = await axios.post(
            `https://api.apify.com/v2/acts/brasil-scrapers~quinto-andar-api/run-sync-get-dataset-items?token=${apifyKey}`,
            { startUrls: [{ url }] },
            { timeout: 30000 }
          );
          
          if (apifyResponse.data && apifyResponse.data.length > 0) {
            const item = apifyResponse.data[0];
            // Return a structured format that the frontend can recognize
            return res.json({
              isStructured: true,
              data: {
                neighborhood: item.neighborhood || "",
                city: item.city || "",
                state: item.state || "SP",
                price: `R$ ${item.rent?.toLocaleString('pt-BR') || item.price?.toLocaleString('pt-BR')}`,
                condo_fee: item.condoFee ? `R$ ${item.condoFee.toLocaleString('pt-BR')}` : "N/A",
                tax: item.iptu ? `R$ ${item.iptu.toLocaleString('pt-BR')}` : "N/A",
                type: item.type || "Apartamento",
                bedrooms: item.bedrooms || 0,
                bathrooms: item.bathrooms || 0,
                parking_spots: item.parkingSpots || 0,
                area: `${item.area || 0}m²`,
                description: item.description || "",
                images: item.photos || [],
                source: "QuintoAndar",
                url: url,
                operation_type: item.rent ? "Aluguel" : "Venda"
              }
            });
          }
        } catch (apifyErr: any) {
          const apifyMsg = apifyErr.response?.data?.message || apifyErr.message;
          const apifyStatus = apifyErr.response?.status;
          console.error(`Apify error (${apifyStatus}), falling back to generic scraper:`, apifyMsg);
          // Don't return here, let it fall back to the generic scraper
        }
      }

      // Generic Scraper with better headers and rotation
      const userAgents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1'
      ];

      let response;
      let lastError;
      
      // Try up to 4 times with different User Agents and increasing delays
      for (let i = 0; i < 4; i++) {
        try {
          // Increasing delay to avoid burst detection
          await new Promise(r => setTimeout(r, (i * 1500) + Math.random() * 1000));

          const randomUA = userAgents[i % userAgents.length];
          response = await axios.get(url, {
            headers: {
              'User-Agent': randomUA,
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
              'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
              'Accept-Encoding': 'gzip, deflate, br',
              'Cache-Control': 'no-cache',
              'Pragma': 'no-cache',
              'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
              'Sec-Ch-Ua-Mobile': '?0',
              'Sec-Ch-Ua-Platform': '"Windows"',
              'Sec-Fetch-Dest': 'document',
              'Sec-Fetch-Mode': 'navigate',
              'Sec-Fetch-Site': 'none',
              'Sec-Fetch-User': '?1',
              'Upgrade-Insecure-Requests': '1',
              'Referer': 'https://www.google.com.br/'
            },
            timeout: 30000,
            validateStatus: (status) => status < 500
          });

          // Check if we got a real page or a challenge page
          const isChallenge = response.data && (
            response.data.includes("cf-challenge") || 
            response.data.includes("Ray ID") || 
            response.data.includes("captcha") ||
            response.data.length < 1000
          );

          if (response.status === 200 && !isChallenge) break;
          
          if (response.status === 403 || isChallenge) {
            lastError = { response: { status: 403 } };
            continue;
          }
        } catch (err) {
          lastError = err;
        }
      }

      if (!response || response.status !== 200) {
        throw lastError || new Error("Failed to fetch after retries");
      }

      // If it's a known portal, we might want to clean the HTML to stay within token limits
      let html = response.data;
      
      // Basic cleaning to remove scripts and styles which Gemini doesn't need
      // BUT we keep JSON data scripts as they often contain the full image list
      html = html.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "");
      html = html.replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, "");
      // Remove large base64 strings
      html = html.replace(/data:image\/[^;]+;base64,[^"']+/g, "");
      
      res.send(html);
    } catch (error: any) {
      const errorMessage = error.message || (error.response?.status === 403 ? "Forbidden (403)" : "Unknown error");
      console.error("Error fetching URL:", errorMessage);
      
      if (error.response?.status === 403) {
        return res.status(403).json({ 
          error: "Acesso negado (403). O portal (Zap/VivaReal) bloqueou a requisição. Tente novamente em alguns segundos ou use um link do QuintoAndar (que é mais amigável ao scraper)." 
        });
      }
      res.status(500).json({ error: `Falha ao acessar o site: ${errorMessage}. O portal pode estar bloqueando o acesso automatizado.` });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
