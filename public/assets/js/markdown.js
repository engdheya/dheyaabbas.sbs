/* ==========================================================================
   DHEYA ABBAS — markdown.js
   A small, deliberately limited Markdown renderer.

   Why not a library? A general-purpose Markdown parser plus a sanitiser is
   ~40 KB of code and a much wider attack surface than this site needs. The
   renderer below:

     1. escapes ALL HTML before doing anything else — raw HTML in an article
        is printed as text, never parsed;
     2. only then recognises a fixed subset: headings, paragraphs, bold,
        italic, inline code, fenced code, links, images, lists, blockquotes,
        tables, horizontal rules;
     3. validates link protocols (http, https, mailto, and site-relative),
        so `javascript:` and `data:` URLs cannot survive;
     4. builds arrays of escaped strings and joins them — no innerHTML of
        untrusted content ever reaches the page unescaped.

   Supported blocks: # ## ### ####, ``` fenced code, > quote, - / * / 1.
   lists, | tables |, --- rules, paragraphs.
   ========================================================================== */
(function (D) {
  'use strict';

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; });
  }

  function safeUrl(url, allowMailto) {
    var u = String(url || '').trim();
    if (!u) return '';
    if (/^\s*(javascript|data|vbscript|file)\s*:/i.test(u)) return '';
    if (/^https?:\/\//i.test(u)) return u;
    if (allowMailto && /^mailto:/i.test(u)) return u;
    if (/^(\/|\.\/|#|\.\.\/)/.test(u)) return u;          // site-relative
    if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u)) return 'https://' + u; // bare domain
    return '';
  }

  /* Inline formatting — order matters. Code spans are protected first. */
  function inline(text) {
    var placeholders = [];
    var out = esc(text);

    // `code`
    out = out.replace(/`([^`]+)`/g, function (_, code) {
      placeholders.push('<code>' + code + '</code>');
      return '\u0000' + (placeholders.length - 1) + '\u0000';
    });

    // ![alt](src "title")
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src) {
      var url = safeUrl(src.replace(/&amp;/g, '&'));
      if (!url) return alt;
      return '<img src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">';
    });

    // [text](href "title")
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, txt, href) {
      var url = safeUrl(href.replace(/&amp;/g, '&'), true);
      if (!url) return txt;
      var external = /^https?:\/\//i.test(url);
      return '<a href="' + esc(url) + '"' +
        (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + txt + '</a>';
    });

    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
    out = out.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');

    return out.replace(/\u0000(\d+)\u0000/g, function (_, i) { return placeholders[+i]; });
  }

  function render(src) {
    if (!src) return '';
    var lines = String(src).replace(/\r\n?/g, '\n').split('\n');
    var html = [];
    var i = 0;

    function flushParagraph(buf) {
      if (!buf.length) return;
      html.push('<p>' + inline(buf.join(' ').trim()) + '</p>');
      buf.length = 0;
    }

    var para = [];

    while (i < lines.length) {
      var line = lines[i];

      /* fenced code ------------------------------------------------------ */
      var fence = line.match(/^```(\w*)\s*$/);
      if (fence) {
        flushParagraph(para);
        var lang = fence[1];
        var code = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) { code.push(lines[i]); i++; }
        i++; // closing fence
        html.push('<pre><code' + (lang ? ' class="language-' + esc(lang) + '"' : '') + '>' +
          esc(code.join('\n')) + '</code></pre>');
        continue;
      }

      /* headings -------------------------------------------------------- */
      var h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushParagraph(para);
        var level = h[1].length + 1; // # → h2 (h1 belongs to the page)
        if (level > 4) level = 4;
        html.push('<h' + level + '>' + inline(h[2].trim()) + '</h' + level + '>');
        i++; continue;
      }

      /* horizontal rule -------------------------------------------------- */
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        flushParagraph(para);
        html.push('<hr>');
        i++; continue;
      }

      /* blockquote ------------------------------------------------------- */
      if (/^\s*>\s?/.test(line)) {
        flushParagraph(para);
        var quote = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        html.push('<blockquote><p>' + quote.map(inline).join('<br>') + '</p></blockquote>');
        continue;
      }

      /* tables ----------------------------------------------------------- */
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        flushParagraph(para);
        var cells = function (l) {
          return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
        };
        var head = cells(line);
        i += 2;
        var body = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { body.push(cells(lines[i])); i++; }
        html.push('<div class="table-scroll"><table><thead><tr>' +
          head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          body.map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
          }).join('') +
          '</tbody></table></div>');
        continue;
      }

      /* lists ------------------------------------------------------------ */
      var ul = line.match(/^\s*[-*+]\s+(.*)$/);
      var ol = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
      if (ul || ol) {
        flushParagraph(para);
        var ordered = !!ol;
        var items = [];
        while (i < lines.length) {
          var m = lines[i].match(ordered ? /^\s*(\d+)[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/);
          if (!m) break;
          items.push(inline(ordered ? m[2] : m[1]));
          i++;
        }
        var tag = ordered ? 'ol' : 'ul';
        html.push('<' + tag + '>' + items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</' + tag + '>');
        continue;
      }

      /* blank line ------------------------------------------------------- */
      if (!line.trim()) { flushParagraph(para); i++; continue; }

      para.push(line.trim());
      i++;
    }

    flushParagraph(para);
    return html.join('\n');
  }

  /** Plain text extraction for excerpts, meta descriptions and TOC. */
  function toText(src, max) {
    var t = String(src || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[#>*_`|-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (max && t.length > max) t = t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
    return t;
  }

  /** Headings for the in-article table of contents. */
  function headings(src) {
    var out = [];
    String(src || '').split('\n').forEach(function (l) {
      var m = l.match(/^(#{2,4})\s+(.*)$/);
      if (m) out.push({ level: m[1].length, text: toText(m[2]) });
    });
    return out;
  }

  D.markdown = { render: render, toText: toText, headings: headings, escape: esc, safeUrl: safeUrl };
})(window.DHEYA = window.DHEYA || {});
