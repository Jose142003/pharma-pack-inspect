import { getDatabase } from '../database';
import { supabase } from './supabase';

interface SyncAction {
  type: 'create_inspection' | 'update_inspection' | 'delete_inspection';
  payload: Record<string, unknown>;
  timestamp: number;
}

const SYNC_KEY = 'pending_sync';

function getPendingActions(): SyncAction[] {
  try {
    const raw = globalThis.__syncQueue;
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePendingActions(actions: SyncAction[]): void {
  globalThis.__syncQueue = JSON.stringify(actions);
}

export async function queueSync(action: SyncAction): Promise<void> {
  const queue = getPendingActions();
  queue.push(action);
  savePendingActions(queue);

  if (navigator.onLine) {
    await processQueue();
  }
}

export async function processQueue(): Promise<void> {
  const queue = getPendingActions();
  if (queue.length === 0) return;

  const pending = [...queue];
  savePendingActions([]);

  for (const action of pending) {
    try {
      await executeAction(action);
    } catch {
      // re-queue failed actions
      const current = getPendingActions();
      current.push(action);
      savePendingActions(current);
      break;
    }
  }
}

async function executeAction(action: SyncAction): Promise<void> {
  const db = await getDatabase();

  switch (action.type) {
    case 'create_inspection': {
      const { data, error } = await supabase
        .from('inspections_backup')
        .insert([action.payload]);
      if (error) throw error;
      break;
    }
    case 'delete_inspection': {
      const { error } = await supabase
        .from('inspections_backup')
        .delete()
        .eq('id', action.payload.id);
      if (error) throw error;
      break;
    }
  }
}

export async function getPendingCount(): Promise<number> {
  return getPendingActions().length;
}

// Listen for online/offline events
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { processQueue(); });
}

// Attach queue to global for persistence
declare const globalThis: {
  __syncQueue?: string;
};
