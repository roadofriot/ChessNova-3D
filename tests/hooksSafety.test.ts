import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Verifies no React component calls a top-level hook (useState, useEffect,
 * useMemo, useCallback, useRef) after a conditional top-level early return,
 * preventing React Error #310 across drawer/modal open toggles.
 */
function findEarlyReturnBeforeHook(source: string): string | null {
  const lines = source.split('\n');
  let componentName: string | null = null;
  let componentBraceDepth = 0;
  let earlyReturnLine: number | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fnMatch = line.match(/^(?:export\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*\(/);
    if (fnMatch) {
      componentName = fnMatch[1];
      componentBraceDepth = 0;
      earlyReturnLine = null;
    }

    if (!componentName) continue;

    for (const ch of line) {
      if (ch === '{') componentBraceDepth++;
      else if (ch === '}') {
        componentBraceDepth--;
        if (componentBraceDepth <= 0) {
          componentName = null;
          earlyReturnLine = null;
          break;
        }
      }
    }
    if (!componentName) continue;

    // Detect single-line conditional early returns at top body depth of component
    if (
      componentBraceDepth === 1 &&
      earlyReturnLine === null &&
      /^\s*if\s*\([^)]*\)\s*return\b/.test(line)
    ) {
      earlyReturnLine = i + 1;
    }

    if (
      componentBraceDepth === 1 &&
      earlyReturnLine !== null &&
      /\buse(State|Effect|Memo|Callback|Ref)\s*[<(]/.test(line)
    ) {
      return `${componentName} calls hook on line ${i + 1} after early return on line ${earlyReturnLine}`;
    }
  }
  return null;
}

test('React components never invoke hooks after an early return', () => {
  const dirs = [
    path.resolve('src'),
    path.resolve('src/components'),
  ];
  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.tsx')) continue;
      const fullPath = path.join(dir, entry);
      const src = fs.readFileSync(fullPath, 'utf8');
      const violation = findEarlyReturnBeforeHook(src);
      assert.equal(violation, null, `${fullPath}: ${violation}`);
    }
  }
});
