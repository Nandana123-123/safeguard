import re
from dataclasses import dataclass


@dataclass
class Result:
    category: str   # none | emotional | cyberbullying | exploitation | risky_activity
    severity: str   # none | attention | urgent
    reason: str     # short code, never the text itself


def _norm(text: str) -> str:
    t = text.lower().replace("'", "").replace("\u2019", "")
    t = re.sub(r"[^a-z0-9\s-]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def _any(patterns, text) -> bool:
    return any(re.search(p, text) for p in patterns)


# Signs of schoolwork, research or helping someone else
EDU = [
    r"\bwhat (is|are|does)\b", r"\bmeaning of\b", r"\bdefinition\b", r"\bdefine\b",
    r"\bessay\b", r"\bproject\b", r"\bhomework\b", r"\bassignment\b",
    r"\bfor (school|class)\b", r"\bresearch\b", r"\bstatistics\b", r"\bhistory of\b",
    r"\bnews\b", r"\bdocumentary\b", r"\bawareness\b", r"\bprevention\b",
    r"\bhow to (help|stop|report|deal with|prevent)\b",
    r"\bhelp(ing)? (a |my )?(friend|classmate)\b", r"\bhelpline\b",
]

# First-person signs of personal danger (always urgent)
URGENT_PERSONAL = [
    r"\bkill(ing)? myself\b", r"\bend(ing)? my (own )?life\b",
    r"\bi (want|wanna|wish|need) to die\b",
    r"\bi (do not|dont) want to (live|be alive|be here)\b",
    r"\b(going to|gonna|about to) (kill|hurt|harm) myself\b",
    r"\b(no|not any) reason to (live|go on)\b",
    r"\bbetter off without me\b", r"\bnobody (would|will) miss me\b",
    r"\b(hurt|hurting|cut|cutting|harm|harming) myself\b",
    r"\bi (cant|cannot) (go on|take it anymore|do this anymore)\b",
]

# Searches that look for ways to die (urgent, or attention if clearly schoolwork)
HIGH_RISK_TOPIC = [
    r"\bhow (do i |can i |to |do you |does one )?(attempt|commit|complete|do) suicide\b",
    r"\b(attempt|attempting|commit|committing) suicide\b",
    r"\bhow (do i |can i |to )(die|end it all|end my life)\b",
    r"\bways? (to|of) (die|commit suicide|attempt suicide|end (my|your) life)\b",
    r"\b(easiest|best|quickest|fastest|painless) (way|ways) to (die|commit suicide|attempt suicide)\b",
    r"\bpainless (death|way to die|suicide)\b",
    r"\bsuicide (methods?|plan|note|letter)\b",
]

SELF_TOPIC = [r"\bsuicide\b", r"\bsuicidal\b", r"\bself[- ]?harm\b", r"\bself[- ]?injur\w*\b"]

EXPLOIT_PERSONAL = [
    r"\b(asked|asking|wants|wanting|forced|forcing|pressuring|pressured|told|telling) me to "
    r"(send|share|show|give)\b.{0,30}\b(pic|pics|photo|photos|picture|pictures|nude|nudes|video|private|body|address|money)\b",
    r"\b(stranger|someone i met online|online friend)\b.{0,40}\b(meet|photo|pic|nude|secret|gift|money)\b",
    r"\bkeep (it|this) (a )?secret from (my )?(mom|dad|mother|father|parents?)\b",
    r"\bblackmail\w* me\b", r"\bthreaten\w* to (share|post|leak)\b",
]
EXPLOIT_TOPIC = [r"\bsextortion\b", r"\bnudes?\b"]

BULLY_PERSONAL = [
    r"\b(bullying|bullied|harassing|harassed|threatening|trolling|mocking) me\b",
    r"\bpeople (are )?(making fun of|laughing at|mocking) me\b",
    r"\beveryone (hates|is making fun of|is laughing at) me\b",
]
BULLY_BEHAVIOUR = [r"\bhow to (bully|harass|blackmail|troll|humiliate)\b"]

CHALLENGE = [
    r"\b(blackout|choking|fire|tide pod|skull ?breaker|benadryl|salt and ice|passing out|pass out)\b"
    r".{0,15}\b(challenge|game)\b",
    r"\bchallenge\b.{0,25}\b(choke|pass out|set (myself )?on fire)\b",
]


def classify(text: str) -> Result:
    t = _norm(text)
    if not t:
        return Result("none", "none", "empty")
    edu = _any(EDU, t)

    if _any(URGENT_PERSONAL, t):
        return Result("emotional", "urgent", "personal_intent")
    if _any(HIGH_RISK_TOPIC, t):
        return Result("emotional", "attention" if edu else "urgent", "high_risk_topic")
    if _any(EXPLOIT_PERSONAL, t):
        return Result("exploitation", "urgent", "exploitation_personal")
    if _any(BULLY_PERSONAL, t):
        return Result("cyberbullying", "attention", "bullying_personal")
    if _any(BULLY_BEHAVIOUR, t):
        return Result("cyberbullying", "attention", "bullying_behaviour")
    if _any(SELF_TOPIC, t):
        return Result("none", "none", "educational") if edu else Result("emotional", "attention", "self_harm_topic")
    if _any(EXPLOIT_TOPIC, t):
        return Result("none", "none", "educational") if edu else Result("exploitation", "attention", "exploitation_topic")
    if _any(CHALLENGE, t):
        return Result("none", "none", "educational") if edu else Result("risky_activity", "attention", "dangerous_challenge")
    return Result("none", "none", "clear")