/* <<controller>> ChatController (Deliverable 2 Diagram 1 and 3). */
const chats = require("../repositories/ChatRepository");
const { transaction } = require("../db");
const { refuse, forbid, notFound } = require("../services/errors");

const ChatController = {
  createCourseChat: (section) =>
    chats.saveChat({ chatType: "CourseChat", name: `${section.course_code} ${section.section_code}`, sectionId: section.section_id }),

  // Code of Conduct (Deliverable 2 Diagram 3)
  hasAcceptedCurrent(studentId) {
    const current = chats.getCurrentCodeOfConduct();
    if (!current) return true;
    return chats.hasAcceptedConduct(studentId, current.version);
  },

  requireConduct(studentId) {
    if (!ChatController.hasAcceptedCurrent(studentId)) {
      throw forbid("Please accept the Code of Conduct first", "BR-CoC", "CONDUCT_REQUIRED");
    }
  },

  getConductStatus(studentId) {
    const current = chats.getCurrentCodeOfConduct();
    return {
      version: current.version,
      publishedDate: current.published_date,
      rules: JSON.parse(current.rules),
      accepted: chats.hasAcceptedConduct(studentId, current.version)
    };
  },

  acceptCodeOfConduct(studentId) {
    const current = chats.getCurrentCodeOfConduct();
    if (!current) throw notFound("Code of Conduct");
    chats.saveConductAcceptance(studentId, current.version);
    return { ok: true, version: current.version };
  },

  // Team Chat (Deliverable 2 Diagram 1)
  createTeamChat(listingId, memberIds, name, creatorId) {
    return transaction(() => {
      const chatId = chats.saveChat({ chatType: "TeamChat", name, listingId });
      for (const memberId of memberIds) {
        chats.addMember(chatId, memberId, memberId === creatorId ? "Owner" : "Member");
      }
      chats.addMessage(chatId, null, "Team chat created. Say hi to your team!");
      return chatId;
    });
  },

  addToTeamChat(chatId, studentId, name) {
    chats.addMember(chatId, studentId, "Member");
    chats.addMessage(chatId, null, `${name} joined the team.`);
  },

  removeFromTeamChat(chatId, studentId, name) {
    chats.removeMember(chatId, studentId);
    chats.addMessage(chatId, null, `${name} left the team.`);
  },

  // Chat messaging (Deliverable 2 Diagram 3)
  listAvailableChats(studentId) {
    ChatController.requireConduct(studentId);
    return chats.findChatsForStudent(studentId);
  },

  getMessages(studentId, chatId) {
    ChatController.requireConduct(studentId);
    const chat = chats.findChat(chatId);
    if (!chat) throw notFound("Chat");
    if (!chats.isMember(chat.chat_id, studentId)) throw forbid("You are not a member of this chat", "BR-Chat");
    return { chat, messages: chats.getMessages(chat.chat_id) };
  },

  sendMessage(studentId, chatId, content) {
    ChatController.requireConduct(studentId);
    const chat = chats.findChat(chatId);
    if (!chat) throw notFound("Chat");
    if (!chats.isMember(chat.chat_id, studentId)) throw forbid("You are not a member of this chat", "BR-Chat");
    if (chat.read_only) throw refuse("This chat is read-only", "BR-Chat");
    const trimmed = String(content || "").trim();
    if (!trimmed) throw refuse("Message cannot be empty", "FR-Chat");
    if (trimmed.length > 2000) throw refuse("Message is too long (max 2000 characters)", "FR-Chat");
    const messageId = chats.addMessage(chat.chat_id, studentId, trimmed);
    return { messageId };
  }
};

module.exports = ChatController;
