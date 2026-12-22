# IntelliDoc AI — RAG-Powered Document Intelligence

**Turn your PDFs into searchable knowledge and grounded conversations.**

[Live Demo](https://intelli-doc-ai-beta.vercel.app/) · [GitHub Repository](https://github.com/dexxtrobeast/IntelliDoc-AI)
## 🧩 IntelliDoc AI – Agensi Agent Skill

IntelliDoc AI is also available as a published agent skill on Agensi, enabling AI agents to retrieve evidence from local PDFs and generate page-cited answers.
- No separate Gemini API key or hosted backend for retrieval
- Published after Agensi marketplace review
[Explore the Agensi Skill](https://www.agensi.io/skills/intellidoc-ai)


IntelliDoc AI is a document intelligence application built using **Retrieval-Augmented Generation (RAG)**. It allows users to upload PDF documents, retrieve relevant information using semantic and keyword-based search, and generate context-grounded answers using Google Gemini.

Instead of relying entirely on an LLM's pretrained knowledge, IntelliDoc AI retrieves relevant document passages and uses them as context during generation, enabling answers with source references and page-level citations.

## Key Features

- **PDF Ingestion:** Extracts text from PDFs and supports scanned pages through selective OCR.
- **Intelligent Chunking:** Splits extracted content into overlapping chunks while preserving document and page metadata.
- **Hybrid Retrieval:** Combines dense vector similarity and BM25 keyword search using Reciprocal Rank Fusion.
- **Reranking:** Reorders retrieved candidates using lexical relevance and retrieval scores.
- **Context Engineering:** Removes duplicate chunks, adapts retrieval depth, and manages context token budgets.
- **Grounded Generation:** Uses Google Gemini to generate answers based on retrieved document context.
- **Source Citations:** Provides filename and page references with citation validation.
- **Conversational Memory:** Maintains recent context, retrieves relevant older turns, and supports conversation summaries.
- **Answer Quality Meter:** Estimates evidence support, relevance, citation coverage, and overall answer quality.
- **Adaptive Answer Depth:** Offers Low, Medium, and High response effort modes.
- **External Knowledge:** High-effort responses can incorporate external information from DuckDuckGo and Wikipedia, distinguishing it from uploaded-document evidence.

## RAG Architecture

IntelliDoc AI follows two main pipelines:

**1. Document Ingestion Pipeline**

```mermaid
flowchart TD
    A[PDF Upload] --> B[Page-wise Text Extraction]
    B --> C{Sufficient Text?}
    C -->|Yes| D[Extracted Text]
    C -->|No| E[Selective Tesseract OCR]
    E --> D
    D --> F[Recursive Character Chunking]
    F --> G[Attach Metadata]
    G --> H[Generate Embeddings]
    H --> I[Store Chunks and Vectors]
```

**2. Query and Answer Generation Pipeline**

```mermaid
flowchart TD
    A[User Question] --> B[Query Processing]
    B --> C[Hybrid Retrieval]
    C --> D[Dense Vector Search]
    C --> E[BM25 Keyword Search]
    D --> F[Reciprocal Rank Fusion]
    E --> F
    F --> G[Lexical Reranking]
    G --> H[Context Validation and Budgeting]
    H --> I[Prompt Construction]
    I --> J[Google Gemini]
    J --> K[Citation and Evidence Evaluation]
    K --> L[Grounded Answer]
```

## How RAG Works in IntelliDoc AI

| Component | Implementation | Purpose |
|---|---|---|
| Text extraction | PyMuPDF | Extracts PDF content page by page |
| OCR | Tesseract | Processes pages with insufficient native text |
| Chunking | RecursiveCharacterTextSplitter | Creates manageable, overlapping text segments |
| Embeddings | Gemini Embedding 2 | Converts text into semantic vectors |
| Keyword retrieval | BM25 | Finds exact terms, technical keywords, and identifiers |
| Dense retrieval | Cosine similarity | Retrieves semantically related content |
| Hybrid ranking | Reciprocal Rank Fusion | Combines dense and sparse rankings |
| Reranking | Lexical overlap + RRF score | Refines the retrieved candidates |
| Generation | Gemini 3.5 Flash Lite | Generates answers using retrieved context |
| Evaluation | Evidence and citation heuristics | Estimates how well answers are supported |

**Why hybrid retrieval?**

Dense retrieval is useful for understanding semantic similarity, while BM25 is effective at finding exact technical terms and keywords. Combining both helps retrieve relevant passages even when a question uses terminology different from the source document.

**Why context engineering?**

Retrieving more chunks does not necessarily improve an answer. IntelliDoc AI filters duplicates, adjusts retrieval depth according to question complexity, and applies a context token budget before passing evidence to Gemini.

**Why citations and evaluation?**

Retrieved passages retain their source filename and page metadata. Generated citations are checked against retrieved sources. The quality meter uses evidence overlap, retrieval scores, question relevance, citation coverage, and answer completeness to provide an estimated quality signal—not a guarantee of factual correctness.

## Technology Stack

| Category | Technologies |
|---|---|
| LLM | Google Gemini |
| Embeddings | Gemini Embedding 2 |
| RAG Framework | LangChain |
| Retrieval | BM25, Dense Search, RRF |
| PDF Processing | PyMuPDF, pypdf |
| OCR | Tesseract, pytesseract |
| Backend | Python, FastAPI |
| Frontend | Next.js, React, TypeScript |
| UI & Motion | Tailwind CSS, Framer Motion |
| Storage / Auth | SQLite, Supabase integration |

## Project Structure

```text
IntelliDoc-AI/
├── api/                    # FastAPI endpoints
├── document_processing/    # PDF extraction, OCR, chunking
├── retrieval/              # Hybrid search, reranking, RAG pipeline
├── evaluation/             # Evidence and citation evaluation
├── memory/                 # Conversation memory
├── auth/                   # Authentication services
├── database/               # Data repositories and schema
├── library/                # Document storage and management
├── frontend/               # Next.js application
├── tests/                  # Automated tests
├── prompts.py              # RAG and generation instructions
├── config.py               # Application configuration
└── main.py                 # Streamlit application
```

## Running Locally

**Prerequisites:** Python 3.13+, Node.js, and a Google Gemini API key.

1. Clone the repository:

```bash
git clone https://github.com/dexxtrobeast/IntelliDoc-AI.git
cd IntelliDoc-AI
```

2. Install Python dependencies:

```bash
pip install -r requirements.txt
```

3. Configure your environment variables in `.env`:

```env
GOOGLE_API_KEY=your_google_api_key
LLM_MODEL=google_genai:gemini-3.5-flash-lite
EMBEDDING_MODEL=gemini-embedding-2
```

4. Start the FastAPI backend:

```bash
uvicorn api.server:app --reload --port 8000
```

5. Start the frontend in another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## UI/UX Development

The frontend UI/UX design and web development were created with the assistance of **Google Antigravity**, using iterative prompts to develop the interface and its interactions.

The core engineering focus of IntelliDoc AI remains its Python-based RAG pipeline, retrieval strategy, context construction, grounded generation, and answer evaluation.

## Future Improvements

- Cross-encoder-based reranking.
- More comprehensive automated RAG evaluation and benchmarking.
- Improved table and complex-layout extraction.
- Advanced context compression.
- Streaming responses and retrieval optimization.

---

**Built as a hands-on exploration of Retrieval-Augmented Generation and practical GenAI engineering.**
