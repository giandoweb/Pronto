import {
  addDaysISO,
  addMonthsISO,
  formatItalianDateTime,
  getTodayISO,
  type GroceryCategory,
  type ParsedGroceryItem,
  type ParsedTaskResult,
  type RecurrenceRule,
} from '../types';

const WEEKDAYS_IT: Record<string, number> = {
  domenica: 0,
  lunedi: 1,
  'lunedì': 1,
  martedi: 2,
  'martedì': 2,
  mercoledi: 3,
  'mercoledì': 3,
  giovedi: 4,
  'giovedì': 4,
  venerdi: 5,
  'venerdì': 5,
  sabato: 6,
};

export function parseItalianTaskLocal(rawText: string): ParsedTaskResult {
  const original = rawText.trim();
  const lower = original.toLowerCase();
  const today = getTodayISO();
  const now = new Date();

  let dueDate: string | null = null;
  let dueTime: string | null = null;
  let recurrence: RecurrenceRule = 'none';
  let urgent = false;
  let clean = original;

  // Urgency
  if (/\b(urgentissimo|urgentissima|urgente|subito|immediatamente|asap|entro subito)\b/i.test(lower)) {
    urgent = true;
    clean = clean.replace(/\b(urgentissimo|urgentissima|urgente|subito|immediatamente|asap)\b/gi, '');
  }

  // Recurrence
  if (/\b(ogni giorno|tutti i giorni|quotidianamente)\b/i.test(lower)) {
    recurrence = 'daily';
    clean = clean.replace(/\b(ogni giorno|tutti i giorni|quotidianamente)\b/gi, '');
  } else if (/\b(giorni feriali|dal luned[iì] al venerd[iì])\b/i.test(lower)) {
    recurrence = 'weekdays';
    clean = clean.replace(/\b(giorni feriali|dal luned[iì] al venerd[iì])\b/gi, '');
  } else if (/\b(ogni due settimane|ogni 2 settimane)\b/i.test(lower)) {
    recurrence = 'biweekly';
    clean = clean.replace(/\b(ogni due settimane|ogni 2 settimane)\b/gi, '');
  } else if (/\b(ogni settimana|settimanalmente)\b/i.test(lower)) {
    recurrence = 'weekly';
    clean = clean.replace(/\b(ogni settimana|settimanalmente)\b/gi, '');
  } else if (/\b(ogni mese|mensilmente)\b/i.test(lower)) {
    recurrence = 'monthly';
    clean = clean.replace(/\b(ogni mese|mensilmente)\b/gi, '');
  } else if (/\b(ogni anno|annualmente)\b/i.test(lower)) {
    recurrence = 'yearly';
    clean = clean.replace(/\b(ogni anno|annualmente)\b/gi, '');
  }

  // Relative date phrases
  if (/\bdopodomani\b/i.test(lower)) {
    dueDate = addDaysISO(today, 2);
    clean = clean.replace(/\bdopodomani\b/gi, '');
  } else if (/\bdomattina\b/i.test(lower)) {
    dueDate = addDaysISO(today, 1);
    dueTime = '09:00';
    clean = clean.replace(/\bdomattina\b/gi, '');
  } else if (/\bdomani\b/i.test(lower)) {
    dueDate = addDaysISO(today, 1);
    clean = clean.replace(/\bdomani\b/gi, '');
  } else if (/\bstasera\b/i.test(lower)) {
    dueDate = today;
    dueTime = '20:00';
    clean = clean.replace(/\bstasera\b/gi, '');
  } else if (/\bstamattina\b/i.test(lower)) {
    dueDate = today;
    dueTime = '09:00';
    clean = clean.replace(/\bstamattina\b/gi, '');
  } else if (/\boggi\b/i.test(lower)) {
    dueDate = today;
    clean = clean.replace(/\boggi\b/gi, '');
  } else if (/\b(tra|fra)\s+(\d+|un|una)\s+or[ae]\b/i.test(lower)) {
    const m = lower.match(/\b(?:tra|fra)\s+(\d+|un|una)\s+or[ae]\b/i);
    if (m) {
      const n = m[1] === 'un' || m[1] === 'una' ? 1 : parseInt(m[1], 10);
      const target = new Date(now.getTime() + n * 3600 * 1000);
      dueDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
      dueTime = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
      clean = clean.replace(m[0], '');
    }
  } else if (/\b(tra|fra)\s+(\d+|un)\s+mes[ei]\b/i.test(lower)) {
    const m = lower.match(/\b(?:tra|fra)\s+(\d+|un)\s+mes[ei]\b/i);
    if (m) {
      const n = m[1] === 'un' ? 1 : parseInt(m[1], 10);
      dueDate = addMonthsISO(today, n);
      clean = clean.replace(m[0], '');
    }
  } else if (/\b(tra|fra)\s+(\d+|un)\s+giorn[oi]\b/i.test(lower)) {
    const m = lower.match(/\b(?:tra|fra)\s+(\d+|un)\s+giorn[oi]\b/i);
    if (m) {
      const n = m[1] === 'un' ? 1 : parseInt(m[1], 10);
      dueDate = addDaysISO(today, n);
      clean = clean.replace(m[0], '');
    }
  } else {
    // Weekday match
    for (const [dayName, dayIdx] of Object.entries(WEEKDAYS_IT)) {
      const re = new RegExp(`\\b(il\\s+)?${dayName}(\\s+prossim[oa])?\\b`, 'i');
      if (re.test(lower)) {
        let diff = (dayIdx - now.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        dueDate = addDaysISO(today, diff);
        clean = clean.replace(re, '');
        break;
      }
    }
  }

  // Time match: "alle 15:30", "alle 9 e mezza", "alle 18"
  const timeMatch = lower.match(/\balle\s+(\d{1,2})(?:[:.](\d{2})|\s+e\s+(mezza|quarto))?\b/i);
  if (timeMatch) {
    const hour = Math.min(23, Math.max(0, parseInt(timeMatch[1], 10)));
    let minute = 0;
    if (timeMatch[2]) minute = Math.min(59, parseInt(timeMatch[2], 10));
    else if (timeMatch[3] === 'mezza') minute = 30;
    else if (timeMatch[3] === 'quarto') minute = 15;
    dueTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    if (!dueDate) dueDate = today;
    clean = clean.replace(timeMatch[0], '');
  } else if (/\bmezzogiorno\b/i.test(lower)) {
    dueTime = '12:00';
    if (!dueDate) dueDate = today;
    clean = clean.replace(/\bmezzogiorno\b/gi, '');
  }

  // Check if it looks like a shopping request
  const suggestedKind: 'task' | 'shopping' = /\b(comprare|compra|acquistare|supermercato|lista della spesa|spesa)\b/i.test(
    lower,
  )
    ? 'shopping'
    : 'task';

  const cleanedTitle = clean
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.\-–—:;\s]+|[,.\-–—:;\s]+$/g, '')
    .trim();

  const title = cleanedTitle
    ? cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1)
    : original.charAt(0).toUpperCase() + original.slice(1);

  const detectedLabel =
    dueDate || dueTime ? formatItalianDateTime(dueDate, dueTime) : null;

  return {
    title,
    dueDate,
    dueTime,
    detectedLabel,
    recurrence,
    urgent,
    suggestedKind,
    source: 'local',
  };
}

const CATEGORY_KEYWORDS: Array<{category: GroceryCategory; words: string[]}> = [
  {
    category: 'latticini',
    words: [
      'latte', 'yogurt', 'burro', 'parmigiano', 'mozzarella', 'ricotta', 'formaggio',
      'pecorino', 'gorgonzola', 'stracchino', 'mascarpone', 'panna', 'uova', 'uovo',
      'kefir', 'philadelphia', 'crescenza', 'feta', 'fontina', 'provola', 'scamorza',
    ],
  },
  {
    category: 'carne',
    words: [
      'pollo', 'manzo', 'vitello', 'maiale', 'tacchino', 'salsiccia', 'bistecca',
      'macinato', 'hamburger', 'prosciutto', 'salame', 'bresaola', 'speck', 'mortadella',
      'pancetta', 'pesce', 'salmone', 'merluzzo', 'orata', 'spigola', 'gamberi', 'cozze',
      'calamari', 'tonno fresco', 'wurstel', 'arrosto', 'cotoletta', 'petto',
    ],
  },
  {
    category: 'verdura',
    words: [
      'pomodor', 'zucchin', 'melanzan', 'peperon', 'insalat', 'lattug', 'rucol', 'spinac',
      'carot', 'patat', 'cipoll', 'aglio', 'sedan', 'broccoli', 'cavolfior', 'fungh',
      'cetriol', 'finocch', 'zucca', 'basilic', 'prezzemol', 'mela', 'mele', 'banana',
      'aranc', 'limon', 'pera', 'pere', 'fragol', 'uva', 'pesc', 'albicocc', 'anguria',
      'melone', 'avocado', 'kiwi', 'mandarin', 'frutta', 'verdura', 'pomodorini', 'piselli',
    ],
  },
  {
    category: 'forno',
    words: [
      'pane', 'panin', 'focaccia', 'pizza', 'grissin', 'tarall', 'cracker', 'fette biscottate',
      'croissant', 'cornett', 'brioche', 'torta', 'biscott', 'piadina', 'baguette', 'ciabatta',
    ],
  },
  {
    category: 'dispensa',
    words: [
      'pasta', 'spaghett', 'penne', 'fusill', 'riso', 'risotto', 'olio', 'aceto', 'sale',
      'zucchero', 'farina', 'sugo', 'passata', 'pelati', 'tonno', 'fagioli', 'ceci', 'lenticch',
      'mais', 'olive', 'capperi', 'pesto', 'caffè', 'caffe', 'tè', 'marmellata', 'miele',
      'nutella', 'cereali', 'avena', 'lievito', 'spezie', 'pepe', 'pangrattato', 'brodo',
      'cioccolat', 'noci', 'mandorle',
    ],
  },
  {
    category: 'bevande',
    words: [
      'acqua', 'vino', 'birra', 'succo', 'aranciata', 'coca', 'spremuta', 'tisana',
      'prossecco', 'prosecco', 'spritz', 'bibit', 'gassata', 'naturale', 'energy',
    ],
  },
  {
    category: 'casa',
    words: [
      'detersivo', 'sapone', 'carta igienica', 'scottex', 'fazzoletti', 'shampoo', 'bagnoschiuma',
      'dentifricio', 'spazzolino', 'spugn', 'sacchetti', 'alluminio', 'pellicola', 'carta forno',
      'ammorbidente', 'candeggina', 'piatti', 'lavastoviglie', 'deodorante', 'pannolini', 'salviette',
    ],
  },
];

export function categorizeGroceryLocal(name: string): GroceryCategory {
  const lower = name.toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.words.some((w) => lower.includes(w))) {
      return entry.category;
    }
  }
  return 'altro';
}

export function parseGroceryListLocal(rawText: string): ParsedGroceryItem[] {
  const parts = rawText
    .replace(/\b(e poi|e anche|poi|inoltre)\b/gi, ',')
    .split(/[,\n;]+|\s+e\s+(?=\d|[a-zA-ZÀ-ÿ]{3,})/g)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);

  return parts.map((chunk) => {
    const qtyMatch = chunk.match(
      /^(\d+(?:[.,]\d+)?\s*(?:kg|g|gr|l|lt|litri|litro|ml|cl|conf(?:ezion[ei])?|pacchi|pacco|bottigli[ae]|scatole|scatola|pezzi|pz|etti|etto)?)\s+(?:di\s+)?(.+)$/i,
    );
    let quantity = '';
    let name = chunk;
    if (qtyMatch) {
      quantity = qtyMatch[1].trim();
      name = qtyMatch[2].trim();
    }
    name = name.replace(/^(un|una|uno|del|della|dello|dei|degli|delle|il|la|lo|i|gli|le)\s+/i, '').trim();
    const formattedName = name ? name.charAt(0).toUpperCase() + name.slice(1) : chunk;
    return {
      name: formattedName,
      quantity,
      category: categorizeGroceryLocal(formattedName),
    };
  });
}
