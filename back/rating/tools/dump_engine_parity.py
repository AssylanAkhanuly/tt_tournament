"""Ответы Python-движка рейтинга на случайные серии ✳ (29.11.2026, перенос на Next — MIGRATION.md).

Пишет front/src/server/rating/engine.parity.json: вход и выход `run_series` и мелких функций
на сотнях случайных случаев. TS-движок (`front/src/server/rating/engine.ts`) сверяется с этим
файлом до второго знака — так он остаётся проверенным и после удаления Django.

Запуск из back/: python rating/tools/dump_engine_parity.py
"""
import json
import os
import random
import sys
from dataclasses import asdict
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from rating import engine as e  # noqa: E402

rnd = random.Random(20261129)
LEVELS = list(e.LEVELS)


def params():
    return e.DEFAULT_PARAMS.replace(
        d=rnd.choice([5, 10, 15, 20, 40]) + rnd.choice([0, 0.5]),
        k_standard=round(rnd.uniform(0.1, 2), 2),
        k_transition=round(rnd.uniform(0.5, 5), 2),
        transition_matches=rnd.choice([0, 5, 20]),
        max_delta=rnd.choice([0, 0.25, 0.5, 1.0, 2.0]),
        cap_in_transition=rnd.random() < 0.5,
        prize_mode=rnd.choice([e.PRIZE_MATCH, e.PRIZE_TOURNAMENT, e.PRIZE_NONE]),
        baseline=rnd.choice([e.BASELINE_SEQUENTIAL, e.BASELINE_PRE_TOURNAMENT]),
        min_rating=rnd.choice([0.0, 0.0, 1.0]),
    )


def p_json(p):
    return {
        "d": p.d, "kStandard": p.k_standard, "kTransition": p.k_transition, "transitionMatches": p.transition_matches,
        "maxDelta": p.max_delta, "capInTransition": p.cap_in_transition, "levelC": p.level_c,
        "prizeP": {str(k): v for k, v in p.prize_p.items()}, "prizeMode": p.prize_mode, "baseline": p.baseline,
        "minRating": p.min_rating, "ittfRMax": p.ittf_r_max, "ittfK": p.ittf_k,
    }


def series_case():
    n = rnd.randint(2, 8)
    players = [
        e.LabPlayer(id="p%d" % i, name="Игрок %d" % i, origin=rnd.choice([e.ORIGIN_NEW, e.ORIGIN_LEGACY, e.ORIGIN_ITTF]),
                    start=round(rnd.choice([1, rnd.uniform(0, 90), rnd.uniform(0, 3)]), 2), played=rnd.randint(0, 25))
        for i in range(n)
    ]
    ts = []
    for j in range(rnd.randint(1, 3)):
        places = {pl.id: rnd.randint(1, 6) for pl in players if rnd.random() < 0.4}
        ts.append(e.LabTournament(id="t%d" % j, name="Турнир %d" % j, level=rnd.choice(LEVELS), places=places,
                                  no_third_place_match=rnd.random() < 0.3))
    ids = [pl.id for pl in players] + ["ghost"]
    ms = []
    for k in range(rnd.randint(1, 25)):
        a, b = rnd.choice(ids), rnd.choice(ids)
        g = (rnd.randint(0, 4), rnd.randint(0, 4))
        ms.append(e.LabMatch(id="m%d" % k, tournament=rnd.choice([t.id for t in ts] + (["tx"] if rnd.random() < 0.05 else [])), a=a, b=b, games=g))
    p = params()
    r = e.run_series(players, ts, ms, p)
    return {
        "params": p_json(p),
        "players": [{"id": x.id, "name": x.name, "origin": x.origin, "start": x.start, "played": x.played} for x in players],
        "tournaments": [{"id": t.id, "name": t.name, "level": t.level, "places": t.places, "noThirdPlaceMatch": t.no_third_place_match} for t in ts],
        "matches": [{"id": m.id, "tournament": m.tournament, "a": m.a, "b": m.b, "games": list(m.games)} for m in ms],
        "result": {
            "history": [{k: v for k, v in asdict(h).items() if k != "date"} for h in r.history],
            "table": [asdict(s) for s in r.table],
            "injected": r.injected,
            "skipped": r.skipped,
        },
    }


def scalar_cases():
    out = []
    for _ in range(300):
        a, b, d = round(rnd.uniform(0, 90), 2), round(rnd.uniform(0, 90), 2), rnd.choice([5, 10, 15, 40])
        out.append({"fn": "expected", "args": [a, b, d], "out": e.expected_score(a, b, d)})
        x = rnd.uniform(-5, 5) * rnd.choice([1, 0.01, 100])
        out.append({"fn": "round2", "args": [x], "out": e.round2(x)})
        pos = rnd.randint(0, 3000)
        out.append({"fn": "ittf", "args": [pos, 90, 10], "out": e.from_ittf_position(pos, 90, 10)})
        r, occ = round(rnd.uniform(0, 5), 2), rnd.randint(0, 5)
        out.append({"fn": "noShow", "args": [r, occ], "out": e.apply_no_show(r, occ)})
        d1 = date(rnd.randint(2015, 2026), rnd.randint(1, 12), rnd.randint(1, 28))
        d2 = date(2026, rnd.randint(1, 12), rnd.randint(1, 28))
        s = e.activity_status(d1, d2)
        out.append({"fn": "activity", "args": [d1.isoformat(), d2.isoformat()], "out": [s.status, s.months, s.rating_kept]})
        cy, by = rnd.randint(2020, 2030), rnd.randint(1995, 2025)
        out.append({"fn": "age", "args": [cy, by], "out": e.age_category(cy, by)})
    for x in (0.345, 1.005, 2.675, -0.345, -1.005, 0.125, -0.125, 10.555):
        out.append({"fn": "round2", "args": [x], "out": e.round2(x)})
    return out


def main():
    data = {"series": [series_case() for _ in range(200)], "scalars": scalar_cases()}
    target = os.path.join(os.path.dirname(__file__), "..", "..", "..", "front", "src", "server", "rating", "engine.parity.json")
    with open(target, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("written", os.path.normpath(target), len(data["series"]), "series", len(data["scalars"]), "scalars")


if __name__ == "__main__":
    main()
