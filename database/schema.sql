-- IntelliDoc AI: Supabase PostgreSQL + pgvector Schema & RLS Policies
-- Run this in the Supabase SQL Editor.

create extension if not exists vector;
create extension if not exists pgcrypto;

-- 1. User Profiles (extends auth.users)
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text not null,
    full_name text,
    created_at timestamptz not null default now()
);

-- 2. Documents
create table if not exists public.documents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    filename text not null,
    storage_path text not null,
    file_size bigint not null,
    page_count int default 0,
    upload_date timestamptz not null default now(),
    processing_status text not null check (processing_status in ('uploading', 'processing', 'ready', 'failed')),
    document_hash text not null,
    extraction_metadata jsonb not null default '{}'::jsonb,
    unique (user_id, document_hash)
);

create index if not exists idx_documents_user_id on public.documents(user_id);

-- 3. Document Chunks (with pgvector + PostgreSQL Full-Text Search)
create table if not exists public.document_chunks (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    document_id uuid not null references public.documents(id) on delete cascade,
    chunk_id text not null,
    content text not null,
    embedding vector(3072),
    page_number int not null default 1,
    extraction_method text not null default 'native',
    metadata jsonb not null default '{}'::jsonb,
    fts tsvector generated always as (to_tsvector('english', content)) stored
);

create index if not exists idx_chunks_user_doc on public.document_chunks(user_id, document_id);
create index if not exists idx_chunks_fts on public.document_chunks using gin(fts);

-- 4. Conversations
create table if not exists public.conversations (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    title text not null default 'New Conversation',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_user_id on public.conversations(user_id);

-- 5. Messages (with persisted answer_quality_metrics)
create table if not exists public.messages (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    conversation_id uuid not null references public.conversations(id) on delete cascade,
    role text not null check (role in ('user', 'assistant', 'system')),
    content text not null,
    timestamp timestamptz not null default now(),
    answer_quality_metrics jsonb not null default '{}'::jsonb
);

create index if not exists idx_messages_conv_id on public.messages(conversation_id);

-- 6. Conversation Memories
create table if not exists public.conversation_memories (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    conversation_id uuid not null unique references public.conversations(id) on delete cascade,
    summary text not null default '',
    updated_at timestamptz not null default now()
);

-- 7. Message Feedback (thumbs up / down on assistant replies)
create table if not exists public.message_feedback (
    message_id uuid primary key references public.messages(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    conversation_id uuid not null references public.conversations(id) on delete cascade,
    rating text not null check (rating in ('up', 'down')),
    updated_at timestamptz not null default now()
);

create index if not exists idx_message_feedback_conv on public.message_feedback(conversation_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.message_feedback enable row level security;

create policy "Users manage own message feedback" on public.message_feedback
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_memories enable row level security;

create policy "Users manage own profile" on public.profiles
    for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own documents" on public.documents
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own chunks" on public.document_chunks
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own conversations" on public.conversations
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own messages" on public.messages
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own memories" on public.conversation_memories
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- SUPABASE STORAGE POLICIES (Bucket: intellidoc-pdfs)
-- Path format: users/{user_id}/documents/{document_id}/original.pdf
-- ============================================================================
create policy "Users upload own PDFs" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'intellidoc-pdfs' and (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text);

create policy "Users read own PDFs" on storage.objects
    for select to authenticated
    using (bucket_id = 'intellidoc-pdfs' and (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text);

create policy "Users delete own PDFs" on storage.objects
    for delete to authenticated
    using (bucket_id = 'intellidoc-pdfs' and (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text);
