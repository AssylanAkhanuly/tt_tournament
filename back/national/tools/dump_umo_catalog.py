"""Каталог УМО в JSON ✳ (29.11.2026, перенос на Next — MIGRATION.md).

Пишет front/src/server/national/umo.catalog.json: блоки и параметры из `national/umo.py` — названия,
единицы, референсы, пояснения. Формулы расчётных параметров (ИМТ, объём нагрузки, кортизол/тестостерон,
ориентир воды) в JSON не идут — они переписаны в `front/src/server/national/umo.ts`, а здесь отмечены
признаком `calc`. После удаления Django каталог правится прямо в JSON.

Запуск из back/: python national/tools/dump_umo_catalog.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from national import umo  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "..", "front", "src", "server", "national", "umo.catalog.json")

params = [
    {
        "code": p.code, "name": p.name, "unit": p.unit, "ref": list(p.ref), "kind": p.kind, "key": p.key,
        "reflects": p.reflects, "signal": p.signal, "female_ref": p.female_ref, "female_only": p.female_only,
        "calc": p.calc is not None,
    }
    for p in umo.P.values()
]
blocks = [
    {"code": b.code, "n": b.n, "title": b.title, "about": b.about, "impact": b.impact, "control": b.control, "params": list(b.params)}
    for b in umo.BLOCKS
]
with open(OUT, "w", encoding="utf-8") as f:
    json.dump({"params": params, "blocks": blocks}, f, ensure_ascii=False, indent=1)
print("параметров:", len(params), "блоков:", len(blocks), "→", os.path.normpath(OUT))

# Сверка расчётов: случайные осмотры и ответ `umo.table` Python — `umo.parity.json`.
import random  # noqa: E402

rnd = random.Random(20261129)
num_codes = [p.code for p in umo.P.values() if p.calc is None and p.kind == umo.NUM]
text_codes = [p.code for p in umo.P.values() if p.calc is None and p.kind == umo.TEXT]
cases = []
for _ in range(16):
    exams = []
    for _ in range(rnd.randint(0, 4)):
        values = {}
        for c in rnd.sample(num_codes, rnd.randint(0, len(num_codes))):
            v = round(rnd.uniform(0, 300), rnd.choice([0, 1, 2, 3])) if rnd.random() > 0.05 else 0
            values[c] = str(v).replace(".", rnd.choice([".", ","])) if rnd.random() > 0.5 else str(v)
        for c in rnd.sample(text_codes, rnd.randint(0, len(text_codes))):
            values[c] = rnd.choice(["норма", "", "снижен", "жалоб нет"])
        exams.append({"values": values, "height": rnd.choice([None, 150.0, 172.5, 188.0])})
    sex = rnd.choice(["m", "f", ""])
    clean = [{"values": {k: v.replace(",", ".") for k, v in e["values"].items()}, "height": e["height"]} for e in exams]
    computed = [
        {"code": b["code"], "summary": b["summary"], "params": [
            {k: r[k] for k in ("code", "values", "last", "delta_base_pct", "delta_prev", "status", "statuses", "ref_min", "ref_max")}
            for r in b["params"]
        ]}
        for b in umo.table(clean, sex)
    ]
    cases.append({"exams": clean, "sex": sex, "table": computed})
with open(os.path.join(os.path.dirname(OUT), "umo.parity.json"), "w", encoding="utf-8") as f:
    json.dump(cases, f, ensure_ascii=False, separators=(",", ":"))
print("случаев сверки:", len(cases))
