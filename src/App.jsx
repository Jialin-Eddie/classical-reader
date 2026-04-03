import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, Edit3, Trash2, CheckCircle2, FolderOpen, ChevronLeft, ChevronRight, Upload, Loader2, Download, PanelRightClose, PanelRightOpen, Wand2, Sparkles, Settings } from 'lucide-react';
import { parseEpub, parsePdf } from './bookParser';
import { jsPDF } from 'jspdf';

const NOTES_STORAGE_KEY = 'reading_app_notes';
const MODEL_NAME = "gemini-2.5-flash";

async function fetchGemini(apiKey, prompt, isJson = false) {
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${apiKey}`;
  const payload = { contents: [{ parts: [{ text: prompt }] }] };
  if (isJson) {
    payload.generationConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          organized_notes: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                theme: { type: "STRING" },
                summary: { type: "STRING" },
                key_quotes: { type: "ARRAY", items: { type: "STRING" } }
              }
            }
          }
        }
      }
    };
  }
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}

export default function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [showSettings, setShowSettings] = useState(false);

  const [bookTitle, setBookTitle] = useState('');
  const [chapters, setChapters] = useState([]);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [bookText, setBookText] = useState('');
  const [isLoadingBook, setIsLoadingBook] = useState(false);
  const [showChapterList, setShowChapterList] = useState(false);

  const [highlights, setHighlights] = useState([]);
  const [notes, setNotes] = useState(() => {
    try {
      const saved = localStorage.getItem(NOTES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [draftNote, setDraftNote] = useState({ quote: "", content: "" });

  const [notesOpen, setNotesOpen] = useState(true);
  const [isPolishing, setIsPolishing] = useState(false);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [organizeResult, setOrganizeResult] = useState(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const fileInputRef = useRef(null);
  const readingPanelRef = useRef(null);
  const noteInputRef = useRef(null);

  const saveApiKey = (key) => { setApiKey(key); localStorage.setItem('gemini_api_key', key); };

  useEffect(() => { localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes)); }, [notes]);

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
      if (file.name.endsWith('.epub')) result = await parseEpub(arrayBuffer);
      else if (file.name.endsWith('.pdf')) result = await parsePdf(arrayBuffer);
      else { alert('请选择 .epub 或 .pdf 文件'); return; }
      if (result.chapters.length === 0) { alert('无法解析该文件'); return; }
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

  // --- Text selection: select + Enter = save as excerpt ---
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

  // Global Enter key: if there's a quote selected and no content typed, save as pure excerpt
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && draftNote.quote && !draftNote.content.trim()) {
        const active = document.activeElement;
        const isInTextarea = active && active.tagName === 'TEXTAREA';
        if (!isInTextarea) {
          e.preventDefault();
          addNote(draftNote.quote, '');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [draftNote.quote, draftNote.content, bookTitle, chapters, chapterIndex]);

  const addNote = (quote, content) => {
    setNotes(prev => [...prev, {
      id: Date.now().toString(),
      book: bookTitle || '未知',
      chapter: chapters[chapterIndex]?.title || '',
      quote,
      content,
    }]);
    setDraftNote({ quote: "", content: "" });
    window.getSelection()?.removeAllRanges();
  };

  const saveNote = () => {
    if (draftNote.content.trim()) {
      addNote(draftNote.quote, draftNote.content.trim());
    } else if (draftNote.quote) {
      addNote(draftNote.quote, '');
    }
  };

  const deleteNote = (id) => setNotes(notes.filter(n => n.id !== id));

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

  // --- AI features ---
  const polishNote = async () => {
    if (!draftNote.content.trim()) return;
    if (!apiKey) { setShowSettings(true); return; }
    setIsPolishing(true);
    try {
      const prompt = `请作为一位资深的编辑和学者，对下面这段简短的阅读笔记进行润色、深化和扩写。使其更具逻辑性，表达更专业深入。请只返回修改后的文本。\n\n我的原笔记内容：${draftNote.content}`;
      const result = await fetchGemini(apiKey, prompt);
      setDraftNote(prev => ({ ...prev, content: result }));
    } catch (error) {
      alert("润色失败：" + error.message);
    } finally {
      setIsPolishing(false);
    }
  };

  const organizeNotes = async () => {
    if (notes.length < 2) { alert("至少需要 2 条笔记"); return; }
    if (!apiKey) { setShowSettings(true); return; }
    setIsOrganizing(true);
    try {
      const notesStr = notes.map((n, i) => `${i+1}. 引用: "${n.quote}" | 笔记: "${n.content}" | 章节: ${n.chapter}`).join('\n');
      const prompt = `分析以下阅读笔记，按主题分类并提炼核心观点。返回JSON格式。\n\n${notesStr}`;
      const json = await fetchGemini(apiKey, prompt, true);
      setOrganizeResult(JSON.parse(json));
    } catch (error) {
      alert("整理失败：" + error.message);
    } finally {
      setIsOrganizing(false);
    }
  };

  // --- Export ---
  const buildMarkdown = () => {
    const grouped = {};
    notes.forEach(n => {
      const key = `${n.book || '未分类'}|||${n.chapter || ''}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(n);
    });

    let md = `# 阅读笔记\n\n`;
    let lastBook = '';
    Object.entries(grouped).forEach(([key, chNotes]) => {
      const [book, chapter] = key.split('|||');
      if (book !== lastBook) { md += `## ${book}\n\n`; lastBook = book; }
      if (chapter) md += `### ${chapter}\n\n`;
      chNotes.forEach(n => {
        if (n.quote) md += `> ${n.quote}\n\n`;
        if (n.content) md += `${n.content}\n\n`;
        md += `---\n\n`;
      });
    });
    return md;
  };

  const exportMarkdown = () => {
    if (notes.length === 0) return;
    const blob = new Blob([buildMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reading-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (notes.length === 0) return;
    const doc = new jsPDF();
    doc.addFont('https://cdn.jsdelivr.net/npm/@aspect-build/aspect-fonts@0.0.3/NotoSansSC-Regular.otf', 'NotoSansSC', 'normal');

    let y = 20;
    const pageH = 280;
    const marginX = 15;
    const lineH = 7;
    const maxW = 180;

    const addText = (text, size, isBold) => {
      doc.setFontSize(size);
      if (isBold) doc.setFont('helvetica', 'bold');
      else doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(text, maxW);
      lines.forEach(line => {
        if (y > pageH) { doc.addPage(); y = 20; }
        doc.text(line, marginX, y);
        y += lineH;
      });
    };

    addText('Reading Notes', 18, true);
    y += 5;

    let lastBook = '';
    notes.forEach(n => {
      if (n.book !== lastBook) {
        y += 5;
        addText(n.book || 'Unknown', 14, true);
        y += 3;
        lastBook = n.book;
      }
      if (n.chapter) { addText(n.chapter, 10, true); y += 2; }
      if (n.quote) { addText(`"${n.quote}"`, 9, false); y += 1; }
      if (n.content) { addText(n.content, 10, false); y += 1; }
      y += 4;
      doc.setDrawColor(200);
      doc.line(marginX, y, marginX + maxW, y);
      y += 4;
    });

    doc.save(`reading-notes-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 overflow-hidden font-sans text-slate-800">

      <input ref={fileInputRef} type="file" accept=".epub,.pdf" className="hidden" onChange={handleFileSelect} />

      {/* Settings modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setShowSettings(false)}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4 flex items-center">
              <Settings className="w-5 h-5 mr-2" /> Gemini API Key
            </h3>
            <input
              type="password"
              value={apiKey}
              onChange={e => saveApiKey(e.target.value)}
              placeholder="输入 API Key（用于 AI 润色/整理）"
              className="w-full px-4 py-3 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-xs text-slate-400 mt-2 m-0">
              免费申请：<a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-indigo-500 underline">aistudio.google.com/apikey</a>
              <br />仅用于润色和整理笔记功能，Key 保存在浏览器本地。
            </p>
            <button onClick={() => setShowSettings(false)} className="mt-4 w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 transition-colors">
              确定
            </button>
          </div>
        </div>
      )}

      {/* Chapter list modal */}
      {showChapterList && chapters.length > 0 && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setShowChapterList(false)}>
          <div className="bg-white rounded-2xl p-6 w-[480px] max-h-[70vh] shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">{bookTitle} — 目录 ({chapters.length} 章)</h3>
            <div className="flex-1 overflow-y-auto space-y-1">
              {chapters.map((ch, i) => (
                <button
                  key={i}
                  onClick={() => { setChapterIndex(i); setShowChapterList(false); }}
                  className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors ${i === chapterIndex ? 'bg-indigo-100 text-indigo-800 font-medium' : 'hover:bg-slate-100 text-slate-700'}`}
                >
                  {ch.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AI organize result modal */}
      {organizeResult && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setOrganizeResult(null)}>
          <div className="bg-white rounded-2xl p-6 w-[520px] max-h-[70vh] shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">AI 笔记整理报告</h3>
            <div className="flex-1 overflow-y-auto space-y-4">
              {organizeResult.organized_notes?.map((item, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-4">
                  <div className="font-semibold text-indigo-700 mb-2">{item.theme}</div>
                  <div className="text-sm text-slate-700">{item.summary}</div>
                  {item.key_quotes?.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {item.key_quotes.map((q, j) => (
                        <div key={j} className="text-xs text-slate-500 italic border-l-2 border-yellow-300 pl-2">"{q}"</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button onClick={() => setOrganizeResult(null)} className="mt-4 w-full bg-slate-100 text-slate-700 py-2 rounded-lg hover:bg-slate-200 transition-colors">
              关闭
            </button>
          </div>
        </div>
      )}

      {/* ================= Reading Panel ================= */}
      <div className={`h-full border-r border-slate-200 bg-white flex flex-col shadow-sm z-10 transition-all duration-300 ${notesOpen ? 'w-[60%]' : 'w-full'}`}>
        <div className="h-14 border-b border-slate-100 flex items-center justify-between px-4 bg-slate-50/50">
          <div className="flex items-center min-w-0">
            <BookOpen className="w-5 h-5 mr-2 text-indigo-600 shrink-0" />
            <h1 className="font-semibold text-base m-0 truncate">{bookTitle || '阅读助手'}</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoadingBook}
              className="flex items-center text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-full transition-colors disabled:opacity-50"
            >
              {isLoadingBook ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> 加载中...</> : <><FolderOpen className="w-3 h-3 mr-1" /> 打开书籍</>}
            </button>
            <button onClick={() => setShowSettings(true)} className="text-slate-400 hover:text-slate-600 p-1" title="API Key 设置">
              <Settings className="w-4 h-4" />
            </button>
            <button onClick={() => setNotesOpen(!notesOpen)} className="text-slate-400 hover:text-slate-600 p-1" title={notesOpen ? '收起笔记' : '展开笔记'}>
              {notesOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {chapters.length > 0 && (
          <div className="h-10 border-b border-slate-100 flex items-center justify-between px-4 bg-white text-sm">
            <button onClick={() => goChapter(-1)} disabled={chapterIndex === 0} className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setShowChapterList(true)} className="text-slate-600 hover:text-indigo-600 truncate max-w-[70%] text-xs">
              {chapters[chapterIndex]?.title} ({chapterIndex + 1}/{chapters.length})
            </button>
            <button onClick={() => goChapter(1)} disabled={chapterIndex === chapters.length - 1} className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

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
              <button onClick={() => fileInputRef.current?.click()} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg transition-colors flex items-center text-sm">
                <FolderOpen className="w-4 h-4 mr-2" /> 选择文件
              </button>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto text-slate-700">{renderBookText()}</div>
          )}
        </div>

        {chapters.length > 0 && (
          <div className="p-3 text-xs text-slate-400 text-center bg-slate-50">
            选中文字 → Enter 保存摘抄 | 选中后在右侧写笔记 → Enter 保存
          </div>
        )}
      </div>

      {/* ================= Notes Panel ================= */}
      {notesOpen && (
        <div className="w-[40%] h-full bg-[#fbfbf9] flex flex-col transition-all duration-300">
          <div className="h-14 border-b border-slate-200 flex items-center justify-between px-4 bg-white shadow-sm z-10">
            <div className="flex items-center">
              <Edit3 className="w-5 h-5 mr-2 text-emerald-600" />
              <h2 className="font-semibold m-0 text-sm">笔记 <span className="font-normal text-slate-400">({notes.length})</span></h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={organizeNotes}
                disabled={isOrganizing || notes.length < 2}
                className="flex items-center text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-1.5 rounded-full transition-colors disabled:opacity-50"
              >
                {isOrganizing ? <span className="animate-pulse">整理中...</span> : <><Sparkles className="w-3 h-3 mr-1" /> AI整理</>}
              </button>
              <div className="relative">
                <button
                  onClick={() => setShowExportMenu(!showExportMenu)}
                  disabled={notes.length === 0}
                  className="flex items-center text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2.5 py-1.5 rounded-full transition-colors disabled:opacity-50"
                >
                  <Download className="w-3 h-3 mr-1" /> 导出
                </button>
                {showExportMenu && (
                  <div className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-20 py-1 w-32">
                    <button onClick={() => { exportMarkdown(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50">Markdown</button>
                    <button onClick={() => { exportPdf(); setShowExportMenu(false); }} className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50">PDF</button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {notes.length === 0 && !draftNote.quote && (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-70">
                <Edit3 className="w-12 h-12 mb-3" />
                <p className="m-0 text-sm">选中文字开始记录</p>
                <p className="m-0 text-xs mt-1">笔记自动保存，刷新不丢失</p>
              </div>
            )}
            {notes.map(note => (
              <div key={note.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm relative group hover:border-emerald-200 transition-colors">
                <button onClick={() => deleteNote(note.id)} className="absolute top-2 right-2 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                {note.quote && (
                  <div className="border-l-3 border-yellow-300 pl-2.5 mb-2 text-sm text-slate-500 italic bg-slate-50 py-1.5 pr-2 rounded-r">
                    "{note.quote}"
                  </div>
                )}
                {note.content && <div className="text-slate-800 text-sm">{note.content}</div>}
                <div className="text-[10px] text-slate-300 mt-1.5">{note.chapter || note.book}</div>
              </div>
            ))}
          </div>

          {/* Note input */}
          <div className="p-4 bg-white border-t border-slate-200">
            {draftNote.quote && (
              <div className="mb-2 text-xs bg-yellow-50 text-yellow-800 p-2 rounded flex items-start border border-yellow-100">
                <span className="font-semibold mr-1 shrink-0">已选:</span>
                <span className="line-clamp-2">{draftNote.quote}</span>
              </div>
            )}
            <textarea
              ref={noteInputRef}
              value={draftNote.content}
              onChange={(e) => setDraftNote({ ...draftNote, content: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  saveNote();
                }
              }}
              placeholder="写下你的思考... (Enter 保存，Shift+Enter 换行)"
              className="w-full h-24 p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none text-sm"
            />
            <div className="flex gap-2 mt-2">
              <button
                onClick={polishNote}
                disabled={!draftNote.content.trim() || isPolishing}
                className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium py-2 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed text-xs"
              >
                {isPolishing ? <span className="animate-pulse">润色中...</span> : <><Wand2 className="w-3.5 h-3.5 mr-1" /> AI润色</>}
              </button>
              <button
                onClick={saveNote}
                disabled={!draftNote.content.trim() && !draftNote.quote}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed text-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> 保存
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
