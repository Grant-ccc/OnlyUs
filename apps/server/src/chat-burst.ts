// Wait for a short pause before claiming consecutive input. Bound both the
// wait and the model input so every claimed message really reaches the model.
export const INPUT_PAUSE_MS = 4000;
export const MAX_BURST_MS = 12000;
export const MAX_BURST_MESSAGES = 20;
export const MAX_BURST_BYTES = 12000;

interface QueuedInput {
  created_at: Date | string;
  due_at: Date | string;
  text: string;
}

export function inputBurst<T extends QueuedInput>(rows: readonly T[], now: number): T[] {
  if (!rows.length) return [];
  const first = new Date(rows[0]!.created_at).getTime();
  const batch: T[] = [];
  let previous = first,
    bytes = 0;
  for (const row of rows) {
    const sent = new Date(row.created_at).getTime();
    const size = Buffer.byteLength(row.text, 'utf8');
    if (
      batch.length >= MAX_BURST_MESSAGES ||
      bytes + size > MAX_BURST_BYTES ||
      (batch.length > 0 && (sent - previous > INPUT_PAUSE_MS || sent - first >= MAX_BURST_MS))
    )
      break;
    batch.push(row);
    bytes += size;
    previous = sent;
  }
  const readyAt = Math.max(
    new Date(rows[0]!.due_at).getTime(),
    Math.min(previous + INPUT_PAUSE_MS, first + MAX_BURST_MS),
  );
  return now >= readyAt ? batch : [];
}
