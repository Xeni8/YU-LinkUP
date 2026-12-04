/* Class Channels: CourseChat + browsing/creating Project Pings + submitting JoinRequests. */
let me = null;
let channels = [];
let selectedSectionId = Number(new URLSearchParams(location.search).get("section")) || null;
const draftIntros = new Map();

const sectionSelect = document.getElementById("sectionSelect");
const messagesBox = document.getElementById("messages");
const listingsBox = document.getElementById("listings");
const pingFormBox = document.getElementById("pingFormBox");
const chatTitle = document.getElementById("chatTitle");

function currentChannel() {
  return channels.find((c) => c.section_id === selectedSectionId) || channels[0] || null;
}

async function loadChannels() {
  channels = await api("GET", "/api/channels");
  if (!channels.length) {
    render(sectionSelect, h("option", { value: "" }, "No active enrollments"));
    return;
  }
  if (!channels.some((c) => c.section_id === selectedSectionId)) {
    selectedSectionId = channels[0].section_id;
  }
  render(sectionSelect, channels.map((c) =>
    h("option", { value: c.section_id, selected: c.section_id === selectedSectionId },
      `${c.course_code} ${c.section_code} — ${c.title}`)
  ));
  await loadSectionContent();
}

async function loadSectionContent() {
  const ch = currentChannel();
  if (!ch) return;
  chatTitle.textContent = `${ch.course_code} ${ch.section_code} Chat`;
  renderPingForm(ch);
  await Promise.all([loadMessages(ch.chat_id), loadListings(ch.section_id)]);
}

function renderPingForm(ch) {
  if (ch.active_team) {
    render(pingFormBox,
      h("h2", { className: "subhead" }, "Post a Project Ping"),
      h("p", { className: "note" }, `You are already on "${ch.active_team.title}" in this section.`));
    return;
  }
  const titleInput = h("input", { placeholder: "e.g., Looking for 2 teammates for term project", required: true });
  const descInput = h("input", { placeholder: "Skills needed, meeting times, etc." });
  const limitInput = h("input", { type: "number", min: 2, max: ch.max_group_size, value: ch.max_group_size });

  render(pingFormBox,
    h("form", {
      className: "ping-form",
      onSubmit: async (e) => {
        e.preventDefault();
        const ok = await attempt(async () => {
          await api("POST", "/api/listings", {
            sectionId: ch.section_id,
            title: titleInput.value,
            description: descInput.value,
            memberLimit: Number(limitInput.value)
          });
        }, "Project Ping posted!");
        if (ok) await loadChannels();
      }
    },
    h("h2", null, "Post a Project Ping"),
    h("label", null, "Title", titleInput),
    h("label", null, "Description", descInput),
    h("label", null, `Team size (max ${ch.max_group_size})`, limitInput),
    h("button", { className: "btn-primary", type: "submit" }, "Post Ping")));
}


async function loadMessages(chatId) {
  if (!chatId) return render(messagesBox, h("p", { className: "empty" }, "No chat available."));
  const { messages } = await api("GET", `/api/chats/${chatId}/messages`);
  const atBottom = messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight < 40;
  render(messagesBox, messages.length
    ? messages.map((m) => {
        if (!m.sender_id) return h("div", { className: "msg system" }, m.content);
        const mine = m.sender_id === me.id;
        return h("div", { className: "msg" + (mine ? " mine" : "") },
          h("small", null, `${mine ? "You" : m.sender_name} · ${formatTime(m.sent_at)}`),
          m.content);
      })
    : h("p", { className: "empty" }, "No messages yet. Say hi!"));
  if (atBottom) messagesBox.scrollTop = messagesBox.scrollHeight;
}

async function loadListings(sectionId) {
  const listings = await api("GET", `/api/sections/${sectionId}/listings`);
  if (!listings.length) {
    return render(listingsBox, h("p", { className: "empty" }, "No Project Pings in this section yet."));
  }
  render(listingsBox, listings.map((l) => {
    const pct = Math.round((l.seats_taken / l.member_limit) * 100);
    const msgInput = h("input", {
      placeholder: "Optional intro message...",
      value: draftIntros.get(l.listing_id) || "",
      onInput: (e) => draftIntros.set(l.listing_id, e.target.value)
    });
    let actionEl;
    if (l.is_creator) {
      actionEl = h("a", { href: `/mypings.html?listing=${l.listing_id}` }, "Manage requests →");
    } else if (l.has_pending) {
      actionEl = h("span", { className: "pill pill-pending" }, "Request pending");
    } else if (l.in_section_team) {
      actionEl = h("span", { className: "small-label" }, "Already on a team in this section");
    } else if (l.status !== "Open") {
      actionEl = h("span", { className: "small-label" }, "Team is full");
    } else {
      actionEl = h("form", {
        className: "actions",
        onSubmit: async (e) => {
          e.preventDefault();
          const ok = await attempt(async () => {
            await api("POST", `/api/listings/${l.listing_id}/requests`, { message: msgInput.value });
            draftIntros.delete(l.listing_id);
          }, "Join request sent!");
          if (ok) await loadListings(sectionId);
        }
      }, msgInput, h("button", { className: "btn-small-primary", type: "submit" }, "Request to join"));
    }

    return h("article", { className: "card" },
      h("div", { className: "card-top" }, h("h3", null, l.title), statusPill(l.status)),
      h("p", { className: "meta" }, `Posted by ${l.creator_name}`),
      l.description && h("p", { className: "desc" }, l.description),
      h("div", { className: "seats" },
        `${l.seats_taken} of ${l.member_limit} seats filled`,
        h("div", { className: "seats-bar" }, h("span", { style: `width:${pct}%` }))),
      actionEl);
  }));
}

sectionSelect.addEventListener("change", () => {
  selectedSectionId = Number(sectionSelect.value);
  history.replaceState(null, "", "?section=" + selectedSectionId);
  loadSectionContent();
});

document.getElementById("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ch = currentChannel();
  const input = document.getElementById("chatInput");
  if (!ch || !ch.chat_id) return;
  const ok = await attempt(async () => {
    await api("POST", `/api/chats/${ch.chat_id}/messages`, { content: input.value });
    input.value = "";
  });
  if (ok) await loadMessages(ch.chat_id);
});

initPage().then((user) => {
  me = user;
  loadChannels();
  setInterval(async () => {
    const ch = currentChannel();
    if (!ch) return;
    loadMessages(ch.chat_id);
    if (!listingsBox.contains(document.activeElement)) {
      loadListings(ch.section_id);
    }
    try {
      const fresh = await api("GET", "/api/channels");
      const updated = fresh.find((c) => c.section_id === ch.section_id);
      if (updated && Boolean(updated.active_team) !== Boolean(ch.active_team)) {
        channels = fresh;
        renderPingForm(updated);
      }
    } catch (_) { /* ignore background polling errors */ }
  }, 5000);
});