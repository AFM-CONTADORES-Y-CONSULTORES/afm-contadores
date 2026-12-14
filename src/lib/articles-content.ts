export const ARTICULO_TITULO_MAX = 70;
export const ARTICULO_RESUMEN_MAX = 140;
export const ARTICULO_CONTENIDO_MAX = 100_000;

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeText(value: string): string {
  return value.replace(/^[\s\u200B\uFEFF]+|[\s\u200B\uFEFF]+$/g, '');
}

function isSafeLinkUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return url.startsWith('/') && !url.startsWith('//');
  }
}

function isSafeImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderMarks(text: string, marks?: TiptapMark[]): string {
  let html = escapeHtml(text);
  if (!Array.isArray(marks)) return html;

  for (const mark of marks) {
    if (!mark || typeof mark.type !== 'string') continue;
    switch (mark.type) {
      case 'bold':
        html = `<strong>${html}</strong>`;
        break;
      case 'italic':
        html = `<em>${html}</em>`;
        break;
      case 'strike':
        html = `<s>${html}</s>`;
        break;
      case 'code':
        html = `<code>${html}</code>`;
        break;
      case 'link': {
        const href = typeof mark.attrs?.href === 'string' ? mark.attrs.href.trim() : '';
        if (href && isSafeLinkUrl(href)) {
          const isExternal = href.startsWith('http://') || href.startsWith('https://');
          const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
          html = `<a href="${escapeHtml(href)}"${relAttr}>${html}</a>`;
        }
        break;
      }
      default:
        break;
    }
  }
  return html;
}

function renderTable(node: TiptapNode): string {
  const rows = Array.isArray(node.content)
    ? node.content.filter((child) => child?.type === 'tableRow')
    : [];
  if (rows.length === 0) return '';

  const firstRowHasHeaders =
    Array.isArray(rows[0].content) &&
    rows[0].content.some((cell) => cell?.type === 'tableHeader');

  if (firstRowHasHeaders && rows.length > 1) {
    const headHtml = renderNode(rows[0]);
    const bodyHtml = rows
      .slice(1)
      .map((row) => renderNode(row))
      .join('');
    return `<table><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table>`;
  }

  const allRowsHtml = rows.map((row) => renderNode(row)).join('');
  return `<table><tbody>${allRowsHtml}</tbody></table>`;
}

function renderCellAttrs(attrs?: Record<string, unknown>): string {
  if (!attrs) return '';
  const parts: string[] = [];
  const colspan = Number(attrs.colspan);
  const rowspan = Number(attrs.rowspan);
  if (Number.isInteger(colspan) && colspan > 1 && colspan <= 10) {
    parts.push(`colspan="${colspan}"`);
  }
  if (Number.isInteger(rowspan) && rowspan > 1 && rowspan <= 20) {
    parts.push(`rowspan="${rowspan}"`);
  }
  return parts.length ? ` ${parts.join(' ')}` : '';
}

function renderChildren(node: TiptapNode): string {
  if (!Array.isArray(node.content)) return '';
  return node.content.map((child) => renderNode(child)).join('');
}

function parseSafeImageWidth(rawWidth: unknown): string | null {
  if (typeof rawWidth === 'number' && Number.isFinite(rawWidth)) {
    const clamped = Math.round(Math.max(15, Math.min(100, rawWidth)));
    return `${clamped}%`;
  }
  if (typeof rawWidth === 'string') {
    const match = rawWidth.trim().match(/^(\d{2,3})%$/);
    if (match) {
      const value = Number(match[1]);
      if (value >= 15 && value <= 100) {
        return `${value}%`;
      }
    }
  }
  return null;
}

function renderNode(node: TiptapNode): string {
  if (!node || typeof node.type !== 'string') return '';

  switch (node.type) {
    case 'doc':
      return renderChildren(node);
    case 'text':
      return renderMarks(typeof node.text === 'string' ? node.text : '', node.marks);
    case 'paragraph': {
      const inner = renderChildren(node);
      return inner ? `<p>${inner}</p>` : '';
    }
    case 'heading': {
      const rawLevel = Number(node.attrs?.level ?? 2);
      const level = rawLevel >= 2 && rawLevel <= 4 ? rawLevel : 2;
      const inner = renderChildren(node);
      return inner ? `<h${level}>${inner}</h${level}>` : '';
    }
    case 'bulletList': {
      const inner = renderChildren(node);
      return inner ? `<ul>${inner}</ul>` : '';
    }
    case 'orderedList': {
      const inner = renderChildren(node);
      return inner ? `<ol>${inner}</ol>` : '';
    }
    case 'listItem':
      return `<li>${renderChildren(node)}</li>`;
    case 'blockquote': {
      const inner = renderChildren(node);
      return inner ? `<blockquote>${inner}</blockquote>` : '';
    }
    case 'codeBlock': {
      const inner = renderChildren(node);
      return `<pre><code>${inner}</code></pre>`;
    }
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    case 'image': {
      const src = typeof node.attrs?.src === 'string' ? node.attrs.src.trim() : '';
      if (!src || !isSafeImageUrl(src)) return '';
      const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt.trim() : '';
      const title = typeof node.attrs?.title === 'string' ? node.attrs.title.trim() : '';
      const width = parseSafeImageWidth(node.attrs?.width);
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      const styleAttr = width && width !== '100%' ? ` style="width: ${width};"` : '';
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${titleAttr}${styleAttr} loading="lazy">`;
    }
    case 'table':
      return renderTable(node);
    case 'tableRow':
      return `<tr>${renderChildren(node)}</tr>`;
    case 'tableHeader':
      return `<th${renderCellAttrs(node.attrs)}>${renderChildren(node)}</th>`;
    case 'tableCell':
      return `<td${renderCellAttrs(node.attrs)}>${renderChildren(node)}</td>`;
    default:
      return renderChildren(node);
  }
}

/**
 * Converts a Tiptap ProseMirror JSON document into strict allowlisted HTML
 * directly on the Cloudflare Edge runtime without DOM libraries.
 */
export function renderTiptapJsonToSafeHtml(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return '';
  const root = doc as TiptapNode;
  if (root.type !== 'doc') return '';
  return renderNode(root);
}

export function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<(?:br\b[^>]*|\/(?:p|h[1-6]|li|blockquote|div|tr|td|th))>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\s\u200B\uFEFF]+/g, ' ')
    .trim();
}

export function calculateReadingMinutes(html: string): number {
  const plain = stripHtmlToPlainText(html);
  if (!plain) return 1;
  const words = plain.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
  return Math.max(1, Math.ceil(words.length / 200));
}

export function extractVisibleSummary(
  resumen: string | null | undefined,
  contenidoHtml: string | null | undefined,
  maxLength = ARTICULO_RESUMEN_MAX,
): string {
  const cleanSummary = (resumen ?? '').trim();
  if (cleanSummary) return cleanSummary;

  const plain = stripHtmlToPlainText(contenidoHtml ?? '');
  if (!plain || plain.length <= maxLength) return plain;

  let slice = plain.slice(0, Math.max(1, maxLength - 1));
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(maxLength * 0.6)) {
    slice = slice.slice(0, lastSpace);
  }
  return `${slice.replace(/[\s.,;:]+$/, '')}…`;
}

export function generateSlugBase(titulo: string): string {
  const normalized = titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150)
    .replace(/-+$/g, '');

  return normalized || 'articulo';
}

export function isValidTiptapDoc(value: unknown): value is TiptapNode {
  return Boolean(
    value &&
      typeof value === 'object' &&
      (value as TiptapNode).type === 'doc' &&
      Array.isArray((value as TiptapNode).content),
  );
}
