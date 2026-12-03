async function showConduct() {
  const info = await api("GET", "/api/conduct");
  if (info.accepted) { location.href = "/channels.html"; return; }

  const agree = h("input", { type: "checkbox", id: "agree" });
  const button = h("button", { className: "btn-primary", disabled: true, onClick: accept }, "Accept and continue");
  agree.addEventListener("change", () => { button.disabled = !agree.checked; });

  render(document.getElementById("conduct"),
    h("p", { className: "meta" }, `Version ${info.version} · published ${info.publishedDate}`),
    h("ol", { className: "rules" }, info.rules.map((rule) => h("li", null, rule))),
    h("label", { className: "check-row" }, agree, "I have read and accept the Code of Conduct."),
    button);
}

async function accept() {
  const ok = await attempt(() => api("POST", "/api/conduct/accept"));
  if (ok) location.href = "/channels.html";
}

showConduct();
