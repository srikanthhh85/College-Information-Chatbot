from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer


# ==========================================
# CONFIGURATION
# ==========================================

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CHROMA_DIR = PROJECT_ROOT / "data" / "chroma_db"

COLLECTION_NAME = "college_documents"
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"


# ==========================================
# SEARCH FUNCTION
# ==========================================

def search_knowledge_base(question, top_k=3):
    """Find the most relevant passages for a question."""

    if not question.strip():
        print("Please enter a question.")
        return

    print("\nLoading embedding model...")

    model = SentenceTransformer(EMBEDDING_MODEL)

    client = chromadb.PersistentClient(
        path=str(CHROMA_DIR)
    )

    try:
        collection = client.get_collection(
            name=COLLECTION_NAME
        )
    except Exception:
        print("Knowledge base not found. Build it first.")
        return

    total_chunks = collection.count()

    if total_chunks == 0:
        print("The knowledge base contains no documents.")
        return

    # Convert the question into an embedding.
    question_embedding = model.encode(
        question,
        normalize_embeddings=True
    ).tolist()

    # Retrieve the most relevant document chunks.
    results = collection.query(
        query_embeddings=[question_embedding],
        n_results=min(top_k, total_chunks),
        include=["documents", "metadatas", "distances"]
    )

    print("\n" + "=" * 60)
    print("CAMPUSAI KNOWLEDGE BASE SEARCH RESULTS")
    print("=" * 60)

    for index, document in enumerate(
        results["documents"][0], start=1
    ):
        metadata = results["metadatas"][0][index - 1]
        distance = results["distances"][0][index - 1]

        print(f"\nResult {index}")
        print(f"Source: {metadata.get('source', 'Unknown')}")
        print(f"Chunk: {metadata.get('chunk_index', 'Unknown')}")
        print(f"Distance: {distance:.4f}")
        print("-" * 60)
        print(document)

    print("\n" + "=" * 60)


# ==========================================
# MAIN
# ==========================================

if __name__ == "__main__":
    question = input(
        "Enter a question about your college: "
    )

    search_knowledge_base(question)