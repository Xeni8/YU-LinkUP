/* My Requests: student's submitted JoinRequests across all Project Pings. */
const board = document.getElementById("board");

async function load() {
  const requests = await api("GET", "/api/my/requests");
  renderBoard(board, ["Pending", "Approved", "Declined", "Withdrawn"], requests, (r) =>
    h("article", { className: "card" },
      h("h3", null, r.listing_title),
      h("p", { className: "meta" }, `${r.course_code} ${r.section_code} · Host: ${r.creator_name}`),
      h("p", { className: "meta" }, `${r.seats_taken} of ${r.member_limit} seats · ${formatTime(r.request_date)}`),
      r.message && h("p", { className: "desc" }, "“" + r.message + "”"),
      r.status === "Pending" && h("div", { className: "actions" },
        h("button", { className: "btn-delete", onClick: () => withdraw(r.request_id) }, "Withdraw")),
      r.status === "Approved" && r.is_member && h("div", { className: "actions" },
        h("a", { href: `/teams.html?listing=${r.listing_id}` }, "Open team chat →")))
  );
}

async function withdraw(requestId) {
  await attempt(async () => {
    await api("POST", `/api/requests/${requestId}/withdraw`);
    toast("Request withdrawn.", "ok");
  });
  load();
}

initPage().then(() => {
  load();
  setInterval(load, 10000);
});
