import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, Edit3, Trash2, CheckCircle2, FolderOpen, ChevronLeft, ChevronRight, Upload, Loader2, Download, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { parseEpub, parsePdf } from './bookParser';

const NOTES_STORAGE_KEY = 'reading_app_notes';
const BOOK_STATE_KEY = 'reading_app_book_state';

export default function App() {
  // Book state
  const [bookTitle, setBookTitle] = useState('');
  const [chapters, setChapters] = useState([]);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [bookText, setBookText] = useState('');
  const [isLoadingBook, setIsLoadingBook] = useState(false);
  const [showChapterList, setShowChapterList] = useState(false);

  // Notes state - load from localStorage
  const [highlights, setHighlights] = useState([]);
  const [notes, setNotes] = useState(() => {
    try {
      const saved = localStorage.getItem(NOTES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [draftNote, setDraftNote] = useState({ quote: "", content: "" });

  // UI state
  const [notesOpen, setNotesOpen] = useState(true);

  const fileInputRef = useRef(null);
  const readingPanelRef = useRef(null);

  // Auto-save notes to localStorage
  useEffect(() => {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  }, [notes]);

  // When chapter changes, update bookText and reset highlights
  useEffect(() => {
    if (chapters.length > 0 && chapterIndex < chapters.length) {
      setBookText(chapters[chapterIndex].text);
      setHighlights([]);
      if (readingPanelRef.current) readingPanelRef.current.scrollTop = 0;
    }
  }, [chapterIndex, chapters]);

  // --- File loading ---
  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoadingBook(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      let result;

      if (file.name.endsWith('.epub')) {
        result = await parseEpub(arrayBuffer);
      } else if (file.name.endsWith('.pdf')) {
        result = await parsePdf(arrayBuffer);
      } else {
        alert('不支持的文件格式，请选择 .epub 或 .pdf 文件');
        return;
      }

      if (result.chapters.length === 0) {
        alert('无法解析该文件，可能文件为空或格式不兼容。');
        return;
      }

      setBookTitle(result.title);
      setChapters(result.chapters);
      setChapterIndex(0);
      setHighlights([]);
    } catch (error) {
      console.error('Book parsing error:', error);
      alert('文件解析失败：' + error.message);
    } finally {
      setIsLoadingBook(false);
      e.target.value = '';
    }
  };

  const goChapter = (delta) => {
    const next = chapterIndex + delta;
    if (next >= 0 && next < chapters.length) setChapterIndex(next);
  };

  // --- Text selection ---
  const handleTextSelection = () => {
    const selection = window.getSelection();
    if (!selection.rangeCount || selection.isCollapsed) return;
    const selectedText = selection.toString().trim();
    if (selectedText.length < 2) return;

    setDraftNote(prev => ({ ...prev, quote: selectedText }));

    const startIndex = bookText.indexOf(selectedText);
    if (startIndex !== -1) {
      setHighlights(prev => [...prev, {
        id: Date.now().toString(),
        start: startIndex,
        end: startIndex + selectedText.length,
        text: selectedText
      }]);
    }
  };

  const renderBookText = () => {
    if (highlights.length === 0) return bookText;

    const sortedHighlights = [...highlights].sort((a, b) => a.start - b.start);
    const parts = [];
    let currentIndex = 0;

    sortedHighlights.forEach((hl, i) => {
      if (hl.start >= currentIndex) {
        parts.push(<span key={`text-${i}`}>{bookText.slice(currentIndex, hl.start)}</span>);
        parts.push(
          <mark key={`mark-${i}`} className="bg-yellow-200 font-bold text-gray-900 px-1 rounded">
            {bookText.slice(hl.start, hl.end)}
          </mark>
        );
        currentIndex = hl.end;
      }
    });
    parts.push(<span key="text-end">{bookText.slice(currentIndex)}</span>);
    return parts;
  };

  // --- Notes ---
  const saveNote = () => {
    if (!draftNote.content.trim()) return;
    setNotes(prev => [...prev, {
      id: Date.now().toString(),
      book: bookTitle || '未知',
      chapter: chapters[chapterIndex]?.title || '',
      quote: draftNote.quote,
      content: draftNote.content,
      timestamp: new Date().toLocaleString()
    }]);
    setDraftNote({ quote: "", content: "" });
  };

  const deleteNote = (id) => setNotes(notes.filter(n => n.id !== id));

  // Export notes to Markdown
  const exportNotes = () => {
    if (notes.length === 0) return;

    const grouped = {};
    notes.forEach(n => {
      const key = n.book || '未分类';
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(n);
    });

    let md = `# 阅读笔记\n\n导出时间：${new Date().toLocaleString()}\n\n`;

    Object.entries(grouped).forEach(([book, bookNotes]) => {
      md += `## ${book}\n\n`;
      bookNotes.forEach((n, i) => {
        md += `### 笔记 ${i + 1}`;
        if (n.chapter) md += ` (${n.chapter})`;
        md += `\n\n`;
        if (n.quote) md += `> ${n.quote}\n\n`;
        md += `${n.content}\n\n`;
        md += `*${n.timestamp}*\n\n---\n\n`;
      });
    });

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reading-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 overflow-hidden font-sans text-slate-800">

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,.pdf"
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Chapter list modal */}
      {showChapterList && chapters.length > 0 && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setShowChapterList(false)}>
          <div className="bg-white rounded-2xl p-6 w-[480px] max-h-[70vh] shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">
              {bookTitle} — 目录 ({chapters.length} 章)
            </h3>
            <div className="flex-1 overflow-y-auto space-y-1">
              {chapters.map((ch, i) => (
                <button
                  key={i}
                  onClick={() => { setChapterIndex(i); setShowChapterList(false); }}
                  className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors ${
                    i === chapterIndex
                      ? 'bg-indigo-100 text-indigo-800 font-medium'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  {ch.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= Reading Panel ================= */}
      <div className={`h-full border-r border-slate-200 bg-white flex flex-col shadow-sm z-10 transition-all duration-300 ${notesOpen ? 'w-[60%]' : 'w-full'}`}>
        {/* Header */}
        <div className="h-14 border-b border-slate-100 flex items-center justify-between px-4 bg-slate-50/50">
          <div className="flex items-center min-w-0">
            <BookOpen className="w-5 h-5 mr-2 text-indigo-600 shrink-0" />
            <h1 className="font-semibold text-base m-0 truncate">
              {bookTitle || '阅读助手'}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoadingBook}
              className="flex items-center text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-full transition-colors disabled:opacity-50"
            >
              {isLoadingBook
                ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> 加载中...</>
                : <><FolderOpen className="w-3 h-3 mr-1" /> 打开书籍</>
              }
            </button>
            <button
              onClick={() => setNotesOpen(!notesOpen)}
              className="text-slate-400 hover:text-slate-600 p-1"
              title={notesOpen ? '收起笔记' : '展开笔记'}
            >
              {notesOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Chapter navigation bar */}
        {chapters.length > 0 && (
          <div className="h-10 border-b border-slate-100 flex items-center justify-between px-4 bg-white text-sm">
            <button
              onClick={() => goChapter(-1)}
              disabled={chapterIndex === 0}
              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowChapterList(true)}
              className="text-slate-600 hover:text-indigo-600 truncate max-w-[70%] text-xs"
            >
              {chapters[chapterIndex]?.title} ({chapterIndex + 1}/{chapters.length})
            </button>
            <button
              onClick={() => goChapter(1)}
              disabled={chapterIndex === chapters.length - 1}
              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Book content */}
        <div
          ref={readingPanelRef}
          className="flex-1 overflow-y-auto p-8 text-lg leading-relaxed tracking-wide whitespace-pre-wrap select-text cursor-text"
          onMouseUp={handleTextSelection}
        >
          {isLoadingBook ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-10 h-10 animate-spin mb-4" />
              <p className="m-0">正在解析书籍...</p>
            </div>
          ) : chapters.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400">
              <Upload className="w-16 h-16 mb-4 opacity-40" />
              <p className="m-0 text-base mb-2">还没有打开书籍</p>
              <p className="m-0 text-sm mb-4">支持 .epub 和 .pdf 格式</p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg transition-colors flex items-center text-sm"
              >
                <FolderOpen className="w-4 h-4 mr-2" /> 选择文件
              </button>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto text-slate-700">
              {renderBookText()}
            </div>
          )}
        </div>

        {chapters.length > 0 && (
          <div className="p-3 text-xs text-slate-400 text-center bg-slate-50">
            选中文字即可高亮并引用到笔记
          </div>
        )}
      </div>

      {/* ================= Notes Panel (collapsible) ================= */}
      {notesOpen && (
        <div className="w-[40%] h-full bg-[#fbfbf9] flex flex-col transition-all duration-300">
          <div className="h-14 border-b border-slate-200 flex items-center justify-between px-6 bg-white shadow-sm z-10">
            <div className="flex items-center">
              <Edit3 className="w-5 h-5 mr-2 text-emerald-600" />
              <h2 className="font-semibold m-0">我的笔记 <span className="text-sm font-normal text-slate-400">({notes.length})</span></h2>
            </div>
            <button
              onClick={exportNotes}
              disabled={notes.length === 0}
              className="flex items-center text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-full transition-colors disabled:opacity-50"
            >
              <Download className="w-3 h-3 mr-1" /> 导出 Markdown
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {notes.length === 0 && !draftNote.quote && (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-70">
                <Edit3 className="w-12 h-12 mb-3" />
                <p className="m-0">左侧选中文本开始记录</p>
                <p className="m-0 text-xs mt-2">笔记自动保存，刷新不丢失</p>
              </div>
            )}
            {notes.map(note => (
              <div key={note.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative group hover:border-emerald-200 transition-colors">
                <button onClick={() => deleteNote(note.id)} className="absolute top-3 right-3 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 className="w-4 h-4" />
                </button>
                {note.quote && (
                  <div className="border-l-4 border-yellow-300 pl-3 mb-3 text-sm text-slate-500 italic bg-slate-50 py-2 pr-2 rounded-r">
                    "{note.quote}"
                  </div>
                )}
                <div className="text-slate-800 text-sm">{note.content}</div>
                <div className="text-[10px] text-slate-400 mt-2 text-right flex justify-between">
                  <span className="text-slate-300">{note.book}{note.chapter ? ` · ${note.chapter}` : ''}</span>
                  <span>{note.timestamp}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Note input area */}
          <div className="p-4 bg-white border-t border-slate-200">
            {draftNote.quote && (
              <div className="mb-2 text-xs bg-yellow-50 text-yellow-800 p-2 rounded flex items-start border border-yellow-100">
                <span className="font-semibold mr-1 min-w-max">已选:</span>
                <span className="line-clamp-2">{draftNote.quote}</span>
              </div>
            )}
            <textarea
              value={draftNote.content}
              onChange={(e) => setDraftNote({ ...draftNote, content: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  saveNote();
                }
              }}
              placeholder="写下你的思考... (Ctrl+Enter 保存)"
              className="w-full h-28 p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none text-sm"
            />
            <button
              onClick={saveNote}
              disabled={!draftNote.content.trim()}
              className="mt-2 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              <CheckCircle2 className="w-4 h-4 mr-1" /> 保存笔记
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
