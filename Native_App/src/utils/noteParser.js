/**
 * HTML <-> Markdown Converter & Inline Parser for DeepWork Notes
 * Seamless bidirectional sync between Web (contentEditable HTML) and Native (Markdown & Rich Preview)
 */

/**
 * Decode common HTML entities
 */
export function decodeHtmlEntities(str = '') {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/**
 * Convert HTML to readable Markdown
 */
export function htmlToMarkdown(html = '') {
  if (!html || typeof html !== 'string') return '';

  // If text has no HTML tags at all, return it
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    return html;
  }

  let text = html;

  // Handle ink / drawing sketches from web
  text = text.replace(/<div[^>]*class=["'][^"']*ink[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, '\n[✍️ Drawing/Sketch]\n');

  // Code blocks
  text = text.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, code) => `\n\`\`\`\n${decodeHtmlEntities(code).trim()}\n\`\`\`\n`);
  text = text.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, code) => `\n\`\`\`\n${decodeHtmlEntities(code).trim()}\n\`\`\`\n`);
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, code) => `\`${decodeHtmlEntities(code)}\``);

  // Headings
  text = text.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, c) => `\n# ${c.trim()}\n\n`);
  text = text.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, c) => `\n## ${c.trim()}\n\n`);
  text = text.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, c) => `\n### ${c.trim()}\n\n`);

  // Blockquotes
  text = text.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, c) => `\n> ${c.trim()}\n\n`);

  // Checklists (web uses <ul class="checklist"><li data-checked="true|false">)
  text = text.replace(/<li[^>]*data-checked=["']true["'][^>]*>([\s\S]*?)<\/li>/gi, (_, c) => `- [x] ${c.trim()}\n`);
  text = text.replace(/<li[^>]*data-checked=["']false["'][^>]*>([\s\S]*?)<\/li>/gi, (_, c) => `- [ ] ${c.trim()}\n`);
  text = text.replace(/<li[^>]*class=["'][^"']*checked[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi, (_, c) => `- [x] ${c.trim()}\n`);

  // Ordered & Unordered list items
  text = text.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, ol) => {
    let idx = 1;
    return '\n' + ol.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, li) => `${idx++}. ${li.trim()}\n`) + '\n';
  });
  text = text.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, ul) => {
    return '\n' + ul.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, li) => {
      if (li.trim().startsWith('- [ ]') || li.trim().startsWith('- [x]')) return `${li.trim()}\n`;
      return `- ${li.trim()}\n`;
    }) + '\n';
  });

  // Images & Links
  text = text.replace(/<img[^>]*src=["']([^"']*)["'][^>]*alt=["']?([^"'>]*)["']?[^>]*>/gi, (_, src, alt) => `\n![${alt || 'image'}](${src})\n`);
  text = text.replace(/<img[^>]*alt=["']?([^"'>]*)["']?[^>]*src=["']([^"']*)["'][^>]*>/gi, (_, alt, src) => `\n![${alt || 'image'}](${src})\n`);
  text = text.replace(/<a[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => `[${label.trim() || 'Link'}](${href})`);

  // Horizontal Rules
  text = text.replace(/<hr\s*\/?>/gi, '\n---\n\n');

  // Inline formatting: Bold, Italic, Underline, Strikethrough
  text = text.replace(/<(b|strong)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  text = text.replace(/<(i|em)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
  text = text.replace(/<(u|ins)[^>]*>([\s\S]*?)<\/\1>/gi, '<u>$2</u>');
  text = text.replace(/<(s|strike|del)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~');

  // Paragraphs & Divs & Line Breaks
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, c) => `\n${c.trim()}\n`);
  text = text.replace(/<div[^>]*align=["'](left|center|right)["'][^>]*>([\s\S]*?)<\/div>/gi, (_, align, c) => `<div align="${align}">${c.trim()}</div>\n`);
  text = text.replace(/<div[^>]*>([\s\S]*?)<\/div>/gi, (_, c) => `\n${c.trim()}\n`);

  // Strip remaining tags except preserved spans, marks, u, and div align
  text = text.replace(/<(?!\/?(span|mark|u|div align)[ >])[^>]+>/gi, '');

  text = decodeHtmlEntities(text);

  // Normalize consecutive blank lines
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return text;
}

/**
 * Convert Markdown text to semantic HTML for storage/web rendering
 */
export function markdownToHtml(markdown = '') {
  if (!markdown || typeof markdown !== 'string') return '';

  const lines = markdown.split(/\r?\n/);
  const output = [];
  let inCodeBlock = false;
  let codeBuffer = [];
  let inChecklist = false;
  let inBulletList = false;
  let inOrderedList = false;

  const closeOpenLists = () => {
    if (inChecklist) {
      output.push('</ul>');
      inChecklist = false;
    }
    if (inBulletList) {
      output.push('</ul>');
      inBulletList = false;
    }
    if (inOrderedList) {
      output.push('</ol>');
      inOrderedList = false;
    }
  };

  const formatInline = (str = '') => {
    return str
      // Images
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />')
      // Links
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      // Bold
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      // Italic
      .replace(/(^|[^*])\*([^*]+)\*([^*]|$)/g, '$1<i>$2</i>$3')
      // Strikethrough
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
      // Inline code
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Code block fences
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        output.push(`<pre><code>${codeBuffer.join('\n')}</code></pre>`);
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        closeOpenLists();
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(rawLine.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
      continue;
    }

    // Blank line
    if (!trimmed) {
      closeOpenLists();
      continue;
    }

    // Horizontal Rule
    if (/^---+$|^\*\*\*+$/.test(trimmed)) {
      closeOpenLists();
      output.push('<hr>');
      continue;
    }

    // Headings
    if (/^#\s+/.test(trimmed)) {
      closeOpenLists();
      output.push(`<h1>${formatInline(trimmed.replace(/^#\s+/, ''))}</h1>`);
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      closeOpenLists();
      output.push(`<h2>${formatInline(trimmed.replace(/^##\s+/, ''))}</h2>`);
      continue;
    }
    if (/^###\s+/.test(trimmed)) {
      closeOpenLists();
      output.push(`<h3>${formatInline(trimmed.replace(/^###\s+/, ''))}</h3>`);
      continue;
    }

    // Blockquote
    if (/^>\s+/.test(trimmed)) {
      closeOpenLists();
      output.push(`<blockquote>${formatInline(trimmed.replace(/^>\s+/, ''))}</blockquote>`);
      continue;
    }

    // Checklist item
    const checkMatch = trimmed.match(/^- \[([ xX])\]\s+(.*)$/);
    if (checkMatch) {
      if (!inChecklist) {
        closeOpenLists();
        output.push('<ul class="checklist">');
        inChecklist = true;
      }
      const isChecked = checkMatch[1].toLowerCase() === 'x';
      output.push(`<li data-checked="${isChecked ? 'true' : 'false'}">${formatInline(checkMatch[2])}</li>`);
      continue;
    }

    // Bullet list item
    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      if (!inBulletList) {
        closeOpenLists();
        output.push('<ul>');
        inBulletList = true;
      }
      output.push(`<li>${formatInline(bulletMatch[1])}</li>`);
      continue;
    }

    // Numbered list item
    const numMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (numMatch) {
      if (!inOrderedList) {
        closeOpenLists();
        output.push('<ol>');
        inOrderedList = true;
      }
      output.push(`<li>${formatInline(numMatch[1])}</li>`);
      continue;
    }

    // Div alignment pass-through
    if (/^<div align="(left|center|right)">.*<\/div>$/i.test(trimmed)) {
      closeOpenLists();
      output.push(trimmed);
      continue;
    }

    // Normal paragraph
    closeOpenLists();
    output.push(`<p>${formatInline(trimmed)}</p>`);
  }

  closeOpenLists();
  if (inCodeBlock && codeBuffer.length > 0) {
    output.push(`<pre><code>${codeBuffer.join('\n')}</code></pre>`);
  }

  return output.join('\n');
}

/**
 * Parse a markdown text document into structured blocks for rich native rendering
 */
export function parseDocumentBlocks(text = '') {
  if (!text) return [];

  const lines = text.split(/\r?\n/);
  const blocks = [];
  let inCode = false;
  let codeLines = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      if (inCode) {
        blocks.push({
          type: 'code',
          content: codeLines.join('\n'),
          lineIndex: i
        });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      blocks.push({ type: 'empty', lineIndex: i });
      continue;
    }

    // Divider
    if (/^---+$|^\*\*\*+$/.test(trimmed)) {
      blocks.push({ type: 'hr', lineIndex: i });
      continue;
    }

    // Headings
    if (/^#\s+/.test(trimmed)) {
      blocks.push({ type: 'h1', text: trimmed.replace(/^#\s+/, ''), lineIndex: i });
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      blocks.push({ type: 'h2', text: trimmed.replace(/^##\s+/, ''), lineIndex: i });
      continue;
    }
    if (/^###\s+/.test(trimmed)) {
      blocks.push({ type: 'h3', text: trimmed.replace(/^###\s+/, ''), lineIndex: i });
      continue;
    }

    // Quote
    if (/^>\s+/.test(trimmed)) {
      blocks.push({ type: 'quote', text: trimmed.replace(/^>\s+/, ''), lineIndex: i });
      continue;
    }

    // Checklist
    const checkMatch = trimmed.match(/^- \[([ xX])\]\s+(.*)$/);
    if (checkMatch) {
      blocks.push({
        type: 'checklist',
        checked: checkMatch[1].toLowerCase() === 'x',
        text: checkMatch[2],
        lineIndex: i
      });
      continue;
    }

    // Bullet
    const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      blocks.push({ type: 'bullet', text: bulletMatch[1], lineIndex: i });
      continue;
    }

    // Numbered
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      blocks.push({ type: 'numbered', num: numMatch[1], text: numMatch[2], lineIndex: i });
      continue;
    }

    // Image
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      blocks.push({ type: 'image', alt: imgMatch[1], url: imgMatch[2], lineIndex: i });
      continue;
    }

    // Paragraph
    blocks.push({ type: 'paragraph', text: trimmed, lineIndex: i });
  }

  if (inCode && codeLines.length > 0) {
    blocks.push({ type: 'code', content: codeLines.join('\n'), lineIndex: lines.length - 1 });
  }

  return blocks;
}

/**
 * Parse an inline string into tokens: bold, italic, underline, strike, link, code, color, highlight, plain
 */
export function parseInlineSpans(str = '') {
  if (!str) return [];

  const tokens = [];
  // Tokenizer pattern matching bold (**), italic (*), underline (<u>), strike (~~), code (`), link ([t](u)), color/mark spans
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|<u>.*?<\/u>|~~[^~]+~~|`[^`]+`|!?\[[^\]]*\]\([^)]+\)|<span style="color:[^"]*">.*?<\/span>|<mark style="background:[^"]*">.*?<\/mark>)/g;

  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(str)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: str.slice(lastIndex, match.index) });
    }

    const fullMatch = match[0];
    if (fullMatch.startsWith('**') && fullMatch.endsWith('**')) {
      tokens.push({ type: 'bold', value: fullMatch.slice(2, -2) });
    } else if (fullMatch.startsWith('*') && fullMatch.endsWith('*')) {
      tokens.push({ type: 'italic', value: fullMatch.slice(1, -1) });
    } else if (fullMatch.startsWith('<u>') && fullMatch.endsWith('</u>')) {
      tokens.push({ type: 'underline', value: fullMatch.slice(3, -4) });
    } else if (fullMatch.startsWith('~~') && fullMatch.endsWith('~~')) {
      tokens.push({ type: 'strike', value: fullMatch.slice(2, -2) });
    } else if (fullMatch.startsWith('`') && fullMatch.endsWith('`')) {
      tokens.push({ type: 'code', value: fullMatch.slice(1, -1) });
    } else if (fullMatch.startsWith('[') && fullMatch.includes('](')) {
      const linkMatch = fullMatch.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        tokens.push({ type: 'link', label: linkMatch[1], url: linkMatch[2] });
      } else {
        tokens.push({ type: 'text', value: fullMatch });
      }
    } else if (fullMatch.startsWith('<span style="color:')) {
      const colorMatch = fullMatch.match(/<span style="color:([^"]*)">(.*?)<\/span>/);
      if (colorMatch) {
        tokens.push({ type: 'color', color: colorMatch[1], value: colorMatch[2] });
      } else {
        tokens.push({ type: 'text', value: fullMatch });
      }
    } else if (fullMatch.startsWith('<mark style="background:')) {
      const markMatch = fullMatch.match(/<mark style="background:([^"]*)">(.*?)<\/mark>/);
      if (markMatch) {
        tokens.push({ type: 'highlight', bg: markMatch[1], value: markMatch[2] });
      } else {
        tokens.push({ type: 'text', value: fullMatch });
      }
    } else {
      tokens.push({ type: 'text', value: fullMatch });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < str.length) {
    tokens.push({ type: 'text', value: str.slice(lastIndex) });
  }

  return tokens;
}
