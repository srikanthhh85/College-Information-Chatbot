import hashlib
import re
from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer

PROJECT_ROOT = Path(__file__).resolve().parent.parent

PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
CHROMA_DIR = PROJECT_ROOT / "data" / "chroma_db"

COLLECTION_NAME = "college_documents"
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"

CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150


def read_pages(file_path):
    """Read extracted text while preserving PDF page boundaries."""

    text = file_path.read_text(encoding="utf-8", errors="ignore")

    # Match page markers produced by extract_documents.py.
    pattern = r"--- Page (\d+) ---"
    matches = list(re.finditer(pattern, text))

    if not matches:
        # Fallback for text files without page markers.
        return [(None, text.strip())]

    pages = []

    for index, match in enumerate(matches):
        page_number = int(match.group(1))
        start = match.end()

        end = (
            matches[index + 1].start()
            if index + 1 < len(matches)
            else len(text)
        )

        page_text = text[start:end].strip()

        if page_text:
            pages.append((page_number, page_text))

    return pages


def split_into_chunks(text):
    """Split a page into overlapping chunks."""

    text = re.sub(r"\s+", " ", text).strip()

    if not text:
        return []

    chunks = []
    start = 0

    while start < len(text):
        end = min(start + CHUNK_SIZE, len(text))

        # Prefer ending at a word boundary.
        if end < len(text):
            boundary = text.rfind(" ", start, end)
            if boundary > start:
                end = boundary

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        if end >= len(text):
            break

        start = max(end - CHUNK_OVERLAP, start + 1)

    return chunks


def main():
    if not PROCESSED_DIR.exists():
        print(f"Processed directory not found: {PROCESSED_DIR}")
        return

    text_files = list(PROCESSED_DIR.glob("*.txt"))

    if not text_files:
        print("No extracted .txt files found in data/processed/.")
        print("Run: python backend/extract_documents.py")
        return

    documents = []
    metadatas = []
    ids = []

    for file_path in text_files:
        print(f"Processing: {file_path.name}")

        pages = read_pages(file_path)

        for page_number, page_text in pages:
            chunks = split_into_chunks(page_text)

            for chunk_index, chunk in enumerate(chunks):
                # Stable ID based on file, page, chunk index and content.
                identifier_text = (
                    f"{file_path.name}|{page_number}|"
                    f"{chunk_index}|{chunk}"
                )
                chunk_id = hashlib.sha256(
                    identifier_text.encode("utf-8")
                ).hexdigest()

                documents.append(chunk)

                metadata = {
                    "source": file_path.name,
                    "chunk_index": chunk_index,
                    "page_number": (
                        page_number if page_number is not None else 0
                    ),
                }
                metadatas.append(metadata)
                ids.append(chunk_id)

    if not documents:
        print("No text chunks were created.")
        return

    print(f"\nTotal chunks prepared: {len(documents)}")
    print("Loading embedding model...")

    model = SentenceTransformer(EMBEDDING_MODEL)
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))

    # Recreate the collection so outdated chunks without page metadata
    # cannot remain mixed with the new page-aware chunks.
    try:
        client.delete_collection(name=COLLECTION_NAME)
        print("Removed the previous knowledge-base collection.")
    except Exception:
        pass

    collection = client.create_collection(name=COLLECTION_NAME)

    batch_size = 100

    for start in range(0, len(documents), batch_size):
        end = start + batch_size

        batch_documents = documents[start:end]
        batch_metadatas = metadatas[start:end]
        batch_ids = ids[start:end]

        embeddings = model.encode(
            batch_documents,
            normalize_embeddings=True,
            show_progress_bar=False,
        ).tolist()

        collection.add(
            ids=batch_ids,
            documents=batch_documents,
            metadatas=batch_metadatas,
            embeddings=embeddings,
        )

        print(f"Added chunks {start + 1}–{min(end, len(documents))}")

    print("\nKnowledge base rebuilt successfully!")
    print(f"Total chunks: {collection.count()}")
    print(f"Database location: {CHROMA_DIR}")


if __name__ == "__main__":
    main()
