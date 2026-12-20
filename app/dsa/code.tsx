'use client';

// Code with syntax colours: a read-only block with a copy button, and a small editor that
// lays a transparent text area over the coloured text so typing stays native.
import { useMemo, useState, type ReactNode } from 'react';
import { createLowlight } from 'lowlight';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import kotlin from 'highlight.js/lib/languages/kotlin';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import { Check, Copy } from 'lucide-react';
import { languages } from '@/lib/dsa';

export const lowlight = createLowlight({ c, cpp, csharp, go, java, javascript, kotlin, python, rust, sql, swift, typescript });
const grammars: Record<string, string> = {
  'C++': 'cpp', Java: 'java', Python: 'python', JavaScript: 'javascript', TypeScript: 'typescript', C: 'c', 'C#': 'csharp',
  Go: 'go', Rust: 'rust', Kotlin: 'kotlin', Swift: 'swift', SQL: 'sql',
};
type Painted = { type: string; value?: string; properties?: { className?: unknown }; children?: Painted[] };
const paint = (nodes: Painted[], path = ''): ReactNode[] => nodes.map((node, i) => node.type === 'text' ? node.value :
  <span key={path + i} className={Array.isArray(node.properties?.className) ? node.properties.className.join(' ') : undefined}>
    {paint(node.children ?? [], `${path}${i}.`)}</span>);
// Very long code, and long code with no language chosen, is shown plain so typing never lags.
function Highlight({ code, language }: { code: string; language: string }) {
  const tree = useMemo(() => {
    const grammar = grammars[language];
    if (code.length > (grammar ? 60000 : 6000)) return null;
    try {
      const painted = grammar ? lowlight.highlight(grammar, code) : lowlight.highlightAuto(code);
      // When no language can be told from the text, detection hands back nothing at all: show the code as it is.
      return painted.children.length ? painted : null;
    } catch {
      return null;
    }
  }, [code, language]);
  return <>{tree ? paint(tree.children as Painted[]) : code}</>;
}
export function LanguageSelect({ value, onChange }: { value: string; onChange: (language: string) => void }) {
  return <select aria-label="Language" value={value} onChange={e => onChange(e.target.value)}>
    <option value="">Detect language</option>
    {languages.map(name => <option key={name}>{name}</option>)}
    {value && !(languages as readonly string[]).includes(value) && <option>{value}</option>}
  </select>;
}
export function CodeView({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="code-view">
    <div className="code-bar"><span>{language || 'Code'}</span>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        } catch {}
      }}>{copied ? <><Check />Copied</> : <><Copy />Copy</>}</button></div>
    <pre className="hljs"><code><Highlight code={code} language={language} /></code></pre>
  </div>;
}
// Typing goes through the browser's own editing command, so undo and redo keep working after Tab or auto-indent.
function insert(area: HTMLTextAreaElement, text: string) {
  if (document.execCommand('insertText', false, text)) return;
  area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
  area.dispatchEvent(new Event('input', { bubbles: true }));
}
export function CodeEditor({ value, onChange, language, label = 'Solution code', placeholder = 'Paste or type your solution…' }: {
  value: string; onChange: (code: string) => void; language: string; label?: string; placeholder?: string;
}) {
  return <div className="code-edit hljs"><div className="code-layers">
    <pre aria-hidden><code><Highlight code={value} language={language} />{'\n'}</code></pre>
    <textarea aria-label={label} value={value} placeholder={placeholder} maxLength={250000} spellCheck={false}
      autoCapitalize="off" autoComplete="off" autoCorrect="off" onChange={e => onChange(e.target.value)} onKeyDown={e => {
        const area = e.currentTarget;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // Tab indents; Shift+Tab still leaves the editor for keyboard users.
        if (e.key === 'Tab' && !e.shiftKey) {
          e.preventDefault();
          insert(area, '    ');
        } else if (e.key === 'Enter') {
          const line = value.slice(value.lastIndexOf('\n', area.selectionStart - 1) + 1, area.selectionStart);
          const indent = line.match(/^[ \t]*/)![0] + (/[{([:]\s*$/.test(line) ? '    ' : '');
          if (!indent) return;
          e.preventDefault();
          insert(area, `\n${indent}`);
        }
      }} />
  </div></div>;
}
