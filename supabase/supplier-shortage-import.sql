begin;
alter table public.supplier_shortages
  add column import_fingerprint text,
  add column import_row integer,
  add constraint supplier_shortage_import_valid check (
    (import_fingerprint is null and import_row is null) or
    (import_fingerprint is not null and import_fingerprint ~ '^[a-f0-9]{64}$' and import_row is not null and import_row >= 0)
  ),
  add constraint supplier_shortage_import_unique unique (sector, import_fingerprint, import_row);
grant insert (import_fingerprint, import_row) on public.supplier_shortages to authenticated;
commit;
