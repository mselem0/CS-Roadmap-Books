---
name: chapter-notebook-maker
description: Create handwritten Arabic study notebooks for chapters in CS-Roadmap-Books, with source-checked explanations, visual code annotations, HTML companions and PDF output. Use for chapter study notes or كشكول نوتس.
---

# Chapter Notebook Maker

Create notes that feel written by a skilled student who understands the material: natural Egyptian Arabic, precise English technical terms, readable code, and drawings that explain reasoning. Output to `My-Study-Notes/`. Preserve existing notebooks when creating design trials.

## Source and content

Inspect the actual local chapter using `scripts/extract_chapter.py`. Record both PDF page numbers and printed page numbers where available; distinguish book content from added examples and modern commentary. Confirm chapter boundaries before claiming complete coverage.

Plan coverage from the chapter headings. Teach each important concept with its reason, a worked example or trace, and a useful self-check. Combine simple concepts; give difficult ones room. Page count follows understanding, not an arbitrary compression target. For full notebooks include a chapter map, annotated examples, useful diagrams, exercise hints without full solutions, a concise revision sheet, and self-check answers separated from questions. A single-page sample only needs its selected concept. Learn-in-public drafts are optional when requested.

Validate technical claims independently of appearance. Check executable examples with a local compiler when available. Explain signed integer overflow as undefined behavior, not a guaranteed wraparound. Treat sizes as implementation-dependent where appropriate. `float` is not obsolete. Mark old syntax or APIs based on actual evidence and show a relevant modern alternative. Hints and exercise numbering must match the actual chapter.

## Design agreement

Read [the style guide](references/notebook_style_guide.md) and inspect `assets/approved-notebook-page.png` before designing. It is the user's approved visual reference, not a generic mood board.

For a new visual direction, generate one representative content page with the imagegen skill and obtain design approval before producing a full notebook. Existing approval persists for the same direction; do not ask again for routine production. The approved direction uses handwritten iPad notes, light code panels, purposeful arrows, and restrained colors.

## Production and fidelity

Prioritize the approved handwritten appearance. Do not claim that ordinary Arabic web fonts reproduce the reference's pen strokes. When testing an editable HTML layout, compare its actual rendered page to the reference before claiming equivalent quality. If it falls short, disclose that and retain a faithful image edition rather than quietly lowering the bar.

Two honest output modes:
- Editable text: local fonts, selectable Arabic and code, deterministic diagrams; render and compare before acceptance.
- Faithful image: generate or reuse verified page artwork and embed it unchanged in HTML/PDF. Provide a selectable HTML transcript and code alongside it. Clearly disclose that the PDF artwork is raster and its text is not searchable. Never substitute an image-only PDF while claiming selectable text.

For the approved single-page example use `scripts/build_approved_example.py`; it preserves the reference artwork, creates an A4 PDF without distortion, and provides a readable HTML transcript. For new content, generate new artwork from source-checked copy; reuse the reference as a style reference, not as chapter content. Store final artwork inside the project and avoid external font/image requests in local deliverables.

## Verify and deliver

Check the actual exported PDF: page count, no crop or stretching, sharp Arabic/code, correct arrows, whitespace, and no missing text. Render every page to PNG and inspect it. Recheck the code and answers against the image, not just the transcript. Compare the sample side by side with the approved reference; report any fidelity/searchability limits. Save an approved design only after user agreement, and carry the preference forward.

Link final HTML/PDF. Update the visual library only for a completed requested chapter notebook, not a one-page design trial. Do not overwrite existing notes or install duplicate global skills without an explicit request.
