#!/usr/bin/env python3
"""Checks the course content. Run from the site folder: python3 tools/validate.py"""
import json, re, sys, datetime as dt, collections, unicodedata as U
from pathlib import Path
R = Path(__file__).resolve().parent.parent / 'content'
bad, warn = [], []
c = json.loads((R/'course.json').read_text()); ids = [u for s in c['stages'] for u in s['units']]
units = {}; seen = {}; vids = {}
for i in ids:
    p = R/'units'/f'{i}.json'
    if not p.exists(): bad.append(f'{i}: file missing'); continue
    units[i] = json.loads(p.read_text())
D = dt.date.fromisoformat; prev = None
for i in ids:
    b = c['blocks'].get(i)
    if not b: bad.append(f'{i}: no dates in course.json'); continue
    a, z = D(b['from']), D(b['to'])
    if prev and a != prev + dt.timedelta(1): bad.append(f'{i}: starts {a}, but the previous unit ends {prev}')
    if z.weekday() not in (3, 6): bad.append(f'{i}: ends on {z:%A}, expected Thursday or Sunday')
    prev = z
def nfc(x, where):
    if isinstance(x, str):
        if U.normalize('NFC', x) != x: bad.append(f'{where}: text is not NFC normalized: {x[:40]}')
    elif isinstance(x, (list, tuple)): [nfc(y, where) for y in x]
    elif isinstance(x, dict): [nfc(y, where) for y in x.values()]
def q(qs, w):
    for a in qs:
        if not (0 <= a[2] < len(a[1])): bad.append(f'{w}: answer index out of range: {a[0]}')
        if len(set(a[1])) != len(a[1]): bad.append(f'{w}: duplicate options: {a[0]}')
week = collections.defaultdict(lambda: [0, 0])
for i, u in units.items():
    nfc(u, i); b = c['blocks'][i]; days = (D(b['to']) - D(b['from'])).days + 1; core = bonus = 0
    if u['id'] != i: bad.append(f'{i}: id says {u["id"]}')
    for k in u['cards']:
        if k[0] in seen: bad.append(f'{i}: card "{k[0]}" already in {seen[k[0]]}')
        seen[k[0]] = i
    core += round(len(u['cards'])*.7)
    for n, l in enumerate(u.get('lessons', [])):
        if bool(l.get('g')) != bool(l.get('topic')): bad.append(f'{i}: a grammar lesson needs both "topic" and "g": {l["title"]}')
        core += l['min']; q([k[1:4] for k in l['body'] if k[0] == 'check'], i)
    for v in u.get('videos', []):
        m = -(-v['sec']//60)
        if v.get('lang') not in ('en', 'mix', 'sub', 'cc'): bad.append(f'{i}: video {v["yt"]} needs "lang": en, mix, sub or cc')
        if v.get('lang') in ('sub', 'cc') and v.get('core') and ids.index(i) < 8: bad.append(f'{i}: video {v["yt"]} is all in Vietnamese, too early to be required')
        if any(len(w) != 2 for w in v.get('words', [])) or any(not 0 <= p[0] < v['sec'] for p in v.get('parts', [])): bad.append(f'{i}: video {v["yt"]} has a bad word or part')
        if v['yt'] in vids: warn.append(f'{i}: video {v["yt"]} also in {vids[v["yt"]]}')
        vids[v['yt']] = i
        if v.get('core'): core += m
        else: bonus += m
    ks = [str(v.get('k', n+1)) for n, v in enumerate(u.get('videos', []))]
    if len(set(ks)) != len(ks): bad.append(f'{i}: two videos share the key in "k"')
    d = u.get('dialogue')
    if d:
        core += 9; q(d['q'], i)
        if d['you'] not in {x[0] for x in d['lines']}: bad.append(f'{i}: nobody in the dialogue is "{d["you"]}"')
    if u.get('drill'): core += u['drill']['min']
    if u.get('reading'): core += 4; q(u['reading']['q'], i)
    if u.get('build'): core += 3
    n = ids.index(i)
    if n and u['cards']: core += 3                               # say the tones
    if n and d: core += 4                                        # listen and rebuild
    if n > 1 and units.get(ids[n-2], {}).get('dialogue'): core += 4   # an older dialogue from memory
    if n: core += 5                                              # build on earlier lessons
    if u.get('north'): core += u['north']['min']
    for v, en in u.get('build', []):
        w = v.split()
        if len(w) < 3: warn.append(f'{i}: very short build: {v}')
    core += sum(g['min'] for g in u.get('gemini', [])) + 6
    if u.get('mission'):
        if u['mission'].get('core'): core += u['mission']['min']
        else: bonus += u['mission']['min']
    for part in u.get('lessons', []) + u.get('videos', []) + u.get('gemini', []) + [x for x in (d, u.get('drill'), u.get('reading'), u.get('mission')) if x]:
        if part['day'] > days: bad.append(f'{i}: day {part["day"]} in a {days}-day unit: {part.get("title")}')
    rev = 6*days; w = D(b['from']) - dt.timedelta(D(b['from']).weekday())
    if b['load'] == 'light':                                    # only essentials count
        core = (5 if n > 20 else 0) + round(len(u['cards'])*.7) + sum(l['min'] for n, l in enumerate(u['lessons']) if not n or l.get('core')) + (4 if d else 0) + (u['gemini'][-1]['min'] if u.get('gemini') else 0) + 6 + (u['mission']['min'] if (u.get('mission') or {}).get('core') else 0)
    week[w][0] += core + rev; week[w][1] += bonus
print(f'{len(units)} units, {len(seen)} cards, {len(vids)} videos')
for w, (a, b) in sorted(week.items()):
    print(f'  week of {w}: plan {a/60:.1f} h, with bonus {(a+b)/60:.1f} h')
    if (a+b) > 300: warn.append(f'week of {w} passes 5 hours with bonus items')
for x in warn: print('note:', x)
for x in bad: print('ERROR:', x)
print('OK' if not bad else f'{len(bad)} problem(s)'); sys.exit(bool(bad))
