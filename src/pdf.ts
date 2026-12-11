import { useEffect, useRef, useState, type RefObject } from 'react';
import { AnnotationMode, GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import { EventBus, LinkTarget, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import 'pdfjs-dist/web/pdf_viewer.css';

GlobalWorkerOptions.workerSrc = pdfWorker;

const assets = new URL('pdf-assets/', window.location.href);

export type PdfSource = { name: string; file?: File };
export const sampleSource: PdfSource = { name: 'A Field Guide to Slow Reading.pdf' };

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; pages: number }
  | { status: 'error'; message: string };

export function usePdfViewer(
  source: PdfSource,
  container: RefObject<HTMLDivElement | null>,
  layer: RefObject<HTMLDivElement | null>,
) {
  const viewer = useRef<PDFViewer | null>(null);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1);
  const [imagePage, setImagePage] = useState(false);

  useEffect(() => {
    if (!container.current || !layer.current) return;
    setLoad({ status: 'loading' });
    setPage(1);
    setImagePage(false);

    const lifetime = new AbortController();
    const { signal } = lifetime;
    const eventBus = new EventBus();
    const links = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK });
    const options = {
      container: container.current,
      viewer: layer.current,
      eventBus,
      linkService: links,
      annotationMode: AnnotationMode.ENABLE,
      removePageBorders: true,
      abortSignal: signal,
    };
    const pdf = new PDFViewer(options);
    viewer.current = pdf;
    links.setViewer(pdf);

    eventBus.on('pagesinit', () => {
      pdf.currentScaleValue = 'page-fit';
      setScale(pdf.currentScale);
      setLoad({ status: 'ready', pages: pdf.pagesCount });
    }, { signal });
    eventBus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => setPage(pageNumber), { signal });
    eventBus.on('scalechanging', ({ scale }: { scale: number }) => setScale(scale), { signal });

    let task: ReturnType<typeof getDocument> | undefined;
    let passwordRequired = false;
    async function open() {
      try {
        const input = source.file
          ? { data: new Uint8Array(await source.file.arrayBuffer()) }
          : { url: new URL('slow-reading.pdf', window.location.href).href };
        if (signal.aborted) return;
        task = getDocument({
          ...input,
          cMapUrl: new URL('cmaps/', assets).href,
          cMapPacked: true,
          standardFontDataUrl: new URL('standard_fonts/', assets).href,
          wasmUrl: new URL('wasm/', assets).href,
          iccUrl: new URL('iccs/', assets).href,
        });
        task.onPassword = () => {
          passwordRequired = true;
          setLoad({ status: 'error', message: '此 PDF 需要密码，请打开已解锁的文件。' });
          void task?.destroy().catch(() => {});
        };
        const document = await task.promise;
        if (signal.aborted) return;
        links.setDocument(document);
        pdf.setDocument(document);
      } catch {
        if (signal.aborted || passwordRequired) return;
        setLoad({ status: 'error', message: '无法打开此 PDF。请检查文件是否完整，或选择其他文件。' });
      }
    }
    void open();

    return () => {
      lifetime.abort();
      pdf.setDocument(null);
      links.setDocument(null);
      viewer.current = null;
      void task?.destroy().catch(() => {});
    };
  }, [container, layer, source]);

  useEffect(() => {
    setImagePage(false);
    const document = viewer.current?.pdfDocument;
    if (load.status !== 'ready' || !document) return;
    let active = true;
    void document.getPage(page)
      .then((pdfPage) => pdfPage.getTextContent())
      .then(({ items }) => {
        if (active) setImagePage(!items.some((item) => 'str' in item && item.str.trim()));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [load, page]);

  return { viewer, load, page, scale, imagePage };
}

export type PdfSelection = { text: string; page: number; left: number; top: number };

function textLayerOf(node: Node | null) {
  return (node instanceof Element ? node : node?.parentElement)?.closest('.textLayer');
}

export function usePdfSelection(container: RefObject<HTMLDivElement | null>) {
  const [selection, setSelection] = useState<PdfSelection | null>(null);
  const dismiss = () => setSelection(null);

  useEffect(() => {
    const reader = container.current;
    if (!reader) return;
    let dragging = false;
    let timer: number | undefined;
    const listener = new AbortController();
    const { signal } = listener;

    function capture() {
      const selected = window.getSelection();
      const range = selected?.rangeCount ? selected.getRangeAt(0) : null;
      const start = textLayerOf(range?.startContainer ?? null);
      const end = textLayerOf(range?.endContainer ?? null);
      if (!selected || selected.isCollapsed || !range || !start || start !== end || !reader?.contains(start)) {
        setSelection(null);
        return;
      }

      const text = selected.toString().replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
      const page = Number(start.closest('.page')?.getAttribute('data-page-number'));
      const viewport = reader.getBoundingClientRect();
      const anchor = Array.from(range.getClientRects()).filter((rect) => (
        rect.width > 0 && rect.height > 0
        && rect.bottom > viewport.top && rect.top < viewport.bottom
        && rect.right > viewport.left && rect.left < viewport.right
      )).at(-1);

      if (!text || !page || !anchor) {
        setSelection(null);
        return;
      }
      const left = Math.max(12, Math.min(anchor.left, window.innerWidth - 112));
      const top = anchor.bottom + 48 < Math.min(viewport.bottom, window.innerHeight)
        ? anchor.bottom + 8
        : Math.max(8, anchor.top - 43);
      setSelection({ text, page, left, top });
    }

    function scheduleCapture() {
      window.clearTimeout(timer);
      if (!dragging) timer = window.setTimeout(capture, 70);
    }

    function clear() {
      window.clearTimeout(timer);
      setSelection(null);
    }

    reader.addEventListener('pointerdown', () => { dragging = true; clear(); }, { signal });
    document.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      scheduleCapture();
    }, { signal });
    document.addEventListener('pointercancel', () => { dragging = false; }, { signal });
    document.addEventListener('selectionchange', scheduleCapture, { signal });
    window.addEventListener('scroll', clear, { capture: true, signal });
    window.addEventListener('resize', clear, { signal });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') clear();
    }, { signal });
    return () => {
      window.clearTimeout(timer);
      listener.abort();
    };
  }, [container]);

  return { selection, dismiss };
}
