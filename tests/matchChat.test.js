import test from 'node:test';
import assert from 'node:assert/strict';
import { chatLabel, mergeChatMessages } from '../src/domain/matchChat.js';

test('merging drops duplicates, keeps server order and caps the list', () => {
  const merged = mergeChatMessages([{ id: 'a', seq: 1, body: 'one' }, { id: 'c', seq: 3, body: 'three' }], [{ id: 'b', seq: 2, body: 'two' }, { id: 'c', seq: 3, body: 'three' }]);
  assert.deepEqual(merged.map((message) => message.id), ['a', 'b', 'c']);
  const many = Array.from({ length: 150 }, (_, index) => ({ id: `m${index}`, seq: index + 1 }));
  assert.equal(mergeChatMessages([], many).length, 100);
  assert.equal(mergeChatMessages([], many).at(-1).id, 'm149');
});

test('a later copy of a message replaces the earlier one', () => {
  const merged = mergeChatMessages([{ id: 'a', seq: 1, body: 'old' }], [{ id: 'a', seq: 1, body: 'new' }]);
  assert.equal(merged[0].body, 'new');
});

test('the heading tells the truth about how many are chatting', () => {
  assert.equal(chatLabel(0), 'Match chat');
  assert.equal(chatLabel(undefined), 'Match chat');
  assert.equal(chatLabel(1), '1 chatting');
  assert.equal(chatLabel(1500), '1,500 chatting');
});

test('the heading follows the header language', () => {
  assert.equal(chatLabel(0, 'am'), 'የጨዋታ ውይይት');
  assert.equal(chatLabel(35, 'am'), '35 እያወሩ ነው');
  assert.equal(chatLabel(35, 'en'), '35 chatting');
  assert.equal(chatLabel(35), '35 chatting');
});
