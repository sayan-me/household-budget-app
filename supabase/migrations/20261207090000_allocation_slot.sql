-- One allocation per household per month, enforced by the server too
-- (Graphify review on PR 5: two phones could both pass their local check).
-- `slot` is an opaque hash of the household key and "allocation:{month}",
-- made on the phone, so the server never learns the month.
alter table public.shared_items add column slot text;

create unique index shared_items_live_slot on public.shared_items (household_id, slot)
  where slot is not null and not deleted;
