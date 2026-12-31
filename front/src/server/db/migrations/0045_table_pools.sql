-- Подгруппы таблицей ✳ 31.12.2026 (ENGINE.md «Подгруппы и финал»): формат group_playoff теперь берёт число подгрупп, выходящих и финал из
-- настроек. У прежних турниров с ним всё было задано кодом: двое из группы, олимпийская сетка без третьего места — записываем это им.
UPDATE tournaments_tournament t SET
  pool_count = GREATEST(2, COALESCE(NULLIF((SELECT count(*) FROM tournaments_tournamentgroup g WHERE g.tournament_id = t.id), 0),
    CEIL((SELECT count(*) FROM tournaments_tournamentparticipant p WHERE p.tournament_id = t.id)::numeric / GREATEST(2, t.group_size)))),
  pool_advance = 2, final_format = 'single_elimination', no_third_place_match = true, play_places = false, lower_final = false
WHERE t.format = 'group_playoff';
