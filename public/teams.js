let me = null;
let selectedId = Number(new URLSearchParams(location.search).get("listing")) || null;
let stopChat = null;

const listBox = document.getElementById("list");
const detailBox = document.getElementById("detail");

async function load() {
  const teams = await api("GET", "/api/my/teams");
  if (!teams.length) {
    render(listBox, h("p", { className: "empty" }, "You are not on a team yet."));
    return render(detailBox, h("div", { className: "panel" }, "Post a Project Ping or request to join one from your class channel."));
  }
  if (!teams.some((t) => t.listing_id === selectedId)) selectedId = teams[0].listing_id;

  render(listBox, teams.map((t) =>
    h("button", { className: "side-item" + (t.listing_id === selectedId ? " selected" : ""), onClick: () => select(t.listing_id) },
      h("strong", null, t.title),
      h("div", { className: "actions" }, statusPill(t.status),
        h("span", { className: "small-label" }, `${t.course_code} ${t.section_code} · ${t.seats_taken}/${t.member_limit}`),
        t.chat_id && h("span", { className: "pill pill-open" }, "Chat open")))));

  showTeam(teams.find((t) => t.listing_id === selectedId));
}

function showTeam(team) {
  if (stopChat) stopChat();
  stopChat = null;
  const chatBox = h("div", { className: "team-chat" });
  render(detailBox,
    h("div", { className: "panel" },
      h("div", { className: "detail-head" },
        h("div", null, h("h2", null, team.title),
          h("p", { className: "meta" }, `${team.course_code} ${team.section_code} · ${team.seats_taken} of ${team.member_limit} seats filled`)),
        statusPill(team.status)),
      team.description && h("p", { className: "desc" }, team.description),
      h("div", { className: "members" }, team.members.map((m) =>
        h("span", { className: "chip" }, m.name + (m.student_id === me.id ? " (you)" : "") + (m.role === "Creator" ? " · creator" : "")))),
      h("div", { className: "actions" },
        h("button", { className: "btn-delete", onClick: () => leave(team) },
          team.my_role === "Creator" && team.members.length === 1 ? "Cancel & leave group" : "Leave team"))),
    chatBox);

  if (team.chat_id) {
    stopChat = chatPanel(chatBox, team.chat_id, me.id);
  } else {
    render(chatBox, h("div", { className: "panel" },
      h("p", { className: "note" }, `The team chat opens automatically once all ${team.member_limit} seats are filled (${team.member_limit - team.seats_taken} to go).`)));
  }
}

function select(id) {
  selectedId = id;
  history.replaceState(null, "", "?listing=" + id);
  load();
}

async function leave(team) {
  if (!confirm(`Leave "${team.title}"? You will lose access to its team chat.`)) return;
  await attempt(() => api("POST", `/api/listings/${team.listing_id}/leave`), "You left the team.");
  load();
}

initPage().then((student) => {
  me = student;
  load();
  setInterval(async () => {
    const teams = await api("GET", "/api/my/teams").catch(() => null);
    if (!teams) return;
    const current = teams.find((t) => t.listing_id === selectedId);
    if (current && current.chat_id && !stopChat) load();
  }, 10000);
});
