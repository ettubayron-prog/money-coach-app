-- A rule with no category means "always ask me for this merchant".
alter table public.categorization_rules alter column category_id drop not null;
