from pathlib import Path
import fitz  # PyMuPDF

# Locate the project directories.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_DATA_DIR = PROJECT_ROOT / "data" / "raw"
PROCESSED_DATA_DIR = PROJECT_ROOT / "data" / "processed"

def extract_pdf_text(pdf_path: Path) -> str:
    """Extract readable text from a PDF document."""
    extracted_pages = []

    with fitz.open(pdf_path) as pdf:
        print(f"Processing: {pdf_path.name}")
        print(f"Total pages: {len(pdf)}")

        for page_number, page in enumerate(pdf, start=1):
            text = page.get_text("text").strip()

            if text:
                extracted_pages.append(
                    f"\n--- Page {page_number} ---\n{text}"
                )

    return "\n".join(extracted_pages)


def main():
    if not RAW_DATA_DIR.exists():
        print(f"Source folder not found: {RAW_DATA_DIR}")
        return

    pdf_files = list(RAW_DATA_DIR.glob("*.pdf"))

    if not pdf_files:
        print(f"No PDF files found in: {RAW_DATA_DIR}")
        print("Place your college brochure PDF in this folder.")
        return

    PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)

    for pdf_path in pdf_files:
        try:
            extracted_text = extract_pdf_text(pdf_path)

            if not extracted_text.strip():
                print(
                    f"WARNING: No text extracted from {pdf_path.name}. "
                    "It may be a scanned PDF requiring OCR."
                )
                continue

            output_path = (
                PROCESSED_DATA_DIR / f"{pdf_path.stem}.txt"
            )

            output_path.write_text(
                extracted_text,
                encoding="utf-8"
            )

            print(f"Saved extracted text to: {output_path}")
            print(f"Extracted characters: {len(extracted_text)}")

        except Exception as error:
            print(f"Could not process {pdf_path.name}: {error}")


if __name__ == "__main__":
    main()