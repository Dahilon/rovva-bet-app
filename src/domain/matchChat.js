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
