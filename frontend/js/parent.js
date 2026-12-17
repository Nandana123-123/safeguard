// Must be logged in
if (!Auth.token()) window.location.href = "parent-login.html";

const childArea = document.getElementById("childArea");
const modal = document.getElementById("addModal");
const msg = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

document.getElementById("parentName").textContent = Auth.user().full_name || "Parent";

function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2800);
}

function handleError(err) {
  if (err.status === 401) {
    Auth.clear();
    window.location.href = "parent-login.html";
    return;
  }
  toast(err.message);
}

// ---------- Show children ----------
function renderChildren(list) {
  document.getElementById("statTotal").textContent = list.length;
  document.getElementById("statConnected").textContent = list.filter(c => c.connected).length;
  childArea.innerHTML = "";

  if (list.length === 0) {
    childArea.innerHTML =
      '<div class="empty"><div class="big">🌱</div><p>No children added yet.<br>Click <b>Add Child</b> to create the first Safety ID.</p></div>';
    return;
  }

  const grid = document.createElement("div");
  grid.className = "child-list";

  list.forEach(c => {
    const card = document.createElement("div");
    card.className = "child-card";

    const top = document.createElement("div");
    top.className = "child-top";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = c.full_name.charAt(0).toUpperCase();
    const info = document.createElement("div");
    const name = document.createElement("h3");
    name.textContent = c.full_name;
    const age = document.createElement("span");
    age.textContent = "Age " + c.age;
    info.append(name, age);
    top.append(avatar, info);

    const idBox = document.createElement("div");
    idBox.className = "id-box";
    const idText = document.createElement("div");
    const small = document.createElement("small");
    small.textContent = "Student Safety ID";
    const code = document.createElement("code");
    code.textContent = c.safety_id;
    idText.append(small, code);
    const copyBtn = document.createElement("button");
    copyBtn.className = "btn btn-outline btn-small";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", () => copyId(c.safety_id));
    idBox.append(idText, copyBtn);

    const actions = document.createElement("div");
    actions.className = "child-actions";
    const badge = document.createElement("span");
    badge.className = "badge " + (c.connected ? "badge-ok" : "badge-wait");
    badge.textContent = c.connected ? "Connected" : "Not logged in yet";

    const reset = document.createElement("button");
    reset.className = "btn btn-outline btn-small";
    reset.textContent = "Reset PIN";
    reset.addEventListener("click", () => resetPin(c));

    const del = document.createElement("button");
    del.className = "btn btn-danger btn-small";
    del.textContent = "Delete";
    del.addEventListener("click", () => deleteChild(c));

    actions.append(badge, reset, del);

    card.append(top, idBox, actions);
    grid.appendChild(card);
  });
  childArea.appendChild(grid);
}

async function loadChildren() {
  try {
    const res = await api("/api/students");
    renderChildren(res.data);
  } catch (err) {
    childArea.innerHTML = '<div class="empty"><p>Could not load your children.</p></div>';
    handleError(err);
  }
}

// ---------- Copy ID ----------
async function copyId(id) {
  try {
    await navigator.clipboard.writeText(id);
    toast("Copied " + id);
  } catch {
    toast("Could not copy. Please select the ID and copy it by hand.");
  }
}

// ---------- Reset PIN ----------
async function resetPin(c) {
  if (!confirm("Reset " + c.full_name + "'s PIN?\n\nThey will need to create a new PIN, and Face Lock will be turned off until they set it up again.")) return;
  try {
    const res = await api("/api/students/" + c.id + "/reset-pin", "POST");
    toast(res.message);
    loadChildren();
  } catch (err) { handleError(err); }
}

// ---------- Delete ----------
async function deleteChild(c) {
  const ok = confirm(
    "Delete " + c.full_name + "'s profile?\n\nTheir Safety ID, mood records and alerts will be permanently deleted. This cannot be undone."
  );
  if (!ok) return;
  try {
    await api("/api/students/" + c.id, "DELETE");
    toast("Profile deleted.");
    loadChildren();
  } catch (err) { handleError(err); }
}

// ---------- Add child popup ----------
function openModal() {
  msg.className = "alert";
  document.getElementById("addForm").reset();
  modal.classList.add("open");
}
function closeModal() { modal.classList.remove("open"); }

document.getElementById("openAdd").addEventListener("click", openModal);
document.getElementById("cancelAdd").addEventListener("click", closeModal);
modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

function showMsg(text) { msg.textContent = text; msg.className = "alert show alert-error"; }

document.getElementById("addForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const full_name = document.getElementById("childName").value.trim();
  const age = parseInt(document.getElementById("childAge").value, 10);
  const consent = document.getElementById("childConsent").checked;

  if (full_name.length < 2) return showMsg("Please enter your child's name.");
  if (!age || age < 5 || age > 17) return showMsg("Age must be between 5 and 17.");
  if (!consent) return showMsg("Please tick the consent box.");

  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner"></span>Creating...';
  try {
    const res = await api("/api/students", "POST", { full_name, age, consent });
    closeModal();
    toast("Created! Safety ID: " + res.data.safety_id);
    loadChildren();
  } catch (err) {
    if (err.status === 401) return handleError(err);
    showMsg(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Create ID";
  }
});

// ---------- Logout ----------
document.getElementById("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", "POST"); } catch { /* ignore */ }
  Auth.clear();
  window.location.href = "parent-login.html";
});

// ---------- Alert numbers on the overview cards ----------
async function loadAlertCount() {
  try {
    const res = await api("/api/notifications");
    const open = res.data.filter(n => !n.acknowledged);
    document.getElementById("statAlerts").textContent = open.length;
    const box = document.getElementById("statStatus");
    if (open.some(n => n.level === "urgent")) {
      box.textContent = "Urgent: please check"; box.className = "value bad";
    } else if (open.some(n => n.level === "attention")) {
      box.textContent = "Needs attention"; box.className = "value warn";
    } else {
      box.textContent = "No active alerts"; box.className = "value good";
    }
  } catch (err) { /* the main list already handles login errors */ }
}

loadChildren();
loadAlertCount();