"""Сетки федерации из книги Excel → граф встреч в JSON ✳ (04.12.2026).

Источник — docs/refs/setki-minus2-8-48-2026-12-04.xlsx (разбор — одноимённый .md рядом). Каждая сетка
(«8-2», «12-2», «16-2», «24-2», «32-2», «48-2» — до двух поражений; «32-1» — до одного поражения с розыгрышем
мест) превращается в список встреч: у каждой два входа — позиция посева, победитель встречи M или проигравший
встречи M — и, где лист это пишет, место победителя и место проигравшего. JSON — спецификация для тестов
движка (front/src/server/tournaments/doubleElim*.test.ts): движок строит сетку по своим правилам, тест сверяет
её с листом встреча за встречей.

Запуск (из корня репозитория; на Windows — с PYTHONIOENCODING=utf-8, иначе консоль портит кириллицу):
    python front/scripts/minus2_extract.py            # проверить и записать фикстуры
    python front/scripts/minus2_extract.py --print 16 # показать граф сетки (сверка глазами с листом)
    python front/scripts/minus2_extract.py --check    # только проверить, ничего не писать

Как читается лист (правила из разбора):
  - число в первой колонке — позиция посева; отрицательное «−N» — проигравший встречи N;
  - положительное число правее, стоящее между двумя открытыми записями левее, — номер встречи; дальше по листу
    оно означает победителя этой встречи;
  - число правее последней записи (в той же строке или напротив объединённой ячейки) — место.

Алгоритм — проход по колонкам слева направо, в колонке сверху вниз; «открытая» запись — та, что ещё никуда
не ушла. Положительное число:
  1. если номер уже встречался как встреча — это место (места ≤ N, а встречи с номерами 1…N — верхняя сетка
     и первые круги нижней, они на листе всегда раньше). Чьё — открытой записи на 1–3 колонки левее: в той же
     строке, иначе на строку выше или ниже, иначе той, чья объединённая ячейка накрывает строку, иначе ближайшей
     из пары «победитель — проигравший одной встречи» выше и ниже;
  2. иначе встреча, если выше (или в той же строке) и ниже есть открытые записи и это не победитель и
     проигравший одной встречи; ближайшие из них — её входы;
  3. иначе (входов нет) — позиция посева; допускается только на первом листе сетки.

Ошибки листов не угадываются молча: правки собраны в FIXES с ячейкой, тем, что было, и почему; они же
записаны в разборе в разделе «Открыто» и в каждой фикстуре (`fixes`). Без них проверки ниже падают.
"""

from __future__ import annotations

import json
import random
import sys
from dataclasses import dataclass, field
from pathlib import Path

import openpyxl
from openpyxl.utils import get_column_letter, range_boundaries

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / 'docs' / 'refs' / 'setki-minus2-8-48-2026-12-04.xlsx'
OUT = ROOT / 'front' / 'src' / 'server' / 'tournaments' / 'fixtures'

# Сетка → листы (и область листа, если на нём несколько копий). Каноническая — первая копия на листе
# с названием сетки; остальные копии (VARIANTS) обязаны совпасть с ней по встречам.
NETS: dict[str, dict] = {
    '8-2': {'kind': 'double', 'size': 8, 'parts': [('8-2. ', 'A1:J30')]},
    '12-2': {'kind': 'double', 'size': 12, 'parts': [('12-2. ', 'A1:P54')]},
    '16-2': {'kind': 'double', 'size': 16, 'parts': [('16-2', None)]},
    '24-2': {'kind': 'double', 'size': 24, 'parts': [('24-2. 1лист', None), ('24-2. 2лист', None)]},
    '32-2': {'kind': 'double', 'size': 32, 'parts': [('32-2. 1лист', None), ('32-2. 2лист', None), ('32-2. 3лист', None)]},
    '48-2': {'kind': 'double', 'size': 48, 'parts': [('48-2. 1лист', None), ('48-2. 2лист', None), ('48-3. 3лист', None)]},
    '32-1': {'kind': 'single_places', 'size': 32, 'parts': [('32-1. 1лист', None), ('32-1.2лист', None)]},
}

VARIANTS: dict[str, list[tuple[str, str]]] = {
    '8-2': [('8-2. ', 'K1:U30'), ('8-2. ', 'A32:J61'), ('8-2. ', 'K32:U61'), ('Лист1', 'A1:J30'), ('Лист1', 'A31:J60'),
            ('Лист2', 'A1:J30'), ('Лист2', 'K1:U30'), ('Лист2', 'A32:J61'), ('Лист2', 'K32:U61')],
    '12-2': [('12-2. ', 'A56:P109')],
}

# Ячейки, которые не входят в сетку: на «Лист2» место 2 записано под «-7» той же колонкой, а места 3 нет вовсе
# (у копий с «Лист2» сверяются встречи, места — нет; разбор, «Открыто»); на «48-3. 3лист» K72 — «4» из подписи
# страницы «4 лист», разбитой на две ячейки.
IGNORE: set[tuple[str, str]] = {('Лист2', 'H16'), ('Лист2', 'S16'), ('Лист2', 'H47'), ('Лист2', 'S47'), ('48-3. 3лист', 'K72')}

# Ошибки листов: (лист, ячейка) → (что стоит в книге, чем читаем, почему). Записаны в разборе, «Открыто».
FIXES: dict[tuple[str, str], tuple[str, int, str]] = {
    ('16-2', 'G32'): ('=13', -13,
                      'формула «=13» вместо «-13»: победитель 13 уже идёт в 15, а напротив 27 стоит «-14» — '
                      'это проигравший полуфинала 13'),
    ('32-2. 3лист', 'G55'): ('-82', 82,
                             'номер встречи со знаком минус: между -79 и -80 стоит встреча 82 (под ней «-82» → 24 место)'),
    ('48-2. 2лист', 'E55'): ('-38', -39,
                             '«-38» второй раз (первый — E47), а проигравший 39 не уходит никуда; ряд -37, -38, -39, -40'),
    ('48-3. 3лист', 'I41'): ('-99', -111,
                             'скопировано из встречи 102 (I16): встреча 114 — проигравшие 111 и 112, места 23–24'),
    ('48-3. 3лист', 'I43'): ('-100', -112, 'то же, пара к I41'),
    ('48-3. 3лист', 'I63'): ('-118', -120,
                             '«-118» второй раз (первый — A69), а проигравший 120 не уходит никуда; встреча 122 — '
                             'проигравшие 119 и 120, места 27–28'),
}

Ref = tuple[str, int]  # ('seed', k) | ('W', m) | ('L', m)


@dataclass
class Entry:
    ref: Ref
    row: int
    col: int
    top: int
    bottom: int
    used: bool = False


@dataclass
class Match:
    n: int
    a: Ref
    b: Ref
    sheet: str
    cell: str
    winner_place: int | None = None
    loser_place: int | None = None


@dataclass
class Net:
    name: str
    matches: dict[int, Match] = field(default_factory=dict)
    seeds: dict[int, str] = field(default_factory=dict)  # позиция → ячейка
    places: list[tuple[Ref, int, str]] = field(default_factory=list)
    fixes: list[dict] = field(default_factory=list)


def cell_value(ws, r: int, c: int, fixes_used: list[dict]) -> int | None:
    coord = f'{get_column_letter(c)}{r}'
    if (ws.title, coord) in IGNORE:
        return None
    v = ws.cell(r, c).value
    fix = FIXES.get((ws.title, coord))
    if fix is not None:
        was, now, why = fix
        if str(v) != was:
            raise SystemExit(f'{ws.title}!{coord}: ждали {was!r}, в книге {v!r} — правка устарела')
        fixes_used.append({'sheet': ws.title, 'cell': coord, 'was': was, 'now': now, 'why': why})
        return now
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        if int(v) != v:
            raise SystemExit(f'{ws.title}!{coord}: дробное число {v!r}')
        return int(v)
    if isinstance(v, str) and v.startswith('='):
        raise SystemExit(f'{ws.title}!{coord}: формула {v!r} без правки в FIXES')
    if isinstance(v, str) and v.strip().lstrip('-').isdigit():
        return int(v.strip())
    return None  # подписи («Подгруппа», «2 лист») и пустые


def parse_part(net: Net, ws, area: str | None, first_sheet: bool) -> None:
    if area:
        c0, r0, c1, r1 = range_boundaries(area)
    else:
        c0, r0, c1, r1 = 1, 1, ws.max_column, ws.max_row
    spans: dict[tuple[int, int], tuple[int, int]] = {}
    for rng in ws.merged_cells.ranges:
        for r in range(rng.min_row, rng.max_row + 1):
            for c in range(rng.min_col, rng.max_col + 1):
                spans[(r, c)] = (rng.min_row, rng.max_row)
    open_: list[Entry] = []
    for c in range(c0, c1 + 1):
        for r in range(r0, r1 + 1):
            v = cell_value(ws, r, c, net.fixes)
            if v is None:
                continue
            coord = f'{get_column_letter(c)}{r}'
            top, bottom = spans.get((r, c), (r, r))
            if v < 0:
                open_.append(Entry(('L', -v), r, c, top, bottom))
                continue
            left = [e for e in open_ if not e.used and e.col < c]
            above = sorted([e for e in left if e.row <= r], key=lambda e: (e.row, e.col))
            below = sorted([e for e in left if e.row > r], key=lambda e: (e.row, -e.col))
            up = above[-1] if above else None
            down = below[0] if below else None
            pair_same_match = bool(up and down and {up.ref[0], down.ref[0]} == {'W', 'L'} and up.ref[1] == down.ref[1])
            if v in net.matches:
                # 1. номер уже занят встречей — это место
                near = [e for e in left if e.ref[0] != 'seed' and c - e.col <= 3]
                same = [e for e in near if e.row == r]
                close = sorted([e for e in near if abs(e.row - r) == 1], key=lambda e: -e.col)
                cover = [e for e in near if e.top <= r <= e.bottom]
                if same:
                    e = max(same, key=lambda e: e.col)
                elif close:
                    e = close[0]
                elif cover:
                    e = max(cover, key=lambda e: e.col)
                elif pair_same_match:
                    e = min((up, down), key=lambda e: abs(e.row - r))
                else:
                    raise SystemExit(f'{ws.title}!{coord}: место {v} — не у кого')
                e.used = True
                net.places.append((e.ref, v, f'{ws.title}!{coord}'))
                continue
            # 2. встреча
            if up and down and not pair_same_match:
                up.used = down.used = True
                net.matches[v] = Match(v, up.ref, down.ref, ws.title, coord)
                open_.append(Entry(('W', v), r, c, top, bottom))
                continue
            # 4. позиция посева
            if not first_sheet:
                raise SystemExit(f'{ws.title}!{coord}: число {v} без входов не на первом листе')
            if v in net.seeds:
                raise SystemExit(f'{ws.title}!{coord}: позиция {v} второй раз (первый — {net.seeds[v]})')
            net.seeds[v] = coord
            open_.append(Entry(('seed', v), r, c, top, bottom))


def extract(name: str, parts: list[tuple[str, str | None]] | None = None, wb=None) -> Net:
    wb = wb or openpyxl.load_workbook(BOOK)
    net = Net(name)
    for i, (sheet, area) in enumerate(parts or NETS[name]['parts']):
        parse_part(net, wb[sheet], area, first_sheet=(i == 0))
    for ref, place, where in net.places:
        kind, m = ref
        if kind == 'seed' or m not in net.matches:
            raise SystemExit(f'{name}: место {place} ({where}) у {ref} — нет такой встречи')
        mt = net.matches[m]
        attr = 'winner_place' if kind == 'W' else 'loser_place'
        if getattr(mt, attr) is not None:
            raise SystemExit(f'{name}: у {ref} два места ({where})')
        setattr(mt, attr, place)
    return net


# ── Проверки ─────────────────────────────────────────────────────────


def check(net: Net) -> list[str]:
    """Структурные проверки сетки. Ошибка — исключением; особенности листа — замечаниями в ответе."""
    spec = NETS[net.name]
    size = spec['size']
    notes: list[str] = []
    ms = net.matches
    gaps = [n for n in range(1, max(ms) + 1) if n not in ms]
    if gaps:
        notes.append(f'номера встреч пропущены: {gaps}')
    if sorted(net.seeds) != list(range(1, size + 1)):
        raise SystemExit(f'{net.name}: позиции посева {sorted(net.seeds)} — не 1..{size}')
    # Каждая запись (позиция, победитель, проигравший) уходит ровно в одно место: во встречу или в итоговое место.
    used: dict[Ref, list[str]] = {}
    for m in ms.values():
        for inp in (m.a, m.b):
            used.setdefault(inp, []).append(f'вход {m.n}')
            if inp[0] in 'WL' and inp[1] not in ms:
                raise SystemExit(f'{net.name}: встреча {m.n} ждёт {inp} — нет встречи {inp[1]}')
        if m.winner_place is not None:
            used.setdefault(('W', m.n), []).append(f'место {m.winner_place}')
        if m.loser_place is not None:
            used.setdefault(('L', m.n), []).append(f'место {m.loser_place}')
    for ref, where in used.items():
        if len(where) > 1:
            raise SystemExit(f'{net.name}: {ref} используется дважды: {where}')
    for m in ms.values():
        for ref in (('W', m.n), ('L', m.n)):
            if ref not in used:
                raise SystemExit(f'{net.name}: {ref} никуда не уходит')
    for k in range(1, size + 1):
        if ('seed', k) not in used:
            raise SystemExit(f'{net.name}: позиция {k} никуда не входит')
    order = topological(net)
    places_doc = sorted(p for m in ms.values() for p in (m.winner_place, m.loser_place) if p is not None)
    if len(places_doc) != size:
        raise SystemExit(f'{net.name}: мест {len(places_doc)} на {size} участников')
    if places_doc != list(range(1, size + 1)):
        notes.append(f'места не 1..{size} подряд: {places_doc}')
    branch = classify(net)
    rnd = random.Random(20261204)
    for _ in range(300):
        simulate(net, order, branch, rnd, places_doc)
    return notes


def topological(net: Net) -> list[int]:
    ms = net.matches
    order: list[int] = []
    state: dict[int, int] = {}

    def visit(n: int) -> None:
        if state.get(n) == 2:
            return
        if state.get(n) == 1:
            raise SystemExit(f'{net.name}: цикл через встречу {n}')
        state[n] = 1
        for inp in (ms[n].a, ms[n].b):
            if inp[0] in 'WL':
                visit(inp[1])
        state[n] = 2
        order.append(n)

    for n in sorted(ms):
        visit(n)
    return order


def classify(net: Net) -> dict[int, str]:
    """Ветвь встречи: upper — только посев и победители верхней; lower — с проигравшим верхней (борьба за медали
    после первого поражения); places — встречи за места ниже (в них идут проигравшие нижней ветви)."""
    ms = net.matches
    branch: dict[int, str] = {}

    def of(n: int) -> str:
        if n in branch:
            return branch[n]
        kinds = []
        for kind, ref in (ms[n].a, ms[n].b):
            if kind == 'seed':
                kinds.append('upper')
            elif kind == 'W':
                kinds.append(of(ref))
            else:
                src = of(ref)
                kinds.append('lower' if src == 'upper' and NETS[net.name]['kind'] == 'double' else 'places')
        b = 'places' if 'places' in kinds else ('lower' if 'lower' in kinds else 'upper')
        branch[n] = b
        return b

    for n in ms:
        of(n)
    return branch


def simulate(net: Net, order: list[int], branch: dict[int, str], rnd: random.Random, places_doc: list[int]) -> None:
    """Один прогон со случайными исходами: путь каждого игрока непротиворечив, места получают все."""
    ms = net.matches
    kind = NETS[net.name]['kind']
    winner: dict[int, int] = {}
    loser: dict[int, int] = {}
    losses: dict[int, int] = {}
    medal_losses: dict[int, int] = {}  # поражения в верхней и нижней ветвях
    final: dict[int, int] = {}
    limit = 2 if kind == 'double' else 1

    def who(inp: Ref) -> int:
        k, v = inp
        return v if k == 'seed' else (winner[v] if k == 'W' else loser[v])

    for n in order:
        m = ms[n]
        a, b = who(m.a), who(m.b)
        if a == b:
            raise SystemExit(f'{net.name}: во встрече {n} игрок сам с собой')
        for p in (a, b):
            if branch[n] != 'places' and medal_losses.get(p, 0) >= limit:
                raise SystemExit(f'{net.name}: за медали во встрече {n} играет выбывший')
        w, l = (a, b) if rnd.random() < 0.5 else (b, a)
        winner[n], loser[n] = w, l
        losses[l] = losses.get(l, 0) + 1
        if branch[n] != 'places':
            medal_losses[l] = medal_losses.get(l, 0) + 1
        if m.winner_place is not None:
            final[w] = m.winner_place
        if m.loser_place is not None:
            final[l] = m.loser_place
    if sorted(final) != list(range(1, NETS[net.name]['size'] + 1)):
        raise SystemExit(f'{net.name}: место получили не все')
    if sorted(final.values()) != places_doc:
        raise SystemExit(f'{net.name}: места {sorted(final.values())}')
    champion = next(p for p, pl in final.items() if pl == 1)
    if losses.get(champion, 0) != 0:
        raise SystemExit(f'{net.name}: чемпион с поражением')
    if kind == 'double':
        # До двух поражений: из борьбы за медали уходят на втором поражении; с одним — только 2-е и 3-е места.
        for p, pl in final.items():
            ml = medal_losses.get(p, 0)
            if pl == 1:
                continue
            if pl in (2, 3):
                if ml != 1:
                    raise SystemExit(f'{net.name}: место {pl} с {ml} поражениями за медали')
            elif ml != 2:
                raise SystemExit(f'{net.name}: место {pl} — ушёл из борьбы за медали с {ml} поражениями')


# ── Вывод ────────────────────────────────────────────────────────────


def ref_json(ref: Ref) -> dict:
    k, v = ref
    return {'seed': v} if k == 'seed' else ({'winner': v} if k == 'W' else {'loser': v})


def ref_text(ref: Ref) -> str:
    k, v = ref
    return f'поз.{v}' if k == 'seed' else (f'W{v}' if k == 'W' else f'L{v}')


def inputs_key(net: Net) -> list:
    """Граф встреч без подписей позиций посева и без мест: для сравнения копий листа."""
    pos: dict[int, int] = {}
    for m in sorted(net.matches.values(), key=lambda m: m.n):
        for inp in (m.a, m.b):
            if inp[0] == 'seed':
                pos[inp[1]] = len(pos)
    norm = lambda r: ('seed', pos[r[1]]) if r[0] == 'seed' else r  # noqa: E731
    return [(m.n, norm(m.a), norm(m.b)) for m in sorted(net.matches.values(), key=lambda m: m.n)]


def to_json(net: Net, branch: dict[int, str], notes: list[str]) -> dict:
    spec = NETS[net.name]
    return {
        'net': net.name,
        'kind': spec['kind'],
        'size': spec['size'],
        'source': {'book': 'docs/refs/setki-minus2-8-48-2026-12-04.xlsx',
                   'sheets': [s if a is None else f'{s}!{a}' for s, a in spec['parts']]},
        'generatedBy': 'front/scripts/minus2_extract.py',
        'notes': notes,
        'fixes': net.fixes,
        'matches': [
            {'n': m.n, 'a': ref_json(m.a), 'b': ref_json(m.b), 'winnerPlace': m.winner_place, 'loserPlace': m.loser_place,
             'branch': branch[m.n], 'cell': f'{m.sheet}!{m.cell}'}
            for m in sorted(net.matches.values(), key=lambda m: m.n)
        ],
    }


def dump(doc: dict) -> str:
    """JSON с встречей на строку: так фикстуру читают глазами и сверяют с листом."""
    head = {k: v for k, v in doc.items() if k != 'matches'}
    body = json.dumps(head, ensure_ascii=False, indent=1)[:-2]
    rows = ',\n'.join('  ' + json.dumps(m, ensure_ascii=False) for m in doc['matches'])
    return f'{body},\n "matches": [\n{rows}\n ]\n}}\n'


def main(argv: list[str]) -> None:
    sys.stdout.reconfigure(encoding='utf-8')
    wb = openpyxl.load_workbook(BOOK)
    if '--print' in argv:
        name = argv[argv.index('--print') + 1]
        name = name if name in NETS else f'{name}-2'
        net = extract(name, wb=wb)
        branch = classify(net)
        print(f'{name}: позиции посева по ячейкам: ' + ', '.join(f'{k}@{c}' for k, c in sorted(net.seeds.items())))
        for m in sorted(net.matches.values(), key=lambda m: m.n):
            pl = ''
            if m.winner_place is not None:
                pl += f'  победитель → {m.winner_place} место'
            if m.loser_place is not None:
                pl += f'  проигравший → {m.loser_place} место'
            print(f'  {m.n:>3} [{branch[m.n]:<6}] {m.sheet.strip()}!{m.cell:<5} {ref_text(m.a):>7} — {ref_text(m.b):<7}{pl}')
        return
    write = '--check' not in argv
    for name in NETS:
        net = extract(name, wb=wb)
        notes = check(net)
        for sheet, area in VARIANTS.get(name, []):
            other = extract(name, [(sheet, area)], wb=wb)
            if inputs_key(other) != inputs_key(net):
                raise SystemExit(f'{name}: копия {sheet}!{area} расходится с каноническим листом по встречам')
            same_labels = all((m.a, m.b) == (net.matches[m.n].a, net.matches[m.n].b) for m in other.matches.values())
            mine = {(m.n, m.winner_place, m.loser_place) for m in net.matches.values()}
            theirs = {(m.n, m.winner_place, m.loser_place) for m in other.matches.values()}
            place_diff = sorted(mine - theirs)
            notes.append(f'копия {sheet.strip()}!{area}: встречи те же'
                         + ('' if same_labels else ', позиции подписаны 1…N подряд')
                         + ('' if not place_diff else ', мест нет у встреч ' + ', '.join(str(n) for n, *_ in place_diff)))
        branch = classify(net)
        print(f'{name}: встреч {len(net.matches)}, последний № {max(net.matches)}, правок {len(net.fixes)}'
              + ''.join(f'\n    · {n}' for n in notes))
        if write:
            OUT.mkdir(parents=True, exist_ok=True)
            path = OUT / f'net-{name}.json'
            path.write_text(dump(to_json(net, branch, notes)), encoding='utf-8')
    if write:
        print(f'записано в {OUT.relative_to(ROOT).as_posix()}')


if __name__ == '__main__':
    main(sys.argv[1:])
