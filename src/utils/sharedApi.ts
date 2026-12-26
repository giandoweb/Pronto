import type {
  CustomList,
  ParsedGroceryItem,
  ParsedTaskResult,
  SharedListRecord,
  ShoppingItem,
  TaskItem,
} from '../types';
import {
  formatItalianDateTime,
  getNowTimeHHMM,
  getTodayISO,
  normalizeCodeInput,
} from '../types';

export async function parseTaskWithAI(text: string): Promise<ParsedTaskResult> {
  const weekday = new Intl.DateTimeFormat('it-IT', {weekday: 'long'}).format(new Date());
  const res = await fetch('/api/parse-task', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      text,
      localDate: getTodayISO(),
      localTime: getNowTimeHHMM(),
      weekday,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Impossibile analizzare la frase in questo momento.');
  }
  return {
    title: data.title || text,
    dueDate: data.dueDate || null,
    dueTime: data.dueTime || null,
    detectedLabel:
      data.detectedLabel ||
      (data.dueDate || data.dueTime ? formatItalianDateTime(data.dueDate || null, data.dueTime || null) : null),
    recurrence: data.recurrence || 'none',
    urgent: Boolean(data.urgent),
    suggestedKind: data.suggestedKind === 'shopping' ? 'shopping' : 'task',
    source: 'ai',
  };
}

export async function parseGroceryWithAI(text: string): Promise<ParsedGroceryItem[]> {
  const res = await fetch('/api/parse-grocery', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({text}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Impossibile suddividere la lista della spesa.');
  }
  return Array.isArray(data.items) ? data.items : [];
}

export async function createSharedList(list: CustomList): Promise<SharedListRecord> {
  const res = await fetch('/api/shared', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      name: list.name,
      kind: list.kind,
      items: list.items,
      tasks: list.tasks,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Errore nella creazione del codice di condivisione.');
  }
  return data as SharedListRecord;
}

export async function fetchSharedList(code: string): Promise<SharedListRecord> {
  const clean = normalizeCodeInput(code);
  const res = await fetch(`/api/shared/${encodeURIComponent(clean)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Codice non trovato.');
  }
  return data as SharedListRecord;
}

export async function replaceSharedList(
  code: string,
  payload: {name?: string; items?: ShoppingItem[]; tasks?: TaskItem[]},
): Promise<SharedListRecord> {
  const clean = normalizeCodeInput(code);
  const res = await fetch(`/api/shared/${encodeURIComponent(clean)}`, {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Impossibile sincronizzare la lista condivisa.');
  }
  return data as SharedListRecord;
}

export async function addSharedItems(code: string, items: ShoppingItem[]): Promise<SharedListRecord> {
  const clean = normalizeCodeInput(code);
  const res = await fetch(`/api/shared/${encodeURIComponent(clean)}/items`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({items}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Impossibile aggiungere articoli alla lista condivisa.');
  }
  return data as SharedListRecord;
}

export async function patchSharedItem(
  code: string,
  itemId: string,
  patch: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'category' | 'checked'>>,
): Promise<SharedListRecord> {
  const clean = normalizeCodeInput(code);
  const res = await fetch(
    `/api/shared/${encodeURIComponent(clean)}/items/${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(patch),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Errore durante l’aggiornamento dell’articolo.');
  }
  return data as SharedListRecord;
}

export async function deleteSharedItem(code: string, itemId: string): Promise<SharedListRecord> {
  const clean = normalizeCodeInput(code);
  const res = await fetch(
    `/api/shared/${encodeURIComponent(clean)}/items/${encodeURIComponent(itemId)}`,
    {method: 'DELETE'},
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Errore durante la rimozione dell’articolo.');
  }
  return data as SharedListRecord;
}

export async function clearSharedChecked(code: string): Promise<SharedListRecord> {
  const clean = normalizeCodeInput(code);
  const res = await fetch(`/api/shared/${encodeURIComponent(clean)}/clear-checked`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Errore durante la pulizia degli articoli acquistati.');
  }
  return data as SharedListRecord;
}

export function subscribeSharedList(
  code: string,
  onUpdate: (record: SharedListRecord) => void,
  onError?: () => void,
): () => void {
  const clean = normalizeCodeInput(code);
  const source = new EventSource(`/api/shared/${encodeURIComponent(clean)}/stream`);
  source.addEventListener('update', (event) => {
    try {
      const parsed = JSON.parse((event as MessageEvent).data) as SharedListRecord;
      onUpdate(parsed);
    } catch {
      // ignore malformed event
    }
  });
  source.onerror = () => {
    onError?.();
  };
  return () => {
    source.close();
  };
}
