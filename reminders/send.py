"""Sends the study reminders as push notifications (run by .github/workflows/reminders.yml).

Modes:  daily   - today's planned tasks + exam countdown (17:45 weekdays, 8:45 weekends, Paris time)
        morning - only on exam days: "exam today" message (7:00)
        test    - one test notification now
Secrets (GitHub > Settings > Secrets and variables > Actions):
        VAPID_PRIVATE_KEY   - from the private reminder-keys folder on your Mac
        PUSH_SUBSCRIPTIONS  - the device code(s) copied from the app; several devices: put them in [ ] separated by commas
Local preview without sending:  python reminders/send.py daily --dry-run --date 2027-01-10
"""
import datetime as dt, json, os, sys
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PARIS = ZoneInfo("Europe/Paris")


def load(name):
    t = open(os.path.join(ROOT, "data", name), encoding="utf-8").read()
    return json.loads(t[t.index("=") + 1:].strip().rstrip(";"))


def fmt_h(h):
    return f"{h:g} h"


def build(mode, today):
    meta, sched = load("meta.js"), load("schedule.js")
    courses = {c["id"]: c for c in meta["courses"]}
    exams = sorted((c for c in meta["courses"] if c.get("exam")), key=lambda c: c["exam"])
    days_to = lambda c: (dt.date.fromisoformat(c["exam"][:10]) - today).days
    iso = today.isoformat()
    msgs = []
    if mode == "test":
        return [dict(title="Final Exam Prep", body="Reminders are working on this device ✅", tag="test")]
    if mode == "morning":
        todays = [c for c in exams if days_to(c) == 0]
        if todays:
            msgs.append(dict(title="🍀 Exam today", tag="exam-today", url="./#/exams",
                             body="; ".join(f"{c['short']} at {c['exam'][11:16]}" for c in todays) + ". Good luck, you've prepared for this!"))
        return msgs
    # daily
    day = next((d for d in sched["days"] if d["date"] == iso), None)
    tasks = day["tasks"] if day else []
    if tasks:
        names = list(dict.fromkeys(courses[t["course"]]["short"] for t in tasks))
        first = tasks[0]
        msgs.append(dict(title=f"📚 Today: {fmt_h(sum(t['hours'] for t in tasks))} of revision",
                         body=f"{', '.join(names)}. Start with: {first['title']} ({first['start']}).",
                         tag="daily", url=f"./#/day/{iso}"))
    soon = [c for c in exams if days_to(c) in (1, 3, 7)]
    if soon:
        parts = []
        for c in soon:
            n = days_to(c)
            parts.append(f"{c['short']} {'TOMORROW' if n == 1 else f'in {n} days'} ({c['exam'][11:16]})")
        msgs.append(dict(title="⏳ Exam countdown", body="; ".join(parts) + ". Check the course's Progress tab.",
                         tag="countdown", url="./#/exams"))
    return msgs


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    mode = args[0] if args else "daily"
    dry = "--dry-run" in sys.argv
    today = dt.datetime.now(PARIS).date()
    if "--date" in sys.argv:
        today = dt.date.fromisoformat(sys.argv[sys.argv.index("--date") + 1])
    msgs = build(mode, today)
    print(f"{today} mode={mode}: {len(msgs)} message(s)")
    for m in msgs:
        print(" -", m["title"], "|", m["body"])
    if dry or not msgs:
        return
    from pywebpush import webpush, WebPushException
    key = os.environ["VAPID_PRIVATE_KEY"].strip()
    subs = json.loads(os.environ["PUSH_SUBSCRIPTIONS"])
    subs = subs if isinstance(subs, list) else [subs]
    claims_sub = os.environ.get("VAPID_SUB") or "mailto:reminders@example.com"
    failed = 0
    for i, s in enumerate(subs, 1):
        for m in msgs:
            try:
                webpush(subscription_info=s, data=json.dumps(m, ensure_ascii=False), vapid_private_key=key,
                        vapid_claims={"sub": claims_sub}, ttl=6 * 3600)
                print(f"   device {i}: sent '{m['title']}'")
            except WebPushException as e:
                failed += 1
                code = getattr(e.response, "status_code", "?")
                hint = " (this device code expired: turn reminders on again in the app and update PUSH_SUBSCRIPTIONS)" if code in (404, 410) else ""
                print(f"   device {i}: FAILED {code}{hint}")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
