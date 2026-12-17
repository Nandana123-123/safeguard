// SAFEGUARD on-device safety check.
// The text is checked HERE, inside the browser. It is never saved and never sent anywhere.
// Only a category and a level (attention or urgent) can leave this file.

function sgNorm(text) {
  return String(text)
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SG_EDU = [
  /\bwhat (is|are|does)\b/, /\bmeaning of\b/, /\bdefinition\b/, /\bdefine\b/,
  /\bessay\b/, /\bproject\b/, /\bhomework\b/, /\bassignment\b/,
  /\bfor (school|class)\b/, /\bresearch\b/, /\bstatistics\b/, /\bhistory of\b/,
  /\bnews\b/, /\bdocumentary\b/, /\bawareness\b/, /\bprevention\b/,
  /\bhow to (help|stop|report|deal with|prevent)\b/,
  /\bhelp(ing)? (a |my )?(friend|classmate)\b/, /\bhelpline\b/
];

const SG_URGENT_PERSONAL = [
  /\bkill(ing)? myself\b/, /\bend(ing)? my (own )?life\b/,
  /\bi (want|wanna|wish|need) to die\b/,
  /\bi (do not|dont) want to (live|be alive|be here)\b/,
  /\b(going to|gonna|about to) (kill|hurt|harm) myself\b/,
  /\b(no|not any) reason to (live|go on)\b/,
  /\bbetter off without me\b/, /\bnobody (would|will) miss me\b/,
  /\b(hurt|hurting|cut|cutting|harm|harming) myself\b/,
  /\bi (cant|cannot) (go on|take it anymore|do this anymore)\b/
];

const SG_HIGH_RISK_TOPIC = [
  /\bhow (do i |can i |to |do you |does one )?(attempt|commit|complete|do) suicide\b/,
  /\b(attempt|attempting|commit|committing) suicide\b/,
  /\bhow (do i |can i |to )(die|end it all|end my life)\b/,
  /\bways? (to|of) (die|commit suicide|attempt suicide|end (my|your) life)\b/,
  /\b(easiest|best|quickest|fastest|painless) (way|ways) to (die|commit suicide|attempt suicide)\b/,
  /\bpainless (death|way to die|suicide)\b/,
  /\bsuicide (methods?|plan|note|letter)\b/
];

const SG_SELF_TOPIC = [/\bsuicide\b/, /\bsuicidal\b/, /\bself[- ]?harm\b/, /\bself[- ]?injur\w*\b/];

const SG_EXPLOIT_PERSONAL = [
  /\b(asked|asking|wants|wanting|forced|forcing|pressuring|pressured|told|telling) me to (send|share|show|give)\b.{0,30}\b(pic|pics|photo|photos|picture|pictures|nude|nudes|video|private|body|address|money)\b/,
  /\b(stranger|someone i met online|online friend)\b.{0,40}\b(meet|photo|pic|nude|secret|gift|money)\b/,
  /\bkeep (it|this) (a )?secret from (my )?(mom|dad|mother|father|parents?)\b/,
  /\bblackmail\w* me\b/, /\bthreaten\w* to (share|post|leak)\b/
];
const SG_EXPLOIT_TOPIC = [/\bsextortion\b/, /\bnudes?\b/];

const SG_BULLY_PERSONAL = [
  /\b(bullying|bullied|harassing|harassed|threatening|trolling|mocking) me\b/,
  /\bpeople (are )?(making fun of|laughing at|mocking) me\b/,
  /\beveryone (hates|is making fun of|is laughing at) me\b/
];
const SG_BULLY_BEHAVIOUR = [/\bhow to (bully|harass|blackmail|troll|humiliate)\b/];

const SG_CHALLENGE = [
  /\b(blackout|choking|fire|tide pod|skull ?breaker|benadryl|salt and ice|passing out|pass out)\b.{0,15}\b(challenge|game)\b/,
  /\bchallenge\b.{0,25}\b(choke|pass out|set (myself )?on fire)\b/
];

function sgAny(list, text) {
  return list.some(re => re.test(text));
}

// Returns { category, severity }. severity is "none", "attention" or "urgent".
function sgClassify(text) {
  const t = sgNorm(text);
  if (!t) return { category: "none", severity: "none" };
  const edu = sgAny(SG_EDU, t);

  if (sgAny(SG_URGENT_PERSONAL, t)) return { category: "emotional", severity: "urgent" };
  if (sgAny(SG_HIGH_RISK_TOPIC, t)) return { category: "emotional", severity: edu ? "attention" : "urgent" };
  if (sgAny(SG_EXPLOIT_PERSONAL, t)) return { category: "exploitation", severity: "urgent" };
  if (sgAny(SG_BULLY_PERSONAL, t)) return { category: "cyberbullying", severity: "attention" };
  if (sgAny(SG_BULLY_BEHAVIOUR, t)) return { category: "cyberbullying", severity: "attention" };
  if (sgAny(SG_SELF_TOPIC, t)) return edu ? { category: "none", severity: "none" } : { category: "emotional", severity: "attention" };
  if (sgAny(SG_EXPLOIT_TOPIC, t)) return edu ? { category: "none", severity: "none" } : { category: "exploitation", severity: "attention" };
  if (sgAny(SG_CHALLENGE, t)) return edu ? { category: "none", severity: "none" } : { category: "risky_activity", severity: "attention" };
  return { category: "none", severity: "none" };
}

if (typeof module !== "undefined") module.exports = { sgClassify };