import { useEffect, useRef, useState, type DragEvent } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownLeft, BookOpen, Check, ChevronLeft, ChevronRight, Clipboard, FileText,
  FolderOpen, Languages, LoaderCircle, Maximize, Minus, MousePointer2, Plus,
  RotateCcw, ScanText,
} from 'lucide-react';
import { sampleSource, usePdfSelection, usePdfViewer, type PdfSelection, type PdfSource } from './pdf';
import './styles.css';

type Translation =
  | { selection: PdfSelection; status: 'loading' }
  | { selection: PdfSelection; status: 'done'; text: string; demo: boolean }
  | { selection: PdfSelection; status: 'error'; message: string; retry: boolean };
type Mode = 'checking' | 'demo' | 'deepseek' | 'unavailable';

function App() {
  const fileInput = useRef<HTMLInputElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const pageLayer = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const dragDepth = useRef(0);
  const [source, setSource] = useState<PdfSource>(sampleSource);
  const [mode, setMode] = useState<Mode>('checking');
  const [result, setResult] = useState<Translation | null>(null);
  const [copy, setCopy] = useState<'idle' | 'done' | 'error'>('idle');
  const [fileNotice, setFileNotice] = useState('');
  const [dragging, setDragging] = useState(false);
  const { viewer, load, page, scale, imagePage } = usePdfViewer(source, reader, pageLayer);
  const { selection, dismiss } = usePdfSelection(reader);

  useEffect(() => {
    const status = new AbortController();
    void fetch('/api/status', { signal: status.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const { mode } = await response.json();
        setMode(mode === 'deepseek' || mode === 'demo' ? mode : 'unavailable');
      })
      .catch(() => { if (!status.signal.aborted) setMode('unavailable'); });
    return () => {
      status.abort();
      request.current?.abort();
    };
  }, []);

  function open(next: PdfSource) {
    request.current?.abort();
    dismiss();
    window.getSelection()?.removeAllRanges();
    setResult(null);
    setCopy('idle');
    setFileNotice('');
    setSource(next);
  }

  function openFile(file?: File) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setFileNotice('请选择 PDF 文件。');
      return;
    }
    open({ name: file.name, file });
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    openFile(event.dataTransfer.files[0]);
  }

  async function translate(selected: PdfSelection) {
    request.current?.abort();
    dismiss();
    setCopy('idle');
    if (selected.text.length > 3000) {
      setResult({ selection: selected, status: 'error', message: '选区超过 3000 字符，请分段翻译。', retry: false });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setResult({ selection: selected, status: 'loading' });
    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: selected.text }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || typeof data.translation !== 'string') {
        setResult({
          selection: selected,
          status: 'error',
          message: typeof data.error === 'string' ? data.error : '暂时无法翻译，请重试。',
          retry: response.status !== 503,
        });
        return;
      }
      setResult({ selection: selected, status: 'done', text: data.translation, demo: data.demo === true });
    } catch {
      if (!controller.signal.aborted) {
        setResult({ selection: selected, status: 'error', message: '无法连接翻译服务，请重试。', retry: true });
      }
    }
  }

  async function copyTranslation() {
    if (result?.status !== 'done') return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopy('done');
    } catch {
      setCopy('error');
    }
  }

  const pages = load.status === 'ready' ? load.pages : 0;
  const zoomLabel = pages ? Math.round(scale * 100) + '%' : '—';
  const modeLabel = {
    checking: '检测服务',
    demo: '演示模式',
    deepseek: 'DeepSeek 已配置',
    unavailable: '服务未连接',
  }[mode];

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark"><BookOpen size={21} strokeWidth={1.9} /></span>
          <div>
            <h1>纸译</h1>
            <p>PDF 划词翻译</p>
          </div>
        </div>
        <div className="header-actions">
          <span className={`mode mode-${mode}`}><i />{modeLabel}</span>
          <button className="button secondary sample-button" onClick={() => open({ ...sampleSource })}>
            <FileText size={16} /> 打开示例
          </button>
          <button className="button primary" onClick={() => fileInput.current?.click()}>
            <FolderOpen size={17} /> 打开 PDF
          </button>
          <input ref={fileInput} type="file" accept=".pdf,application/pdf" aria-label="选择 PDF 文件" hidden
            onChange={(event) => {
              openFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = '';
            }} />
        </div>
      </header>

      <main className="workspace">
        <section className="document" aria-label="PDF 阅读器">
          <div className="reader-toolbar">
            <div className="file-name" title={source.name}>
              <FileText size={17} />
              <span>{source.name}</span>
            </div>
            <div className="reader-controls">
              <div className="control-group" aria-label="翻页">
                <button className="icon-button" aria-label="上一页" title="上一页" disabled={page <= 1 || !pages}
                  onClick={() => { if (viewer.current) viewer.current.currentPageNumber = page - 1; }}><ChevronLeft size={17} /></button>
                <span className="page-count">{pages ? <><strong>{page}</strong><span> / </span>{pages}</> : '—'}</span>
                <button className="icon-button" aria-label="下一页" title="下一页" disabled={page >= pages}
                  onClick={() => { if (viewer.current) viewer.current.currentPageNumber = page + 1; }}><ChevronRight size={17} /></button>
              </div>
              <div className="toolbar-divider" />
              <div className="control-group" aria-label="缩放">
                <button className="icon-button" aria-label="缩小" title="缩小" disabled={!pages}
                  onClick={() => { dismiss(); viewer.current?.decreaseScale(); }}><Minus size={17} /></button>
                <span className="zoom-value">{zoomLabel}</span>
                <button className="icon-button" aria-label="放大" title="放大" disabled={!pages}
                  onClick={() => { dismiss(); viewer.current?.increaseScale(); }}><Plus size={17} /></button>
                <button className="icon-button fit-button" aria-label="适合页面" title="适合页面" disabled={!pages}
                  onClick={() => { dismiss(); if (viewer.current) viewer.current.currentScaleValue = 'page-fit'; }}><Maximize size={15} /></button>
              </div>
            </div>
          </div>

          <div className={`reader-stage${dragging ? ' file-dragging' : ''}`}
            onDragEnter={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              dragDepth.current += 1;
              setDragging(true);
            }}
            onDragLeave={() => {
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (!dragDepth.current) setDragging(false);
            }}
            onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
            onDrop={handleDrop}>
            <div className="viewer-scroll" ref={reader} tabIndex={0} aria-label="PDF 页面">
              <div className="pdfViewer" ref={pageLayer} />
            </div>
            {load.status === 'loading' && <div className="viewer-message" role="status">
              <LoaderCircle className="spin" size={25} /> 正在打开 PDF
            </div>}
            {load.status === 'error' && <div className="viewer-message" role="alert">
              <FileText size={28} />
              <p>{load.message}</p>
              <button className="button secondary" onClick={() => fileInput.current?.click()}>重新选择 PDF</button>
            </div>}
            {(fileNotice || imagePage) && load.status !== 'error' && (
              <div className="viewer-notice" role="status"><ScanText size={17} />
                {fileNotice || '这一页没有可选文字。扫描页需要先进行 OCR。'}
              </div>
            )}
            {dragging && <div className="drop-message"><FolderOpen size={24} /> 松开以打开 PDF</div>}
          </div>
        </section>

        <aside className="translation-panel" aria-label="翻译结果">
          <header className="panel-header">
            <div className="panel-heading"><Languages size={21} /><h2>划词翻译</h2></div>
            <span className="language-pair">EN <span>→</span> 中文</span>
          </header>

          <div className="panel-body" aria-live="polite">
            {result ? (
              <div className="translation-content">
                <div className="text-label"><h3>英文原文</h3><span>第 {result.selection.page} 页</span></div>
                <div className="source-text" lang="en">{result.selection.text}</div>
                <div className="text-label result-label"><h3>简体中文</h3>
                  {result.status === 'done' && <button className="button copy-button" onClick={() => void copyTranslation()}>
                    {copy === 'done' ? <Check size={15} /> : <Clipboard size={15} />}
                    {copy === 'done' ? '已复制' : '复制'}
                  </button>}
                </div>
                {result.status === 'loading' && <div className="result-card pending" role="status">
                  <LoaderCircle className="spin" size={18} /> 正在翻译
                </div>}
                {result.status === 'done' && <div className="result-card translated">
                  <p>{result.text}</p><span>{result.demo ? '示例译文' : 'DeepSeek'}</span>
                </div>}
                {result.status === 'error' && <div className="result-card error-card" role="alert">
                  <p>{result.message}</p>
                  {result.retry && <button className="button secondary" onClick={() => void translate(result.selection)}>
                    <RotateCcw size={15} /> 重试
                  </button>}
                </div>}
                {copy === 'error' && <p className="copy-error">复制失败，可手动选中译文复制。</p>}
              </div>
            ) : (
              <div className="empty-panel">
                <div className="selection-illustration" aria-hidden="true">
                  <span>select text</span><MousePointer2 size={21} strokeWidth={1.8} />
                </div>
                <h3>选中英文，查看译文</h3>
                <p>双击单词或拖选一段英文，然后点击选区旁的「翻译」。</p>
                {mode === 'demo' && <div className="sample-hint">
                  <ArrowDownLeft size={17} />
                  <div><strong>在示例中试译</strong>
                    <p lang="en">Slow reading makes room for questions.</p>
                  </div>
                </div>}
              </div>
            )}
          </div>
          <footer className="panel-footer"><span /> PDF 在本地打开，翻译仅发送所选文字。</footer>
        </aside>
      </main>

      {selection && load.status === 'ready' && <button className="button select-translate"
        style={{ left: selection.left, top: selection.top }}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => void translate(selection)}><Languages size={16} /> 翻译</button>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
