-- Automatic pricing is switched off: the admin types the price of each quotation by hand. The pricing engine, its
-- tables and settings stay; set this flag to true to bring them back.
alter table public.workshop_settings add column if not exists auto_pricing boolean not null default false;
