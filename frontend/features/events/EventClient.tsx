"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { AnimatePresence } from "motion/react";
import useSWR from "swr";
import { LoadError } from "@/components/LoadError";
import { Page, PageHeader, PageHeaderSkeleton } from "@/components/Page";
import { ResourceRow, ResourceRowSkeleton } from "@/components/ResourceRow";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingRegion, Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";
import { eventsApi } from "@/features/events/events-api";
import { NewQuizForm } from "@/features/quizzes/NewQuizForm";
import { quizApi } from "@/features/quizzes/quiz-api";
import { describeError } from "@/lib/api";
import { byOrderIndex } from "@/lib/options";
import type { EventSummary, QuizSummary } from "@/lib/types";
import type { EventStandings } from "@/features/session/session-types";
import { formatNumber } from "@/lib/format";

const CRUMBS = [{ href: "/dashboard", label: "Quizzes" }];

export function EventClient() {
  const { id: eventId } = useParams<{ id: string }>();
  const {
    data: event,
    error,
    mutate,
  } = useSWR<EventSummary>(`/api/events/${eventId}`);
  const [composing, setComposing] = useState(false);
  const [target, setTarget] = useState<QuizSummary | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { data: standings } = useSWR<EventStandings>(
    `/api/events/${eventId}/standings`,
  );

  if (!event) {
    return error ? (
      <Page>
        <LoadError
          error={error}
          resource="event"
          back={{ href: "/dashboard", label: "All quizzes" }}
          onRetry={() => void mutate()}
        />
      </Page>
    ) : (
      <EventSkeleton />
    );
  }

  const quizzes = byOrderIndex(event.quizzes);
  const nextOrderIndex =
    quizzes.reduce((max, quiz) => Math.max(max, quiz.orderIndex), 0) + 1;

  // From the cached event, not this render's: two changes can overlap.
  const patchQuizzes = (change: (quizzes: QuizSummary[]) => QuizSummary[]) =>
    mutate(
      (current) => current && { ...current, quizzes: change(current.quizzes) },
      { revalidate: false },
    );

  const deleteTarget = async () => {
    if (!target) return;
    await eventsApi.deleteQuiz(target.id);
    await patchQuizzes((quizzes) =>
      quizzes.filter((quiz) => quiz.id !== target.id),
    );
    toast.success(`Deleted "${target.title}"`);
  };

  const duplicate = async (quiz: QuizSummary) => {
    try {
      const copy = await quizApi.duplicate(quiz.id);
      await patchQuizzes((quizzes) => [
        ...quizzes,
        { id: copy.id, title: copy.title, orderIndex: copy.orderIndex },
      ]);
      toast.success(`Added "${copy.title}"`);
    } catch (err) {
      toast.error(describeError(err, "Couldn't duplicate the quiz."));
    }
  };

  const newQuizButton = (label: string) => (
    <Button variant="primary" icon="plus" onClick={() => setComposing(true)}>
      {label}
    </Button>
  );

  return (
    <Page>
      <PageHeader
        crumbs={CRUMBS}
        title={event.title}
        description={event.description || undefined}
      />

      <section aria-labelledby="quizzes-heading">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2
            id="quizzes-heading"
            className="text-xl font-semibold text-foreground"
          >
            Quizzes
          </h2>
          {!composing && quizzes.length > 0 && newQuizButton("New quiz")}
        </div>

        <AnimatePresence initial={false}>
          {composing && (
            <NewQuizForm
              key="new-quiz"
              submitLabel="Add quiz"
              placeholder="Round one: general knowledge"
              onCancel={() => setComposing(false)}
              create={async (title) => {
                const created = await eventsApi.createQuiz(eventId, {
                  title,
                  orderIndex: nextOrderIndex,
                });
                await patchQuizzes((quizzes) => [...quizzes, created]);
                setComposing(false);
              }}
            />
          )}
        </AnimatePresence>

        {quizzes.length === 0 ? (
          !composing && (
            <EmptyState
              title="No quizzes in this event yet"
              description="A quiz is a set of questions you host live. Add one to start writing questions."
              action={newQuizButton("Add a quiz")}
            />
          )
        ) : (
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {quizzes.map((quiz, index) => (
                <ResourceRow
                  key={quiz.id}
                  href={`/events/${eventId}/quizzes/${quiz.id}`}
                  title={quiz.title}
                  leading={
                    <span className="block w-6 font-mono text-sm text-subtle tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  }
                  duplicateLabel={`Duplicate quiz: ${quiz.title}`}
                  onDuplicate={() => void duplicate(quiz)}
                  deleteLabel={`Delete quiz: ${quiz.title}`}
                  onDelete={() => {
                    setTarget(quiz);
                    setConfirmOpen(true);
                  }}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {standings && standings.rounds.length > 0 && (
        <EventStandingsTable standings={standings} />
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Delete "${target?.title ?? ""}"?`}
        description="Its questions and every session's results will be permanently removed. This can't be undone."
        confirmLabel="Delete quiz"
        onConfirm={deleteTarget}
      />
    </Page>
  );
}

/**
 * The night so far: each round's latest finished session added up. Players
 * are matched across rounds by the name they joined with.
 */
function EventStandingsTable({ standings }: { standings: EventStandings }) {
  return (
    <section aria-labelledby="standings-heading" className="mt-16">
      <h2
        id="standings-heading"
        className="mb-1 text-xl font-semibold text-foreground"
      >
        Standings across rounds
      </h2>
      <p className="mb-4 text-sm text-subtle">
        Each round counts its latest session. Players are matched by the name
        they joined with, so ask teams to keep theirs.
      </p>
      <div className="overflow-x-auto border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-surface text-left text-subtle">
              <th scope="col" className="w-14 px-4 py-3 font-medium">
                Rank
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Player
              </th>
              {standings.rounds.map((round, index) => (
                <th
                  key={round.sessionId}
                  scope="col"
                  title={round.quizTitle}
                  className="w-16 px-2 py-3 text-right font-mono text-xs font-medium"
                >
                  R{index + 1}
                </th>
              ))}
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {standings.standings.map((entry) => (
              <tr
                key={entry.displayName}
                className="border-b border-border last:border-b-0"
              >
                <td
                  className={`px-4 py-3 font-mono tabular-nums ${
                    entry.rank === 1 && entry.total > 0
                      ? "text-accent"
                      : "text-subtle"
                  }`}
                >
                  {entry.rank}
                </td>
                <td className="max-w-48 truncate px-4 py-3 text-foreground">
                  {entry.displayName}
                </td>
                {entry.roundScores.map((score, index) => (
                  <td
                    key={standings.rounds[index].sessionId}
                    className="px-2 py-3 text-right font-mono text-muted tabular-nums"
                  >
                    {score === null ? (
                      <span className="text-subtle">–</span>
                    ) : (
                      formatNumber(score)
                    )}
                  </td>
                ))}
                <td className="px-4 py-3 text-right font-mono font-semibold text-foreground tabular-nums">
                  {formatNumber(entry.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-subtle">
        {standings.rounds.map((round, index) => (
          <li key={round.sessionId}>
            <span className="font-mono">R{index + 1}</span> {round.quizTitle}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function EventSkeleton() {
  return (
    <Page>
      <LoadingRegion label="Loading event">
        <PageHeaderSkeleton crumbs description titleWidth="w-64" />
        <div className="mb-4 flex items-center justify-between">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-11 w-32" />
        </div>
        <ul className="flex flex-col gap-2">
          {[0, 1, 2].map((row) => (
            <ResourceRowSkeleton key={row} subtitle={false} leading />
          ))}
        </ul>
      </LoadingRegion>
    </Page>
  );
}
