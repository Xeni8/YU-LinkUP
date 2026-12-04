/* <<entity>> ProjectListing (Deliverable 2 Diagram 1).
   Methods from the class diagram: checkEligibility, addMember, closeListing, getMemberIds. */
const repo = require("../repositories/ProjectRepository");
const enrollment = require("../repositories/EnrollmentGateway");
const { refuse, notFound } = require("../services/errors");

class ProjectListing {
  constructor(row) {
    Object.assign(this, row); // listing_id, section_id, title, description, member_limit, status, created_date
  }

  static find(listingId) {
    const row = repo.findListing(listingId);
    if (!row) throw notFound("Project Ping");
    return new ProjectListing(row);
  }

  getMemberIds() { return repo.activeMembers(this.listing_id).map((m) => m.student_id); }
  seatsTaken() { return repo.activeMembers(this.listing_id).length; }
  creatorId() { return repo.creatorId(this.listing_id); }
  isCreator(studentId) { return this.creatorId() === studentId; }

  // checkEligibility(studentId): EligibilityResult (Deliverable 2 Diagram 1 & Sequence Diagram Part 1)
  checkEligibility(studentId) {
    if (this.status !== "Open" || this.seatsTaken() >= this.member_limit) {
      return { eligible: false, reason: `This Project Ping is ${this.status} and not accepting requests.`, rule: "BR-ListingOpen" };
    }
    if (!enrollment.isEnrolled(studentId, this.section_id)) {
      return { eligible: false, reason: "You must be enrolled in this course section to join.", rule: "BR-Enrolled" };
    }
    if (this.getMemberIds().includes(studentId)) {
      return { eligible: false, reason: "You are already a member of this team.", rule: "BR-AlreadyMember" };
    }
    const otherTeam = repo.activeTeamInSection(studentId, this.section_id);
    if (otherTeam) {
      return { eligible: false, reason: `You are already on a team in this section ("${otherTeam.title}").`, rule: "BR-OneTeamPerSection" };
    }
    if (repo.hasPendingRequest(this.listing_id, studentId)) {
      return { eligible: false, reason: "You already have a pending request for this Project Ping.", rule: "BR-OnePendingRequest" };
    }
    return { eligible: true };
  }

  // addMember(studentId): True when this member fills the last seat
  addMember(studentId) {
    if (this.seatsTaken() >= this.member_limit) throw refuse("The team is already full", "BR-ListingFull");
    repo.addMembership(this.listing_id, studentId, "Member");
    return this.seatsTaken() >= this.member_limit;
  }

  // closeListing(): the team is full, so it stops taking requests
  closeListing() {
    this.status = "Full";
    repo.saveListing(this);
  }

  reopenListing() {
    this.status = "Open";
    repo.saveListing(this);
  }

  cancelListing() {
    this.status = "Cancelled";
    repo.saveListing(this);
  }


}
module.exports = ProjectListing;
