from pathlib import Path
from typing import List
from langchain_core.documents import Document
from pypdf import PdfReader


#function for reading text from a pdf file 
def read_pdf_text(pdf_path: str | Path) -> str:
    """read and return the text content of a pdf file"""
    path = Path(pdf_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")
    
    reader= PdfReader(str(path))
    text_parts=[page.extract_text() or "" for page in reader.pages]
    return "\n".join(text_parts)


#function for reading multiple pdf files:
def read_multiple_pdfs(pdf_paths: List[str | Path]) -> List[Document]:
    docs: List[Document]=[]
    for path in pdf_paths:
        path_obj=Path(path)
        text=read_pdf_text(path_obj)
        docs.append(Document(page_content=text, metadata={"source": str(path_obj)}))
    return docs

# DOC_PATHS=[
#     "pdfs/energy.pdf",
#     "pdfs/solar_energy.pdf"
# ]

# pdf_docs=read_multiple_pdfs(DOC_PATHS)