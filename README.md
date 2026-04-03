# Classical Reader (经典阅读助手)

A browser-based reading application for EPUB and PDF files, with inline note-taking and AI-powered writing assistance.

一款运行在浏览器中的经典阅读工具，支持 EPUB 和 PDF 格式，内置批注系统与 AI 笔记润色功能。

---

## Features

- **File support**: Load `.epub` and `.pdf` files locally — no upload, no server required
- **Chapter navigation**: Spine-based chapter list for EPUB; 5-page grouping for PDF; clickable table of contents modal
- **Text highlighting**: Select any passage to mark it inline and pre-fill an excerpt in the note editor
- **Note-taking**: Write annotations per chapter; notes persist across sessions via `localStorage`
- **Quick excerpt**: Select text and press Enter to save a pure excerpt with no annotation
- **AI polish**: Send a draft note to Gemini 2.5 Flash for expansion and refinement
- **AI organize**: Cluster all notes by theme and extract key quotes via structured JSON output
- **Export to Markdown**: Download all notes as a formatted `.md` file grouped by book and chapter
- **Export to PDF**: Download all notes as a `.pdf` file via jsPDF
- **Collapsible notes panel**: Toggle the notes sidebar to maximize the reading area
- **Settings modal**: Enter and persist your Gemini API key locally in the browser

---

## Tech Stack

| Layer | Library / Tool |
|---|---|
| UI framework | React 19 |
| Build tool | Vite 8 |
| Styling | Tailwind CSS 4 |
| EPUB parsing | epubjs 0.3 |
| PDF parsing | pdfjs-dist 5 |
| PDF export | jsPDF 4 |
| AI backend | Google Gemini API (gemini-2.5-flash) |
| Icons | lucide-react |

---

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

To use the AI features (polish, organize), obtain a free API key from
[aistudio.google.com/apikey](https://aistudio.google.com/apikey) and enter it
via the settings icon in the top bar. The key is stored only in your browser's
`localStorage` and never sent anywhere except the Gemini API.

---

## Usage

1. Click "Open Book" and select an `.epub` or `.pdf` file.
2. Navigate chapters using the arrows or the chapter title button.
3. Select text in the reading panel to highlight it and capture it as an excerpt.
4. Press Enter immediately to save a pure excerpt, or type a note first and press Enter to save both.
5. Use "AI Polish" to expand a draft note, or "AI Organize" to group all notes by theme.
6. Export notes via the "Export" dropdown in the notes panel header.

---

## Screenshots

_Add screenshots to `docs/screenshots/` and link them here._

---

## Project Structure

```
reading-app/
  src/
    App.jsx          # Main application component and all UI logic
    bookParser.js    # EPUB and PDF parsing (epubjs + pdfjs-dist)
  public/
  index.html
  package.json
  vite.config.js
```
