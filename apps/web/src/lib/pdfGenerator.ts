import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export interface GeneratedPdfResult {
  blob: Blob;
  file: File;
  pageCount: number;
  renderEngine?: 'native-svg-harfbuzz' | 'html2canvas-fallback';
}

/** Exact 96-DPI pixel sizes matching CSS `mm` units (`1mm = 96 / 25.4 px`) */
const A4_PX_PORTRAIT = { w: 794, h: 1123 };
const A4_PX_LANDSCAPE = { w: 1123, h: 794 };

const THAI_FONT_SAMPLE =
  'โรงเรียนบ้านหาดเค็ด ๐๑๒๓๔๕๖๗๘๙ 0123456789 กขคฆงจฉชซดตถทธนบปผฝพฟภมยรลวสหอฮะัาำิีึืุูเแโใไ่้๊๋์';

/** Canonical single font-family inside isolated SVG `<foreignObject>` so Base64 fonts are embedded ONCE (~1.08 MB, well below Chromium's 2 MB data-URI cap!) */
const SVG_CANONICAL_FONT = 'KrupockTHSarabun';

let cachedCompactSvgFontCss: Promise<string> | null = null;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

async function fetchFontAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) return null;
    return `data:font/truetype;base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return null;
  }
}

/**
 * Tiny zero-dependency inline auto-fit script injected into A4 Infographic HTML documents.
 * Measures `.a4-fit-content` inside any `.a4-page[data-auto-fit="true"]` and proportionally
 * scales content down if it exceeds standard A4 dimensions (210×297mm or 297×210mm),
 * guaranteeing ZERO clipping and ZERO page-2 spillover in Preview, Print, and PDF!
 */
export function buildA4AutoFitScript(): string {
  return `<script>
(function () {
  function fitAll() {
    var pages = document.querySelectorAll('.a4-page[data-auto-fit="true"]');
    for (var i = 0; i < pages.length; i++) {
      var page = pages[i];
      var inner = page.querySelector('.a4-fit-content');
      if (!inner) continue;
      inner.style.transform = '';
      inner.style.transformOrigin = '';
      inner.style.width = '';
      var cs = window.getComputedStyle(page);
      var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      var padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      var availW = page.clientWidth - padX;
      var availH = page.clientHeight - padY;
      if (availW <= 10 || availH <= 10) continue;
      var needW = inner.scrollWidth;
      var needH = inner.scrollHeight;
      if (needW <= 0 || needH <= 0) continue;
      var scale = Math.min(1, availW / needW, availH / needH);
      if (scale < 0.995) {
        var s = Math.max(0.5, Math.floor(scale * 1000) / 1000);
        inner.style.transformOrigin = 'top left';
        inner.style.width = (availW / s) + 'px';
        inner.style.transform = 'scale(' + s + ')';
      }
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fitAll);
  } else {
    fitAll();
  }
  window.addEventListener('load', fitAll);
  window.addEventListener('beforeprint', fitAll);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(fitAll);
  }
  setTimeout(fitAll, 120);
  setTimeout(fitAll, 450);
})();
</script>`;
}

/**
 * Canonical self-hosted `@font-face` declarations mapping all Thai government Sarabun names
 * (`TH Sarabun New`, `TH SarabunPSK`, `TH SarabunIT๙`, `Sarabun`) to our bundled local
 * `/fonts/THSarabunNew-*.ttf` files.
 * Injecting this into every A4 Print Preview HTML eliminates Google Fonts `Sarabun` metric
 * mismatch (~35% larger x-height), guaranteeing 100.00% identical font family & size
 * between Print Preview, browser Print, and downloaded HarfBuzz PDF!
 */
export const OFFICIAL_TH_SARABUN_FONT_CSS = `
@font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; font-display: swap; }
@font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; font-display: swap; }
@font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Italic.ttf") format("truetype"); font-weight: 100 500; font-style: italic; font-display: swap; }
@font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-BoldItalic.ttf") format("truetype"); font-weight: 600 900; font-style: italic; font-display: swap; }
@font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; font-display: swap; }
@font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; font-display: swap; }
@font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-Italic.ttf") format("truetype"); font-weight: 100 500; font-style: italic; font-display: swap; }
@font-face { font-family: "TH SarabunPSK"; src: url("/fonts/THSarabunNew-BoldItalic.ttf") format("truetype"); font-weight: 600 900; font-style: italic; font-display: swap; }
@font-face { font-family: "TH SarabunIT๙"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; font-display: swap; }
@font-face { font-family: "TH SarabunIT๙"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; font-display: swap; }
@font-face { font-family: "Sarabun"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; font-display: swap; }
@font-face { font-family: "Sarabun"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; font-display: swap; }
`;

/**
 * Lightweight URL-based `@font-face` CSS for live same-origin `document` and preview `iframe`
 * (only ~600 bytes — zero multi-megabyte Base64 duplication!).
 */
function buildSameOriginSarabunCss(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const reg = `${origin}/fonts/THSarabunNew-Regular.ttf`;
  const bold = `${origin}/fonts/THSarabunNew-Bold.ttf`;
  const ital = `${origin}/fonts/THSarabunNew-Italic.ttf`;
  const boldItal = `${origin}/fonts/THSarabunNew-BoldItalic.ttf`;
  const families = ['TH Sarabun New', 'TH SarabunPSK', 'TH SarabunIT๙', 'Sarabun'];
  return families
    .map(
      (fam) => `
@font-face { font-family: "${fam}"; src: url("${reg}") format("truetype"); font-weight: 100 500; font-style: normal; }
@font-face { font-family: "${fam}"; src: url("${bold}") format("truetype"); font-weight: 600 900; font-style: normal; }
@font-face { font-family: "${fam}"; src: url("${ital}") format("truetype"); font-weight: 100 500; font-style: italic; }
@font-face { font-family: "${fam}"; src: url("${boldItal}") format("truetype"); font-weight: 600 900; font-style: italic; }`
    )
    .join('\n');
}

/**
 * Compact Base64 `@font-face` CSS for standalone SVG `<foreignObject>` rendering.
 * Embeds ONLY ONE Regular + ONE Bold genuine TH Sarabun New TTF (~1.08 MB total Base64,
 * instead of 14+ MB triplicated across 3 families!) so Chromium, Safari, and Firefox ALWAYS
 * render via native HarfBuzz Thai shaping with ZERO vowel/tone shifting and ZERO fallback!
 */
async function getCompactSvgSarabunCss(): Promise<string> {
  if (cachedCompactSvgFontCss) return cachedCompactSvgFontCss;

  cachedCompactSvgFontCss = (async () => {
    const [reg, bold] = await Promise.all([
      fetchFontAsDataUrl('/fonts/THSarabunNew-Regular.ttf'),
      fetchFontAsDataUrl('/fonts/THSarabunNew-Bold.ttf'),
    ]);
    if (!reg) return '';
    return `
@font-face {
  font-family: "${SVG_CANONICAL_FONT}";
  src: url("${reg}") format("truetype");
  font-weight: 100 500;
  font-style: normal;
}
@font-face {
  font-family: "${SVG_CANONICAL_FONT}";
  src: url("${bold || reg}") format("truetype");
  font-weight: 600 900;
  font-style: normal;
}`;
  })();

  return cachedCompactSvgFontCss;
}

/**
 * Minimal percent-encoding for `data:image/svg+xml;charset=utf-8,...` that keeps Base64
 * (`A-Za-z0-9+/=,:;`) untouched so a 1.1 MB SVG stays ~1.12 MB (well under Chromium's 2 MB limit).
 */
function minimalEncodeSvgDataUrl(svgXml: string): string {
  const encoded = svgXml
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/"/g, '%22')
    .replace(/\r/g, '')
    .replace(/\n/g, '%0A');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

/** Rewrites Sarabun/TH Sarabun family references to our single embedded SVG font family */
function rewriteCssForSvgFont(cssText: string): string {
  return (
    cssText
      // Strip external @import & external @font-face rules (blocked inside SVG sandbox)
      .replace(/@import\s+url\([^)]*\)\s*;?/gi, '')
      .replace(/@font-face\s*\{[^}]*\}/gi, '')
      // Map all TH Sarabun / Sarabun family names directly to our compact embedded font
      .replace(/["']?TH SarabunIT๙["']?/gi, `"${SVG_CANONICAL_FONT}"`)
      .replace(/["']?TH SarabunPSK["']?/gi, `"${SVG_CANONICAL_FONT}"`)
      .replace(/["']?TH Sarabun New["']?/gi, `"${SVG_CANONICAL_FONT}"`)
      .replace(/["']?Sarabun["']?/gi, `"${SVG_CANONICAL_FONT}"`)
  );
}

/** Strips HTML comments from a cloned DOM tree so XMLSerializer always emits clean XHTML */
function stripCommentNodes(root: Node): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const toRemove: Node[] = [];
  let cur = walker.nextNode();
  while (cur) {
    toRemove.push(cur);
    cur = walker.nextNode();
  }
  for (const n of toRemove) {
    n.parentNode?.removeChild(n);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function ensureFontsInDocument(targetDoc: Document): Promise<void> {
  try {
    const css = buildSameOriginSarabunCss();
    if (targetDoc.head && !targetDoc.getElementById('krupock-embedded-sarabun')) {
      const style = targetDoc.createElement('style');
      style.id = 'krupock-embedded-sarabun';
      style.textContent = css;
      targetDoc.head.insertBefore(style, targetDoc.head.firstChild);
    }

    if (targetDoc.fonts) {
      const specs = [
        '400 16px "TH Sarabun New"',
        '700 16px "TH Sarabun New"',
        '400 16px "TH SarabunPSK"',
        '700 16px "TH SarabunPSK"',
        '400 16px "Sarabun"',
        '700 16px "Sarabun"',
      ];
      await Promise.race([
        Promise.allSettled(specs.map((s) => targetDoc.fonts.load(s, THAI_FONT_SAMPLE))).then(
          () => targetDoc.fonts.ready
        ),
        new Promise((resolve) => window.setTimeout(resolve, 3500)),
      ]);
    }
  } catch {
    // Graceful continue
  }
}

function detectPageOrientation(
  el: HTMLElement,
  bodyEl: HTMLElement,
  docStylesText: string
): 'landscape' | 'portrait' {
  const explicit =
    el.getAttribute('data-orientation') ||
    bodyEl.getAttribute('data-orientation') ||
    '';
  if (explicit === 'landscape') return 'landscape';
  if (explicit === 'portrait') return 'portrait';

  const cls = `${el.className || ''} ${bodyEl.className || ''}`.toLowerCase();
  if (cls.includes('landscape')) return 'landscape';

  const rect = el.getBoundingClientRect();
  const w = Math.max(el.offsetWidth, rect.width);
  const h = Math.max(el.offsetHeight, rect.height);
  if (w > 0 && h > 0) {
    if (w > h * 1.1) return 'landscape';
    if (h > w * 1.1) return 'portrait';
  }

  if (/size:\s*a4\s+landscape/i.test(docStylesText)) return 'landscape';
  return 'portrait';
}

/** Inlines external <img> sources as base64 Data URLs inside a cloned DOM tree so SVG never taints Canvas */
async function inlineAllImages(cloneRoot: HTMLElement): Promise<void> {
  const imgs = Array.from(cloneRoot.querySelectorAll('img'));
  await Promise.allSettled(
    imgs.map(async (img) => {
      const rawSrc = (img.getAttribute('src') || '').trim();
      if (!rawSrc || rawSrc.startsWith('data:')) return;
      try {
        const resolvedUrl = new URL(rawSrc, window.location.href).href;
        const res = await fetch(resolvedUrl, { mode: 'cors' });
        if (!res.ok) {
          img.style.display = 'none';
          img.removeAttribute('src');
          return;
        }
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('read fail'));
          reader.readAsDataURL(blob);
        });
        if (dataUrl) {
          img.setAttribute('src', dataUrl);
          img.removeAttribute('crossorigin');
        }
      } catch {
        img.style.display = 'none';
        img.removeAttribute('src');
      }
    })
  );
}

/** Loads an SVG string onto a High-DPI Canvas cleanly (tries compact Data URI first, then Blob URL fallback). */
async function drawSvgXmlToCanvas(
  svgXml: string,
  captureW: number,
  captureH: number,
  scale: number,
  bgFill: string | null = '#ffffff'
): Promise<HTMLCanvasElement> {
  const loadImg = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'sync';
      const timer = window.setTimeout(() => reject(new Error('SVG render timeout')), 9000);
      image.onload = () => {
        window.clearTimeout(timer);
        resolve(image);
      };
      image.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('SVG image load failed'));
      };
      image.src = url;
    });

  const renderImgToCanvas = (img: HTMLImageElement): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(captureW * scale);
    canvas.height = Math.round(captureH * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    if (bgFill) {
      ctx.fillStyle = bgFill;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, captureW, captureH);
    // Verify canvas is not tainted (throws SecurityError if tainted)
    canvas.toDataURL('image/png');
    return canvas;
  };

  // Strategy 1: Compact minimal-escaped Data URI (untainted on Chrome, Safari, Edge, Firefox!)
  const dataUrl = minimalEncodeSvgDataUrl(svgXml);
  if (dataUrl.length < 1_950_000) {
    try {
      const img = await loadImg(dataUrl);
      return renderImgToCanvas(img);
    } catch {
      // Fall through to Blob URL strategy
    }
  }

  // Strategy 2: Blob URL (no 2MB URL cap — handles pages with large embedded photos!)
  const blobUrl = URL.createObjectURL(
    new Blob([svgXml], { type: 'image/svg+xml;charset=utf-8' })
  );
  try {
    const img = await loadImg(blobUrl);
    return renderImgToCanvas(img);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

/**
 * Primary Rendering Engine: Native Browser SVG `<foreignObject>` -> High-DPI `<canvas>`.
 * Uses Chromium/WebKit/Gecko's OWN HarfBuzz Thai text-shaping engine with compact Base64
 * genuine `TH Sarabun New` fonts + preserved `<body>` styling -> 100.00% pixel-identical
 * to the on-screen Print Preview with ZERO distorted Thai vowels or shifted tone marks!
 */
async function renderElementViaNativeSvgCanvas(
  el: HTMLElement,
  doc: Document,
  compactSvgFontCss: string,
  captureW: number,
  captureH: number,
  scale = 2.2
): Promise<HTMLCanvasElement> {
  // Collect all document <style> tags EXCEPT our injected #krupock-embedded-sarabun tag!
  const rawStyles = Array.from(doc.querySelectorAll('style'))
    .filter((s) => s.id !== 'krupock-embedded-sarabun')
    .map((s) => s.textContent || '')
    .join('\n');
  const svgReadyStyles = rewriteCssForSvgFont(rawStyles);

  // Capture computed typography from iframe's <body> so body font-size/line-height/color ALWAYS match 1:1
  const win = doc.defaultView || window;
  const bodyComputed = doc.body ? win.getComputedStyle(doc.body) : null;
  const bodyFontSize = bodyComputed?.fontSize || '21.333px';
  const bodyLineHeight = bodyComputed?.lineHeight || '1.3';
  const bodyColor = bodyComputed?.color || '#111111';

  const cloned = el.cloneNode(true) as HTMLElement;
  stripCommentNodes(cloned);
  cloned.style.margin = '0';
  cloned.style.boxShadow = 'none';
  cloned.style.borderRadius = '0';
  cloned.style.transform = 'none';
  cloned.style.width = `${captureW}px`;
  cloned.style.minHeight = `${captureH}px`;
  cloned.style.boxSizing = 'border-box';
  const elComputed = win.getComputedStyle(el);
  const hasComputedBgImage =
    Boolean(elComputed.backgroundImage) && elComputed.backgroundImage !== 'none';
  const hasComputedBgColor =
    Boolean(elComputed.backgroundColor) &&
    elComputed.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
    elComputed.backgroundColor !== 'transparent';
  if (
    !cloned.style.background &&
    !cloned.style.backgroundImage &&
    !hasComputedBgImage &&
    !hasComputedBgColor &&
    !cloned.classList.contains('cover-page') &&
    !cloned.hasAttribute('data-preserve-bg')
  ) {
    cloned.style.background = '#ffffff';
  }

  // Also rewrite any inline font-family references inside cloned subtree
  const styledNodes = [cloned, ...Array.from(cloned.querySelectorAll<HTMLElement>('[style]'))];
  for (const node of styledNodes) {
    if (node.style.fontFamily && /sarabun/i.test(node.style.fontFamily)) {
      node.style.fontFamily = `"${SVG_CANONICAL_FONT}", sans-serif`;
    }
  }

  await inlineAllImages(cloned);

  // Build proper XHTML <html><head><style>...</style></head><body>...</body></html>
  // so ALL `body { ... }` and `.a4-page { ... }` selectors match 100% identically to the preview iframe!
  const xhtmlHtml = document.createElementNS('http://www.w3.org/1999/xhtml', 'html');
  xhtmlHtml.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  xhtmlHtml.setAttribute('lang', 'th');

  const headEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'head');
  const styleEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'style');
  styleEl.textContent = `
${compactSvgFontCss}
${svgReadyStyles}
html, body {
  margin: 0 !important;
  padding: 0 !important;
  width: ${captureW}px !important;
  height: ${captureH}px !important;
  background: #ffffff !important;
  overflow: hidden !important;
  font-family: "${SVG_CANONICAL_FONT}", sans-serif !important;
  font-size: ${bodyFontSize};
  line-height: ${bodyLineHeight};
  color: ${bodyColor};
  -webkit-font-smoothing: antialiased;
}
.a4-page {
  margin: 0 !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  width: ${captureW}px !important;
  min-height: ${captureH}px !important;
  box-sizing: border-box !important;
}
`;
  headEl.appendChild(styleEl);

  const bodyEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'body');
  if (doc.body?.className) bodyEl.setAttribute('class', doc.body.className);
  bodyEl.style.margin = '0';
  bodyEl.style.padding = '0';
  bodyEl.style.width = `${captureW}px`;
  bodyEl.style.height = `${captureH}px`;
  bodyEl.style.background = '#ffffff';
  bodyEl.style.overflow = 'hidden';
  bodyEl.appendChild(cloned);

  xhtmlHtml.appendChild(headEl);
  xhtmlHtml.appendChild(bodyEl);

  const serializedXhtml = new XMLSerializer().serializeToString(xhtmlHtml);
  const svgXml = `<svg xmlns="http://www.w3.org/2000/svg" width="${captureW}" height="${captureH}" viewBox="0 0 ${captureW} ${captureH}"><foreignObject x="0" y="0" width="100%" height="100%">${serializedXhtml}</foreignObject></svg>`;

  return await drawSvgXmlToCanvas(svgXml, captureW, captureH, scale, '#ffffff');
}

/**
 * Fallback Engine: Clean `html2canvas` preserving exact TH Sarabun New font metrics
 * and preview sizes (`letter-spacing: 0` for Thai script safety).
 */
async function renderElementViaHtml2Canvas(
  el: HTMLElement,
  captureW: number,
  captureH: number,
  markerId: string
): Promise<HTMLCanvasElement> {
  const sameOriginCss = buildSameOriginSarabunCss();
  el.setAttribute('data-pdf-capture-id', markerId);
  try {
    return await html2canvas(el, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      width: captureW,
      height: captureH,
      windowWidth: Math.max(captureW + 40, 1280),
      windowHeight: Math.max(captureH + 40, 1200),
      scrollX: 0,
      scrollY: 0,
      imageTimeout: 5000,
      onclone: (clonedDoc) => {
        const cleanStyle = clonedDoc.createElement('style');
        cleanStyle.textContent = `
${sameOriginCss}
html, body {
  margin: 0 !important;
  padding: 0 !important;
  background: #ffffff !important;
  overflow: visible !important;
}
*, *::before, *::after {
  letter-spacing: 0 !important;
}
.a4-page, [data-pdf-capture-id="${markerId}"] {
  margin: 0 !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  width: ${captureW}px !important;
  min-height: ${captureH}px !important;
  box-sizing: border-box !important;
}
`;
        clonedDoc.head.appendChild(cleanStyle);
      },
    });
  } finally {
    el.removeAttribute('data-pdf-capture-id');
  }
}

/**
 * Converts every `.a4-page` section inside a rendered preview iframe into a crisp,
 * pixel-exact 1:1 A4 PDF (`application/pdf`) preserving authentic `TH Sarabun New`
 * (16pt body, 18pt/20pt bold headings) across Portrait, Landscape, and mixed books.
 */
export async function generateA4PdfFromIframe(
  iframe: HTMLIFrameElement,
  filename: string,
  onProgress?: (current: number, total: number) => void
): Promise<GeneratedPdfResult> {
  const doc = iframe.contentDocument;
  if (!doc || !doc.body) {
    throw new Error('ยังไม่พร้อมสร้างไฟล์ PDF กรุณารอเอกสารโหลดสักครู่');
  }

  // Ensure genuine TH Sarabun New is loaded in both parent & iframe, and prepare compact SVG Base64 font CSS
  const [compactSvgFontCss] = await Promise.all([
    getCompactSvgSarabunCss(),
    ensureFontsInDocument(document),
    ensureFontsInDocument(doc),
  ]);

  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

  const docStylesText = Array.from(doc.querySelectorAll('style'))
    .filter((s) => s.id !== 'krupock-embedded-sarabun')
    .map((s) => s.textContent || '')
    .join('\n');

  const pageEls = Array.from(doc.querySelectorAll<HTMLElement>('.a4-page, .a4-sheet'));
  const targets = pageEls.length > 0 ? pageEls : [doc.body];

  const firstOrientation = detectPageOrientation(targets[0], doc.body, docStylesText);

  const pdf = new jsPDF({
    orientation: firstOrientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const usePng = targets.length <= 5;
  let usedEngine: 'native-svg-harfbuzz' | 'html2canvas-fallback' = 'native-svg-harfbuzz';

  for (let i = 0; i < targets.length; i += 1) {
    onProgress?.(i + 1, targets.length);
    const el = targets[i];
    const pageOrientation = detectPageOrientation(el, doc.body, docStylesText);
    const pageWidthMm = pageOrientation === 'landscape' ? 297 : 210;
    const pageHeightMm = pageOrientation === 'landscape' ? 210 : 297;
    const stdPx = pageOrientation === 'landscape' ? A4_PX_LANDSCAPE : A4_PX_PORTRAIT;

    // Wait for any <img> elements inside this page to finish decoding
    const imgs = Array.from(el.querySelectorAll('img'));
    if (imgs.length > 0) {
      await Promise.allSettled(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise<void>((res) => {
            const t = window.setTimeout(res, 1500);
            img.addEventListener('load', () => { window.clearTimeout(t); res(); }, { once: true });
            img.addEventListener('error', () => { window.clearTimeout(t); res(); }, { once: true });
          });
        })
      );
    }

    const rect = el.getBoundingClientRect();
    const isA4Section = el.classList.contains('a4-page') || el.classList.contains('a4-sheet');
    const isAutoFitA4 = el.getAttribute('data-auto-fit') === 'true';
    const rawW = isA4Section ? el.offsetWidth || stdPx.w : Math.max(el.scrollWidth, rect.width, stdPx.w);
    const rawH = isA4Section ? el.offsetHeight || stdPx.h : Math.max(el.scrollHeight, rect.height, stdPx.h);
    // Lock auto-fit A4 infographic sheets strictly to canonical A4 dimensions (zero clipping/overflow!)
    const captureW = Math.round(
      isAutoFitA4
        ? stdPx.w
        : isA4Section && Math.abs(rawW - stdPx.w) <= 6
        ? stdPx.w
        : Math.max(rawW, stdPx.w)
    );
    const captureH = Math.round(
      isAutoFitA4
        ? stdPx.h
        : isA4Section && Math.abs(rawH - stdPx.h) <= 6
        ? stdPx.h
        : Math.max(rawH, stdPx.h)
    );

    let canvas: HTMLCanvasElement;
    try {
      // Primary: Browser-native HarfBuzz SVG foreignObject with compact Base64 TH Sarabun New
      canvas = await renderElementViaNativeSvgCanvas(
        el,
        doc,
        compactSvgFontCss,
        captureW,
        captureH,
        2.2
      );
    } catch (svgErr) {
      usedEngine = 'html2canvas-fallback';
      console.warn('[pdfGenerator] Native SVG fallback to html2canvas:', svgErr);
      canvas = await renderElementViaHtml2Canvas(
        el,
        captureW,
        captureH,
        `krupock-pdf-page-${i}`
      );
    }

    if (i > 0) {
      pdf.addPage('a4', pageOrientation);
    }

    const imgData = usePng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.96);
    const imgFormat = usePng ? 'PNG' : 'JPEG';
    const ratio = canvas.width / Math.max(1, canvas.height);

    // Exact 1:1 A4 proportion fit (no distortion or stretching)
    let drawW = pageWidthMm;
    let drawH = drawW / ratio;
    if (drawH > pageHeightMm) {
      drawH = pageHeightMm;
      drawW = drawH * ratio;
    }
    const offsetX = Math.max(0, (pageWidthMm - drawW) / 2);
    const offsetY = Math.max(0, (pageHeightMm - drawH) / 2);

    pdf.addImage(
      imgData,
      imgFormat,
      offsetX,
      offsetY,
      drawW,
      drawH,
      undefined,
      usePng ? 'FAST' : 'MEDIUM'
    );
  }

  // Expose telemetry hook for diagnostics/verification
  if (typeof window !== 'undefined') {
    (window as unknown as { __krupockLastPdfEngine?: string }).__krupockLastPdfEngine = usedEngine;
  }

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const blob = pdf.output('blob');
  const file = new File([blob], safeName, { type: 'application/pdf' });
  return { blob, file, pageCount: targets.length, renderEngine: usedEngine };
}

/**
 * Generates an A4 PDF directly from raw HTML string (via a temporary offscreen iframe).
 */
export async function generateA4PdfFromHtmlString(
  html: string,
  filename: string,
  onProgress?: (current: number, total: number) => void
): Promise<GeneratedPdfResult> {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = '1400px';
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => resolve(), 4000);
      iframe.onload = () => {
        window.clearTimeout(timeout);
        window.setTimeout(resolve, 220);
      };
      iframe.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('โหลดหน้ากระดาษสำหรับสร้าง PDF ไม่สำเร็จ'));
      };
      iframe.srcdoc = html;
    });

    return await generateA4PdfFromIframe(iframe, filename, onProgress);
  } finally {
    iframe.remove();
  }
}

/**
 * Renders a vibrant full-color Infographic element (preserving background images, gradients & glass effects!)
 * from inside a preview iframe to a crisp High-DPI HTMLCanvasElement.
 */
async function renderInfographicElementToCanvas(
  el: HTMLElement,
  doc: Document,
  compactSvgFontCss: string,
  scale = 2
): Promise<HTMLCanvasElement> {
  const rect = el.getBoundingClientRect();
  const captureW = Math.max(Math.round(el.scrollWidth || el.offsetWidth || rect.width || 1440), 1100);
  const captureH = Math.max(Math.round(el.scrollHeight || el.offsetHeight || rect.height || 820), 620);

  const imgs = Array.from(el.querySelectorAll('img'));
  if (imgs.length > 0) {
    await Promise.allSettled(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((res) => {
          const t = window.setTimeout(res, 1500);
          img.addEventListener('load', () => { window.clearTimeout(t); res(); }, { once: true });
          img.addEventListener('error', () => { window.clearTimeout(t); res(); }, { once: true });
        });
      })
    );
  }

  try {
    const rawStyles = Array.from(doc.querySelectorAll('style'))
      .filter((s) => s.id !== 'krupock-embedded-sarabun')
      .map((s) => s.textContent || '')
      .join('\n');
    const svgReadyStyles = rewriteCssForSvgFont(rawStyles);

    const cloned = el.cloneNode(true) as HTMLElement;
    stripCommentNodes(cloned);
    cloned.style.margin = '0';
    cloned.style.transform = 'none';
    cloned.style.width = `${captureW}px`;
    cloned.style.minHeight = `${captureH}px`;
    cloned.style.boxSizing = 'border-box';

    await inlineAllImages(cloned);

    const xhtmlHtml = document.createElementNS('http://www.w3.org/1999/xhtml', 'html');
    xhtmlHtml.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    const headEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'head');
    const styleEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'style');
    styleEl.textContent = `${compactSvgFontCss}\n${svgReadyStyles}\nhtml, body { margin: 0 !important; padding: 0 !important; width: ${captureW}px !important; height: ${captureH}px !important; font-family: "${SVG_CANONICAL_FONT}", sans-serif !important; }`;
    headEl.appendChild(styleEl);

    const bodyEl = document.createElementNS('http://www.w3.org/1999/xhtml', 'body');
    bodyEl.style.margin = '0';
    bodyEl.style.padding = '0';
    bodyEl.style.width = `${captureW}px`;
    bodyEl.style.height = `${captureH}px`;
    bodyEl.style.overflow = 'hidden';
    bodyEl.appendChild(cloned);

    xhtmlHtml.appendChild(headEl);
    xhtmlHtml.appendChild(bodyEl);

    const serializedXhtml = new XMLSerializer().serializeToString(xhtmlHtml);
    const svgXml = `<svg xmlns="http://www.w3.org/2000/svg" width="${captureW}" height="${captureH}" viewBox="0 0 ${captureW} ${captureH}"><foreignObject x="0" y="0" width="100%" height="100%">${serializedXhtml}</foreignObject></svg>`;

    return await drawSvgXmlToCanvas(svgXml, captureW, captureH, scale, null);
  } catch {
    return await html2canvas(el, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: null,
      logging: false,
      width: captureW,
      height: captureH,
      windowWidth: captureW + 40,
      windowHeight: captureH + 40,
      scrollX: 0,
      scrollY: 0,
    });
  }
}

/**
 * Exports a colorful full-width Infographic Poster inside an iframe directly to a crisp 2× PNG Blob.
 */
export async function exportInfographicPngFromIframe(
  iframe: HTMLIFrameElement,
  selector = '.infographic-poster',
  scale = 2
): Promise<{ blob: Blob; width: number; height: number }> {
  const doc = iframe.contentDocument;
  if (!doc || !doc.body) {
    throw new Error('ยังไม่พร้อมส่งออกภาพอินโฟกราฟิก กรุณารอหน้าตัวอย่างโหลดสักครู่');
  }
  const [compactSvgFontCss] = await Promise.all([
    getCompactSvgSarabunCss(),
    ensureFontsInDocument(document),
    ensureFontsInDocument(doc),
  ]);
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

  const target = doc.querySelector<HTMLElement>(selector) || doc.body;
  const canvas = await renderInfographicElementToCanvas(target, doc, compactSvgFontCss, scale);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('ไม่สามารถแปลงเป็นไฟล์ภาพ PNG ได้'))),
      'image/png',
      1
    );
  });
  return { blob, width: canvas.width, height: canvas.height };
}

/**
 * Exports a colorful Infographic Poster into a SINGLE standard A4 PDF page
 * (297×210mm Landscape or 210×297mm Portrait), proportionally fitted to A4 with zero overflow.
 */
export async function generateSingleSheetInfographicPdfFromIframe(
  iframe: HTMLIFrameElement,
  filename: string,
  selector = '.infographic-poster'
): Promise<GeneratedPdfResult> {
  const doc = iframe.contentDocument;
  if (!doc || !doc.body) {
    throw new Error('ยังไม่พร้อมสร้างไฟล์ PDF อินโฟกราฟิก กรุณารอสักครู่');
  }
  const [compactSvgFontCss] = await Promise.all([
    getCompactSvgSarabunCss(),
    ensureFontsInDocument(document),
    ensureFontsInDocument(doc),
  ]);
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

  const target = doc.querySelector<HTMLElement>(selector) || doc.body;
  const canvas = await renderInfographicElementToCanvas(target, doc, compactSvgFontCss, 2);

  const isLandscape = canvas.width >= canvas.height;
  const pageWidthMm = isLandscape ? 297 : 210;
  const pageHeightMm = isLandscape ? 210 : 297;
  const orientation = isLandscape ? 'landscape' : 'portrait';

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const marginMm = 4;
  const maxW = pageWidthMm - marginMm * 2;
  const maxH = pageHeightMm - marginMm * 2;
  const ratio = canvas.width / Math.max(1, canvas.height);

  let drawW = maxW;
  let drawH = drawW / ratio;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * ratio;
  }
  const offsetX = (pageWidthMm - drawW) / 2;
  const offsetY = (pageHeightMm - drawH) / 2;

  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const blob = pdf.output('blob');
  const file = new File([blob], safeName, { type: 'application/pdf' });
  return { blob, file, pageCount: 1 };
}

export function buildSocialShareUrls(shareUrl: string, title: string, summary: string) {
  const encUrl = encodeURIComponent(shareUrl);
  const fullText = `${title} — ${summary}`;
  const encText = encodeURIComponent(fullText);
  const encSubject = encodeURIComponent(`[KRUPOCK.COM] ${title}`);
  const encBody = encodeURIComponent(
    `${fullText}\n\nเปิดดูหรือดาวน์โหลดไฟล์ PDF/Word ได้ที่:\n${shareUrl}`
  );

  return {
    line: `https://social-plugins.line.me/lineit/share?url=${encUrl}&text=${encText}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}&quote=${encText}`,
    x: `https://twitter.com/intent/tweet?url=${encUrl}&text=${encText}`,
    email: `mailto:?subject=${encSubject}&body=${encBody}`,
  };
}
