if (!Auth.token()) window.location.href = "student-login.html";

const TOPICS = [
  {
    id: "private", emoji: "🔒", title: "Keep Your Private Info Private",
    summary: "Some things should stay between you and your family.",
    dos: [
      "Keep your full name, address, school name, phone number and passwords private.",
      "Use a nickname instead of your real name in games and apps.",
      "Ask a parent or trusted adult before you fill in any online form."
    ],
    donts: [
      "Don't post photos that show your home, school uniform or where you are right now.",
      "Don't share your Safety ID or PIN with anyone, not even a friend."
    ],
    help: "If you shared something you should not have, tell a trusted adult. You are not in trouble, and they can help fix it."
  },
  {
    id: "passwords", emoji: "🔑", title: "Strong Passwords",
    summary: "A good password keeps your accounts yours.",
    dos: [
      "Use a long password, like four random words and a number.",
      "Use a different password for every account.",
      "Change your password if you think someone knows it."
    ],
    donts: [
      "Don't use your name, birthday or 123456.",
      "Don't tell friends your password.",
      "Don't save passwords on a shared computer."
    ],
    help: "If someone got into your account, tell a trusted adult and change your password right away."
  },
  {
    id: "strangers", emoji: "🕵️", title: "Strangers Online",
    summary: "People online are not always who they say they are.",
    dos: [
      "Chat only with people you know in real life.",
      "Tell a trusted adult if someone you don't know messages you.",
      "Remember that anyone can pretend to be a kid online."
    ],
    donts: [
      "Don't agree to meet an online friend alone.",
      "Don't keep secrets that make you feel uncomfortable.",
      "Don't accept gifts or money from people you only know online."
    ],
    help: "If someone makes you feel scared or uncomfortable, or says \"don't tell your parents\", stop talking to them, keep the messages, and tell a trusted adult right away."
  },
  {
    id: "bullying", emoji: "💬", title: "Cyberbullying",
    summary: "Mean messages online are still hurtful. It is never your fault.",
    dos: [
      "Save screenshots of the mean messages.",
      "Block the person and report them on the app.",
      "Be kind and support someone who is being bullied."
    ],
    donts: [
      "Don't reply when you are angry.",
      "Don't forward, share or like mean posts.",
      "Don't blame yourself."
    ],
    help: "Tell a trusted adult. You can also call Child Helpline 1098, which is free, any time."
  },
  {
    id: "photos", emoji: "📸", title: "Sharing Photos and Videos",
    summary: "Once something is online, it can be very hard to take back.",
    dos: [
      "Ask yourself: \"Would I be okay if everyone saw this?\" before you post.",
      "Ask before you post a photo of someone else.",
      "Use privacy settings so only people you know can see your posts."
    ],
    donts: [
      "Don't send private or embarrassing photos to anyone, even someone you like or trust.",
      "Don't pressure anyone to send you pictures."
    ],
    help: "If someone asks for private photos, or threatens to share one, don't send anything. It is not your fault, even if you already sent one. Tell a trusted adult right away. They can report it at cybercrime.gov.in."
  },
  {
    id: "challenges", emoji: "⚠️", title: "Dangerous Online Challenges",
    summary: "Going viral is never worth getting hurt.",
    dos: [
      "Ask yourself: \"Could this hurt me or someone else?\"",
      "Say no, even if your friends are doing it.",
      "Tell an adult about any challenge that sounds dangerous."
    ],
    donts: [
      "Don't hold your breath, choke, or do anything that stops you breathing.",
      "Don't film risky stunts.",
      "Don't play with fire, chemicals or medicines."
    ],
    help: "If you or a friend got hurt, get an adult right away and call 112."
  },
  {
    id: "scams", emoji: "🎣", title: "Scams and Fake News",
    summary: "Some messages are tricks to steal your information.",
    dos: [
      "Be suspicious of \"You won a prize!\" messages.",
      "Check with an adult before you click a link or download an app.",
      "Check whether news comes from a trusted source."
    ],
    donts: [
      "Don't open strange links or attachments.",
      "Don't share OTP codes, bank details or card details.",
      "Don't believe something just because lots of people shared it."
    ],
    help: "If you clicked something strange, tell an adult. Telling early makes it easy to fix."
  },
  {
    id: "screen", emoji: "🌙", title: "Healthy Screen Time",
    summary: "Screens are fun, and so is the rest of life.",
    dos: [
      "Take a short break every hour: look away, stretch, drink water.",
      "Keep screens out of bedtime so you can sleep well.",
      "Spend time on things you love offline, like sports, hobbies and friends."
    ],
    donts: [
      "Don't compare your life to perfect-looking posts. They are not the whole story.",
      "Don't skip meals, sleep or homework for screens."
    ],
    help: "If screens make you feel sad or worried, or you can't stop, talk to someone you trust. You can also try \"How Am I Feeling Today?\" on your dashboard."
  }
];

const QUIZ = [
  {
    q: "Someone you only know online asks for your home address. What do you do?",
    options: ["Send it, they seem nice", "Don't share it and tell a trusted adult", "Send just the street name"],
    answer: 1,
    why: "Your address is private. Never share it with someone you only know online."
  },
  {
    q: "Which password is the strongest?",
    options: ["sam2012", "password123", "Blue-Tiger-Eats-7-Mangoes"],
    answer: 2,
    why: "Long passwords made of random words are hard to guess and easy to remember."
  },
  {
    q: "A classmate is being bullied in a group chat. What is the best thing to do?",
    options: ["Join in so you don't get bullied too", "Don't join in, be kind to them, and tell a trusted adult", "Ignore it completely"],
    answer: 1,
    why: "Standing up kindly and telling an adult can make a big difference."
  },
  {
    q: "A video challenge asks you to hold your breath until you faint. What do you do?",
    options: ["Try it with friends", "Skip it and tell an adult", "Try it alone, just once"],
    answer: 1,
    why: "Challenges that stop your breathing are very dangerous. Skipping them is the smart choice."
  },
  {
    q: "Someone online says: \"Don't tell your parents, it's our secret.\" What is that?",
    options: ["Normal and fine", "A red flag, so tell a trusted adult", "A fun game"],
    answer: 1,
    why: "Safe people never ask you to keep secrets from your family. Tell a trusted adult."
  },
  {
    q: "A message says \"You won a phone! Click here and enter your details.\" What do you do?",
    options: ["Click it quickly before it expires", "Don't click it, and show an adult", "Forward it to all your friends"],
    answer: 1,
    why: "Messages like this are usually scams that try to steal your information."
  }
];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function toast(text) {
  const t = document.getElementById("toast");
  t.textContent = text;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3200);
}

// ---------- Progress (saved on this device only) ----------
const KEY = "sg_guide_" + (Auth.user().id || "student");
function loadRead() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
function saveRead(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
}
let readList = loadRead();

const bar = document.getElementById("barFill");
const barText = document.getElementById("barText");
function updateProgress() {
  const n = readList.length;
  bar.style.width = Math.round((n / TOPICS.length) * 100) + "%";
  barText.textContent = n + " of " + TOPICS.length + " lessons read" + (n === TOPICS.length ? " 🎉 Great job!" : "");
}

// ---------- Lessons ----------
function makeList(title, items, cls) {
  const box = el("div", "box " + cls);
  box.appendChild(el("h4", "", title));
  const ul = document.createElement("ul");
  items.forEach(i => ul.appendChild(el("li", "", i)));
  box.appendChild(ul);
  return box;
}

const lessons = document.getElementById("lessons");
const searchBox = document.getElementById("search");

function renderLessons() {
  const q = searchBox.value.trim().toLowerCase();
  lessons.innerHTML = "";
  const shown = TOPICS.filter(t => !q || (t.title + " " + t.summary).toLowerCase().includes(q));

  if (shown.length === 0) {
    lessons.appendChild(el("div", "empty", "No lessons match. Try another word."));
    return;
  }

  shown.forEach(t => {
    const card = el("div", "lesson");

    const head = document.createElement("button");
    head.type = "button";
    head.className = "lesson-head";
    const info = el("div", "lesson-info");
    info.append(el("b", "", t.title), el("small", "", t.summary));
    const tick = el("span", "tick");
    head.append(el("span", "emoji", t.emoji), info, tick, el("span", "arrow", "▾"));
    head.addEventListener("click", () => card.classList.toggle("open"));

    const body = el("div", "lesson-body");
    body.appendChild(makeList("✅ Do", t.dos, "do"));
    body.appendChild(makeList("🚫 Don't", t.donts, "dont"));
    const help = el("div", "box help");
    help.append(el("h4", "", "💜 If this happens to you"), el("p", "", t.help));
    body.appendChild(help);

    const readBtn = document.createElement("button");
    readBtn.type = "button";
    readBtn.className = "btn btn-outline btn-small";
    function paint() {
      const done = readList.includes(t.id);
      readBtn.textContent = done ? "Marked as read ✓" : "Mark as read";
      tick.textContent = done ? "✅" : "";
    }
    readBtn.addEventListener("click", () => {
      readList = readList.includes(t.id) ? readList.filter(x => x !== t.id) : readList.concat(t.id);
      saveRead(readList);
      paint();
      updateProgress();
    });
    paint();
    body.appendChild(readBtn);

    card.append(head, body);
    lessons.appendChild(card);
  });
}
searchBox.addEventListener("input", renderLessons);

// ---------- Quiz ----------
const quizBox = document.getElementById("quiz");
const quizResult = document.getElementById("quizResult");
const retry = document.getElementById("retryQuiz");
let score = 0;
let answered = 0;

function renderQuiz() {
  quizBox.innerHTML = "";
  quizResult.classList.remove("show");
  retry.style.display = "none";
  score = 0;
  answered = 0;

  QUIZ.forEach((item, qi) => {
    const wrap = el("div", "quiz-q");
    wrap.appendChild(el("b", "", (qi + 1) + ". " + item.q));
    const opts = el("div", "quiz-opts");
    const fb = el("div", "quiz-fb");

    item.options.forEach((text, oi) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "quiz-opt";
      b.textContent = text;
      b.addEventListener("click", () => {
        if (wrap.dataset.done) return;
        wrap.dataset.done = "1";
        answered++;
        const right = oi === item.answer;
        if (right) score++;
        b.classList.add(right ? "right" : "wrong");
        if (!right) opts.children[item.answer].classList.add("right");
        fb.textContent = (right ? "Correct! " : "Not quite. ") + item.why;
        fb.classList.add("show");
        if (answered === QUIZ.length) showResult();
      });
      opts.appendChild(b);
    });

    wrap.append(opts, fb);
    quizBox.appendChild(wrap);
  });
}

function showResult() {
  quizResult.textContent = "You got " + score + " out of " + QUIZ.length + ". " +
    (score >= 5
      ? "Amazing! You know how to stay safe online. 🌟"
      : "Good try! Read the lessons above and have another go. 💜");
  quizResult.classList.add("show");
  retry.style.display = "inline-block";
}
retry.addEventListener("click", () => {
  renderQuiz();
  quizBox.scrollIntoView({ behavior: "smooth", block: "start" });
});

// ---------- Report button ----------
document.getElementById("reportBtn").addEventListener("click", async () => {
  if (!confirm("Do you want us to let a trusted adult know that something is wrong?")) return;
  try {
    await api("/api/safety/events", "POST", { kind: "report" });
    toast("Thank you for telling us. A trusted adult will be told.");
  } catch (err) {
    if (err.status === 401) { Auth.clear(); window.location.href = "student-login.html"; return; }
    toast(err.message);
  }
});

renderLessons();
renderQuiz();
updateProgress();