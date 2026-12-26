import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import type {Request, Response} from 'express';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'shared-lists.json');

type GroceryCategory =
  | 'latticini'
  | 'carne'
  | 'verdura'
  | 'forno'
  | 'dispensa'
  | 'bevande'
  | 'casa'
  | 'altro';

type RecurrenceRule =
  | 'none'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'yearly'
  | 'custom';

interface SharedShoppingItem {
  id: string;
  name: string;
  quantity: string;
  category: GroceryCategory;
  checked: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SharedTaskItem {
  id: string;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  urgent: boolean;
  completed: boolean;
  completedAt: string | null;
  recurrence: RecurrenceRule;
  customIntervalDays?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

interface SharedListRecord {
  code: string;
  name: string;
  kind: 'shopping' | 'tasks';
  version: number;
  createdAt: string;
  updatedAt: string;
  items: SharedShoppingItem[];
  tasks: SharedTaskItem[];
}

const VALID_CATEGORIES = new Set<string>([
  'latticini',
  'carne',
  'verdura',
  'forno',
  'dispensa',
  'bevande',
  'casa',
  'altro',
]);

const VALID_RECURRENCES = new Set<string>([
  'none',
  'daily',
  'weekdays',
  'weekly',
  'biweekly',
  'monthly',
  'yearly',
  'custom',
]);

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function normalizeCode(raw: string): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

function generateCode(): string {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function safeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function sanitizeTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return /^\d{2}:\d{2}$/.test(trimmed) ? trimmed : null;
}

function sanitizeCategory(value: unknown): GroceryCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.has(value)) {
    return value as GroceryCategory;
  }
  return 'altro';
}

function sanitizeRecurrence(value: unknown): RecurrenceRule {
  if (typeof value === 'string' && VALID_RECURRENCES.has(value)) {
    return value as RecurrenceRule;
  }
  return 'none';
}

function sanitizeShoppingItem(raw: unknown): SharedShoppingItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = safeString(obj.name, 140);
  if (!name) return null;
  const now = new Date().toISOString();
  return {
    id: safeString(obj.id, 64) || crypto.randomUUID(),
    name,
    quantity: safeString(obj.quantity, 48),
    category: sanitizeCategory(obj.category),
    checked: Boolean(obj.checked),
    createdAt: safeString(obj.createdAt, 40) || now,
    updatedAt: safeString(obj.updatedAt, 40) || now,
  };
}

function sanitizeTaskItem(raw: unknown): SharedTaskItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = safeString(obj.title, 200);
  if (!title) return null;
  const now = new Date().toISOString();
  const customDays =
    typeof obj.customIntervalDays === 'number' && Number.isFinite(obj.customIntervalDays)
      ? Math.max(1, Math.min(365, Math.round(obj.customIntervalDays)))
      : undefined;
  return {
    id: safeString(obj.id, 64) || crypto.randomUUID(),
    title,
    dueDate: sanitizeDate(obj.dueDate),
    dueTime: sanitizeTime(obj.dueTime),
    urgent: Boolean(obj.urgent),
    completed: Boolean(obj.completed),
    completedAt: typeof obj.completedAt === 'string' ? safeString(obj.completedAt, 40) : null,
    recurrence: sanitizeRecurrence(obj.recurrence),
    customIntervalDays: customDays,
    notes: safeString(obj.notes, 500) || undefined,
    createdAt: safeString(obj.createdAt, 40) || now,
    updatedAt: safeString(obj.updatedAt, 40) || now,
  };
}

// Persistent JSON store for shared lists
const sharedStore = new Map<string, SharedListRecord>();
const sseClients = new Map<string, Set<Response>>();

function loadStore(): void {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const content = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(content) as Record<string, SharedListRecord>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object' && typeof v.code === 'string') {
          sharedStore.set(normalizeCode(k), v);
        }
      }
    }
  } catch (err) {
    console.error('Failed to load shared lists store:', err);
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, {recursive: true});
      const obj: Record<string, SharedListRecord> = {};
      for (const [k, v] of sharedStore.entries()) {
        obj[k] = v;
      }
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj), 'utf-8');
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.error('Failed to save shared lists store:', err);
    }
  }, 150);
}

function broadcastListUpdate(code: string, list: SharedListRecord): void {
  const clients = sseClients.get(code);
  if (!clients || clients.size === 0) return;
  const payload = `event: update\ndata: ${JSON.stringify(list)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

loadStore();

// Shared Gemini client
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function extractGeminiError(err: unknown): {status: number; message: string} {
  const msg = err instanceof Error ? err.message : 'Errore imprevisto durante l’analisi.';
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Chiave Gemini non valida o non configurata nelle impostazioni Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Quota del servizio vocale temporaneamente esaurita. Riprova tra poco.',
    };
  }
  return {status: 502, message: msg};
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '512kb'}));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  // Parse natural Italian voice/text into a structured reminder task
  app.post('/api/parse-task', async (req: Request, res: Response) => {
    const text = safeString(req.body?.text, 500);
    const localDate = sanitizeDate(req.body?.localDate) || new Date().toISOString().slice(0, 10);
    const localTime = sanitizeTime(req.body?.localTime) || '09:00';
    const weekday = safeString(req.body?.weekday, 32) || '';

    if (!text) {
      res.status(400).json({error: 'Inserisci o detta un testo da analizzare.'});
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Analisi intelligente non configurata sul server.',
        code: 'NO_API_KEY',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Sei un assistente italiano per una webapp di promemoria e liste della spesa. Analizza una frase dettata a voce ed estrai in JSON: titolo pulito dell’attività, data (YYYY-MM-DD se menzionata o deducibile come oggi/domani/dopodomani/lunedì), ora (HH:mm in formato 24h se menzionata come alle 9, stasera=20:00, domattina=09:00, mezzogiorno=12:00, tra un’ora, ecc.), etichetta leggibile in italiano (es. "Domani alle 09:30", "Oggi alle 18:00"), ricorrenza, se è urgente/urgentissimo, e se sembra un promemoria o un acquisto per la spesa.',
        input: `Data locale di riferimento: ${localDate} (${weekday}). Ora locale attuale: ${localTime}.\nFrase dettata: "${text}"`,
        generation_config: {thinking_level: 'minimal'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: {
                type: 'string',
                description: 'Titolo breve e naturale dell’attività senza le parole di data, ora, ricorrenza o urgenza.',
              },
              dueDate: {
                type: 'string',
                description: 'Data rilevata in formato YYYY-MM-DD, oppure stringa vuota se non presente.',
              },
              dueTime: {
                type: 'string',
                description: 'Ora rilevata in formato HH:mm (24h), oppure stringa vuota se non presente.',
              },
              detectedLabel: {
                type: 'string',
                description: 'Descrizione sintetica in italiano della data/ora rilevata (es. "Domani alle 15:30"), oppure stringa vuota.',
              },
              recurrence: {
                type: 'string',
                enum: ['none', 'daily', 'weekdays', 'weekly', 'biweekly', 'monthly', 'yearly'],
              },
              urgent: {
                type: 'boolean',
                description: 'True se la frase contiene urgenza come urgente, urgentissimo, subito, entro oggi, assolutamente.',
              },
              suggestedKind: {
                type: 'string',
                enum: ['task', 'shopping'],
              },
            },
            required: ['title', 'dueDate', 'dueTime', 'detectedLabel', 'recurrence', 'urgent', 'suggestedKind'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({error: 'Risposta vuota dal servizio di analisi.'});
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      res.json({
        title: safeString(parsed.title, 200) || text,
        dueDate: sanitizeDate(parsed.dueDate),
        dueTime: sanitizeTime(parsed.dueTime),
        detectedLabel: safeString(parsed.detectedLabel, 80) || null,
        recurrence: sanitizeRecurrence(parsed.recurrence),
        urgent: Boolean(parsed.urgent),
        suggestedKind: parsed.suggestedKind === 'shopping' ? 'shopping' : 'task',
      });
    } catch (err) {
      const info = extractGeminiError(err);
      res.status(info.status).json({error: info.message});
    }
  });

  // Parse a dictated Italian shopping list into categorized items
  app.post('/api/parse-grocery', async (req: Request, res: Response) => {
    const text = safeString(req.body?.text, 1200);
    if (!text) {
      res.status(400).json({error: 'Detta o scrivi almeno un prodotto per la spesa.'});
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Categorizzazione intelligente non configurata sul server.',
        code: 'NO_API_KEY',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Sei un assistente italiano per la spesa al supermercato. Dividi il testo dettato nei singoli prodotti, estrai eventuali quantità (es. "2 litri", "500 g", "3 confezioni", "6 uova" -> quantità "6"), e assegna la categoria esatta tra: latticini (latte, yogurt, burro, formaggi, uova), carne (pollo, manzo, salumi, prosciutto, pesce, salmone, tonno fresco), verdura (frutta, ortaggi, insalata, pomodori, zucchine, patate, mele), forno (pane, grissini, focaccia, biscotti freschi, croissant), dispensa (pasta, riso, olio, salsa, sugo, tonno in scatola, legumi, farina, zucchero, caffè, spezie), bevande (acqua, vino, birra, succhi, tè, bibite), casa (detersivo, carta igienica, sapone, spugne, shampoo, igiene personale), altro.',
        input: `Lista della spesa dettata: "${text}"`,
        generation_config: {thinking_level: 'minimal'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: {type: 'string', description: 'Nome del prodotto con prima lettera maiuscola, senza quantità.'},
                    quantity: {type: 'string', description: 'Quantità sintetica (es. "2 L", "500 g", "4"), oppure stringa vuota.'},
                    category: {
                      type: 'string',
                      enum: ['latticini', 'carne', 'verdura', 'forno', 'dispensa', 'bevande', 'casa', 'altro'],
                    },
                  },
                  required: ['name', 'quantity', 'category'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({error: 'Risposta vuota dal servizio di categorizzazione.'});
        return;
      }

      const parsed = JSON.parse(rawJson) as {items?: unknown[]};
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .slice(0, 60)
            .map((entry) => {
              if (!entry || typeof entry !== 'object') return null;
              const obj = entry as Record<string, unknown>;
              const name = safeString(obj.name, 120);
              if (!name) return null;
              return {
                name: name.charAt(0).toUpperCase() + name.slice(1),
                quantity: safeString(obj.quantity, 40),
                category: sanitizeCategory(obj.category),
              };
            })
            .filter((x): x is {name: string; quantity: string; category: GroceryCategory} => x !== null)
        : [];

      res.json({items});
    } catch (err) {
      const info = extractGeminiError(err);
      res.status(info.status).json({error: info.message});
    }
  });

  // Create a shared list with a fresh alphanumeric code
  app.post('/api/shared', (req: Request, res: Response) => {
    const name = safeString(req.body?.name, 80) || 'Lista condivisa';
    const kind: 'shopping' | 'tasks' = req.body?.kind === 'tasks' ? 'tasks' : 'shopping';
    const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, 200) : [];
    const rawTasks: unknown[] = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 200) : [];

    let code = generateCode();
    let attempts = 0;
    while (sharedStore.has(code) && attempts < 10) {
      code = generateCode();
      attempts++;
    }

    const now = new Date().toISOString();
    const record: SharedListRecord = {
      code,
      name,
      kind,
      version: 1,
      createdAt: now,
      updatedAt: now,
      items: rawItems.map(sanitizeShoppingItem).filter((x): x is SharedShoppingItem => x !== null),
      tasks: rawTasks.map(sanitizeTaskItem).filter((x): x is SharedTaskItem => x !== null),
    };

    sharedStore.set(code, record);
    scheduleSave();
    res.status(201).json(record);
  });

  // Fetch a shared list by alphanumeric code
  app.get('/api/shared/:code', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const record = sharedStore.get(code);
    if (!record) {
      res.status(404).json({error: 'Codice non trovato. Verifica le lettere e riprova.'});
      return;
    }
    res.json(record);
  });

  // SSE stream for real-time cross-device updates
  app.get('/api/shared/:code/stream', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const record = sharedStore.get(code);
    if (!record) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let set = sseClients.get(code);
    if (!set) {
      set = new Set();
      sseClients.set(code, set);
    }
    set.add(res);

    res.write(`event: update\ndata: ${JSON.stringify(record)}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      const current = sseClients.get(code);
      if (current) {
        current.delete(res);
        if (current.size === 0) sseClients.delete(code);
      }
    });
  });

  // Replace list content or rename
  app.put('/api/shared/:code', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const updated: SharedListRecord = {
      ...existing,
      name: safeString(req.body?.name, 80) || existing.name,
      items: Array.isArray(req.body?.items)
        ? (req.body.items as unknown[])
            .slice(0, 250)
            .map(sanitizeShoppingItem)
            .filter((x): x is SharedShoppingItem => x !== null)
        : existing.items,
      tasks: Array.isArray(req.body?.tasks)
        ? (req.body.tasks as unknown[])
            .slice(0, 250)
            .map(sanitizeTaskItem)
            .filter((x): x is SharedTaskItem => x !== null)
        : existing.tasks,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.json(updated);
  });

  // Append shopping items atomically
  app.post('/api/shared/:code/items', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const incomingRaw: unknown[] = Array.isArray(req.body?.items)
      ? req.body.items
      : [req.body?.item ?? req.body];
    const additions = incomingRaw
      .slice(0, 60)
      .map(sanitizeShoppingItem)
      .filter((x): x is SharedShoppingItem => x !== null);

    if (additions.length === 0) {
      res.status(400).json({error: 'Nessun articolo valido da aggiungere.'});
      return;
    }

    const existingIds = new Set(existing.items.map((i) => i.id));
    const uniqueAdditions = additions.filter((i: SharedShoppingItem) => !existingIds.has(i.id));

    const updated: SharedListRecord = {
      ...existing,
      items: [...uniqueAdditions, ...existing.items].slice(0, 300),
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.status(201).json(updated);
  });

  // Patch a single shopping item
  app.patch('/api/shared/:code/items/:itemId', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const itemId = safeString(req.params.itemId, 64);
    const now = new Date().toISOString();
    let found = false;
    const nextItems = existing.items.map((item) => {
      if (item.id !== itemId) return item;
      found = true;
      return {
        ...item,
        name: req.body?.name !== undefined ? safeString(req.body.name, 140) || item.name : item.name,
        quantity: req.body?.quantity !== undefined ? safeString(req.body.quantity, 48) : item.quantity,
        category: req.body?.category !== undefined ? sanitizeCategory(req.body.category) : item.category,
        checked: req.body?.checked !== undefined ? Boolean(req.body.checked) : item.checked,
        updatedAt: now,
      };
    });

    if (!found) {
      res.status(404).json({error: 'Articolo non trovato.'});
      return;
    }

    const updated: SharedListRecord = {
      ...existing,
      items: nextItems,
      version: existing.version + 1,
      updatedAt: now,
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.json(updated);
  });

  // Delete a single shopping item
  app.delete('/api/shared/:code/items/:itemId', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const itemId = safeString(req.params.itemId, 64);
    const updated: SharedListRecord = {
      ...existing,
      items: existing.items.filter((item) => item.id !== itemId),
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.json(updated);
  });

  // Clear checked items on shared shopping list
  app.post('/api/shared/:code/clear-checked', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const updated: SharedListRecord = {
      ...existing,
      items: existing.items.filter((item) => !item.checked),
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.json(updated);
  });

  // Task operations on shared task lists
  app.post('/api/shared/:code/tasks', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const task = sanitizeTaskItem(req.body?.task ?? req.body);
    if (!task) {
      res.status(400).json({error: 'Attività non valida.'});
      return;
    }

    const existingIds = new Set(existing.tasks.map((t) => t.id));
    const updated: SharedListRecord = {
      ...existing,
      tasks: existingIds.has(task.id) ? existing.tasks : [task, ...existing.tasks].slice(0, 300),
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.status(201).json(updated);
  });

  app.patch('/api/shared/:code/tasks/:taskId', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const taskId = safeString(req.params.taskId, 64);
    const now = new Date().toISOString();
    let found = false;
    const nextTasks = existing.tasks.map((task) => {
      if (task.id !== taskId) return task;
      found = true;
      return {
        ...task,
        title: req.body?.title !== undefined ? safeString(req.body.title, 200) || task.title : task.title,
        dueDate: req.body?.dueDate !== undefined ? sanitizeDate(req.body.dueDate) : task.dueDate,
        dueTime: req.body?.dueTime !== undefined ? sanitizeTime(req.body.dueTime) : task.dueTime,
        urgent: req.body?.urgent !== undefined ? Boolean(req.body.urgent) : task.urgent,
        completed: req.body?.completed !== undefined ? Boolean(req.body.completed) : task.completed,
        completedAt:
          req.body?.completed !== undefined
            ? req.body.completed
              ? now
              : null
            : task.completedAt,
        recurrence: req.body?.recurrence !== undefined ? sanitizeRecurrence(req.body.recurrence) : task.recurrence,
        updatedAt: now,
      };
    });

    if (!found) {
      res.status(404).json({error: 'Attività non trovata.'});
      return;
    }

    const updated: SharedListRecord = {
      ...existing,
      tasks: nextTasks,
      version: existing.version + 1,
      updatedAt: now,
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.json(updated);
  });

  app.delete('/api/shared/:code/tasks/:taskId', (req: Request, res: Response) => {
    const code = normalizeCode(req.params.code);
    const existing = sharedStore.get(code);
    if (!existing) {
      res.status(404).json({error: 'Lista condivisa non trovata.'});
      return;
    }

    const taskId = safeString(req.params.taskId, 64);
    const updated: SharedListRecord = {
      ...existing,
      tasks: existing.tasks.filter((task) => task.id !== taskId),
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    sharedStore.set(code, updated);
    scheduleSave();
    broadcastListUpdate(code, updated);
    res.json(updated);
  });

  // Frontend middleware
  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidateFromDir = path.resolve(__dirname, 'dist');
    const candidateFromCwd = path.resolve(process.cwd(), 'dist');
    const distPath = fs.existsSync(path.join(candidateFromDir, 'index.html'))
      ? candidateFromDir
      : candidateFromCwd;
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pronto server listening on http://localhost:${PORT}`);
  });
}

startServer();
