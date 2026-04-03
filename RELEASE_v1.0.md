# Classical Reader — Release Notes v1.0.0

Release date: 2026-04-03

---

## Overview

Classical Reader is a single-page web application for reading EPUB and PDF books in the browser.
It pairs a full-text reading view with a persistent note-taking panel and optional AI assistance
via the Google Gemini API. Everything runs client-side; no backend or account is required.

---

## What Is Included

### Book Loading and Parsing

- Drag-and-drop or file-picker upload of `.epub` and `.pdf` files
- EPUB parsing via epubjs: walks the spine, extracts chapter body text, and resolves chapter titles
  from the first heading element (`h1`, `h2`, or `h3`) found in each spine item
- PDF parsing via pdfjs-dist: groups pages into chunks of 5 and presents each chunk as a navigable
  "chapter" with a page-range title (e.g. "Pages 1-5 of 120")
- Loading spinner with error handling and user-facing alerts for unsupported formats or parse failures

### Reading Panel

- Full-text display with comfortable typography (large font, relaxed line height, wide tracking)
- Previous / Next chapter navigation buttons
- Clickable chapter title opens a scrollable table-of-contents modal listing all chapters
- Inline yellow highlight applied to any text the user selects, persisting for the current chapter
- Panel expands to full width when the notes sidebar is collapsed

### Note-Taking

- Text selection in the reading panel pre-fills the "excerpt" field in the note editor
- Pressing Enter (outside a textarea) immediately saves a pure excerpt with no annotation
- Typing in the note textarea and pressing Enter saves both the excerpt and the typed note
- Shift+Enter inserts a newline in the textarea without saving
- Each note stores: book title, chapter title, quoted excerpt, and written content
- Notes are persisted to `localStorage` under a fixed key; they survive page refresh and browser restart
- Notes display in a scrollable list with book/chapter metadata and a delete button (hover to reveal)

### AI Features (require Gemini API key)

- **AI Polish**: sends the current draft note content to `gemini-2.5-flash` with a scholar-editor
  prompt; the response replaces the draft content in the textarea
- **AI Organize**: sends all saved notes as a numbered list to Gemini and requests a structured JSON
  response grouping them by theme, with a summary and key quotes per theme; result displayed in a modal
- API key entered via the settings modal is saved to `localStorage` and reused across sessions
- Both AI actions show loading states and surface API errors via `alert()`

### Export

- **Markdown export**: builds a `.md` document grouped by book then chapter, with blockquotes for
  excerpts and plain paragraphs for note content; downloads as `reading-notes-YYYY-MM-DD.md`
- **PDF export**: uses jsPDF to render notes page by page with separating rules; downloads as
  `reading-notes-YYYY-MM-DD.pdf`
- Export dropdown disabled when there are no notes

---

## Known Limitations

### PDF Parsing

- PDF text extraction is layout-unaware. For scanned PDFs or PDFs with complex column layouts,
  extracted text may be garbled or run together without spaces.
- PDF files have no embedded title metadata exposed by pdfjs-dist at this layer; all PDFs are
  labeled "PDF Document" in the notes.
- Chapter grouping is a fixed 5-pages-per-chunk heuristic; there is no awareness of actual PDF
  bookmark/outline structure.

### EPUB Parsing

- Chapter titles fall back to "Chapter N" if no heading element is present in the spine item.
- EPUB files with DRM (Digital Rights Management) will fail to parse; epubjs does not support DRM.
- Images, tables, and non-text content within EPUB spine items are silently dropped; only
  `textContent` is extracted.

### Highlights

- Highlights are stored as character-index ranges computed by `String.indexOf()`. If the same
  phrase appears more than once in a chapter, the highlight always falls on the first occurrence.
- Highlights reset when navigating to a different chapter; they are not persisted to `localStorage`.

### PDF Export and Chinese Characters

- jsPDF's built-in fonts do not include Chinese glyphs. The export code attempts to load a
  Noto Sans SC font from a CDN, but this is not fully wired up in v1.0 and Chinese characters
  in notes may render as boxes or be dropped. Markdown export has no such limitation.

### AI Features

- The Gemini API key is stored in plaintext in `localStorage`. Anyone with access to browser
  DevTools can read it.
- There is no retry logic or streaming; on slow connections the polish and organize actions
  may appear to hang.
- The AI organize feature requires at least 2 notes; there is no minimum quality check on what
  is sent to the API.

### General

- No search within the book text.
- No bookmarking of reading position; the app always opens at chapter 0 after a page refresh.
- No dark mode.
- Mobile layout is not optimized; the two-panel split is fixed-width and may overflow on narrow screens.

---

## Dependencies (pinned at release)

| Package | Version |
|---|---|
| react | 19.2.4 |
| react-dom | 19.2.4 |
| epubjs | 0.3.93 |
| pdfjs-dist | 5.6.205 |
| jspdf | 4.2.1 |
| tailwindcss | 4.2.2 |
| vite | 8.0.1 |
| lucide-react | 1.7.0 |

---

## Future Roadmap

The following features are not included in v1.0 and are candidates for future releases.

**Reading experience**
- Persistent reading position per book (save last chapter and scroll offset to `localStorage`)
- In-book full-text search
- Dark mode and adjustable font size
- Proper PDF outline/bookmark navigation instead of page-chunk grouping

**Note-taking**
- Persistent per-session highlights stored alongside notes
- Note editing (currently notes are write-once; only deletion is supported)
- Note search and filtering by book or keyword
- Tagging and color-coding of notes

**Export**
- Correct Chinese-character rendering in PDF export
- Export to plain text or JSON
- Export a subset of notes (e.g. current book only)

**AI features**
- Streaming responses for polish to show incremental output
- Custom system prompts for the polish action (e.g. academic style vs. casual)
- Option to generate a reading summary for an entire book

**Infrastructure**
- TypeScript migration
- Unit tests for `bookParser.js` parsing logic
- Optional backend for cross-device note sync
- PWA manifest for offline use and home-screen installation
