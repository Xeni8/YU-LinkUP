/* <<interface>> ChatRepository (Deliverable 2 Diagram 3): findCourseChat, saveChat and chat memberships.
  Currently only what login, seed.js and processDecision need. */
const { db } = require("../db");

const one = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);

const ChatRepository = {
  findChat: (chatId) => one("SELECT * FROM chats WHERE chat_id = ?", Number(chatId)),
  findCourseChat: (sectionId) => one("SELECT * FROM chats WHERE chat_type = 'CourseChat' AND section_id = ?", sectionId),
  findTeamChat: (listingId) => one("SELECT * FROM chats WHERE chat_type = 'TeamChat' AND listing_id = ?", listingId),

  findChatsForStudent: (studentId) => all(`
    SELECT c.*, cm.role AS my_role, cs.course_code, cs.section_code, cs.title AS section_title
    FROM chat_memberships cm
    JOIN chats c ON c.chat_id = cm.chat_id
    LEFT JOIN course_sections cs ON cs.section_id = c.section_id
    WHERE cm.student_id = ?
    ORDER BY c.chat_type, cs.course_code, c.chat_id`, studentId),

  // saveChat(chat): creates a chat and returns its id
  saveChat: ({ chatType, name, sectionId = null, listingId = null }) => Number(run(
    "INSERT INTO chats (chat_type, name, section_id, listing_id) VALUES (?, ?, ?, ?)", chatType, name, sectionId, listingId).lastInsertRowid),

  // Chat Membership
  isMember: (chatId, studentId) =>
    !!one("SELECT 1 FROM chat_memberships WHERE chat_id = ? AND student_id = ?", Number(chatId), studentId),
  addMember: (chatId, studentId, role = "Member") =>
    run("INSERT OR IGNORE INTO chat_memberships (chat_id, student_id, role) VALUES (?, ?, ?)", chatId, studentId, role),
  removeMember: (chatId, studentId) => run("DELETE FROM chat_memberships WHERE chat_id = ? AND student_id = ?", chatId, studentId),

  // Messages
  getMessages: (chatId) => all(`
    SELECT m.message_id, m.chat_id, m.sender_id, m.content, m.sent_at, m.edited_at, m.deleted,
           st.name AS sender_name
    FROM messages m
    LEFT JOIN students st ON st.student_id = m.sender_id
    WHERE m.chat_id = ? AND m.deleted = 0
    ORDER BY m.message_id`, Number(chatId)),
  addMessage: (chatId, senderId, content) => Number(run(
    "INSERT INTO messages (chat_id, sender_id, content) VALUES (?, ?, ?)", Number(chatId), senderId, content).lastInsertRowid),

  // Code of Conduct
  getCurrentCodeOfConduct: () =>
    one("SELECT * FROM code_of_conduct ORDER BY published_date DESC, version DESC LIMIT 1"),
  hasAcceptedConduct: (studentId, version) =>
    !!one("SELECT 1 FROM conduct_acceptances WHERE student_id = ? AND version = ?", studentId, version),
  saveConductAcceptance: (studentId, version) =>
    run("INSERT OR IGNORE INTO conduct_acceptances (student_id, version) VALUES (?, ?)", studentId, version)
};

module.exports = ChatRepository; 