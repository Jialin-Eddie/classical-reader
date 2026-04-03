import ePub from 'epubjs';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString();

export async function parseEpub(arrayBuffer) {
  const book = ePub(arrayBuffer);
  await book.ready;

  const spine = book.spine;
  const chapters = [];

  for (let i = 0; i < spine.items.length; i++) {
    const item = spine.items[i];
    const doc = await book.load(item.href);
    const body = doc.querySelector ? doc.querySelector('body') : doc.body || doc;
    const text = (body ? body.textContent : '').trim();
    if (text.length > 10) {
      let title = `第 ${chapters.length + 1} 章`;
      const h = body ? (body.querySelector('h1') || body.querySelector('h2') || body.querySelector('h3')) : null;
      if (h && h.textContent.trim()) {
        title = h.textContent.trim().slice(0, 40);
      }
      chapters.push({ title, text });
    }
  }

  const metadata = await book.loaded.metadata;
  const bookTitle = metadata.title || '未知书名';

  return { title: bookTitle, chapters };
}

export async function parsePdf(arrayBuffer) {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPages = pdf.numPages;
  const chapters = [];
  const PAGES_PER_CHAPTER = 5;

  for (let start = 1; start <= totalPages; start += PAGES_PER_CHAPTER) {
    const end = Math.min(start + PAGES_PER_CHAPTER - 1, totalPages);
    let text = '';
    for (let p = start; p <= end; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str).join('');
      text += pageText + '\n\n';
    }
    text = text.trim();
    if (text.length > 5) {
      chapters.push({
        title: `第 ${start}-${end} 页 (共 ${totalPages} 页)`,
        text
      });
    }
  }

  return { title: 'PDF 文档', chapters };
}
