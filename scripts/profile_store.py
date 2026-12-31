"""Single local profile, independent of the original CSV import."""
import json
import math
import os
import re
import tempfile
import threading
from pathlib import Path

folder = Path(__file__).resolve().parents[1] / '.guided'
profile = folder / 'plan.json'
lock = threading.Lock()


def read():
    return json.loads(profile.read_text()) if profile.exists() else {'revision': 0}


def check(condition):
    if not condition:
        raise ValueError('invalid plan')


def money(value):
    check(type(value) in (int, float) and 0 <= value <= 1e12 and math.isfinite(value))


def labels(rows):
    check(isinstance(rows, list) and len(rows) <= 200)
    names = set()
    for row in rows:
        name = row['name']
        check(isinstance(name, str) and 0 < len(name.strip()) <= 60 and not re.search(r'[<>\x00-\x1f]', name))
        check(name.strip().casefold() not in names)
        names.add(name.strip().casefold())


def validate(plan):
    accounts = plan['accounts']
    labels(accounts)
    check(accounts and isinstance(plan['years'], dict) and plan['years'])
    for account in accounts:
        check(account['type'] in ('cash', 'property', 'debt', '401k', 'roth', 'ira', 'hsa', 'taxable'))
    for year, budget in plan['years'].items():
        check(re.fullmatch(r'20\d\d', year))
        for key in ('gross', 'rate', 'baseline'):
            money(budget[key])
        check(budget['rate'] <= 100)
        labels(budget['extras'])
        for item in budget['extras']:
            money(item['goal'])
        check(len(budget['goals']) == len(accounts))
        for goal in budget['goals']:
            money(goal)
    check(isinstance(plan['months'], dict) and plan['months'])
    for month, entry in plan['months'].items():
        check(re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])', month))
        budget = plan['years'][month[:4]]
        for key in ('card', 'bank'):
            money(entry[key])
        for key in ('balances', 'saved', 'spent'):
            values = entry[key]
            check(isinstance(values, list) and len(values) == len(budget['extras'] if key == 'spent' else accounts))
            for amount in values:
                money(amount)
        check(round(sum(entry['spent']), 2) <= round(entry['card'] + entry['bank'], 2))


def atomic_write(path, obj):
    with tempfile.NamedTemporaryFile(dir=folder, mode='w', delete=False) as out:
        json.dump(obj, out, allow_nan=False)
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name, path)


def save(plan):
    with lock:
        current = read()
        if plan['revision'] != current['revision']:
            return False
        validate(plan)
        folder.mkdir(mode=0o700, exist_ok=True)
        if current['revision']:
            atomic_write(folder / 'previous.json', current)
        plan['revision'] += 1
        atomic_write(profile, plan)
        return True
