const mongoose = require('mongoose');
const Chat = require('../models/Chat');

const AI_ASSISTANT_ID = new mongoose.Types.ObjectId('000000000000000000000000');

const getParticipantIds = (userId, otherUserId) => {
  const normalizedOtherUserId = otherUserId === 'ai-assistant' ? AI_ASSISTANT_ID : new mongoose.Types.ObjectId(otherUserId);
  return [new mongoose.Types.ObjectId(userId), normalizedOtherUserId].sort();
};

const paginateMessages = (messages, limit, cursor) => {
  const sortedMessages = [...messages].sort((first, second) => new Date(first.sentAt) - new Date(second.sentAt));
  const cursorIndex = cursor
    ? sortedMessages.findIndex((message) => message.sentAt.toISOString() === cursor)
    : sortedMessages.length;
  const endIndex = cursorIndex === -1 ? sortedMessages.length : cursorIndex;
  const startIndex = Math.max(0, endIndex - limit);
  const visibleMessages = sortedMessages.slice(startIndex, endIndex);

  return {
    messages: visibleMessages,
    nextCursor: startIndex > 0 ? sortedMessages[startIndex].sentAt.toISOString() : null,
  };
};

exports.getOrCreateChat = async (req, res) => {
  try {
    const { otherUserId } = req.body;

    if (!otherUserId) {
      return res.status(400).json({ success: false, message: 'otherUserId is required' });
    }

    if (otherUserId !== 'ai-assistant' && otherUserId.toLowerCase() === req.user.id.toLowerCase()) {
      return res.status(400).json({ success: false, message: 'You cannot create a chat with yourself' });
    }

    const participantIds = getParticipantIds(req.user.id, otherUserId);

    let chat = await Chat.findOne({
      isGroupChat: false,
      participants: { $all: participantIds, $size: 2 },
    })
      .populate('participants', 'name role email')
      .sort({ updatedAt: -1 });

    if (!chat) {
      chat = await Chat.create({
        participants: participantIds,
        messages: [],
        isGroupChat: false,
      });

      chat = await chat.populate('participants', 'name role email');
    }

    res.status(200).json({ success: true, chat });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Unable to create or fetch chat' });
  }
};

exports.getMyChats = async (req, res) => {
  try {
    const chats = await Chat.find({ participants: req.user.id })
      .populate('participants', 'name role email')
      .sort({ updatedAt: -1 });

    res.status(200).json({ success: true, chats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Unable to fetch chats' });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }

    const chat = await Chat.findById(chatId);

    if (!chat || !chat.participants.some((participant) => participant.toString() === req.user.id.toString())) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    chat.messages.push({ sender: req.user.id, text: text.trim(), sentAt: new Date() });
    chat.updatedAt = new Date();
    await chat.save();

    const populatedChat = await Chat.findById(chatId).populate('participants', 'name role email');

    res.status(200).json({ success: true, chat: populatedChat });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Unable to send message' });
  }
};

exports.getChatHistory = async (req, res) => {
  try {
    const { chatId } = req.params;
    const limit = Number(req.query.limit) || 50;
    const cursor = req.query.cursor || null;

    const chat = await Chat.findById(chatId);

    if (!chat || !chat.participants.some((participant) => participant.toString() === req.user.id.toString())) {
      return res.status(404).json({ success: false, message: 'Chat not found' });
    }

    const { messages: visibleMessages, nextCursor } = paginateMessages(chat.messages, limit, cursor);

    res.status(200).json({ success: true, messages: visibleMessages, nextCursor });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Unable to fetch chat history' });
  }
};

exports.paginateMessages = paginateMessages;
