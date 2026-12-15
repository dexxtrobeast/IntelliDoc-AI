import uuid #universal unique identifier- each chunks/entry need a unique identity so it doesnt override
from deepagents.backends import StateBackend #agent can read and remember the context of the conversation
from langchain.tools import tool #converts a function into a tool that can be used by an agent
from indexing import vectore_store

backend=StateBackend()

@tool(parse_docstring=True)
def search_documentation(query:str)->str:
    #doctsring : Acts as the instruction manual for the AI.
    """Search langchain documentation and save matching chunks to the agent filesystem.
    
    Args:
        query: Natural language search query.
    
    Returns:
        file paths where retrieved chunks are saved under /retrieved/.
    """
    retrieved_docs = vectore_store.similarity_search(query, k=3)
    batch_id=uuid.uuid4().hex[:8] #generate a unique batch id for the retrieved docs
    uploads: list[tuple[str, bytes]]=[]
    saved_paths: list[str]=[] #for storing the paths of the saved files
    
    for index, doc in enumerate(retrieved_docs, start=1):
        path=f"/retrieved/{batch_id}/chunk_{index}.md" 
        #path will be like /retrieved/abc3a5a2/chunk_2.md
        
        content=(
            f"#source: {doc.metadata.get('source', 'unknown')}\n\n"
            f"{doc.page_content}\n" #unknown so it doesnt crash if source is not found in metadata
        )
        uploads.append((path, content.encode("utf-8"))) #encode the content to bytes
        saved_paths.append(path)
        
    backend.upload_files(uploads) #upload the files to the agent's filesystem
    return(
        f"#saved {len(saved_paths)} documentation chunks:\n" + "\n".join(saved_paths)
    )