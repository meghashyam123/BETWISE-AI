/** The complete list of product events. The Worker rejects anything else, and events carry a name only. */
export const EVENTS = [
  'landing_page_viewed', 'playground_started', 'playground_completed', 'workspace_created', 'onboarding_completed', 'decision_created', 'decision_analysis_completed', 'boardroom_started', 'boardroom_completed',
  'simulation_completed', 'feedback_uploaded', 'insight_generated', 'opportunity_created', 'prd_generated', 'experiment_created', 'report_exported', 'report_shared', 'decision_approved', 'outcome_recorded', 'ai_feedback_submitted',
  'first_session_started', 'first_session_activated', 'tool_used',
] as const;
export type EventName = (typeof EVENTS)[number];
