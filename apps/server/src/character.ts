import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isUtf8 } from 'node:buffer';
import { resolve } from 'node:path';
import { projectRoot } from './config.js';

export class CharacterPromptError extends Error {
  constructor(public code: 'MISSING' | 'INVALID') {
    super(
      code === 'MISSING'
        ? 'Private character prompt is missing.'
        : 'Private character prompt is invalid.',
    );
  }
}

// Owner documents remain local; never include their contents in logs or public builds.
export function loadCharacterPrompt(path: string): string {
  let data: Buffer;
  try {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > 128 * 1024) throw new CharacterPromptError('INVALID');
    data = readFileSync(path);
  } catch (error) {
    if (error instanceof CharacterPromptError) throw error;
    throw new CharacterPromptError(
      (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'MISSING' : 'INVALID',
    );
  }
  if (!isUtf8(data)) throw new CharacterPromptError('INVALID');
  const prompt = data
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n');
  if (!prompt.trim()) throw new CharacterPromptError('INVALID');
  return prompt;
}

let prompt = '';
try {
  prompt = loadCharacterPrompt(
    resolve(projectRoot, process.env.CHARACTER_PROMPT_PATH || '.local/character/active-prompt.txt'),
  );
} catch (error) {
  // A clean checkout can run with AI disabled; it never falls back to an old role.
  if (!(error instanceof CharacterPromptError) || error.code !== 'MISSING') throw error;
}
export const CHARACTER_PROMPT = prompt;
export const CHARACTER_VERSION = prompt
  ? `li-zeyan-private-${createHash('sha256').update(prompt).digest('hex').slice(0, 12)}`
  : 'not-configured';
