import React from 'react';
import { Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const DEFAULT_COSTS = {
  roadmap: 5,
  global_insight: 10,
  vision_roadmaps_insight: 3,
  reschedule: 3,
  vision_insight: 2,
  phase_insight: 1,
  refine_step: 1,
  habit_from_task: 2,
  habits_from_goal: 2,
  habit_insight: 1
};

export function useActionCost(action) {
  const { account } = useAuth();
  const n = account?.costs?.[action];
  return typeof n === 'number' ? n : DEFAULT_COSTS[action] ?? 0;
}

const TONES = {
  dark: 'bg-white/15 text-white',
  light: 'bg-ink-900/[0.07] text-ink-800',
  marigold: 'bg-marigold-200 text-ink-900'
};

export default function EnergyCost({ action, times = 1, tone = 'light', className = '' }) {
  const unit = useActionCost(action);
  const n = unit * times;
  if (!n) return null;
  return (
    <span
      className={`inline-flex items-center gap-px shrink-0 rounded-full pl-1.5 pr-1 py-px text-[10px] font-extrabold tabular-nums leading-4 ${TONES[tone] || TONES.light} ${className}`}
      title={`Memakai ${n} Energy`}
    >
      <span aria-hidden="true">{n}</span>
      <Zap className="w-3 h-3 fill-current" aria-hidden="true" />
      <span className="sr-only">, memakai {n} Energy</span>
    </span>
  );
}
