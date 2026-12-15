"""IntelliDoc AI — Phase 2: Modern SaaS UI for Multi-User Document Intelligence."""

from __future__ import annotations

import streamlit as st
from langchain_google_genai import GoogleGenerativeAIEmbeddings

from auth.authentication import AuthService
from auth.authorization import require_authenticated_user
from config import config
from database.repositories import DataRepository
from library.document_manager import (
    CapacityExceededError,
    DocumentManager,
    DuplicateDocumentError,
)
from library.storage_manager import StorageManager
from memory.conversation_manager import ConversationMemoryManager
from memory.summarizer import summarize_conversation
from retrieval.fast_rag import run_fast_rag
from retrieval.hybrid_search import HybridRetriever


def apply_saas_theme() -> None:
    """Apply a modern, responsive AI SaaS design system."""
    st.markdown(
        """
        <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

        :root {
            --bg-base: #070b0a;
            --bg-card: rgba(17, 25, 23, 0.85);
            --bg-elevated: rgba(24, 36, 33, 0.92);
            --border-subtle: rgba(52, 84, 73, 0.45);
            --accent: #10b981;
            --accent-bright: #34d399;
            --text-primary: #f1f5f9;
            --text-muted: #94a3b8;
        }

        html, body, [class*="css"] {
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        }

        .stApp {
            color: var(--text-primary);
            background:
                radial-gradient(circle at 80% 0%, rgba(16, 185, 129, 0.16), transparent 36rem),
                radial-gradient(circle at 10% 90%, rgba(6, 95, 70, 0.18), transparent 32rem),
                var(--bg-base);
        }

        [data-testid="stHeader"] { background: transparent; }

        [data-testid="stSidebar"] {
            background: linear-gradient(180deg, #0b1110 0%, #070a09 100%);
            border-right: 1px solid var(--border-subtle);
        }

        .saas-hero {
            padding: 1.5rem 2rem;
            border-radius: 16px;
            border: 1px solid var(--border-subtle);
            background: linear-gradient(125deg, rgba(16, 42, 34, 0.9), rgba(11, 17, 16, 0.95));
            box-shadow: 0 12px 36px rgba(0, 0, 0, 0.35);
            margin-bottom: 1.25rem;
        }

        .saas-badge {
            display: inline-block;
            padding: 0.2rem 0.65rem;
            border-radius: 999px;
            background: rgba(16, 185, 129, 0.15);
            border: 1px solid rgba(52, 211, 153, 0.35);
            color: var(--accent-bright);
            font-size: 0.72rem;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            margin-bottom: 0.6rem;
        }

        .saas-title {
            margin: 0;
            font-size: clamp(1.6rem, 3vw, 2.3rem);
            font-weight: 800;
            letter-spacing: -0.03em;
            color: #ffffff;
        }
        .saas-title span { color: var(--accent-bright); }
        .saas-sub {
            margin: 0.4rem 0 0;
            color: var(--text-muted);
            font-size: 0.95rem;
        }

        .stat-card {
            padding: 0.9rem 1.1rem;
            border-radius: 12px;
            border: 1px solid var(--border-subtle);
            background: var(--bg-card);
            backdrop-filter: blur(8px);
        }
        .stat-label { font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
        .stat-value { font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-top: 0.15rem; }

        [data-testid="stChatMessage"] {
            border-radius: 14px;
            border: 1px solid var(--border-subtle);
            background: var(--bg-card);
            padding: 0.6rem 0.9rem;
            margin-bottom: 0.75rem;
        }

        [data-testid="stChatMessage"]:has([data-testid="chatAvatarIcon-assistant"]) {
            border-left: 3px solid var(--accent);
        }

        .stButton > button[kind="primary"] {
            background: linear-gradient(135deg, #10b981, #059669);
            border: 1px solid #34d399;
            color: #ffffff;
            font-weight: 600;
            border-radius: 10px;
            transition: all 0.2s ease;
        }
        .stButton > button[kind="primary"]:hover {
            transform: translateY(-1px);
            box-shadow: 0 6px 20px rgba(16, 185, 129, 0.28);
        }
        </style>
        """,
        unsafe_allow_html=True,
    )


@st.cache_resource
def _get_embeddings():
    if not config.google_api_key:
        return None
    try:
        return GoogleGenerativeAIEmbeddings(model=config.embedding_model)
    except Exception:
        return None


def _get_repo() -> DataRepository:
    if "repo" not in st.session_state:
        token = (st.session_state.get("auth_user") or {}).get("access_token")
        st.session_state.repo = DataRepository(access_token=token)
    return st.session_state.repo


def render_auth_screen(auth_service: AuthService) -> None:
    st.markdown(
        """
        <section class="saas-hero">
            <div class="saas-badge">IntelliDoc AI · Document Intelligence Platform</div>
            <h1 class="saas-title">Unlock answers from your <span>PDFs</span></h1>
            <p class="saas-sub">Private, persistent, multi-user RAG with hybrid search, OCR, and evidence-based quality scoring.</p>
        </section>
        """,
        unsafe_allow_html=True,
    )

    col_left, col_center, col_right = st.columns([0.15, 0.7, 0.15])
    with col_center:
        tab_login, tab_signup, tab_reset = st.tabs(
            ["🔐 Sign In", "✨ Create Account", "🔑 Reset Password"]
        )

        with tab_login:
            with st.form("login_form"):
                email = st.text_input("Email Address", placeholder="you@company.com")
                password = st.text_input("Password", type="password")
                if st.form_submit_button("Sign In", type="primary", use_container_width=True):
                    res = auth_service.login(email, password)
                    if res.success:
                        st.session_state.auth_user = {
                            "user_id": res.user_id,
                            "email": res.email,
                            "full_name": res.full_name,
                            "access_token": res.access_token,
                        }
                        st.session_state.pop("repo", None)
                        st.rerun()
                    else:
                        st.error(res.error)

        with tab_signup:
            with st.form("signup_form"):
                full_name = st.text_input("Full Name", placeholder="Jane Doe")
                email = st.text_input("Email Address", placeholder="you@company.com")
                password = st.text_input("Password (min 8 characters)", type="password")
                confirm = st.text_input("Confirm Password", type="password")
                if st.form_submit_button("Create Account", type="primary", use_container_width=True):
                    res = auth_service.signup(full_name, email, password, confirm)
                    if res.success:
                        st.success("Account created! Switch to Sign In to access your workspace.")
                    else:
                        st.error(res.error)

        with tab_reset:
            with st.form("reset_form"):
                email = st.text_input("Account Email")
                if st.form_submit_button("Send Recovery Link", use_container_width=True):
                    res = auth_service.send_password_reset(email)
                    if res.success:
                        st.info("If an account exists, a password recovery email has been sent.")
                    else:
                        st.error(res.error)


def _render_quality_meter(qm: dict) -> None:
    if not qm:
        return
    overall = qm.get("overall_quality", 0)
    with st.expander(f"📊 Evidence & Quality Meter — {overall}%"):
        st.progress(min(100, max(0, overall)) / 100.0)
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Evidence", f"{qm.get('evidence_confidence', 0)}%")
        c2.metric("Relevance", f"{qm.get('question_relevance', 0)}%")
        c3.metric("Citations", f"{qm.get('citation_coverage', 0)}%")
        c4.metric("Overall", f"{overall}%")
        if qm.get("warning"):
            st.warning(qm["warning"])


def main() -> None:
    st.set_page_config(page_title="IntelliDoc AI", page_icon="📚", layout="wide")
    apply_saas_theme()

    auth_service = AuthService()
    if "auth_user" not in st.session_state:
        render_auth_screen(auth_service)
        return

    user_id = require_authenticated_user(st.session_state)
    user_info = st.session_state.auth_user
    repo = _get_repo()
    storage = StorageManager(access_token=user_info.get("access_token"))
    embeddings = _get_embeddings()
    doc_manager = DocumentManager(
        repo=repo,
        storage=storage,
        embed_batch_fn=embeddings.embed_documents if embeddings else None,
    )
    memory_mgr = ConversationMemoryManager(short_term_token_limit=config.short_term_token_limit)

    docs = repo.list_documents(user_id)
    convs = repo.list_conversations(user_id)
    if not convs:
        convs = [repo.create_conversation(user_id, title="Initial Conversation")]
    if "active_conversation_id" not in st.session_state or st.session_state.active_conversation_id not in [
        c["id"] for c in convs
    ]:
        st.session_state.active_conversation_id = convs[0]["id"]

    # --- Sidebar ---
    with st.sidebar:
        st.markdown(f"### 👤 {user_info.get('full_name') or user_info.get('email')}")
        if st.button("Sign Out", use_container_width=True):
            for key in ("auth_user", "repo", "active_conversation_id"):
                st.session_state.pop(key, None)
            st.rerun()

        st.divider()
        st.markdown(f"### 📚 Library ({len(docs)}/{config.max_pdfs_per_user} PDFs)")
        st.progress(min(1.0, len(docs) / max(1, config.max_pdfs_per_user)))

        uploaded = st.file_uploader("Upload PDF", type=["pdf"], accept_multiple_files=False)
        if uploaded and st.button("Upload & Index", type="primary", use_container_width=True):
            try:
                with st.spinner("Extracting, running OCR if needed, and indexing..."):
                    record, ingest_res = doc_manager.upload_and_ingest(
                        user_id=user_id,
                        filename=uploaded.name,
                        pdf_bytes=uploaded.getvalue(),
                    )
                st.success(
                    f"Indexed '{record['filename']}' ({ingest_res.page_count} pages, "
                    f"{len(ingest_res.chunks)} chunks)."
                )
                for w in ingest_res.warnings:
                    st.warning(w)
                st.rerun()
            except (CapacityExceededError, DuplicateDocumentError, ValueError) as exc:
                st.warning(str(exc))
            except Exception as exc:
                st.error(f"Upload failed: {exc}")

        selected_doc_ids: list[str] = []
        for doc in docs:
            c1, c2 = st.columns([0.82, 0.18])
            with c1:
                status_icon = "🟢" if doc["processing_status"] == "ready" else "🟡"
                label = f"{status_icon} {doc['filename']} ({doc.get('page_count', '?')}p)"
                if st.checkbox(label, value=True, key=f"sel_{doc['id']}"):
                    selected_doc_ids.append(doc["id"])
            with c2:
                if st.button("🗑️", key=f"del_{doc['id']}", help="Delete PDF"):
                    doc_manager.delete_document(user_id, doc["id"])
                    st.rerun()

        st.divider()
        st.markdown("### 💬 Conversations")
        if st.button("➕ New Chat", type="primary", use_container_width=True):
            conv = repo.create_conversation(user_id, title="New Conversation")
            st.session_state.active_conversation_id = conv["id"]
            st.rerun()

        for conv in convs:
            c1, c2 = st.columns([0.82, 0.18])
            with c1:
                is_active = conv["id"] == st.session_state.active_conversation_id
                if st.button(
                    conv["title"],
                    key=f"conv_{conv['id']}",
                    type="primary" if is_active else "secondary",
                    use_container_width=True,
                ):
                    st.session_state.active_conversation_id = conv["id"]
                    st.rerun()
            with c2:
                if st.button("🗑️", key=f"del_conv_{conv['id']}", help="Delete chat"):
                    repo.delete_conversation(user_id, conv["id"])
                    st.session_state.pop("active_conversation_id", None)
                    st.rerun()

        st.divider()
        answer_depth = st.selectbox("Response Depth", ["Balanced", "Concise", "Detailed"], index=0)

    # --- Main Workspace ---
    st.markdown(
        """
        <section class="saas-hero">
            <div class="saas-badge">IntelliDoc AI · Workspace</div>
            <h1 class="saas-title">Document <span>Intelligence</span></h1>
            <p class="saas-sub">Ask questions across your selected PDFs with hybrid retrieval, citations, and quality scoring.</p>
        </section>
        """,
        unsafe_allow_html=True,
    )

    s1, s2, s3 = st.columns(3)
    s1.markdown(
        f'<div class="stat-card"><div class="stat-label">Library Capacity</div><div class="stat-value">{len(docs)} / {config.max_pdfs_per_user} PDFs</div></div>',
        unsafe_allow_html=True,
    )
    s2.markdown(
        f'<div class="stat-card"><div class="stat-label">Active Context</div><div class="stat-value">{len(selected_doc_ids)} Selected</div></div>',
        unsafe_allow_html=True,
    )
    s3.markdown(
        f'<div class="stat-card"><div class="stat-label">Conversations</div><div class="stat-value">{len(convs)} Saved</div></div>',
        unsafe_allow_html=True,
    )
    st.markdown("<br>", unsafe_allow_html=True)

    conv_id = st.session_state.active_conversation_id
    messages = repo.get_messages(user_id, conv_id)
    summary = repo.get_memory_summary(user_id, conv_id)

    if not messages:
        st.info("👋 Upload and select a PDF in the sidebar, then ask a question below to get started.")

    for msg in messages:
        with st.chat_message(msg["role"]):
            st.markdown(msg["content"])
            if msg["role"] == "assistant":
                _render_quality_meter(msg.get("answer_quality_metrics") or {})

    question = st.chat_input(
        "Ask a question about your selected PDFs...",
        disabled=len(selected_doc_ids) == 0,
    )

    if question:
        repo.add_message(user_id, conv_id, "user", question)
        with st.chat_message("user"):
            st.markdown(question)

        quality_metrics = {}
        with st.chat_message("assistant"):
            with st.spinner("Retrieving evidence and generating answer..."):
                try:
                    mem_ctx = memory_mgr.build_memory_context(question, messages, summary=summary)
                    user_chunks = repo.get_user_chunks(user_id, document_ids=selected_doc_ids)
                    retriever = HybridRetriever(
                        chunks=user_chunks,
                        embed_fn=embeddings.embed_query if embeddings else None,
                    )
                    rag_res = run_fast_rag(
                        question=question,
                        retriever=retriever,
                        user_id=user_id,
                        document_ids=selected_doc_ids,
                        recent_turns=mem_ctx["recent_turns"],
                        summary=mem_ctx["summary"],
                        answer_depth=answer_depth,
                    )
                    answer = rag_res["answer"]
                    quality_metrics = rag_res["quality_metrics"]
                except Exception as exc:
                    answer = f"I couldn't answer that question: {exc}"

            st.markdown(answer)
            _render_quality_meter(quality_metrics)

        repo.add_message(
            user_id, conv_id, "assistant", answer, answer_quality_metrics=quality_metrics
        )
        if len(messages) + 2 >= config.summary_trigger_turns:
            new_summary = summarize_conversation(
                summary,
                messages[-6:]
                + [{"role": "user", "content": question}, {"role": "assistant", "content": answer}],
            )
            repo.upsert_memory_summary(user_id, conv_id, new_summary)


if __name__ == "__main__":
    main()
