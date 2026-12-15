export type Specialty = 'ped' | 'obs' | 'gyn' | 'im' | 'surg' | 'psych' | 'neur' | 'inf' | 'prev' | 'stats' | 'engl' | 'orl' | 'oph' | 'derm';

export interface Vitals {
  TA?: string;
  FC?: string;
  Temp?: string;
  FR?: string;
  SatO2?: string;
}

export interface DynamicValue {
  min: number;
  max: number;
  unit: string;
  isBorderline?: boolean;
}

export interface PatientIntro {
  name: string;
  arrival_scenario: string;
  time_limit_sec: number;
}

export interface SafetyFlags {
  contraindication?: boolean;
  lethal_risk?: boolean;
  decision_critical?: boolean;
  lethal_if_discarded?: boolean;
  is_critical_dxd?: boolean;
}

export interface CardScoring {
  points: number;
  error_type?: 'omission' | 'hoarding' | 'lethal_omission' | 'lethal_hazard' | 'lethal_commission' | 'critical_dxd';
  vazquez_comment?: string;
}

export interface Card {
  card_id: string;
  ui_icon: string;
  category: string;
  card_text: string;
  expected_action: 'keep' | 'discard';
  dynamic_value?: DynamicValue;
  safety_flags?: SafetyFlags;
  scoring: CardScoring;
}

export interface BossQuestion {
  question: string;
  q?: string; // legacy alias
  options: string[];
  correct_index: number;
}

export interface QTEConfig {
  enabled: boolean;
  timeLimit: number; // seconds
}

export interface BossFightTriad {
  trigger: 'after_cards';
  questions: BossQuestion[];
  qte_fallback?: QTEConfig; // Quick-Time Event if no questions provided
}

export interface EnarmPearl {
  id?: string;
  category?: string;
  rarity?: 'common' | 'rare' | 'epic' | 'legendary';
  title: string;
  text: string;
  gpc_ref?: string;
}

export interface ClinicalCase {
  case_id: string;
  version: 'v3_swipe_action';
  theme_config: string;
  difficulty: 'standard' | 'hard' | 'extreme';
  patient_intro: PatientIntro;
  card_stream: Card[];
  boss_fight_triad?: BossFightTriad;
  enarm_pearl?: EnarmPearl;
  perla_enarm?: EnarmPearl; // legacy support
}

export interface PlayerStats {
  xp: number;
  coins: number;
  correct_swipes: number;
  mistakes: number;
  cases_solved: number;
  best_score: number;
  total_sessions: number;
}

/** Narrative items from src/data/lore (rewards, penalties, lab/archive/systemic events). */
export interface LoreItem {
  id: string;
  nombre: string;
  texto?: string;
  frases?: { start?: string; end?: string };
  efecto?: { tipo: string; valor?: number; duracion?: number };
}
export type CaseOutcome = 'perfect' | 'correct_with_errors' | 'rescued' | 'failed';

export type CaseResult = {
  caseId: string;
  specialty: Specialty;
  outcome: CaseOutcome;
  mistakes: number;
  lethalErrors: number;
  timeSpentMs: number;
  /** Cards the player actually decided in this case (denominator for precision). */
  cardsSeen: number;
  xpEarned: number;
  coinsEarned: number;
  pearlId: string | null;
};

/** One shift (guardia). XP/coins/pearls are derived from caseResults (ADR 007). */
export type SessionState = {
  startedAt: number;
  caseResults: CaseResult[];
  maxCombo: number;
};

export interface SessionMetrics {
  precision: number;
  survivalRate: number;
  grade: 'S' | 'A' | 'B' | 'C';
  xpEarned: number;
  coinsEarned: number;
  maxCombo: number;
  casesCompleted: number;
  casesFailed: number;
  casesScheduledAhead: number;
}
