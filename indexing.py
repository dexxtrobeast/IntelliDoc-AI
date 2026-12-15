# split, embed, and store the texts
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from dotenv import load_dotenv
from filereader import read_multiple_pdfs

load_dotenv()  # load environment variables from .env file
embeddings= GoogleGenerativeAIEmbeddings(model="gemini-embedding-2")
vectore_store= InMemoryVectorStore(embeddings)

DOC_PATHS=[
    "pdfs/energy.pdf",
    "pdfs/solar_energy.pdf"
]
docs=read_multiple_pdfs(DOC_PATHS)
text_splitter=RecursiveCharacterTextSplitter(chunk_size=600, chunk_overlap=100)
all_splits=text_splitter.split_documents(docs) #split the documents into smaller chunks
print(f"split documentation into {len(all_splits)} chunks")
vectore_store.add_documents(all_splits) #store the chunks into the vector store
print(f"indexed {len(all_splits)} chunks into the vector store")