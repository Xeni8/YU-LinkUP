/* <<interface>> ProjectRepository (Deliverable 2 Diagram 1): findListing, findRequest, saveListing, saveRequest,
   plus the queries the pages need. The SQL for listings, memberships and requests is here. */
const { db } = require("../db");

const one = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);

// Reused SQL for a listing "l"
const SEATS = "(SELECT COUNT(*) FROM team_memberships x WHERE x.listing_id = l.listing_id AND x.status = 'Active') AS seats_taken";
const CREATOR = `JOIN team_memberships c ON c.listing_id = l.listing_id AND c.role = 'Creator'
                 JOIN students cs ON cs.student_id = c.student_id`;
const SECTION = "JOIN course_sections s ON s.section_id = l.section_id";

const ProjectRepository = {
  studentName: (id) => (one("SELECT name FROM students WHERE student_id = ?", id) || { name: "A student" }).name,

  // Project Listing
  findListing: (id) => one("SELECT * FROM project_listings WHERE listing_id = ?", Number(id)),
  createListing: ({ sectionId, title, description, memberLimit }) => Number(run(
    "INSERT INTO project_listings (section_id, title, description, member_limit) VALUES (?, ?, ?, ?)",
    sectionId, title, description || "", memberLimit).lastInsertRowid),
  saveListing: (listing) => run("UPDATE project_listings SET status = ? WHERE listing_id = ?", listing.status, listing.listing_id),

  //TeamMembership (creator is the row with role = 'Creator')
  activeMembers: (listingId) => all(`
    SELECT m.student_id, m.role, st.name FROM team_memberships m JOIN students st ON st.student_id = m.student_id
    WHERE m.listing_id = ? AND m.status = 'Active' ORDER BY m.role = 'Member', m.membership_id`, listingId),
  creatorId: (listingId) => (one("SELECT student_id FROM team_memberships WHERE listing_id = ? AND role = 'Creator'", listingId) || {}).student_id,
  addMembership: (listingId, studentId, role) =>
    run("INSERT INTO team_memberships (listing_id, student_id, role) VALUES (?, ?, ?)", listingId, studentId, role),
  leaveMembership: (listingId, studentId) =>
    run("UPDATE team_memberships SET status = 'Left', left_date = datetime('now') WHERE listing_id = ? AND student_id = ? AND status = 'Active'",
      listingId, studentId),
  transferCreator: (listingId, fromStudentId, toStudentId) => {
    run("UPDATE team_memberships SET role = 'Member' WHERE listing_id = ? AND student_id = ?", listingId, fromStudentId);
    run("UPDATE team_memberships SET role = 'Creator' WHERE listing_id = ? AND student_id = ? AND status = 'Active'", listingId, toStudentId);
  },
  withdrawApprovedRequest: (listingId, studentId) =>
    run("UPDATE join_requests SET status = 'Withdrawn', decided_date = datetime('now') WHERE listing_id = ? AND student_id = ? AND status = 'Approved'",
      listingId, studentId),

  // Student's active team in this section, if any
  activeTeamInSection: (studentId, sectionId) => one(`
    SELECT l.listing_id, l.title FROM team_memberships m JOIN project_listings l ON l.listing_id = m.listing_id
    WHERE m.student_id = ? AND m.status = 'Active' AND l.section_id = ? AND l.status IN ('Open', 'Full', 'Closed')`, studentId, sectionId),

  //Join Request
  findRequest: (id) => one("SELECT * FROM join_requests WHERE request_id = ?", Number(id)),
  createRequest: ({ listingId, studentId, message }) => Number(run(
    "INSERT INTO join_requests (listing_id, student_id, message) VALUES (?, ?, ?)",
    listingId, studentId, message || "").lastInsertRowid),
  hasPendingRequest: (listingId, studentId) =>
    !!one("SELECT 1 FROM join_requests WHERE listing_id = ? AND student_id = ? AND status = 'Pending'", listingId, studentId),
  saveRequest: (request) => run("UPDATE join_requests SET status = ?, decided_date = datetime('now') WHERE request_id = ?",
    request.status, request.request_id),
  pendingRequests: (listingId) => all("SELECT * FROM join_requests WHERE listing_id = ? AND status = 'Pending'", listingId),

  // Student's other pending requests in the same section
  pendingRequestsInSection: (studentId, sectionId, exceptListingId) => all(`
    SELECT r.* FROM join_requests r JOIN project_listings l ON l.listing_id = r.listing_id
    WHERE r.student_id = ? AND r.status = 'Pending' AND l.section_id = ? AND l.listing_id != ?`, studentId, sectionId, exceptListingId),

  // Queries for the pages
  // Class channels: open pings in a section
  listingsInSection: (sectionId) => all(`
    SELECT l.listing_id, l.section_id, l.title, l.description, l.member_limit, l.status, l.created_date,
           cs.student_id AS creator_id, cs.name AS creator_name, ${SEATS}
    FROM project_listings l ${CREATOR}
    WHERE l.section_id = ? AND l.status IN ('Open', 'Full')
    ORDER BY l.status = 'Full', l.listing_id DESC`, Number(sectionId)),

  // My Pings
  listingsCreatedBy: (studentId) => all(`
    SELECT l.listing_id, l.title, l.status, l.member_limit, s.course_code, s.section_code, ${SEATS},
      (SELECT COUNT(*) FROM join_requests r WHERE r.listing_id = l.listing_id AND r.status = 'Pending') AS pending_count
    FROM project_listings l ${CREATOR} ${SECTION} WHERE c.student_id = ? ORDER BY l.listing_id DESC`, studentId),

  // My Requests
  requestsByStudent: (studentId) => all(`
    SELECT r.request_id, r.listing_id, r.message, r.request_date, r.status, r.decided_date,
           l.title AS listing_title, l.status AS listing_status, l.member_limit,
           s.course_code, s.section_code, cs.name AS creator_name, ${SEATS},
           EXISTS(SELECT 1 FROM team_memberships m WHERE m.listing_id = l.listing_id AND m.student_id = r.student_id AND m.status = 'Active') AS is_member
    FROM join_requests r
    JOIN project_listings l ON l.listing_id = r.listing_id
    ${CREATOR} ${SECTION}
    WHERE r.student_id = ?
    ORDER BY r.request_id DESC`, studentId),

  // My Teams
  teamsForStudent: (studentId) => all(`
    SELECT l.listing_id, l.title, l.description, l.status, l.member_limit, m.role AS my_role,
           s.course_code, s.section_code, ${SEATS},
           (SELECT ch.chat_id FROM chats ch WHERE ch.chat_type = 'TeamChat' AND ch.listing_id = l.listing_id) AS chat_id
    FROM team_memberships m
    JOIN project_listings l ON l.listing_id = m.listing_id
    ${SECTION}
    WHERE m.student_id = ? AND m.status = 'Active' AND l.status IN ('Open', 'Full', 'Closed')
    ORDER BY l.listing_id DESC`, studentId),

  // Creator's request board
  requestsFor: (listingId) => all(`
    SELECT r.request_id, r.status, r.message, r.request_date, r.student_id, st.name AS student_name
    FROM join_requests r JOIN students st ON st.student_id = r.student_id WHERE r.listing_id = ? ORDER BY r.request_id`, listingId)
};

module.exports = ProjectRepository;
