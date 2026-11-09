-- TEXAS VALUES LOOKED UP BY HAND (9 Nov 2026). lib/tx/manualLookup.js.
--
-- Districts with no bulk file before the protest deadline ('lookup' in
-- lib/tx/inSeason.js): once notices are out, staff type this year's market and
-- appraised value for each home a reservation compares against, from the
-- district's own property search. One row per home per tax year, shared by
-- every order that uses it. Written only by /api/admin-lookups (service role).
create table if not exists tx_manual_values (
  cad_id          integer      not null,
  tax_year        integer      not null,
  account_number  text         not null,
  market_value    numeric(14,0),
  appraised_value numeric(14,0),
  not_found       boolean      not null default false,
  entered_by      text,
  entered_at      timestamptz  not null default now(),
  primary key (cad_id, tax_year, account_number),
  constraint tx_manual_values_has_values check (not_found or (market_value > 0 and appraised_value > 0 and appraised_value <= market_value))
);

alter table tx_manual_values enable row level security;
-- No policies: only the service role (server) reads or writes it.
