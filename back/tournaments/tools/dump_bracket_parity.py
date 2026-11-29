"""Ответы Python-движка сеток на набор турниров ✳ (29.11.2026, перенос на Next — MIGRATION.md).

Пишет front/src/server/tournaments/bracket.parity.json: для каждого случая — сетка после построения и
после того, как все матчи сыграны по одному правилу (кто побеждает — задано формулой от посевов, чтобы
были и неожиданные победы), с проходами, неявками и столами. TS-движок
(`front/src/server/tournaments/bracket.ts`) сверяется с этим файлом матч в матч — так он остаётся
проверенным и после удаления Django.

Работает в транзакции, которая откатывается: в базе ничего не остаётся.
Запуск из back/: python tournaments/tools/dump_bracket_parity.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "tt_back.settings")

import django  # noqa: E402

django.setup()

from django.db import transaction  # noqa: E402

from tournaments import bracket  # noqa: E402
from tournaments.models import Match, Tournament, TournamentParticipant, TournamentTable  # noqa: E402
from tournaments.standings import forfeit_ready_bracket_matches  # noqa: E402
from users.models import User  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "..", "front", "src", "server", "tournaments", "bracket.parity.json")


class Rollback(Exception):
    pass


def winner_index(a: int, b: int, rnd: int) -> int:
    """Кто выигрывает матч посевов `a` и `b` в круге `rnd`: обычно сильнейший (меньший номер), каждый
    третий раз — наоборот. То же правило — в TS-тесте."""
    strong, weak = min(a, b), max(a, b)
    return weak if (a + b + rnd) % 3 == 0 else strong


def snapshot(t, index):
    out = []
    for m in Match.objects.filter(tournament=t).order_by("round_number", "match_number"):
        nums = {x.id: x.match_number for x in Match.objects.filter(tournament=t)}
        ix = lambda uid: None if uid is None else index[uid]  # noqa: E731
        out.append([
            m.round_number, m.match_number, m.is_consolation, m.place_lo, m.place_hi,
            ix(m.player1_id), ix(m.player2_id), ix(m.winner_id), m.score1, m.score2, m.status, m.table_number, m.is_walkover,
            nums.get(m.winner_next_id), m.winner_next_slot, nums.get(m.loser_next_id), m.loser_next_slot,
        ])
    return out


def play_all(t, index, absent):
    """Играть готовые матчи по порядку (круг, номер), пока они есть."""
    while True:
        m = (
            Match.objects.filter(tournament=t, status=Match.IN_PROGRESS)
            .exclude(player1__isnull=True).exclude(player2__isnull=True)
            .order_by("round_number", "match_number").first()
        )
        if m is None:
            return
        a, b = index[m.player1_id], index[m.player2_id]
        w = winner_index(a, b, m.round_number)
        winner = m.player1 if w == a else m.player2
        loser = m.player2 if winner.id == m.player1_id else m.player1
        m.score1, m.score2 = (3, 1) if winner.id == m.player1_id else (1, 3)
        m.winner = winner
        m.status = Match.FINISHED
        m.table_number = None
        m.save()
        bracket.advance_winner_and_loser(m, winner, loser)
        if absent:
            forfeit_ready_bracket_matches(t)


def case(kind, n, tables=0, absent=()):
    owner = User.objects.create(phone="+79990000000", name="Владелец")
    t = Tournament.objects.create(name="Сверка", created_by=owner, format=Tournament.FORMAT_SINGLE)
    players = [User.objects.create(phone="+7999%07d" % (i + 1), name="Игрок %d" % i) for i in range(n)]
    index = {u.id: i for i, u in enumerate(players)}
    for u in players:
        TournamentParticipant.objects.create(tournament=t, user=u, is_absent=index[u.id] in absent)
    for k in range(tables):
        TournamentTable.objects.create(tournament=t, number=k + 1)
    if kind == "all_places":
        bracket.generate_all_places_bracket(t, players)
    else:
        bracket.generate_bracket(t)
    if absent:
        forfeit_ready_bracket_matches(t)
    built = snapshot(t, index)
    play_all(t, index, absent)
    return {"kind": kind, "n": n, "tables": tables, "absent": sorted(absent), "built": built, "played": snapshot(t, index)}


CASES = (
    [("all_places", n, 0, ()) for n in range(2, 17)]
    + [("all_places", n, 2, ()) for n in (5, 8, 12)]
    + [("all_places", 24, 3, ()), ("all_places", 32, 0, ())]
    + [("single", n, 0, ()) for n in range(2, 13)]
    + [("single", 7, 2, ())]
    + [("all_places", 8, 0, (3,)), ("all_places", 6, 0, (0, 5)), ("all_places", 11, 1, (2, 7)), ("single", 9, 0, (4,))]
)


def main():
    results = []
    try:
        with transaction.atomic():
            for kind, n, tables, absent in CASES:
                sid = transaction.savepoint()
                results.append(case(kind, n, tables, set(absent)))
                transaction.savepoint_rollback(sid)
            raise Rollback
    except Rollback:
        pass
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, separators=(",", ":"))
    print("записано случаев:", len(results), "→", os.path.normpath(OUT))


if __name__ == "__main__":
    main()
