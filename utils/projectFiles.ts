import { Attachment, ProjectFile } from '../types';

export const CODE_FILE_EXTENSIONS = new Set([
  'html', 'htm', 'css', 'scss', 'sass', 'less',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx',
  'py', 'java', 'c', 'h', 'cpp', 'hpp', 'cc', 'cxx', 'cs',
  'go', 'rs', 'rb', 'php', 'sql', 'kt', 'kts', 'swift', 'dart',
  'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'env',
  'sh', 'bash', 'zsh', 'ps1', 'bat', 'md', 'txt', 'svg', 'csv'
]);

const EXT_TO_LANG: Record<string, string> = {
  html: 'html', htm: 'html', css: 'css', scss: 'scss',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'jsx',
  ts: 'typescript', tsx: 'tsx',
  py: 'python', java: 'java', c: 'c', h: 'c',
  cpp: 'cpp', hpp: 'cpp', cc: 'cpp', cxx: 'cpp',
  cs: 'csharp', go: 'go', rs: 'rust', rb: 'ruby',
  php: 'php', sql: 'sql', kt: 'kotlin', kts: 'kotlin',
  swift: 'swift', dart: 'dart', json: 'json', xml: 'xml',
  yaml: 'yaml', yml: 'yaml', sh: 'bash', bash: 'bash',
  zsh: 'bash', md: 'markdown', txt: 'text', svg: 'svg', csv: 'csv'
};

const LANG_DEFAULT_FILENAME: Record<string, string> = {
  html: 'index.html',
  markup: 'index.html',
  xml: 'data.xml',
  svg: 'graphic.svg',
  css: 'styles.css',
  scss: 'styles.scss',
  javascript: 'script.js',
  js: 'script.js',
  jsx: 'App.jsx',
  react: 'App.tsx',
  typescript: 'index.ts',
  ts: 'index.ts',
  tsx: 'App.tsx',
  python: 'main.py',
  py: 'main.py',
  java: 'Main.java',
  c: 'main.c',
  cpp: 'main.cpp',
  'c++': 'main.cpp',
  csharp: 'Program.cs',
  cs: 'Program.cs',
  go: 'main.go',
  rust: 'main.rs',
  rs: 'main.rs',
  ruby: 'main.rb',
  rb: 'main.rb',
  php: 'index.php',
  sql: 'query.sql',
  kotlin: 'Main.kt',
  kt: 'Main.kt',
  swift: 'main.swift',
  dart: 'main.dart',
  json: 'data.json',
  bash: 'script.sh',
  sh: 'script.sh',
  shell: 'script.sh',
  markdown: 'README.md',
  md: 'README.md',
  text: 'notes.txt',
};

export function inferLanguageFromFilename(filename?: string): string {
  if (!filename) return 'text';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_LANG[ext] || ext || 'text';
}

export function isCodeFilename(filename?: string): boolean {
  if (!filename) return false;
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return CODE_FILE_EXTENSIONS.has(ext);
}

function normalizeDefaultFilename(langRaw: string, index: number, usedNames: Set<string>): string {
  const lang = (langRaw || 'text').toLowerCase().trim();
  const base = LANG_DEFAULT_FILENAME[lang] || `file_${index + 1}.${lang.replace(/[^a-z0-9]/g, '') || 'txt'}`;
  if (!usedNames.has(base)) {
    usedNames.add(base);
    return base;
  }
  const dotIdx = base.lastIndexOf('.');
  const stem = dotIdx >= 0 ? base.slice(0, dotIdx) : base;
  const ext = dotIdx >= 0 ? base.slice(dotIdx) : '';
  let counter = 2;
  while (usedNames.has(`${stem}_${counter}${ext}`)) {
    counter++;
  }
  const unique = `${stem}_${counter}${ext}`;
  usedNames.add(unique);
  return unique;
}

function sanitizePath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/^['"`\[]+|['"`\]]+$/g, '')
    .replace(/^(\.\/|\/)+/, '')
    .replace(/\.\.\//g, '');
}

/**
 * Extracts single or multi-file projects cleanly from streamed/completed Markdown responses.
 */
export function parseCodeResponseToFiles(markdownContent: string): ProjectFile[] {
  if (!markdownContent || !markdownContent.trim()) return [];

  const files: ProjectFile[] = [];
  const usedPaths = new Set<string>();

  // Match all fenced code blocks (supports optional :filepath right after language tag, e.g., ```html:index.html or ```tsx src/App.tsx)
  const fenceRegex = /```([a-zA-Z0-9_+\-#.]*)(?:[:\s]+([^\n`]+))?\r?\n([\s\S]*?)(?:\r?\n```|$)/g;
  let match: RegExpExecArray | null;
  let blockIndex = 0;

  while ((match = fenceRegex.exec(markdownContent)) !== null) {
    const rawLang = (match[1] || '').trim();
    const headerPathCandidate = (match[2] || '').trim();
    const rawBody = match[3] || '';
    if (!rawBody.trim() && match[0].endsWith('```') === false) {
      // Streaming started opening fence with empty body yet
      continue;
    }

    let resolvedPath = '';
    // 1. Check fence header path (e.g. ```tsx:src/App.tsx)
    if (headerPathCandidate && /[a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+/.test(headerPathCandidate)) {
      resolvedPath = sanitizePath(headerPathCandidate.split(/\s+/)[0]);
    }

    // 2. Check leading comment inside code block (e.g. // File: app.js, # filename: main.py, <!-- index.html -->)
    let bodyContent = rawBody;
    if (!resolvedPath) {
      const firstLine = bodyContent.split('\n')[0] || '';
      const commentFileMatch = firstLine.match(/^\s*(?:\/\/|#|\/\*|<!--|--)\s*(?:file(?:name)?|path)\s*[:=]\s*([^\s*<>]+)/i);
      if (commentFileMatch && /[a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+/.test(commentFileMatch[1])) {
        resolvedPath = sanitizePath(commentFileMatch[1]);
      }
    }

    // 3. Check preceding markdown heading/label immediately before the fence
    if (!resolvedPath) {
      const precedingSlice = markdownContent.slice(Math.max(0, match.index - 180), match.index);
      const headingMatches = precedingSlice.match(/(?:^|\n)\s*(?:#{1,4}|\*\*|File:)\s*`?([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]{1,8})`?[\s*:]*$/i);
      if (headingMatches && headingMatches[1]) {
        resolvedPath = sanitizePath(headingMatches[1]);
      }
    }

    const effectiveLang = resolvedPath
      ? inferLanguageFromFilename(resolvedPath)
      : (rawLang || 'text').toLowerCase();

    if (!resolvedPath) {
      resolvedPath = normalizeDefaultFilename(effectiveLang, blockIndex, usedPaths);
    } else {
      if (usedPaths.has(resolvedPath)) {
        // Update existing file if model re-emits fixed version of same file
        const existingIdx = files.findIndex(f => f.path === resolvedPath);
        if (existingIdx >= 0) {
          files[existingIdx] = {
            ...files[existingIdx],
            content: bodyContent.replace(/\n$/, ''),
          };
          blockIndex++;
          continue;
        }
      }
      usedPaths.add(resolvedPath);
    }

    const name = resolvedPath.split('/').pop() || resolvedPath;
    files.push({
      path: resolvedPath,
      name,
      language: effectiveLang,
      content: bodyContent.replace(/\n$/, ''),
    });
    blockIndex++;
  }

  return files;
}

/**
 * Decodes utf-8 text safely from base64 attachment payloads without losing characters.
 */
export function decodeAttachmentText(att: Attachment): string {
  if (typeof att.rawText === 'string') return att.rawText;
  if (!att.base64) return '';
  try {
    const binary = atob(att.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    try {
      return decodeURIComponent(escape(atob(att.base64)));
    } catch {
      return '';
    }
  }
}

export function attachmentsToProjectFiles(attachments: Attachment[]): ProjectFile[] {
  const result: ProjectFile[] = [];
  for (const att of attachments) {
    if (!att.name) continue;
    const isCodeOrText = isCodeFilename(att.name) || att.type === 'text' || Boolean(att.rawText);
    if (!isCodeOrText) continue;
    const content = decodeAttachmentText(att);
    if (!content) continue;
    result.push({
      path: att.name,
      name: att.name.split('/').pop() || att.name,
      language: inferLanguageFromFilename(att.name),
      content,
      isUploaded: true,
    });
  }
  return result;
}

/**
 * Picks the best primary entry file for a multi-file project (HTML > TSX/JSX > PY > JS/TS > SQL > first file).
 */
export function pickPrimaryEntryFile(files: ProjectFile[]): string | null {
  if (!files || files.length === 0) return null;
  const priorityMatchers = [
    (f: ProjectFile) => f.name.toLowerCase() === 'index.html',
    (f: ProjectFile) => f.language === 'html',
    (f: ProjectFile) => /^(app|main|index)\.(tsx|jsx)$/i.test(f.name),
    (f: ProjectFile) => f.language === 'tsx' || f.language === 'jsx',
    (f: ProjectFile) => /^(main|app|run)\.py$/i.test(f.name),
    (f: ProjectFile) => /^(index|main|app)\.(ts|js)$/i.test(f.name),
    (f: ProjectFile) => ['python', 'javascript', 'typescript', 'sql', 'java', 'cpp', 'c', 'php', 'rust', 'go'].includes(f.language),
  ];
  for (const matcher of priorityMatchers) {
    const found = files.find(matcher);
    if (found) return found.path;
  }
  return files[0].path;
}

/**
 * Returns true if the extracted file list contains a web UI entry (HTML or React JSX/TSX).
 */
export function hasRunnableWebEntry(files: ProjectFile[]): boolean {
  return files.some(f => {
    const lowerPath = f.path.toLowerCase();
    return (
      f.language === 'html' ||
      lowerPath.endsWith('.html') ||
      lowerPath.endsWith('.htm') ||
      f.language === 'tsx' ||
      f.language === 'jsx' ||
      lowerPath.endsWith('.tsx') ||
      lowerPath.endsWith('.jsx')
    );
  });
}

/**
 * Bundles local CSS & JS project files into an HTML document so multi-file web projects render seamlessly.
 */
export function bundleWebProjectHtml(files: ProjectFile[], primaryHtml: string): string {
  let html = primaryHtml;
  const cssFiles = files.filter(f => f.language === 'css' || f.name.toLowerCase().endsWith('.css'));
  const jsFiles = files.filter(f =>
    f.language === 'javascript' || f.name.toLowerCase().endsWith('.js') || f.name.toLowerCase().endsWith('.mjs')
  );

  for (const css of cssFiles) {
    if (html.includes(`data-file="${css.path}"`)) continue;
    const escapedPath = css.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedName = css.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const linkRe = new RegExp(`<link[^>]+href=["'](?:\\.\\/)?(?:${escapedPath}|[^"']*\\/${escapedName}|${escapedName})["'][^>]*>`, 'i');
    const styleTag = `<style data-file="${css.path}">\n${css.content}\n</style>`;
    if (linkRe.test(html)) {
      html = html.replace(linkRe, styleTag);
    } else if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${styleTag}\n</head>`);
    } else {
      html = `${styleTag}\n` + html;
    }
  }

  for (const js of jsFiles) {
    if (html.includes(`data-file="${js.path}"`)) continue;
    const escapedPath = js.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedName = js.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const scriptRe = new RegExp(`<script[^>]+src=["'](?:\\.\\/)?(?:${escapedPath}|[^"']*\\/${escapedName}|${escapedName})["'][^>]*>\\s*<\\/script>`, 'i');
    const scriptTag = `<script data-file="${js.path}">\n${js.content}\n</script>`;
    if (scriptRe.test(html)) {
      html = html.replace(scriptRe, scriptTag);
    } else if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${scriptTag}\n</body>`);
    } else {
      html = html + `\n${scriptTag}`;
    }
  }

  return html;
}
