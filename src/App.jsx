import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, Edit3, MessageSquare, Sparkles, Send, Trash2, CheckCircle2, Wand2, Lightbulb, Settings, FolderOpen, ChevronLeft, ChevronRight, Upload, Loader2 } from 'lucide-react';
import { parseEpub, parsePdf } from './bookParser';

const MODEL_NAME = "gemini-2.5-flash";

const SAMPLE_TEXT = `欢迎使用阅读助手

点击上方「打开书籍」按钮，选择一本 epub 或 pdf 格式的电子书开始阅读。

支持的格式：
- EPUB (.epub) — 适合小说、人文类书籍
- PDF (.pdf) — 适合扫描版、学术论文

选中文字即可高亮并记录笔记，右侧 AI 伴读随时为你解答。`;

async function fetchGeminiWithRetry(apiKey, prompt, isJson = false, retries = 5) {
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${apiKey}`;
  const delays = [1000, 2000, 4000, 8000, 16000];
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
                original_quotes: { type: "ARRAY", items: { type: "STRING" } }
              }
            }
          }
        }
      }
    };
  }

  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();
      return data.candidates[0].content.parts[0].text;
    } catch (e) {
      if (i === retries - 1) throw e;
      await new Promise(res => setTimeout(res, delays[i]));
    }
  }
}

export default function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
  const [showSettings, setShowSettings] = useState(false);

  // Book state
  const [bookTitle, setBookTitle] = useState('');
  const [chapters, setChapters] = useState([]);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [bookText, setBookText] = useState(SAMPLE_TEXT);
  const [isLoadingBook, setIsLoadingBook] = useState(false);
  const [showChapterList, setShowChapterList] = useState(false);

  const [highlights, setHighlights] = useState([]);
  const [notes, setNotes] = useState([]);
  const [draftNote, setDraftNote] = useState({ quote: "", content: "" });

  const [chatMessages, setChatMessages] = useState([
    { role: 'model', text: '你好！我是你的阅读AI助手。打开一本书，遇到不懂的概念随时问我。' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);

  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const readingPanelRef = useRef(null);

  const saveApiKey = (key) => {
    setApiKey(key);
    localStorage.setItem('gemini_api_key', key);
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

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

      setChatMessages(prev => [...prev, {
        role: 'model',
        text: `已加载《${result.title}》，共 ${result.chapters.length} 个章节。开始阅读吧！有问题随时问我。`
      }]);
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
    setNotes([...notes, {
      id: Date.now().toString(),
      quote: draftNote.quote,
      content: draftNote.content,
      timestamp: new Date().toLocaleTimeString()
    }]);
    setDraftNote({ quote: "", content: "" });
  };

  const deleteNote = (id) => setNotes(notes.filter(n => n.id !== id));

  // --- AI ---
  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;
    if (!apiKey) { setShowSettings(true); return; }

    const userMsg = { role: 'user', text: chatInput };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const currentChapterText = bookText.slice(0, 2000);
      const systemContext = `你是一个高级阅读助手。当前用户正在阅读《${bookTitle || '未知'}》。\n\n当前章节内容（节选）：\n${currentChapterText}\n\n用户问题：`;
      const aiResponseText = await fetchGeminiWithRetry(apiKey, systemContext + chatInput);
      setChatMessages(prev => [...prev, { role: 'model', text: aiResponseText }]);
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'model', text: '网络请求失败，请稍后再试。' }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const organizeNotesByAI = async () => {
    if (notes.length < 2) { alert("请至少记录2条以上的笔记再进行AI整理。"); return; }
    if (!apiKey) { setShowSettings(true); return; }
    setIsOrganizing(true);
    try {
      const notesString = notes.map((n, i) => `笔记${i+1}: 引用["${n.quote}"] -> 我的思考: "${n.content}"`).join('\n');
      const prompt = `分析以下用户的阅读笔记，将它们按主题分类，并提炼核心观点。返回要求的JSON格式。\n\n${notesString}`;
      const jsonResponse = await fetchGeminiWithRetry(apiKey, prompt, true);
      const data = JSON.parse(jsonResponse);
      let responseText = "### AI 笔记整理报告\n\n";
      data.organized_notes.forEach(item => {
        responseText += `**主题：${item.theme}**\n* 核心提炼：${item.summary}\n\n`;
      });
      setChatMessages(prev => [...prev, { role: 'model', text: responseText }]);
    } catch (error) {
      alert("AI整理失败：" + error.message);
    } finally {
      setIsOrganizing(false);
    }
  };

  const polishNote = async () => {
    if (!draftNote.content.trim()) return;
    if (!apiKey) { setShowSettings(true); return; }
    setIsPolishing(true);
    try {
      const prompt = `请作为一位资深的编辑和学者，对下面这段简短的阅读笔记进行润色、深化和扩写。使其更具逻辑性，表达更专业深入。请只返回修改后的文本。\n\n我的原笔记内容：${draftNote.content}`;
      const expandedText = await fetchGeminiWithRetry(apiKey, prompt);
      setDraftNote(prev => ({ ...prev, content: expandedText }));
    } catch (error) {
      alert("润色失败：" + error.message);
    } finally {
      setIsPolishing(false);
    }
  };

  const generateQuiz = async () => {
    if (!apiKey) { setShowSettings(true); return; }
    const userMsg = { role: 'user', text: "请基于当前阅读内容给我出几道测试题。" };
    setChatMessages(prev => [...prev, userMsg]);
    setIsChatLoading(true);
    try {
      const currentChapterText = bookText.slice(0, 3000);
      const prompt = `你是一个严谨的阅读导师。请基于以下文本，生成3道具有启发性的简答题。直接列出题目，不要给出答案。\n\n${currentChapterText}`;
      const aiResponseText = await fetchGeminiWithRetry(apiKey, prompt);
      setChatMessages(prev => [...prev, { role: 'model', text: aiResponseText }]);
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'model', text: '出题失败，请稍后再试。' }]);
    } finally {
      setIsChatLoading(false);
    }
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

      {/* Settings modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setShowSettings(false)}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4 flex items-center">
              <Settings className="w-5 h-5 mr-2" /> 设置 Gemini API Key
            </h3>
            <input
              type="password"
              value={apiKey}
              onChange={e => saveApiKey(e.target.value)}
              placeholder="输入你的 Gemini API Key..."
              className="w-full px-4 py-3 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-xs text-slate-400 mt-2 m-0">
              免费申请：<a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-indigo-500 underline">aistudio.google.com/apikey</a>
              <br />Key 保存在浏览器本地，不会上传到任何服务器。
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

      {/* ================= Column 1: Reading Panel (40%) ================= */}
      <div className="w-[40%] h-full border-r border-slate-200 bg-white flex flex-col shadow-sm z-10">
        {/* Header */}
        <div className="h-14 border-b border-slate-100 flex items-center justify-between px-4 bg-slate-50/50">
          <div className="flex items-center min-w-0">
            <BookOpen className="w-5 h-5 mr-2 text-indigo-600 shrink-0" />
            <h1 className="font-semibold text-base m-0 truncate">
              {bookTitle || '阅读面板'}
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
            <button onClick={() => setShowSettings(true)} className="text-slate-400 hover:text-slate-600">
              <Settings className="w-4 h-4" />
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
            <div className="max-w-2xl mx-auto text-slate-700">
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

      {/* ================= Column 2: Notes (30%) ================= */}
      <div className="w-[30%] h-full border-r border-slate-200 bg-[#fbfbf9] flex flex-col">
        <div className="h-14 border-b border-slate-200 flex items-center justify-between px-6 bg-white shadow-sm z-10">
          <div className="flex items-center">
            <Edit3 className="w-5 h-5 mr-2 text-emerald-600" />
            <h2 className="font-semibold m-0">我的笔记 <span className="text-sm font-normal text-slate-400">({notes.length})</span></h2>
          </div>
          <button
            onClick={organizeNotesByAI}
            disabled={isOrganizing || notes.length < 1}
            className="flex items-center text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-full transition-colors disabled:opacity-50"
          >
            {isOrganizing ? <span className="animate-pulse">整理中...</span> : <><Sparkles className="w-3 h-3 mr-1" /> AI 整理</>}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {notes.length === 0 && !draftNote.quote && (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-70">
              <Edit3 className="w-12 h-12 mb-3" />
              <p className="m-0">左侧选中文本开始记录</p>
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
              <div className="text-slate-800">{note.content}</div>
              <div className="text-[10px] text-slate-400 mt-2 text-right">{note.timestamp}</div>
            </div>
          ))}
        </div>

        <div className="p-4 bg-white border-t border-slate-200">
          {draftNote.quote && (
            <div className="mb-2 text-xs bg-yellow-50 text-yellow-800 p-2 rounded flex items-start border border-yellow-100">
              <span className="font-semibold mr-1 min-w-max">已选:</span>
              <span className="truncate">{draftNote.quote}</span>
            </div>
          )}
          <textarea
            value={draftNote.content}
            onChange={(e) => setDraftNote({ ...draftNote, content: e.target.value })}
            placeholder="写下你的思考..."
            className="w-full h-28 p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none text-sm"
          />
          <div className="flex space-x-2 mt-2">
            <button
              onClick={polishNote}
              disabled={!draftNote.content.trim() || isPolishing}
              className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium py-2 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              {isPolishing ? <span className="animate-pulse">处理中...</span> : <><Wand2 className="w-4 h-4 mr-1" /> 扩写与润色</>}
            </button>
            <button
              onClick={saveNote}
              disabled={!draftNote.content.trim()}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 rounded-lg transition-colors flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              <CheckCircle2 className="w-4 h-4 mr-1" /> 保存笔记
            </button>
          </div>
        </div>
      </div>

      {/* ================= Column 3: AI Chat (30%) ================= */}
      <div className="w-[30%] h-full bg-white flex flex-col">
        <div className="h-14 border-b border-slate-200 flex items-center justify-between px-6 bg-slate-50/50">
          <div className="flex items-center">
            <MessageSquare className="w-5 h-5 mr-2 text-blue-600" />
            <h2 className="font-semibold m-0">AI 伴读</h2>
          </div>
          <button
            onClick={generateQuiz}
            disabled={isChatLoading}
            className="flex items-center text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 px-3 py-1.5 rounded-full transition-colors disabled:opacity-50"
          >
            <Lightbulb className="w-3 h-3 mr-1" /> 生成测验
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {chatMessages.map((msg, idx) => (
            <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div className={`text-xs mb-1 text-slate-400 ${msg.role === 'user' ? 'mr-2' : 'ml-2'}`}>
                {msg.role === 'user' ? '你' : 'AI 助手'}
              </div>
              <div className={`max-w-[90%] p-3 rounded-2xl text-sm ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white rounded-tr-sm'
                  : 'bg-slate-100 text-slate-800 rounded-tl-sm whitespace-pre-wrap'
              }`}>
                {msg.text}
              </div>
            </div>
          ))}
          {isChatLoading && (
            <div className="flex flex-col items-start">
              <div className="bg-slate-100 text-slate-500 p-3 rounded-2xl rounded-tl-sm text-sm flex items-center space-x-1">
                <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="p-4 border-t border-slate-200 bg-white">
          <div className="flex items-end bg-slate-50 border border-slate-200 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-blue-500/50 transition-shadow">
            <textarea
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder="向 AI 提问..."
              className="flex-1 max-h-32 min-h-[44px] p-3 bg-transparent border-none focus:outline-none resize-none text-sm"
              rows={1}
            />
            <button
              onClick={handleSendMessage}
              disabled={!chatInput.trim() || isChatLoading}
              className="p-3 text-blue-600 hover:text-blue-800 disabled:text-slate-300 transition-colors"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}
