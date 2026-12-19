"""Order Hindsight recall results locally. Never mutate the memory bank."""
import re
from collections import defaultdict
from unicodedata import normalize

STOP = set("a an the and of for from in on to with is was at about project projects".split())


def words(text):
    return re.findall(r"[^\W_]+", normalize("NFKC", text).casefold())


def core(text):
    # Retain numbers, negation and punctuation. Only remove labelled metadata.
    body = re.split(r"\s+\|\s+(?:when|involving):", text, maxsplit=1, flags=re.I)[0]
    return " ".join(normalize("NFC", body).casefold().split()).rstrip(".")


def rank(items, query, client=""):
    terms = set(words(query)) - STOP
    focus = set(words(client)) - STOP
    groups = defaultdict(list)
    related = defaultdict(set)
    for item in items:
        text = item.get("text", "").strip()
        if not text:
            continue
        groups[core(text)].append(item)
        source = item.get("document_id")
        involved = re.search(r"\|\s*Involving:\s*([^|]+)", text, re.I)
        if source and involved:
            related[source].update(words(involved[1]))

    ranked = []
    for key, group in groups.items():
        # Group an unlabelled observation only when there is one unambiguous
        # sourced rendering. Keep different dated or sourced records separate.
        sourced = {(r.get("document_id"), r["text"]) for r in group if r.get("document_id")}
        buckets = defaultdict(list)
        for r in group:
            identity = (r.get("document_id"), r["text"])
            if len(sourced) == 1 and not r.get("document_id") and "|" not in r["text"]:
                identity = next(iter(sourced))
            buckets[identity].append(r)
        for rows in buckets.values():
            best = max(rows, key=lambda r: bool(r.get("document_id")))
            source = best.get("document_id")
            body = set(words(key))
            linked = related.get(source, set())
            matches = terms & body
            associated = linked & (focus or terms)
            score = 3 * len(matches) + 4 * len(associated) + 6 * len(body & focus)
            if focus and focus <= linked:
                score += 8
            if source and score:
                score += 1
            reasons = []
            if matches:
                reasons.append("Text: " + ", ".join(sorted(matches)[:6]))
            if associated:
                reasons.append("Same document: " + ", ".join(sorted(associated)[:5]))
            ranked.append((score, dict(best, copies=len(rows),
                match_reason=" | ".join(reasons) or "Hindsight recall",
                references=[{k:r.get(k) for k in ("id","type","document_id")} for r in rows])))
    ranked.sort(key=lambda pair: -pair[0])
    return [row for _, row in ranked]
