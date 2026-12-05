# YU Link Up

Prototype for the **Project Ping** team-recruitment and class-channel scenario (ITEC 4010 / Deliverable 3). Built with Node.js (`>=22.5`, using built-in `node:http`, `node:sqlite`, and `node:test`) and vanilla HTML/CSS/JS.

---

## Setup & Run Instructions

> **Prerequisite:** Node.js **22.5 or newer** (for `node:sqlite`).

1. **Install dependencies** (no external packages are required, as the project uses Node's built-in modules):
   ```powershell
   npm install
   ```

2. **(Optional) Reset and seed the database** with the mock students, course sections, class chats, and sample Project Pings:
   ```powershell
   npm run seed
   ```

3. **Start the server:**
   ```powershell
   npm start
   ```

4. **Test with two students at once:**
   - Open `http://localhost:3000` in your browser and sign in as one student (for example, **Ben Tran**).
   - Open a **second browser window** (e.g., an Incognito/Private window or a different browser) to `http://localhost:3000` and sign in as another student (for example, **Aston Barnes**).
   - From Ben Tran's window, go to **Class Channels → ITEC 3505 A** and click **Request to join** on *Case Study #2 Assignment*.
   - In Aston Barnes's window, check the **🔔** notification bell in the top bar, click the notification to open **My Pings**, and **Approve** or **Decline** the request.

5. **Run the automated tests:**
   ```powershell
   node --experimental-sqlite --no-warnings --test test/projectPing.test.js
   ```

---

## Folder Structure

| Path | Purpose |
| :--- | :--- |
| `controllers/` | Application use-case coordinators: `ProjectRequestController.js` (listings, join requests, approvals/declines, leaving/cancelling teams), `ChatController.js` (Code of Conduct & chat messaging), and `EnrollmentController.js` (course chat sync on login). |
| `entities/` | Domain entities enforcing business rules: `ProjectListing.js` (`checkEligibility`, `addMember`, `closeListing`, `reopenListing`, `cancelListing`) and `JoinRequest.js` (`approveRequest`, `declineRequest`, `withdraw`). |
| `repositories/` | SQLite data access: `ProjectRepository.js`, `ChatRepository.js`, and `EnrollmentGateway.js`. |
| `public/` | Static frontend pages and scripts: `login.html`, `conduct.html` / `conduct.js`, `channels.html` / `channels.js`, `mypings.html` / `mypings.js`, `requests.html` / `requests.js`, `teams.html` / `teams.js`, shared helpers/navbar/notifications (`common.js`, `chat.js`), and styles (`styles.css`, `chat.css`). |
| `services/` | Shared utilities: `errors.js` (domain/HTTP rule errors) and `notifier.js` (in-app notifications saved to SQLite). |
| `test/` | Automated integration tests in `projectPing.test.js` covering Code of Conduct enforcement, dropped-student approval refusal, team-fill + automatic `TeamChat` creation, listing/request lifecycle, and creator leave/handoff behavior. |
| Root files | `server.js` (HTTP server + static file serving), `router.js` (lightweight routing & cookie sessions), `routes.js` & `chatRoutes.js` (API endpoints), `db.js` (SQLite schema & transactions), `seed.js` (mock data seeder), `config.js` (port & DB path). |

---

## Implemented vs. Simulated

| Feature / Component | Status | Notes |
| :--- | :--- | :--- |
| **Class Channels chat** | **Implemented** | Enrolled students are automatically synced into section `CourseChat` channels on login and can send/receive messages. |
| **Project Pings** | **Implemented** | Students can post Project Pings, browse open/full listings in their sections, and leave or cancel groups they joined or created. |
| **Eligibility checks** | **Implemented** | Enforces Code of Conduct acceptance (`BR-CoC`), active section enrollment (`BR-Enrolled`), one team per section (`BR-OneTeamPerSection`), no duplicate pending requests (`BR-OnePendingRequest`), and open-seat limits (`BR-ListingOpen`). |
| **JoinRequest approvals / declines / withdrawals** | **Implemented** | Creators can approve or decline requests on **My Pings**; students can track and withdraw pending requests on **My Requests**; approving a student automatically withdraws their other pending requests in that section. |
| **Notifications** | **Implemented** | In-app notifications stored in SQLite (`notifications` table) and surfaced via the navbar **🔔** bell with unread count and deep links. |
| **Automatic TeamChat creation** | **Implemented** | Filling the final seat on a Project Ping closes the listing, declines remaining pending requests, creates a private `TeamChat` with all active members, and notifies the team. |
| **Passport York SSO** | **Simulated** | Replaced by a student picker on `login.html` with in-memory cookie sessions (`router.js`). |
| **YorkU Registrar course enrollments** | **Simulated** | Pre-seeded mock students, course sections, and `Enrolled` / `Dropped` statuses in `seed.js`, queried via `EnrollmentGateway.js`. |
