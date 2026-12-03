const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yulinkup-test-"));
process.env.DB_PATH = path.join(tmpDir, "test.db");

// Seed the isolated test database before loading controllers
require("../seed");

const { db } = require("../db");
const PRC = require("../controllers/ProjectRequestController");
const ChatController = require("../controllers/ChatController");
const ChatRepository = require("../repositories/ChatRepository");
const ProjectListing = require("../entities/ProjectListing");

const student = (id) => db.prepare("SELECT * FROM students WHERE student_id = ?").get(id);

test("Code of Conduct blocks unaccepted students and allows after acceptance", () => {
  assert.equal(ChatController.hasAcceptedCurrent(5), false);
  assert.throws(() => ChatController.requireConduct(5), { code: "CONDUCT_REQUIRED" });

  ChatController.acceptCodeOfConduct(5);
  assert.equal(ChatController.hasAcceptedCurrent(5), true);
  assert.doesNotThrow(() => ChatController.requireConduct(5));
});

test("Approving a dropped student (Noah, id 7) on Ping 1 is refused", () => {
  const madison = student(1);
  const noahReq = db.prepare("SELECT request_id FROM join_requests WHERE listing_id = 1 AND student_id = 7").get();
  assert.throws(() => PRC.processDecision(madison, noahReq.request_id, "approve"), {
    rule: "BR-x"
  });
});

test("Approving Ben (id 2) on Ping 2 fills the team, declines Jenna (id 8), and creates TeamChat with members", () => {
  const aston = student(4);
  const ben = student(2);
  const jenna = student(8);
  ChatController.acceptCodeOfConduct(jenna.student_id);

  const { requestId: benReqId } = PRC.submitJoinRequest(ben, 2, "I'd be happy to team up with you");
  PRC.submitJoinRequest(jenna, 2, "I'm free weekdays after 5 if that works!");

  const result = PRC.processDecision(aston, benReqId, "approve");

  assert.equal(result.status, "Approved");
  assert.equal(result.becameFull, true);
  assert.ok(result.chatId);

  const listing = ProjectListing.find(2);
  assert.equal(listing.status, "Full");

  const jennaReq = db.prepare("SELECT status FROM join_requests WHERE listing_id = 2 AND student_id = 8").get();
  assert.equal(jennaReq.status, "Declined");

  assert.equal(ChatRepository.isMember(result.chatId, 4), true);
  assert.equal(ChatRepository.isMember(result.chatId, 2), true);

  const msgs = ChatRepository.getMessages(result.chatId);
  assert.ok(msgs.some((m) => m.sender_id === null && m.content.includes("Team chat created")));
});

test("createListing + checkEligibility + submitJoinRequest + withdrawRequest end-to-end", () => {
  const chloe = student(3);
  const roger = student(5); // accepted Code of Conduct in test 1, enrolled in ITEC 4020 (section 4)

  const { listingId } = PRC.createListing(chloe, 4, "ITEC 4020 Web App", "Need 1 teammate", 2);
  const listing = ProjectListing.find(listingId);
  assert.equal(listing.checkEligibility(roger.student_id).eligible, true);

  // Classmates in section 4 (e.g., Roger) receive a bell notification; creator (Chloe) does not
  const rogerNotif = db.prepare("SELECT * FROM notifications WHERE student_id = ? ORDER BY notification_id DESC LIMIT 1").get(roger.student_id);
  assert.ok(rogerNotif && rogerNotif.text.includes("ITEC 4020 Web App"));
  assert.equal(rogerNotif.link, "/channels.html?section=4");

  const { requestId } = PRC.submitJoinRequest(roger, listingId, "I know Node.js!");
  assert.equal(listing.checkEligibility(roger.student_id).eligible, false);

  const withdrawn = PRC.withdrawRequest(roger, requestId);
  assert.equal(withdrawn.status, "Withdrawn");
});