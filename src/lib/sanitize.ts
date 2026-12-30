import { Parser } from "htmlparser2";

const ALLOWED_TAGS = new Set([
  "h1",
  "h2",
  "h3",
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "blockquote",
  "code",
  "pre",
  "hr",
]);

const VOID_TAGS = new Set(["br", "hr"]);
const DROP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "svg",
  "math",
]);

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeRichTextHtml(rawHtml: string): string {
  const input = rawHtml ?? "";
  if (!input.trim()) return "<p></p>";

  const chunks: string[] = [];
  let skipDepth = 0;

  const parser = new Parser(
    {
      onopentag(name) {
        const tag = name.toLowerCase();
        if (DROP_CONTENT_TAGS.has(tag)) {
          skipDepth += 1;
          return;
        }
        if (skipDepth > 0 || !ALLOWED_TAGS.has(tag)) return;

        if (VOID_TAGS.has(tag)) {
          chunks.push(`<${tag} />`);
        } else {
          chunks.push(`<${tag}>`);
        }
      },
      ontext(text) {
        if (skipDepth > 0) return;
        chunks.push(escapeHtmlText(text));
      },
      onclosetag(name) {
        const tag = name.toLowerCase();
        if (DROP_CONTENT_TAGS.has(tag)) {
          skipDepth = Math.max(0, skipDepth - 1);
          return;
        }
        if (skipDepth > 0 || !ALLOWED_TAGS.has(tag) || VOID_TAGS.has(tag)) {
          return;
        }
        chunks.push(`</${tag}>`);
      },
    },
    { decodeEntities: true }
  );

  parser.write(input);
  parser.end();

  const cleaned = chunks.join("").trim();
  return cleaned.length > 0 ? cleaned : "<p></p>";
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<\/(p|h1|h2|h3|li|blockquote|pre|div)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDocumentExcerpt(html: string, maxLen = 140): string {
  const withHeadingBreaks = html.replace(/<\/h[1-3]>/gi, " — ");
  const plain = stripHtmlToText(withHeadingBreaks);
  if (!plain) return "Empty document — start typing or import a file.";
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 1).trimEnd()}…`;
}

export function countWords(html: string): number {
  const plain = stripHtmlToText(html);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

export function htmlToMarkdown(html: string): string {
  let out = html
    .replace(/<h1[^>]*>(.*?)<\/h1>/gis, "\n# $1\n\n")
    .replace(/<h2[^>]*>(.*?)<\/h2>/gis, "\n## $1\n\n")
    .replace(/<h3[^>]*>(.*?)<\/h3>/gis, "\n### $1\n\n")
    .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gis, (_, inner) => {
      const text = stripHtmlToText(inner);
      return `\n> ${text}\n\n`;
    })
    .replace(/<ul[^>]*>(.*?)<\/ul>/gis, (_, inner) => {
      const items = [...inner.matchAll(/<li[^>]*>(.*?)<\/li>/gis)].map(
        (m) => `- ${inlineHtmlToMarkdown(m[1])}`
      );
      return `\n${items.join("\n")}\n\n`;
    })
    .replace(/<ol[^>]*>(.*?)<\/ol>/gis, (_, inner) => {
      const items = [...inner.matchAll(/<li[^>]*>(.*?)<\/li>/gis)].map(
        (m, idx) => `${idx + 1}. ${inlineHtmlToMarkdown(m[1])}`
      );
      return `\n${items.join("\n")}\n\n`;
    })
    .replace(
      /<p[^>]*>(.*?)<\/p>/gis,
      (_, inner) => `${inlineHtmlToMarkdown(inner)}\n\n`
    )
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n\n");

  out = out.replace(/<[^>]+>/g, "");
  return decodeEntities(out)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function inlineHtmlToMarkdown(fragment: string): string {
  return decodeEntities(
    fragment
      .replace(/<(strong|b)[^>]*>(.*?)<\/\1>/gis, "**$2**")
      .replace(/<(em|i)[^>]*>(.*?)<\/\1>/gis, "*$2*")
      .replace(/<u[^>]*>(.*?)<\/u>/gis, "<u>$1</u>")
      .replace(/<code[^>]*>(.*?)<\/code>/gis, "`$1`")
      .replace(/<p[^>]*>(.*?)<\/p>/gis, "$1")
      .replace(/<[^>]+>/g, "")
      .trim()
  );
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
