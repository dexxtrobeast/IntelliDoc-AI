# IntelliDoc AI

**Retrieval-Augmented Generation (RAG) Document Intelligence Platform**

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-RAG-1C3C3C)
![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?logo=google&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?logo=fastapi&logoColor=white)

IntelliDoc AI is a **Retrieval-Augmented Generation (RAG)** system for querying user-uploaded PDFs. Rather than relying on an LLM's parametric memory, it extracts, chunks, embeds, and indexes PDF content per user, retrieves the most relevant passages using hybrid search and reranking, and generates context-grounded answers with page-level citations and an evidence-based quality score.

---

## Key Features

- **Hybrid RAG Retrieval**: Combines dense vector similarity (`gemini-embedding-2`) with sparse BM25 (`rank-bm25`) using Reciprocal Rank Fusion (`retrieval/hybrid_search.py`), followed by lexical/relevance reranking (`retrieval/reranker.py`).
- **Context-Grounded Generation**: Enforces token budgets, deduplicates chunks, and validates inline `[Source: filename, Page N]` citations against retrieved metadata (`retrieval/context_builder.py`).
- **Adaptive Answer Depth**: Supports `Concise`, `Balanced`, and `Detailed` response modes (`retrieval/fast_rag.py`, `prompts.py`).
- **Evidence-Based Quality Meter**: Evaluates claim-level evidence support, retrieval relevance, question relevance, and citation coverage (`evaluation/answer_quality.py`, `evaluation/claim_verifier.py`).
- **Selective OCR Pipeline**: Detects text-sparse PDF pages with PyMuPDF (`fitz`) and runs Tesseract OCR only where needed, preserving `page_number` and `extraction_method` (`document_processing/`).
- **Conversational Memory**: Combines a token-aware recent window, periodic summarization, and semantic retrieval of older turns (`memory/`).
- **Multi-User Isolation & Persistence**: Supports Supabase Auth, PostgreSQL + `pgvector` with Row Level Security (`database/schema.sql`), and private per-user PDF storage (`library/`), with a persistent SQLite/local-disk fallback for local development.

---

## RAG Architecture & Workflow

```mermaid
flowchart LR
    subgraph Ingestion["Document Ingestion"]
        PDF["PDF Upload"] --> Ext["Page Text Detection (PyMuPDF)"]
        Ext -->|Text >= 50 chars| Chunk["Metadata Chunking"]
        Ext -->|Text < 50 chars| OCR["Tesseract OCR"] --> Chunk
        Chunk --> Emb["Embeddings (gemini-embedding-2)"] --> Store["Vector & Chunk Store"]
    end

    subgraph QA["Question Answering"]
        Q["User Question"] --> RW["Query Rewriting"]
        RW --> HR["Hybrid Search (Dense + BM25)"]
        HR --> RR["Reranker & Context Budget"]
        RR --> LLM["Gemini Generation"]
        LLM --> Eval["Citation & Claim Evaluation"] --> Ans["Grounded Answer"]
    end
```

1. **Document Ingestion** (`document_processing/ingestion.py`): Each PDF is inspected page-by-page. Native text is extracted where sufficient; scanned pages are rendered via PyMuPDF and processed with `pytesseract`. Text is split with `RecursiveCharacterTextSplitter` while preserving `user_id`, `document_id`, `source`, `page_number`, `chunk_id`, and `extraction_method`.
2. **Question Answering** (`retrieval/fast_rag.py`): Follow-up questions are resolved using recent conversation history, matched against the user's scoped chunks via `HybridRetriever`, reranked, and assembled into a token-bounded prompt for Gemini. Every response is scored by `compute_answer_quality`.

---

## Why and How We Implemented RAG

- **Chunking (`document_processing/chunking.py`)**: Full PDFs exceed optimal retrieval granularity. Splitting into overlapping chunks (`900` chars, `150` overlap) keeps each unit focused while preserving boundary context.
- **Embeddings & Hybrid Search (`retrieval/hybrid_search.py`)**: Dense embeddings capture semantic meaning, while BM25 captures exact technical terms, acronyms, and identifiers. Combining both via Reciprocal Rank Fusion improves recall on technical PDFs.
- **Context Grounding & Citations (`prompts.py`, `retrieval/context_builder.py`)**: Passing only reranked, deduplicated chunks to Gemini reduces hallucinations. Application-side `validate_citations` checks that cited filenames and page numbers match actual retrieved chunks.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **LLM & Embeddings** | Google Gemini (`google_genai:gemini-3.5-flash-lite`), `gemini-embedding-2` |
| **RAG & Orchestration** | LangChain, `langchain-google-genai`, `rank-bm25`, DeepAgents |
| **PDF & OCR** | PyMuPDF (`fitz`), `pypdf`, `pytesseract`, Pillow |
| **Backend API** | FastAPI, Uvicorn |
| **Frontend** | Next.js 16, React, TypeScript, Tailwind CSS, Framer Motion, Lucide |
| **Database & Auth** | Supabase (Auth, PostgreSQL, `pgvector`, Storage, RLS) + SQLite local fallback |

---

## Project Structure

```text
IntelliDoc AI/
├── api/server.py                 # FastAPI REST endpoints for auth, library, and chat
├── auth/                         # Signup, login, password reset, session verification
├── database/                     # schema.sql (pgvector + RLS), client, repositories
├── document_processing/          # Page-level extraction, selective OCR, chunking
├── evaluation/                   # Claim verifier, citation validator, quality meter
├── library/                      # 10-PDF capacity enforcement, hash deduplication, storage
├── memory/                       # Token-aware window, summarizer, turn retriever
├── retrieval/                    # Hybrid search, reranker, context builder, fast_rag
├── frontend/                     # Next.js + Tailwind + Framer Motion web application
├── tests/test_intellidoc.py      # Automated pytest suite
├── config.py                     # Centralized environment configuration
├── prompts.py                    # Modular RAG, citation, and safety prompts
└── .env.example                  # Environment variable template
```

---

## Local Setup (Windows 11)

1. **Clone & create virtual environment**:
   ```powershell
   git clone <your-repo-url>
   cd "IntelliDoc AI"
   uv sync
   ```
2. **Configure environment**:
   Copy `.env.example` to `.env` and set `GOOGLE_API_KEY` (and `SUPABASE_URL` / `SUPABASE_ANON_KEY` if using Supabase).
3. **Run the FastAPI backend**:
   ```powershell
   .venv\Scripts\uvicorn.exe api.server:app --reload --port 8000
   ```
4. **Run the Next.js frontend**:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
5. **Run tests**:
   ```powershell
   .venv\Scripts\python.exe -m pytest tests/test_intellidoc.py -v
   ```

---

## Acknowledgements

The frontend UI/UX redesign and web development of IntelliDoc AI were carried out with the assistance of **Google Antigravity**. The core project focus remains the design and implementation of the RAG-based document intelligence pipeline.

---

## Future Improvements

- Cross-encoder reranking model integration for higher precision on complex queries.
- Automated RAGAS-style evaluation benchmarks over larger multi-document datasets.
- Streaming token-by-token responses from FastAPI to the Next.js chat composer.
