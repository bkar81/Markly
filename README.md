# Markly

Markly is an offline Markdown editor with a live preview. It runs in the browser as an installable app (PWA) and keeps working without internet after the first visit. Everything you write stays on your device.

## Features

- **Editor:** tabs, autosave, formatting toolbar, emoji picker, find and replace, undo and redo, Edit / Split / Preview views, sync scroll, adjustable split.
- **Markdown:** GitHub style tables, task lists (tick them in the preview), strikethrough, footnotes, definition lists, abbreviations, highlight, sub and superscript, alerts and admonition boxes, table of contents, front matter, page breaks.
- **Code:** highlighting for common languages, line numbers, copy button, 10 colour schemes.
- **Maths, diagrams, mind maps:** KaTeX maths (with chemistry), Mermaid diagrams and Markmap mind maps, each diagram can be saved as SVG or PNG.
- **Look:** 9 preview themes, light and dark app, 23 bundled fonts plus device fonts and your own font files, text size, spacing and width, custom CSS, saved style templates, page size and margins for PDF.
- **Files:** open, drag and drop, templates, table generator (also from pasted Excel or CSV cells), cheat sheet, compare side by side and line differences.
- **Export:** Markdown, standalone HTML, PDF (print or direct download), PNG, Word, PowerPoint, Excel tables, LaTeX, LaTeX Beamer, EPUB, plain text, copy formatted text, share link with the document packed inside it.
- **Import:** Markdown, text, HTML, Word (.docx), PDF (text layer), Excel (.xlsx, .xls, .ods), CSV and TSV, EPUB, PowerPoint (.pptx), LaTeX, RTF, and formatted text pasted from other apps.

## Use

Open the published page, then use the browser's "Install app" or "Add to Home screen". After one visit Markly works offline.

To run it locally, serve the folder with any static web server, for example `python -m http.server 8000`, and open http://localhost:8000. Opening `index.html` straight from disk will not work because browsers block service workers and modules on `file://`.

## Folders

- `index.html`, `css/`, `js/`: the app.
- `lib/`: third-party libraries and fonts, copied in by `tools/vendor.mjs` so nothing is fetched from the internet.
- `LICENSES/`: licence texts of the third-party parts.
- `tools/`: scripts used to rebuild `lib/`, the icon sprite and `precache.json`.

## Updating libraries

```bash
cd tools && npm install
node vendor.mjs
node sprite.mjs <icon names…>   # optional
cd .. && node tools/precache.mjs
```

Raise `VERSION` in `sw.js` after any change so installed copies update.

## Author

© 2026 BYK. All Rights Reserved. For permission to reuse or share, contact bkar.dev@gmail.com.

Third-party libraries in `lib/` keep their own open-source licences, listed in the app's About screen and in `LICENSES/`.
