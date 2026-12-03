function chatPanel(container, chatId, myId) {
  const list = h("div", { className: "chat-messages" });
  const input = h("input", { placeholder: "Write a message…", maxlength: "2000", autocomplete: "off" });
  const sendButton = h("button", { className: "btn-small-primary", type: "submit" }, "Send");
  const form = h("form", { className: "chat-form" }, input, sendButton);
  render(container, h("div", { className: "chat" }, list, form));

  let lastSeen = null;

  function drawMessages(messages) {
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    render(list, messages.map((m) => {
      if (m.sender_id === null) return h("div", { className: "msg system" }, m.content);
      const mine = m.sender_id === myId;
      return h("div", { className: "msg" + (mine ? " mine" : "") },
        h("small", null, (mine ? "You" : m.sender_name) + " · " + formatTime(m.sent_at)),
        m.content);
    }));
    if (atBottom) list.scrollTop = list.scrollHeight;
  }

  async function refresh() {
    try {
      const { chat, messages } = await api("GET", `/api/chats/${chatId}/messages`);
      const newest = messages.length ? messages[messages.length - 1].message_id : 0;
      if (newest !== lastSeen) {
        drawMessages(messages);
        lastSeen = newest;
      }
      input.disabled = sendButton.disabled = !!chat.read_only;
      if (chat.read_only) input.placeholder = "This chat is read-only";
    } catch (err) {
      toast(err.message);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const content = input.value.trim();
    if (!content) return;
    const sent = await attempt(() => api("POST", `/api/chats/${chatId}/messages`, { content }));
    if (sent) {
      input.value = "";
      lastSeen = null;
      await refresh();
      list.scrollTop = list.scrollHeight;
    }
  });

  refresh().then(() => { list.scrollTop = list.scrollHeight; });
  const timer = setInterval(refresh, 3000);
  return () => clearInterval(timer);
}
