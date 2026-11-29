"""SQL: правила удаления внешних ключей на уровне базы — как `on_delete` моделей Django ✳ (29.11.2026,
MIGRATION.md). Django создаёт ключи без ON DELETE и каскадит в Python; сервер Next удаляет строки
напрямую, поэтому правила переносятся в базу. Запуск из back/:
python rating/tools/dump_fk_on_delete.py > ../front/src/server/db/migrations/0001_fk_on_delete.sql
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "tt_back.settings")

import django  # noqa: E402

django.setup()

from django.apps import apps  # noqa: E402
from django.db import connection, models  # noqa: E402

ACTION = {models.CASCADE: "CASCADE", models.SET_NULL: "SET NULL"}

with connection.cursor() as c:
    c.execute(
        """
        select tc.table_name, kcu.column_name, tc.constraint_name, ccu.table_name, ccu.column_name
        from information_schema.table_constraints tc
        join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name
        join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name
        where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'
        """
    )
    existing = {(t, col): (name, rt, rc) for t, col, name, rt, rc in c.fetchall()}

print("-- Правила удаления внешних ключей — как on_delete моделей Django (см. back/rating/tools/dump_fk_on_delete.py).")
print("-- Имена ограничений — те, что создали миграции Django; ключи остаются DEFERRABLE INITIALLY DEFERRED.")
for model in apps.get_models(include_auto_created=True):
    for f in model._meta.local_fields:
        if not isinstance(f, models.ForeignKey):
            continue
        action = ACTION.get(f.remote_field.on_delete)
        key = (model._meta.db_table, f.column)
        if not action or key not in existing:
            continue
        name, rt, rc = existing[key]
        t = model._meta.db_table
        print(f'ALTER TABLE "{t}" DROP CONSTRAINT "{name}", ADD CONSTRAINT "{name}" FOREIGN KEY ("{f.column}") '
              f'REFERENCES "{rt}" ("{rc}") ON DELETE {action} DEFERRABLE INITIALLY DEFERRED;')
