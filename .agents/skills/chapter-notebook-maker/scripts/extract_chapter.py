#!/usr/bin/env python3
"""
Extract text, headings, code snippets, and exercises from a specific PDF chapter
in the CS-Roadmap-Books repository.
"""
import argparse
import sys
import pypdf


def main():
    parser = argparse.ArgumentParser(description="Extract PDF pages or search chapter boundaries.")
    parser.add_argument("--pdf", required=True, help="Path to the PDF file")
    parser.add_argument("--start-page", type=int, help="1-based start page in PDF")
    parser.add_argument("--end-page", type=int, help="1-based end page in PDF")
    parser.add_argument("--search", help="Keyword or chapter title to search for across pages")
    args = parser.parse_args()

    reader = pypdf.PdfReader(args.pdf)
    total = len(reader.pages)
    print(f"[INFO] Loaded '{args.pdf}' ({total} pages total)")

    if args.search:
        query = args.search.lower()
        for idx, page in enumerate(reader.pages):
            txt = page.extract_text() or ""
            if query in txt.lower():
                first_lines = [line.strip() for line in txt.split("\n")[:6] if line.strip()]
                print(f"Page {idx + 1}: {' | '.join(first_lines[:4])}")
        return

    start = max(1, args.start_page or 1)
    end = min(total, args.end_page or start + 20)

    for p in range(start - 1, end):
        print(f"\n==================== PDF PAGE {p + 1} ====================")
        print(reader.pages[p].extract_text() or "")


if __name__ == "__main__":
    main()
