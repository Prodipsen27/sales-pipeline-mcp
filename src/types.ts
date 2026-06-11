export const STAGES = [
  "Discovery",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Closed Won",
  "Closed Lost",
] as const;

export type Stage = (typeof STAGES)[number];

export interface Deal {
  id: number;
  company: string;
  value: number;
  stage: Stage;
  owner: string;
  last_stage_change: string;   // YYYY-MM-DD
  created_at: string;          // YYYY-MM-DD
}
