import {
  getChatMessages,
  addChatMessage,
  ChatMessageRow,
} from '../database';

export type ChatMessage = {
  id?: string;
  created_at?: string;
  user_id: string;
  user_name: string;
  content: string;
  type: 'message' | 'report';
  report?: {
    medicine_name: string;
    pharmacy: string;
    location: string;
    status: 'good' | 'bad';
  } | null;
};

function rowToMessage(row: ChatMessageRow): ChatMessage {
  return {
    id: String(row.id),
    created_at: new Date(row.created_at).toISOString(),
    user_id: row.user_id,
    user_name: row.user_name,
    content: row.content,
    type: row.type as 'message' | 'report',
    report: row.report_json ? (() => { try { return JSON.parse(row.report_json); } catch { return null; } })() : null,
  };
}

export async function getMessages(): Promise<ChatMessage[]> {
  const rows = await getChatMessages(200);
  return rows.map(rowToMessage);
}

let pollInterval: ReturnType<typeof setInterval> | null = null;
let lastPollTime = Date.now();

export function subscribeToMessages(callback: (msg: ChatMessage) => void) {
  lastPollTime = Date.now();

  if (pollInterval) clearInterval(pollInterval);
  pollInterval = setInterval(async () => {
    try {
      const rows = await getChatMessages(200);
      const newRows = rows.filter((r) => r.created_at > lastPollTime);
      lastPollTime = Date.now();
      for (const row of newRows) {
        callback(rowToMessage(row));
      }
    } catch {}
  }, 3000);

  return {
    unsubscribe() {
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
    },
  };
}

export async function sendMessage(msg: Omit<ChatMessage, 'id' | 'created_at'>) {
  await addChatMessage(
    msg.user_id,
    msg.user_name,
    msg.content,
    msg.type,
    msg.report ?? null
  );
}
