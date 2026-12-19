-- v0.40: health goals follow the member between devices, like their meal plan and habits.
-- Adds 'healthGoals' to the kinds of personal data that can be stored.
-- Safe to run more than once.

alter table public.user_documents drop constraint if exists user_documents_kind_check;

alter table public.user_documents add constraint user_documents_kind_check check (kind in (
  'mealPlan', 'planSeen', 'habits', 'diary', 'household', 'notifications',
  'community', 'savedArticles', 'articleFeedback', 'healthCheckDraft',
  'healthGoals'));
