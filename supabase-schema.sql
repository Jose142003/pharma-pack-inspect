-- Run this SQL in your Supabase project's SQL Editor
-- (https://supabase.com/dashboard/project/_/sql/new)

-- Create the messages table for the chat system
CREATE TABLE IF NOT EXISTS messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now(),
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  content TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'message' CHECK (type IN ('message', 'report')),
  report JSONB DEFAULT NULL
);

-- Enable Row Level Security (optional, open access for simplicity)
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read messages
CREATE POLICY "Anyone can read messages"
  ON messages FOR SELECT
  USING (true);

-- Allow anyone to insert messages
CREATE POLICY "Anyone can insert messages"
  ON messages FOR INSERT
  WITH CHECK (true);

-- Enable real-time replication for this table
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
