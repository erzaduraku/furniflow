-- The wall letters are computed by the app now (A top, B left, C bottom, D right), so the generated names go away.
-- Names typed by users stay. Projects with a published design are left alone: the name is part of the approved design.
update public.walls w
set name = null
from public.rooms r
where r.id = w.room_id
  and w.name ~ '^Muri [A-H]$'
  and not exists (
    select 1 from public.design_reviews d where d.project_id = r.project_id and d.status <> 'superseded'
  );
