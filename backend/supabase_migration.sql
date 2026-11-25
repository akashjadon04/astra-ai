-- ==============================================================================
-- ASTRA OS V5.0 TITAN GOLD — SUPABASE SCHEMA MIGRATION
-- ENGINEERED BY AKASH JADON FOR ZYROVA DIGITAL
-- ==============================================================================
-- INSTRUCTIONS: Run this in Supabase SQL Editor (Dashboard > SQL Editor > New Query)
-- This script is IDEMPOTENT — safe to run multiple times.
-- ==============================================================================

-- 1. UPGRADE zyrova_users (add new columns if missing)
-- If the table doesn't exist at all, create it fresh.
CREATE TABLE IF NOT EXISTS zyrova_users (
  email TEXT PRIMARY KEY,
  is_admin BOOLEAN DEFAULT FALSE,
  tier TEXT DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'ultra', 'infinite')),
  tokens_left INTEGER DEFAULT 50000,
  pulse_credits INTEGER DEFAULT 10,
  mind_credits INTEGER DEFAULT 5,
  apex_credits INTEGER DEFAULT 1,
  last_reset_date TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Add columns if they don't exist (safe for existing tables)
DO $$ BEGIN
  ALTER TABLE zyrova_users ADD COLUMN IF NOT EXISTS tier TEXT DEFAULT 'free';
EXCEPTION WHEN others THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE zyrova_users ADD COLUMN IF NOT EXISTS tokens_left INTEGER DEFAULT 50000;
EXCEPTION WHEN others THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE zyrova_users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
EXCEPTION WHEN others THEN NULL;
END $$;

-- Force Titan Admin to infinite tier
UPDATE zyrova_users SET tier = 'infinite', tokens_left = 999999999 WHERE email = 'mk074377@gmail.com';

-- 2. CHAT SESSIONS TABLE
CREATE TABLE IF NOT EXISTS zyrova_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email TEXT NOT NULL,
  title TEXT DEFAULT 'New Chat',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Add FK constraint only if not exists
DO $$ BEGIN
  ALTER TABLE zyrova_chats
    ADD CONSTRAINT fk_chats_user FOREIGN KEY (user_email) REFERENCES zyrova_users(email) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. MESSAGES TABLE
CREATE TABLE IF NOT EXISTS zyrova_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'astra', 'system')),
  content TEXT NOT NULL DEFAULT '',
  thought TEXT,
  image_url TEXT,
  engine TEXT,
  tokens_used INTEGER DEFAULT 0,
  timestamp TIMESTAMPTZ DEFAULT now()
);

-- Add FK constraint only if not exists
DO $$ BEGIN
  ALTER TABLE zyrova_messages
    ADD CONSTRAINT fk_messages_chat FOREIGN KEY (chat_id) REFERENCES zyrova_chats(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 4. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON zyrova_messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON zyrova_messages(timestamp);
CREATE INDEX IF NOT EXISTS idx_chats_user_email ON zyrova_chats(user_email);
CREATE INDEX IF NOT EXISTS idx_chats_created_at ON zyrova_chats(created_at DESC);

-- 5. ROW LEVEL SECURITY (optional but recommended)
ALTER TABLE zyrova_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE zyrova_messages ENABLE ROW LEVEL SECURITY;

-- Allow service role full access (backend uses service role key)
CREATE POLICY IF NOT EXISTS "Service role full access on chats"
  ON zyrova_chats FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY IF NOT EXISTS "Service role full access on messages"
  ON zyrova_messages FOR ALL USING (true) WITH CHECK (true);

-- 6. TOKEN USAGE ROLLING WINDOW LEDGER
CREATE TABLE IF NOT EXISTS zyrova_token_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  tokens INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_token_usage_email_created ON zyrova_token_usage(email, created_at DESC);

-- 7. LIVE UI PRESENCE HEARTBEAT
CREATE TABLE IF NOT EXISTS zyrova_presence (
  email TEXT PRIMARY KEY,
  last_seen TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- MIGRATION COMPLETE. Verify by running:
--   SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';
-- ==============================================================================
