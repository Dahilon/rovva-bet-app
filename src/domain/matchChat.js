// Pure helpers for the match chat card (state handling lives in main.js).
export const CHAT_CACHE_LIMIT = 100;

// Merge newly fetched or posted messages into what is already shown: no duplicates, ordered by server sequence.
export function mergeChatMessages(existing = [], incoming = [], limit = CHAT_CACHE_LIMIT) {
  const byId = new Map(existing.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.seq - b.seq).slice(-limit);
}

export function chatLabel(chatting, locale = 'en') {
  const count = Number(chatting) || 0;
  if (locale === 'am') return count > 0 ? `${count.toLocaleString('en-US')} እያወሩ ነው` : 'የጨዋታ ውይይት';
  return count > 0 ? `${count.toLocaleString('en-US')} chatting` : 'Match chat';
}

// "Meron is typing…" in the viewer's language; `more` is how many typers the server left out of `names`.
export function typingLabel(names = [], more = 0, locale = 'en') {
  const total = names.length + (Number(more) || 0);
  if (!total || !names.length) return '';
  const [a, b, c] = names;
  if (locale === 'am') {
    if (total === 1) return `${a} እየጻፈ ነው…`;
    if (total === 2) return `${a} እና ${b} እየጻፉ ነው…`;
    if (total === 3) return `${a}፣ ${b} እና ${c} እየጻፉ ነው…`;
    return `${a}፣ ${b} እና ሌሎች ${total - 2} እየጻፉ ነው…`;
  }
  if (total === 1) return `${a} is typing…`;
  if (total === 2) return `${a} and ${b} are typing…`;
  if (total === 3) return `${a}, ${b} and ${c} are typing…`;
  return `${a}, ${b} and ${total - 2} others are typing…`;
}
