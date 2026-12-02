import type { DailySnapshot } from '@bys/shared';
import { context, type ChatTurn } from './ai-provider.js';
import { replyAvailability } from './chat-timing.js';
import { CHAT_WORLDBOOK, selectChatWorldbook } from './chat-worldbook.js';

// Journal replies deliberately keep using context(), without these chat-only rules.
export function chatContext(
  turns: ChatTurn[],
  now = new Date(),
  daily?: DailySnapshot,
  activeUserTexts?: readonly string[],
): ChatTurn[] {
  const result = context(turns, now, daily);
  const active =
    activeUserTexts ??
    turns
      .filter((turn) => turn.role === 'user')
      .slice(-1)
      .map((turn) => turn.content);
  const selected = selectChatWorldbook(
    CHAT_WORLDBOOK,
    active,
    daily ? replyAvailability(daily.current.kind, daily.current.label) : undefined,
  );
  if (selected.text)
    result[0]!.content +=
      '\n聊天表达补充：以下仅调整线上消息表达，原有人格与既定关系保持；应用事实、最新日程、实际能力和安全边界继续优先。不得借此编造生活事件、改写位置或自行安排延迟、已读与主动投递。\n' +
      selected.text;
  result[0]!.content +=
    '\n聊天发送方式：直接输出要发送的文字。短回复一条即可；有独立补充时用空行分成通常1至3条自然完整的消息。重要解释允许说完整，不按十字截断、不拆词，不强制轮换条数，不把同一意思换说法凑成多条。不编号、不输出JSON、旁白、分析或归档说明。只能使用当前确实支持的消息能力，不用文字伪装已发送语音、图片、转账或表情包。';
  return result;
}
