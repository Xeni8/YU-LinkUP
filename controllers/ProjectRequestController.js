/* <<controller>> ProjectRequestController (Deliverable 2 Diagram 1 and the interaction model).
   Coordinates the Project Ping scenario. The rules live in the ProjectListing and JoinRequest
   entities, and chat creation is passed to ChatController (Deliverable 2 Design Decision 1). */
const { transaction } = require("../db");
const { MIN_TEAM_SIZE } = require("../config");
const repo = require("../repositories/ProjectRepository");
const chats = require("../repositories/ChatRepository");
const enrollment = require("../repositories/EnrollmentGateway");
const ProjectListing = require("../entities/ProjectListing");
const JoinRequest = require("../entities/JoinRequest");
const ChatController = require("./ChatController");
const { refuse, forbid, notFound } = require("../services/errors");
const { notify, notifyMany } = require("../services/notifier");

const ProjectRequestController = {

  // postListing
  createListing(student, sectionId, title, description, limit) {
    ChatController.requireConduct(student.student_id);
    const secId = Number(sectionId);
    const section = enrollment.findSection(secId);
    if (!section) throw notFound("Course section");
    if (!enrollment.isEnrolled(student.student_id, secId)) {
      throw forbid("You must be enrolled in this course section to post a Project Ping", "BR-Enrolled");
    }
    const existingTeam = repo.activeTeamInSection(student.student_id, secId);
    if (existingTeam) {
      throw refuse(`You are already on a team in this section ("${existingTeam.title}")`, "BR-OneTeamPerSection");
    }
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle) throw refuse("Project Ping title is required", "FR-Listing");
    const memberLimit = Number(limit);
    if (!Number.isInteger(memberLimit) || memberLimit < MIN_TEAM_SIZE || memberLimit > section.max_group_size) {
      throw refuse(`Team size must be between ${MIN_TEAM_SIZE} and ${section.max_group_size} for ${section.course_code}`, "BR-GroupSize");
    }

    return transaction(() => {
      const listingId = repo.createListing({
        sectionId: secId,
        title: cleanTitle,
        description: String(description || "").trim(),
        memberLimit
      });
      repo.addMembership(listingId, student.student_id, "Creator");

      const courseChat = chats.findCourseChat(secId);
      if (courseChat) {
        chats.addMessage(courseChat.chat_id, null, `${student.name} posted a Project Ping: "${cleanTitle}" (team of ${memberLimit}).`);
      }
      const classmates = enrollment.getEnrolledStudentIds(secId).filter((id) => id !== student.student_id);
      notifyMany(
        classmates,
        `${student.name} posted a Project Ping in ${section.course_code} ${section.section_code}: "${cleanTitle}".`,
        `/channels.html?section=${secId}`
      );
      return { listingId };
    });
  },

 
  submitJoinRequest(student, listingId, message) {
    ChatController.requireConduct(student.student_id);
    const listing = ProjectListing.find(listingId);
    const check = listing.checkEligibility(student.student_id);
    if (!check.eligible) throw refuse(check.reason, check.rule);

    return transaction(() => {
      const requestId = repo.createRequest({
        listingId: listing.listing_id,
        studentId: student.student_id,
        message: String(message || "").trim()
      });
      notify(
        listing.creatorId(),
        `${student.name} requested to join "${listing.title}".`,
        `/mypings.html?listing=${listing.listing_id}`
      ); // notifyHost
      return { requestId, status: "Pending" };
    });
  },

  withdrawRequest(student, requestId) {
    ChatController.requireConduct(student.student_id);
    const request = JoinRequest.find(requestId);
    if (request.student_id !== student.student_id) throw forbid("You can only withdraw your own requests", "BR-OwnerOnly");
    return transaction(() => {
      const status = request.withdraw();
      const listing = ProjectListing.find(request.listing_id);
      notify(listing.creatorId(), `${student.name} withdrew their request for "${listing.title}".`, `/mypings.html?listing=${listing.listing_id}`);
      return { status };
    });
  },

  leaveTeam(student, listingId) {
    ChatController.requireConduct(student.student_id);
    const listing = ProjectListing.find(listingId);
    if (!listing.getMemberIds().includes(student.student_id)) {
      throw refuse("You are not an active member of this team.", "BR-NotMember");
    }
    const wasCreator = listing.isCreator(student.student_id);
    return transaction(() => {
      repo.leaveMembership(listing.listing_id, student.student_id);
      repo.withdrawApprovedRequest(listing.listing_id, student.student_id);
      const teamChat = chats.findTeamChat(listing.listing_id);
      if (teamChat) ChatController.removeFromTeamChat(teamChat.chat_id, student.student_id, student.name);

      const remaining = repo.activeMembers(listing.listing_id);
      if (wasCreator && remaining.length === 0) {
        listing.cancelListing();
        for (const pending of repo.pendingRequests(listing.listing_id)) {
          new JoinRequest(pending).declineRequest();
          notify(pending.student_id, `"${listing.title}" was cancelled by its creator.`, "/requests.html");
        }
        return { ok: true, cancelled: true };
      }

      if (wasCreator) {
        const nextCreator = remaining[0];
        repo.transferCreator(listing.listing_id, student.student_id, nextCreator.student_id);
        notify(nextCreator.student_id, `${student.name} left "${listing.title}". You are now the team creator.`, `/mypings.html?listing=${listing.listing_id}`);
      } else {
        notify(listing.creatorId(), `${student.name} left "${listing.title}".`, `/mypings.html?listing=${listing.listing_id}`);
      }

      if (listing.status === "Full" && listing.seatsTaken() < listing.member_limit) {
        listing.reopenListing();
      }
      return { ok: true, cancelled: false };
    });
  },

  processDecision(student, requestId, decision) {
    ChatController.requireConduct(student.student_id);
    const request = JoinRequest.find(requestId);
    const listing = ProjectListing.find(request.listing_id);
    if (!listing.isCreator(student.student_id)) throw forbid("Only the creator of this Project Ping can do that", "BR-x");

    if (decision === "decline") {
      return transaction(() => {
        request.declineRequest();
        notify(request.student_id, `Your request to join "${listing.title}" was declined.`, "/requests.html"); // notifyStudent
        return { status: "Declined", becameFull: false };
      });
    }
    if (decision !== "approve") throw refuse("Decision must be approve or decline", "FR-15");

    // double check what could have changed since the request was sent
    if (request.status !== "Pending") throw refuse(`Only Pending requests can be approved (this one is ${request.status})`, "BR-x");
    if (listing.status !== "Open") throw refuse(`The Project Ping is ${listing.status}, so no more students can be approved`, "BR-x");
    if (!enrollment.isEnrolled(request.student_id, listing.section_id)) {
      throw refuse("That student is no longer enrolled in this section. Decline the request instead.", "BR-x");
    }
    const otherTeam = repo.activeTeamInSection(request.student_id, listing.section_id);
    if (otherTeam) throw refuse(`That student already joined another team in this section ("${otherTeam.title}")`, "BR-x");

    return transaction(() => {
      const name = repo.studentName(request.student_id);
      const full = listing.addMember(request.student_id); // full 
      request.approveRequest();                           // status
      notify(request.student_id, `You were approved to join "${listing.title}".`, `/teams.html?listing=${listing.listing_id}`);

      // Their other pending requests in this section are withdrawn
      for (const other of repo.pendingRequestsInSection(request.student_id, listing.section_id, listing.listing_id)) {
        new JoinRequest(other).withdraw();
        notify(repo.creatorId(other.listing_id), `${name}'s request was withdrawn because they joined another team.`, `/mypings.html?listing=${other.listing_id}`);
      }
      // A seat was refilled after someone left, so the team chat already exists
      const existingChat = chats.findTeamChat(listing.listing_id);
      if (existingChat) ChatController.addToTeamChat(existingChat.chat_id, request.student_id, name);
      if (!full) return { status: "Approved", becameFull: false };

      // Team now full. Send notifications to all members
      listing.closeListing();
      for (const pending of repo.pendingRequests(listing.listing_id)) {
        new JoinRequest(pending).declineRequest();
        notify(pending.student_id, `"${listing.title}" is now full, so your request was declined.`, "/requests.html");
      }
      const memberIds = listing.getMemberIds();
      const chatId = existingChat ? existingChat.chat_id
        : ChatController.createTeamChat(listing.listing_id, memberIds, listing.title, listing.creatorId());
      notifyMany(memberIds, `Your team "${listing.title}" is full. The team chat is open.`, `/teams.html?listing=${listing.listing_id}`); // notifyTeamChatCreated
      return { status: "Approved", becameFull: true, chatId };
    });
  },

  // Everything the creator's request board shows
  board(student, listingId) {
    const listing = ProjectListing.find(listingId);
    if (!listing.isCreator(student.student_id)) throw forbid("Only the creator of this Project Ping can do that", "BR-x");
    const section = enrollment.findSection(listing.section_id);
    return {
      listing: { ...listing, course_code: section.course_code, section_code: section.section_code, seats_taken: listing.seatsTaken() },
      members: repo.activeMembers(listing.listing_id),
      requests: repo.requestsFor(listing.listing_id).map((r) => ({ ...r, still_enrolled: enrollment.isEnrolled(r.student_id, listing.section_id) }))
    };
  }
};

module.exports = ProjectRequestController;
