"use client";

import { useActionState, useState } from "react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { describeError } from "@/lib/api";
import { rise } from "@/lib/motion";

/** Names a new quiz. `create` saves it and shows it. */
export function NewQuizForm({
  create,
  onCancel,
  submitLabel,
  placeholder,
}: {
  create: (title: string) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
  placeholder: string;
}) {
  const [title, setTitle] = useState("");

  const [error, submit, pending] = useActionState<string | null>(async () => {
    const trimmed = title.trim();
    if (!trimmed) return "Give the quiz a title.";
    try {
      await create(trimmed);
      return null;
    } catch (err) {
      return describeError(err, "Couldn't create the quiz.");
    }
  }, null);

  return (
    <motion.form
      {...rise}
      action={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
      className="mb-8 border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <TextField
          label="Quiz title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={255}
          placeholder={placeholder}
          error={error}
          fieldClassName="flex-1"
          autoFocus
        />
        <div className="flex gap-3 sm:pt-7">
          <Button type="submit" variant="primary" pending={pending}>
            {pending ? "Creating…" : submitLabel}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </motion.form>
  );
}
