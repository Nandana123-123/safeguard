// Shared Face Lock helper. Used by the login pages and the Face Lock page.
(function () {
  function b64urlToBuf(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
    const bin = atob(s + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function bufToB64url(buf) {
    const bytes = new Uint8Array(buf);
    let s = "";
    bytes.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function prepCreate(o) {
    o.challenge = b64urlToBuf(o.challenge);
    o.user.id = b64urlToBuf(o.user.id);
    (o.excludeCredentials || []).forEach(c => { c.id = b64urlToBuf(c.id); });
    return o;
  }
  function prepGet(o) {
    o.challenge = b64urlToBuf(o.challenge);
    (o.allowCredentials || []).forEach(c => { c.id = b64urlToBuf(c.id); });
    return o;
  }

  function credToJSON(cred) {
    const r = cred.response;
    const out = {
      id: cred.id,
      rawId: bufToB64url(cred.rawId),
      type: cred.type,
      clientExtensionResults: {},
      response: { clientDataJSON: bufToB64url(r.clientDataJSON) }
    };
    if (cred.authenticatorAttachment) out.authenticatorAttachment = cred.authenticatorAttachment;
    if (r.attestationObject) {
      out.response.attestationObject = bufToB64url(r.attestationObject);
      if (r.getTransports) out.response.transports = r.getTransports();
    } else {
      out.response.authenticatorData = bufToB64url(r.authenticatorData);
      out.response.signature = bufToB64url(r.signature);
      if (r.userHandle) out.response.userHandle = bufToB64url(r.userHandle);
    }
    return out;
  }

  async function supported() {
    if (!window.PublicKeyCredential || !navigator.credentials) return false;
    try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
    catch { return false; }
  }

  function friendly(err) {
    switch (err && err.name) {
      case "NotAllowedError": return "Face Lock was cancelled or timed out. Please try again.";
      case "SecurityError": return "Face Lock needs a secure address. Please open the site at http://localhost:8000 (not 127.0.0.1), or use the https website.";
      case "InvalidStateError": return "Face Lock is already set up on this device.";
      case "NotSupportedError": return "This device does not support Face Lock.";
      default: return (err && err.message) || "Face Lock did not work. Please try again.";
    }
  }

  async function register(deviceName) {
    const start = await api("/api/passkeys/register/options", "POST");
    const cred = await navigator.credentials.create({ publicKey: prepCreate(start.data.options) });
    return api("/api/passkeys/register/verify", "POST", {
      challenge_id: start.data.challenge_id,
      credential: credToJSON(cred),
      device_name: deviceName
    });
  }

  async function loginParent() {
    const start = await api("/api/passkeys/login/parent/options", "POST");
    const cred = await navigator.credentials.get({ publicKey: prepGet(start.data.options) });
    return api("/api/passkeys/login/parent/verify", "POST", {
      challenge_id: start.data.challenge_id,
      credential: credToJSON(cred)
    });
  }

  async function loginStudent(safetyId) {
    const start = await api("/api/passkeys/login/student/options", "POST", { safety_id: safetyId });
    const cred = await navigator.credentials.get({ publicKey: prepGet(start.data.options) });
    return api("/api/passkeys/login/student/verify", "POST", {
      safety_id: safetyId,
      challenge_id: start.data.challenge_id,
      credential: credToJSON(cred)
    });
  }

  window.Passkey = { supported, friendly, register, loginParent, loginStudent };

  // ---- Wire up the "Face Lock" button on the login pages ----
  const box = document.getElementById("faceBox");
  const btn = document.getElementById("faceLoginBtn");
  if (box && btn) {
    const msg = document.getElementById("message");
    const role = btn.dataset.role;
    const show = (text) => { msg.textContent = text; msg.className = "alert show alert-error"; };

    supported().then(ok => { if (ok) box.style.display = "block"; });

    btn.addEventListener("click", async () => {
      let safetyId = "";
      if (role === "student") {
        safetyId = document.getElementById("safetyId").value.trim().toUpperCase();
        if (!/^SG-[A-Z0-9]{6}$/.test(safetyId)) return show("Please type your Safety ID first, like SG-K7M2QX.");
      }
      btn.disabled = true;
      const old = btn.textContent;
      btn.innerHTML = '<span class="spinner" style="border-color:rgba(139,109,240,.3);border-top-color:#8b6df0"></span>Waiting for your device...';
      try {
        const res = role === "student" ? await loginStudent(safetyId) : await loginParent();
        Auth.save(res.data.access_token, res.data.user);
        window.location.href = role === "student" ? "student-dashboard.html" : "parent-dashboard.html";
      } catch (err) {
        show(friendly(err));
        btn.disabled = false;
        btn.textContent = old;
      }
    });
  }
})();