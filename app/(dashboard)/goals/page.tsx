"use strict";
"use client";

import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import GoalCard from "@/components/features/GoalCard";
import CreateGoalModal from "@/components/features/CreateGoalModal";
import Button from "@/components/ui/Button";
import { Plus, Target, CheckCircle2, AlertTriangle } from "lucide-react";
import AppSkeleton from "@/components/ui/AppSkeleton";
import { useProfile } from "@/context/ProfileContext";

type GoalStatusFields = { target_amount?: number | null; target_year?: number | null; current_value: number; shortfall: number };

const isOnTrack = (g: GoalStatusFields) =>
  (g.target_amount ?? 0) > 0 &&
  (g.current_value >= (g.target_amount ?? 0) || ((g.target_year ?? 0) > 0 && !(g.shortfall > 0)));
const needsAttention = (g: GoalStatusFields) =>
  (g.target_amount ?? 0) > 0 && (g.target_year ?? 0) > 0 && g.current_value < (g.target_amount ?? 0) && g.shortfall > 0;

function Section({ title, dot, count, children }: { title: string; dot: string; count: number; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {title}
        <span className="rounded-full bg-neutral-100 dark:bg-white/10 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-neutral-500 dark:text-neutral-300">
          {count}
        </span>
      </h2>
      {children}
    </section>
  );
}

function EmptyHint({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-2xl border border-dashed border-neutral-200 dark:border-white/10 p-5 text-sm text-neutral-500 dark:text-neutral-400 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
    >
      {text}
    </button>
  );
}

export default function GoalsPage() {
  const { profiles, activeProfileId } = useProfile();
  const [goals, setGoals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<any>(null);

  useEffect(() => {
    loadGoals();
  }, [activeProfileId]);

  const loadGoals = async () => {
    setLoading(true);
    try {
      const data = await api.getGoals(activeProfileId);
      setGoals(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const deleteGoal = async (id: number) => {
    if (!confirm("Are you sure you want to delete this goal?")) return;
    try {
      await api.deleteGoal(id);
      loadGoals();
    } catch (err) {
      console.error(err);
    }
  };

  const handleEditGoal = (goal: any) => {
    setEditingGoal(goal);
    setShowCreateModal(true);
  };

  const handleCloseModal = () => {
    setShowCreateModal(false);
    setEditingGoal(null);
  };

  const familyGoals = goals.filter((g) => g.goal_type === "FAMILY");
  const personalGoals = goals.filter((g) => g.goal_type === "PERSONAL");

  // Get profiles that have at least one personal goal
  const profilesWithGoals = profiles.filter((p) =>
    personalGoals.some((g) => g.profile_id === p.id)
  );

  // Remaining personal goals that aren't mapped to any profile (e.g. unassigned)
  const unassignedPersonalGoals = personalGoals.filter(
    (g) => !profiles.some((p) => p.id === g.profile_id)
  );

  const onTrackCount = goals.filter(isOnTrack).length;
  const attentionCount = goals.filter(needsAttention).length;

  const renderGrid = (list: any[]) => (
    <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
      {list.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          onEdit={() => handleEditGoal(goal)}
          onDelete={() => deleteGoal(goal.id)}
        />
      ))}
    </div>
  );

  return (
    <div className="pb-32 lg:pb-10 min-h-screen animate-fade-in text-neutral-900 dark:text-white">
      {/* Header */}
      <div className="px-4 pt-8 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">Goals</h1>
          {!loading && goals.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-full bg-neutral-100 dark:bg-white/10 px-2.5 py-1 text-neutral-600 dark:text-neutral-300">
                {goals.length} goal{goals.length === 1 ? "" : "s"}
              </span>
              {onTrackCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 size={12} /> {onTrackCount} on track
                </span>
              )}
              {attentionCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 text-amber-700 dark:text-amber-400">
                  <AlertTriangle size={12} /> {attentionCount} need{attentionCount === 1 ? "s" : ""} attention
                </span>
              )}
            </div>
          ) : (
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Link your investments to what you are saving for
            </p>
          )}
        </div>
        {goals.length > 0 && (
          <Button onClick={() => setShowCreateModal(true)} className="gap-2 shrink-0">
            <Plus size={18} /> New goal
          </Button>
        )}
      </div>

      <div className="px-4">
        {loading ? (
          <AppSkeleton />
        ) : goals.length > 0 ? (
          <div className="space-y-10">
            {/* 1. Family Shared Goals */}
            {(activeProfileId === "all" || familyGoals.length > 0) && (
              <Section title="Family goals" dot="bg-amber-500" count={familyGoals.length}>
                {familyGoals.length > 0
                  ? renderGrid(familyGoals)
                  : <EmptyHint onClick={() => setShowCreateModal(true)} text="No family goals yet. Create one to combine investments from several family members." />}
              </Section>
            )}

            {/* 2. Personal Goals */}
            {activeProfileId === "all" ? (
              <>
                {profilesWithGoals.map((profile) => {
                  const profileGoals = personalGoals.filter((g) => g.profile_id === profile.id);
                  return (
                    <Section key={profile.id} title={`${profile.name}'s goals`} dot="bg-blue-500" count={profileGoals.length}>
                      {renderGrid(profileGoals)}
                    </Section>
                  );
                })}
                {unassignedPersonalGoals.length > 0 && (
                  <Section title="Other personal goals" dot="bg-blue-400" count={unassignedPersonalGoals.length}>
                    {renderGrid(unassignedPersonalGoals)}
                  </Section>
                )}
              </>
            ) : (
              <Section title="Personal goals" dot="bg-blue-500" count={personalGoals.length}>
                {personalGoals.length > 0
                  ? renderGrid(personalGoals)
                  : <EmptyHint onClick={() => setShowCreateModal(true)} text="No personal goals for this profile yet. Tap to add one." />}
              </Section>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-md rounded-3xl border border-neutral-200 dark:border-white/[0.07] bg-white dark:bg-[#151A23] px-6 py-12 text-center shadow-sm">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-500/10">
              <Target className="text-primary-500" size={30} />
            </div>
            <h3 className="mb-2 text-lg font-bold dark:text-white">What are you saving for?</h3>
            <p className="mx-auto mb-6 max-w-xs text-sm text-neutral-500 dark:text-neutral-400">
              A house, your child&apos;s education, retirement. Create a goal and link your funds, stocks or FDs to see how close you are.
            </p>
            <Button onClick={() => setShowCreateModal(true)} className="gap-2">
              <Plus size={18} /> Create your first goal
            </Button>
          </div>
        )}
      </div>

      <CreateGoalModal
        isOpen={showCreateModal}
        onClose={handleCloseModal}
        onSuccess={loadGoals}
        goalToEdit={editingGoal}
      />
    </div>
  );
}
