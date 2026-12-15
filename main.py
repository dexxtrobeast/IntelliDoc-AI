"""IntelliDoc AI — Persistent Multi-User Document Intelligence Platform."""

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


def apply_dashboard_theme() -> None:
    """Apply the dark emerald dashboard styling."""
    st.markdown(
        """
        <style>
        :root {
            --emerald: #18b66a;
            --emerald-bright: #4ade80;
            --surface-raised: #17201e;
            --border: #2a3834;
            --muted: #9aaba5;
        }
        .stApp {
            color: #f4f7f5;
            background:
                radial-gradient(circle at 85% 0%, rgba(18, 143, 83, 0.20), transparent 32rem),
                radial-gradient(circle at 10% 100%, rgba(5, 95, 54, 0.16), transparent 28rem),
                #090d0c;
        }
        [data-testid="stHeader"] { background: transparent; }
        [data-testid="stSidebar"] {
            background: linear-gradient(180deg, #101715 0%, #0b100f 100%);
            border-right: 1px solid var(--border);
        }
        .rag-hero {
            margin-bottom: 1.5rem;
            padding: 1.5rem 2rem;
            border: 1px solid #254237;
            border-radius: 18px;
            background: linear-gradient(115deg, rgba(21, 44, 36, .96), rgba(14, 21, 19, .96));
        }
        .rag-eyebrow {
            color: var(--emerald-bright);
            font-size: .76rem;
            font-weight: 800;
            letter-spacing: .16em;
            text-transform: uppercase;
        }
        .rag-title { margin: 0; color: #fff; font-size: 2.3rem; font-weight: 850; }
        .rag-title span { color: var(--emerald-bright); }
        .rag-subtitle { color: var(--muted); margin-top: .5rem; }
        </style>
        """,
        unsafe_allow_html=True,
    )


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
        <section class="rag-hero">
            <div class="rag-eyebrow">IntelliDoc AI · Multi-User Document Intelligence</div>
            <h1 class="rag-title">Welcome to <span>IntelliDoc AI</span></h1>
            <p class="rag-subtitle">Sign in or create an account to access your private PDF library and persistent conversations.</p>
        </section>
        """,
        unsafe_allow_html=True,
    )
    tab_login, tab_signup, tab_reset = st.tabs(["Login", "Sign Up", "Forgot Password"])

    with tab_login:
        with st.form("login_form"):
            email = st.text_input("Email")
            password = st.text_input("Password", type="password")
            if st.form_submit_button("Login", type="primary"):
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
            full_name = st.text_input("Full Name")
            email = st.text_input("Email")
            password = st.text_input("Password (min 8 chars)", type="password")
            confirm = st.text_input("Confirm Password", type="password")
            if st.form_submit_button("Create Account", type="primary"):
                res = auth_service.signup(full_name, email, password, confirm)
                if res.success:
                    st.success("Account created! You can now log in.")
                else:
                    st.error(res.error)

    with tab_reset:
        with st.form("reset_form"):
            email = st.text_input("Account Email")
            if st.form_submit_button("Send Recovery Email"):
                res = auth_service.send_password_reset(email)
                if res.success:
                    st.info("If an account exists, a password recovery email has been sent.")
                else:
                    st.error(res.error)


def final_text(result: dict) -> str:
    for message in reversed(result.get("messages", [])):
        text = getattr(message, "text", "") or getattr(message, "content", "")
        if isinstance(text, str) and text.strip():
            return text
    return "The agent completed the request but did not return a text response."


def main() -> None:
    st.set_page_config(page_title="IntelliDoc AI", page_icon="📚", layout="wide")
    apply_dashboard_theme()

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

    # Sidebar: Profile, Library, Conversations
    with st.sidebar:
        st.markdown(f"### 👤 {user_info.get('full_name') or user_info.get('email')}")
        if st.button("Logout", use_container_width=True):
            for key in ("auth_user", "repo", "active_conversation_id"):
                st.session_state.pop(key, None)
            st.rerun()

        st.divider()
        docs = repo.list_documents(user_id)
        st.markdown(f"### 📚 Document Library ({len(docs)}/{config.max_pdfs_per_user})")
        st.progress(min(1.0, len(docs) / max(1, config.max_pdfs_per_user)))

        uploaded = st.file_uploader("Upload PDF", type=["pdf"], accept_multiple_files=False)
        if uploaded and st.button("Upload & Index PDF", type="primary", use_container_width=True):
            try:
                with st.spinner("Processing PDF (extracting text / OCR / chunking)..."):
                    record, ingest_res = doc_manager.upload_and_ingest(
                        user_id=user_id,
                        filename=uploaded.name,
                        pdf_bytes=uploaded.getvalue(),
                    )
                st.success(
                    f"Indexed '{record['filename']}' ({ingest_res.page_count} pages, "
                    f"{len(ingest_res.chunks)} chunks, {ingest_res.ocr_pages} OCR pages)."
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
            col1, col2 = st.columns([0.8, 0.2])
            with col1:
                label = f"{doc['filename']} ({doc.get('page_count', '?')}p · {doc['processing_status']})"
                if st.checkbox(label, value=True, key=f"sel_{doc['id']}"):
                    selected_doc_ids.append(doc["id"])
            with col2:
                if st.button("🗑️", key=f"del_{doc['id']}", help="Delete PDF"):
                    doc_manager.delete_document(user_id, doc["id"])
                    st.rerun()

        st.divider()
        st.markdown("### 💬 Conversations")
        if st.button("➕ New Conversation", use_container_width=True):
            conv = repo.create_conversation(user_id, title="New Conversation")
            st.session_state.active_conversation_id = conv["id"]
            st.rerun()

        convs = repo.list_conversations(user_id)
        if not convs:
            conv = repo.create_conversation(user_id, title="Initial Conversation")
            convs = [conv]
        if "active_conversation_id" not in st.session_state or st.session_state.active_conversation_id not in [
            c["id"] for c in convs
        ]:
            st.session_state.active_conversation_id = convs[0]["id"]

        for conv in convs:
            c1, c2 = st.columns([0.8, 0.2])
            with c1:
                is_active = conv["id"] == st.session_state.active_conversation_id
                btn_type = "primary" if is_active else "secondary"
                if st.button(conv["title"], key=f"conv_{conv['id']}", type=btn_type, use_container_width=True):
                    st.session_state.active_conversation_id = conv["id"]
                    st.rerun()
            with c2:
                if st.button("🗑️", key=f"del_conv_{conv['id']}", help="Delete conversation"):
                    repo.delete_conversation(user_id, conv["id"])
                    st.session_state.pop("active_conversation_id", None)
                    st.rerun()

    # Main Workspace
    st.markdown(
        """
        <section class="rag-hero">
            <div class="rag-eyebrow">IntelliDoc AI · Persistent Workspace</div>
            <h1 class="rag-title">Chat with your <span>documents</span></h1>
            <p class="rag-subtitle">Hybrid search, reranking, OCR support, and persistent conversational memory.</p>
        </section>
        """,
        unsafe_allow_html=True,
    )

    conv_id = st.session_state.active_conversation_id
    messages = repo.get_messages(user_id, conv_id)
    summary = repo.get_memory_summary(user_id, conv_id)

    for msg in messages:
        with st.chat_message(msg["role"]):
            st.markdown(msg["content"])
            qm = msg.get("answer_quality_metrics") or {}
            if msg["role"] == "assistant" and qm:
                with st.expander(f"📊 Answer Quality: {qm.get('overall_quality', 0)}%"):
                    c1, c2, c3, c4 = st.columns(4)
                    c1.metric("Evidence", f"{qm.get('evidence_confidence', 0)}%")
                    c2.metric("Relevance", f"{qm.get('question_relevance', 0)}%")
                    c3.metric("Citations", f"{qm.get('citation_coverage', 0)}%")
                    c4.metric("Overall", f"{qm.get('overall_quality', 0)}%")

    answer_depth = st.sidebar.selectbox(
        "Answer Depth", ["Balanced", "Concise", "Detailed"], index=0
    )

    question = st.chat_input(
        "Ask a question about your selected documents",
        disabled=len(selected_doc_ids) == 0,
    )
    if not selected_doc_ids:
        st.info("Upload and select at least one PDF in the sidebar to start chatting.")

    if question:
        repo.add_message(user_id, conv_id, "user", question)
        with st.chat_message("user"):
            st.markdown(question)

        quality_metrics = {}
        with st.chat_message("assistant"):
            with st.spinner("Searching, analyzing, and verifying citations..."):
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
            if quality_metrics:
                with st.expander(f"📊 Answer Quality: {quality_metrics.get('overall_quality', 0)}%"):
                    c1, c2, c3, c4 = st.columns(4)
                    c1.metric("Evidence", f"{quality_metrics.get('evidence_confidence', 0)}%")
                    c2.metric("Relevance", f"{quality_metrics.get('question_relevance', 0)}%")
                    c3.metric("Citations", f"{quality_metrics.get('citation_coverage', 0)}%")
                    c4.metric("Overall", f"{quality_metrics.get('overall_quality', 0)}%")

        repo.add_message(
            user_id, conv_id, "assistant", answer, answer_quality_metrics=quality_metrics
        )
        if len(messages) + 2 >= config.summary_trigger_turns:
            new_summary = summarize_conversation(summary, messages[-6:] + [{"role": "user", "content": question}, {"role": "assistant", "content": answer}])
            repo.upsert_memory_summary(user_id, conv_id, new_summary)


if __name__ == "__main__":
    main()
