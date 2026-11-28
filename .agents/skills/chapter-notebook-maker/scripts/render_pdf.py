#!/usr/bin/env python3
"""
Render a student notebook HTML file into a high-resolution, print-ready A4 PDF
using Google Chrome Headless on macOS (or weasyprint fallback).
"""
import os
import subprocess
import sys
from pathlib import Path


CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def render_html_to_pdf(html_path: str, pdf_path: str) -> None:
    html_file = Path(html_path).resolve()
    pdf_file = Path(pdf_path).resolve()
    pdf_file.parent.mkdir(parents=True, exist_ok=True)

    if not html_file.exists():
        raise FileNotFoundError(f"HTML file not found: {html_file}")

    file_url = html_file.as_uri()

    if os.path.exists(CHROME_PATH):
        cmd = [
            CHROME_PATH,
            "--headless=new",
            "--disable-gpu",
            "--no-pdf-header-footer",
            "--print-to-pdf-no-header",
            f"--print-to-pdf={pdf_file}",
            file_url,
        ]
        subprocess.run(cmd, check=True)
        print(f"[SUCCESS] Rendered PDF via Google Chrome: {pdf_file} ({pdf_file.stat().st_size // 1024} KB)")
    else:
        cmd = ["weasyprint", str(html_file), str(pdf_file)]
        subprocess.run(cmd, check=True)
        print(f"[SUCCESS] Rendered PDF via WeasyPrint: {pdf_file}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python3 render_pdf.py <input.html> <output.pdf>")
        sys.exit(1)
    render_html_to_pdf(sys.argv[1], sys.argv[2])
