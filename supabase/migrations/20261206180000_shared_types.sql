-- M5: extra top-ups and each phone's monthly savings contribution (a total
-- only, logic.md §2) travel as shared items too.
alter table public.shared_items drop constraint shared_items_type_check;
alter table public.shared_items add constraint shared_items_type_check
  check (type in ('ours_txn', 'loan', 'fund', 'allocation', 'topup', 'contribution', 'upcoming_cost', 'agenda_note', 'settings'));
