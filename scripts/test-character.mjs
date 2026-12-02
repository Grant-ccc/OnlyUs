// Use public synthetic input in every test worker, never the owner's private prompt.
import { fileURLToPath } from 'node:url';
process.env.CHARACTER_PROMPT_PATH = fileURLToPath(
  new URL('../apps/server/test/fixtures/character.txt', import.meta.url),
);
process.env.CHAT_WORLDBOOK_PATH = fileURLToPath(
  new URL('../apps/server/test/fixtures/chat-worldbook.json', import.meta.url),
);
