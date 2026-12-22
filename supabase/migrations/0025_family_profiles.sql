-- =====================================================================
-- Living Dose v0.51: FAMILY PROFILES. Run once in Supabase → SQL Editor. Safe to run again.
-- Lets what a member records for the people they look after (meals, water, weight and
-- height, notes) follow them between their own devices. Like all personal data in
-- user_documents, only the member themselves can read or change it.
-- =====================================================================
alter table public.user_documents drop constraint if exists user_documents_kind_check;
alter table public.user_documents add constraint user_documents_kind_check check (kind in (
  'mealPlan', 'planSeen', 'habits', 'diary', 'household', 'notifications',
  'community', 'savedArticles', 'articleFeedback', 'healthCheckDraft',
  'healthGoals', 'carePlanProgress', 'familyCare'));
