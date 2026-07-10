import { supabase } from './supabase';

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

export async function getMessages(): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

export function subscribeToMessages(callback: (msg: ChatMessage) => void) {
  return supabase
    .channel('messages')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages' },
      (payload) => {
        callback(payload.new as ChatMessage);
      }
    )
    .subscribe();
}

export async function sendMessage(msg: Omit<ChatMessage, 'id' | 'created_at'>) {
  const { error } = await supabase.from('messages').insert([msg]);
  if (error) throw error;
}
