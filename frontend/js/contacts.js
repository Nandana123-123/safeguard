if (!Auth.token()) window.location.href = "parent-login.html";

const list = document.getElementById("list");
const msg = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2800);
}
function showMsg(text) { msg.textContent = text; msg.className = "alert show alert-error"; }
function handleError(err) {
  if (err.status === 401) { Auth.clear(); window.location.href = "parent-login.html"; return; }
  toast(err.message);
}

function render(items) {
  list.innerHTML = "";
  if (items.length === 0) {
    list.innerHTML = '<div class="empty"><div class="big">🤝</div><p>No contacts yet. Add someone your child trusts.</p></div>';
    return;
  }
  items.forEach(c => {
    const row = document.createElement("div");
    row.className = "contact-row";

    const info = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = c.name;
    const rel = document.createElement("small");
    rel.textContent = " · " + c.relationship;
    const phone = document.createElement("div");
    const link = document.createElement("a");
    link.href = "tel:" + c.phone;
    link.textContent = c.phone;
    link.style.color = "var(--purple)";
    phone.appendChild(link);
    info.append(name, rel, phone);

    const right = document.createElement("div");
    if (c.is_emergency) {
      const b = document.createElement("span");
      b.className = "badge badge-urgent";
      b.textContent = "Emergency";
      b.style.marginRight = "10px";
      right.appendChild(b);
    }
    const del = document.createElement("button");
    del.className = "btn btn-danger btn-small";
    del.textContent = "Delete";
    del.addEventListener("click", async () => {
      if (!confirm("Delete " + c.name + " from your contacts?")) return;
      try {
        await api("/api/contacts/" + c.id, "DELETE");
        toast("Contact deleted.");
        load();
      } catch (err) { handleError(err); }
    });
    right.appendChild(del);

    row.append(info, right);
    list.appendChild(row);
  });
}

async function load() {
  try {
    const res = await api("/api/contacts");
    render(res.data);
  } catch (err) {
    list.innerHTML = '<div class="empty"><p>Could not load contacts.</p></div>';
    handleError(err);
  }
}

document.getElementById("contactForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("cName").value.trim();
  const relationship = document.getElementById("cRel").value.trim();
  const phone = document.getElementById("cPhone").value.replace(/\s/g, "");
  const is_emergency = document.getElementById("cEmergency").checked;

  if (name.length < 2) return showMsg("Please enter the contact's name.");
  if (relationship.length < 2) return showMsg("Please enter how they are related to your child.");
  if (!/^(\+91)?[6-9]\d{9}$/.test(phone)) return showMsg("Please enter a valid 10-digit mobile number.");

  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner"></span>Saving...';
  try {
    await api("/api/contacts", "POST", { name, relationship, phone, is_emergency });
    document.getElementById("contactForm").reset();
    msg.className = "alert";
    toast("Contact saved.");
    load();
  } catch (err) {
    if (err.status === 401) return handleError(err);
    showMsg(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Save Contact";
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", "POST"); } catch { /* ignore */ }
  Auth.clear();
  window.location.href = "parent-login.html";
});

load();