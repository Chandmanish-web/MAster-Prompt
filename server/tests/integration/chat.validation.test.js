const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const express = require('express');

const chatRoutes = require('../../routes/chatRoutes');
const validateRequest = require('../../middleware/validateRequest');
const { paginateMessages } = require('../../controllers/chatController');

test('chat create validation: invalid otherUserId -> 400', async () => {
  const app = express();
  app.use(express.json());
  app.post('/chat', chatRoutes.createChatValidators, validateRequest, (req, res) => res.status(200).json({ ok: true }));

  const res = await request(app).post('/chat').send({ otherUserId: 'not-a-valid-id' });
  assert.equal(res.status, 400);
});

test('chat create validation: cannot chat with yourself -> 400', async () => {
  const userId = '507f1f77bcf86cd799439011';
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: userId };
    next();
  });
  app.post('/chat', chatRoutes.createChatValidators, validateRequest, (req, res) => res.status(200).json({ ok: true }));

  const res = await request(app).post('/chat').send({ otherUserId: userId });
  assert.equal(res.status, 400);
});

test('chat history pagination returns one older page per cursor', () => {
  const messages = Array.from({ length: 5 }, (_, index) => ({
    sentAt: new Date(Date.UTC(2026, 0, index + 1)),
    text: `message ${index + 1}`,
  }));

  const firstPage = paginateMessages(messages, 2, null);
  const secondPage = paginateMessages(messages, 2, firstPage.nextCursor);

  assert.deepEqual(firstPage.messages.map((message) => message.text), ['message 4', 'message 5']);
  assert.deepEqual(secondPage.messages.map((message) => message.text), ['message 2', 'message 3']);
  assert.equal(secondPage.nextCursor, messages[1].sentAt.toISOString());
});
