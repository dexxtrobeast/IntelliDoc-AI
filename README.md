# IntelliDoc AI

**Your documents. Understood.**  
IntelliDoc AI is a persistent, multi-user PDF document intelligence platform built with **Next.js (React, TypeScript, Tailwind CSS, Framer Motion)** on the frontend and **FastAPI + LangChain + Gemini + Supabase** on the backend.

## Features

- **Authentication & Multi-User Isolation**: Supabase Auth (with salted PBKDF2 SQLite fallback for local dev) and PostgreSQL Row Level Security (RLS).
- **Persistent Document Library**: Up to 10 PDFs per user, SHA-256 deduplication, Supabase Storage (`users/{user_id}/documents/{document_id}/original.pdf`), and `pgvector` embeddings.
- **Hybrid RAG + Reranking**: Dense vector similarity + BM25/PostgreSQL Full-Text Search with Reciprocal Rank Fusion (RRF), adaptive context budgets, and query rewriting.
- **Selective OCR**: Page-level text detection using PyMuPDF with automatic Tesseract OCR for scanned or mixed PDFs.
- **Evidence-Based Answer Quality Meter**: Evaluates claim-level evidence support, retrieval relevance, question relevance, and citation coverage.
- **Persistent Conversational Memory**: Token-aware short-term window, periodic conversation summaries, and semantic turn retrieval.
- **Modern AI SaaS UI**: Collapsible sidebar, `Ctrl/Cmd + K` command palette, drag-and-drop PDF upload, grid/list views, and expandable intelligence pipeline.

## Local Setup (Windows 11)

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:
- `GOOGLE_API_KEY`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_STORAGE_BUCKET=intellidoc-pdfs`

### 2. Supabase Schema
Run `database/schema.sql` in the Supabase SQL Editor and create a private Storage bucket named `intellidoc-pdfs`.

### 3. Run Backend (FastAPI)
```powershell
.venv\Scripts\uvicorn.exe api.server:app --reload --port 8000
```

### 4. Run Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 5. Run Tests
```powershell
.venv\Scripts\python.exe -m pytest tests/test_intellidoc.py -v
```
