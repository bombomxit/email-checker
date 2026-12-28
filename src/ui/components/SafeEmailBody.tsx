import { useMemo, useRef } from 'react';

const MIN_ZOOM = 0.5;
const BASE_STYLE = 'html{overflow-y:hidden}body{margin:16px;font:14px/1.6 system-ui,sans-serif;color:#1a2033;overflow-wrap:break-word}img{max-width:100%;height:auto}';

export function sanitizeEmail(html: string, images: Record<string, string> = {}): string {
  const document = new DOMParser().parseFromString(html, 'text/html');
  document.querySelectorAll('script,iframe,object,embed,form,link,meta,base').forEach((node) => node.remove());
  document.querySelectorAll('*').forEach((node) => [...node.attributes].forEach((attribute) => {
    if (attribute.name.toLowerCase().startsWith('on') || /^\s*javascript:/i.test(attribute.value)) node.removeAttribute(attribute.name);
  }));
  document.querySelectorAll('img').forEach((image) => {
    const contentId = /^cid:(.+)$/i.exec(image.getAttribute('src') ?? '')?.[1];
    if (contentId) image.setAttribute('src', images[decodeURIComponent(contentId)] ?? 'data:,');
  });
  const head = document.createElement('div');
  head.innerHTML = `<base target="_blank"><meta name="referrer" content="no-referrer"><style>${BASE_STYLE}</style>`;
  document.head.prepend(...head.childNodes);
  return `<!doctype html>${document.documentElement.outerHTML}`;
}

/** Biến link trong thư chữ thuần thành link bấm được. */
function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g).map((part, index) => index % 2 === 1 ? <a key={index} href={part} target="_blank" rel="noreferrer">{part}</a> : part);
}

/**
 * Sandbox không có allow-scripts nên email không chạy được code.
 * allow-same-origin chỉ để đo kích thước: email rộng hơn khung thì thu nhỏ vừa khung, cao bao nhiêu thì khung cao bấy nhiêu.
 */
export function SafeEmailBody({ html, text, images }: { html?: string; text: string; images?: Record<string, string> }) {
  const safeHtml = useMemo(() => html ? sanitizeEmail(html, images) : undefined, [html, images]);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const fit = () => {
    const frame = frameRef.current;
    const root = frame?.contentDocument?.documentElement;
    const body = frame?.contentDocument?.body;
    if (!frame || !root || !body) return;
    const scroller = frame.closest('.letter-scroll');
    const scrollTop = scroller?.scrollTop ?? 0;
    body.style.zoom = '1';
    frame.style.height = '0';
    body.style.zoom = String(Math.max(MIN_ZOOM, Math.min(1, root.clientWidth / root.scrollWidth)));
    frame.style.height = `${root.scrollHeight}px`;
    if (scroller) scroller.scrollTop = scrollTop;
  };

  const onLoad = () => {
    fit();
    const content = frameRef.current?.contentDocument;
    content?.querySelectorAll('img').forEach((image) => { if (!image.complete) image.addEventListener('load', fit, { once: true }); });
    // Phím tắt vẫn chạy khi con trỏ đang nằm trong nội dung email.
    content?.addEventListener('keydown', (event) => {
      const copy = new KeyboardEvent('keydown', { key: event.key, metaKey: event.metaKey, ctrlKey: event.ctrlKey, altKey: event.altKey, cancelable: true });
      if (!window.dispatchEvent(copy)) event.preventDefault();
    });
  };

  return safeHtml
    ? <iframe ref={frameRef} className="email-frame" title="Nội dung email" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={safeHtml} onLoad={onLoad} />
    : <div className="email-plain">{linkify(text)}</div>;
}
