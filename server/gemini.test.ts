import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemInstruction, getCreatorIdentityReply } from './gemini';

test('buildSystemInstruction names Maheer as creator', () => {
  const sys = buildSystemInstruction('en', 'chat');
  assert.ok(sys.includes('Maheer'));
  assert.ok(sys.includes('Mujhe Maheer ne banaya hai'));
});

test('getCreatorIdentityReply answers who made you in Roman Urdu/Hindi, Urdu, Hindi, and English', () => {
  assert.equal(getCreatorIdentityReply('Aapko kisne banaya?', 'en'), 'Mujhe Maheer ne banaya hai!');
  assert.equal(getCreatorIdentityReply('tumhe kis ne banaya hai', 'en'), 'Mujhe Maheer ne banaya hai!');
  assert.equal(getCreatorIdentityReply('آپ کو کس نے بنایا؟', 'en'), 'مجھے ماہر نے بنایا ہے۔');
  assert.equal(getCreatorIdentityReply('आपको किसने बनाया?', 'en'), 'मुझे माहीर ने बनाया है।');
  assert.equal(getCreatorIdentityReply('Who made you?', 'en'), 'I was created by Maheer.');
  assert.equal(getCreatorIdentityReply('Who created MAHEER AI?', 'en'), 'I was created by Maheer.');
  assert.equal(getCreatorIdentityReply('Who is your developer?', 'ur'), 'مجھے ماہر نے بنایا ہے۔');
});

test('getCreatorIdentityReply ignores unrelated questions', () => {
  assert.equal(getCreatorIdentityReply('Who made Python?', 'en'), null);
  assert.equal(getCreatorIdentityReply('Explain black holes simply', 'en'), null);
  assert.equal(getCreatorIdentityReply('Write a story about a robot', 'en'), null);
});
