import DOMPurify from 'dompurify';
import { marked } from 'marked';

/**
 * Markdown to HTML for the notes. The text comes from the PDF and from what the
 * person pastes (Claude's answer), so the output is untrusted: it is sanitized
 * and only a few things survive: text, lists, tables, quotes, code, data-URL
 * images and http/https/mailto links.
 */

const FORBIDDEN_TAGS = [
  'style',
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'link',
  'meta',
  'base',
  'svg',
  'math',
  'template',
  'noscript',
  'audio',
  'video',
  'source',
];

const FORBIDDEN_ATTRS = ['style', 'class', 'id', 'name'];

/** Raster images embedded as data URLs only (no svg, no remote files). */
const SAFE_IMAGE_SRC = /^data:image\/(png|jpe?g|gif|webp);base64,/i;
const SAFE_LINK_HREF = /^(https?:|mailto:)/i;

function sanitizeHtml(dirty: string): string {
  const clean = DOMPurify.sanitize(dirty, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: FORBIDDEN_TAGS,
    FORBID_ATTR: FORBIDDEN_ATTRS,
    ALLOW_DATA_ATTR: false,
  });
  // A template is inert: nothing loads while the result is inspected
  const template = document.createElement('template');
  template.innerHTML = clean;
  const root = template.content;

  root.querySelectorAll('img').forEach((img) => {
    if (!SAFE_IMAGE_SRC.test(img.getAttribute('src') ?? '')) img.remove();
  });
  root.querySelectorAll('a').forEach((link) => {
    const href = link.getAttribute('href') ?? '';
    if (SAFE_LINK_HREF.test(href)) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    } else {
      link.removeAttribute('href');
      link.removeAttribute('target');
    }
  });
  return template.innerHTML;
}

/** Sanitized HTML for a Markdown text (GitHub flavored). */
export function markdownToHtml(markdown: string): string {
  const raw = marked.parse(markdown, { gfm: true, async: false }) as string;
  return sanitizeHtml(raw);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Inline styles only: Google Docs and Word drop most of a <style> block
const BODY_STYLE =
  'font-family:Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.5;color:#000000;';
const QUOTE_STYLE =
  'margin:8pt 0 8pt 36pt;padding:0 0 0 12pt;border-left:3px solid #9ca3af;color:#374151;';
const IMAGE_STYLE = 'max-width:100%;height:auto;';
const CODE_STYLE = "font-family:'Courier New',Courier,monospace;";

/**
 * Full HTML document (for Google Docs or a download) from the sanitized body.
 * Classes are not used: only minimal inline styles.
 */
export function buildExportHtml(title: string, htmlBody: string): string {
  const template = document.createElement('template');
  template.innerHTML = htmlBody;
  const root = template.content;
  root.querySelectorAll('blockquote').forEach((el) => {
    el.setAttribute('style', QUOTE_STYLE);
  });
  root.querySelectorAll('img').forEach((el) => {
    el.setAttribute('style', IMAGE_STYLE);
  });
  root.querySelectorAll('pre, code').forEach((el) => {
    el.setAttribute('style', CODE_STYLE);
  });

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
</head>
<body style="${BODY_STYLE}">
${template.innerHTML}
</body>
</html>
`;
}
