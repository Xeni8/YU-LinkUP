const { route, HttpError } = require("./router");
const { db } = require("./db");
const ChatController = require("./controllers/ChatController");
const PRC = require("./controllers/ProjectRequestController");
const repo = require("./repositories/ProjectRepository");

function requireLogin(req, res, next) {
  req.student = req.studentId && db.prepare("SELECT * FROM students WHERE student_id = ?").get(req.studentId);
  if (!req.student) throw new HttpError(401, "Please log in first", "LOGIN_REQUIRED");
  req.me = req.student.student_id;
  return next();
}

const get = (path, fn) => route("GET", path, requireLogin, (req, res) => res.json(fn(req)));
const post = (path, fn) => route("POST", path, requireLogin, (req, res) => res.json(fn(req) || { ok: true }));

get("/api/conduct", (req) => ChatController.getConductStatus(req.me));
post("/api/conduct/accept", (req) => ChatController.acceptCodeOfConduct(req.me));

get("/api/chats", (req) => ChatController.listAvailableChats(req.me));
get("/api/chats/:id/messages", (req) => ChatController.getMessages(req.me, req.params.id));
post("/api/chats/:id/messages", (req) => ChatController.sendMessage(req.me, req.params.id, req.body.content));

get("/api/my/teams", (req) => {
  ChatController.requireConduct(req.me);
  return repo.teamsForStudent(req.me).map((team) => ({ ...team, members: repo.activeMembers(team.listing_id) }));
});
post("/api/listings/:id/leave", (req) => PRC.leaveTeam(req.student, req.params.id));
