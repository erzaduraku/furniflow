"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FilterSelect } from "@/components/layout/filter-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { createProductionTask, deleteProductionTask, updateProductionTask, updateTaskProgress } from "../actions/production-actions";
import type { ProductionTask } from "../queries/production-queries";
import {
  isOverdue,
  PRIORITIES,
  PRIORITY_LABELS,
  PRODUCTION_STAGES,
  PRODUCTION_STATUS_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type Priority,
  type ProductionStage,
  type TaskStatus,
} from "../status";
import { PriorityBadge } from "./production-badges";

type Props = {
  orderId: string;
  tasks: ProductionTask[];
  currentStage: string;
  canManage: boolean;
  userId: string;
  assignees: { id: string; name: string }[];
  today: string;
  finished: boolean;
};

type TaskForm = { title: string; description: string; stage: ProductionStage; assignedTo: string; priority: Priority; plannedStartDate: string; dueDate: string; notes: string };
const NONE = "__none__";
const SELECT = "h-8 rounded-md border border-input bg-transparent px-2 text-sm";

const emptyForm = (stage: string): TaskForm => ({
  title: "",
  description: "",
  stage: (PRODUCTION_STAGES as readonly string[]).includes(stage) ? (stage as ProductionStage) : "materials_preparation",
  assignedTo: "",
  priority: "normal",
  plannedStartDate: "",
  dueDate: "",
  notes: "",
});

/** Tasks grouped by stage: managers create/edit/assign; assignees update status and notes of their tasks. */
export function TaskPanel({ orderId, tasks, currentStage, canManage, userId, assignees, today, finished }: Props) {
  const [creating, setCreating] = useState(false);
  const stages = PRODUCTION_STAGES.filter((s) => tasks.some((t) => t.stage === s));
  const done = tasks.filter((t) => t.status === "done").length;
  const active = tasks.filter((t) => t.status !== "cancelled").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {done} of {active} tasks done
        </p>
        {canManage && !finished && !creating && (
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> Add task
          </Button>
        )}
      </div>
      {creating && <TaskEditor orderId={orderId} assignees={assignees} initial={emptyForm(currentStage)} onDone={() => setCreating(false)} />}
      {tasks.length === 0 && !creating && <p className="text-sm text-muted-foreground">No tasks yet.</p>}
      {stages.map((stage) => (
        <section key={stage} className="space-y-2">
          <h4 className="text-sm font-medium">{PRODUCTION_STATUS_LABELS[stage]}</h4>
          <ul className="space-y-2">
            {tasks
              .filter((t) => t.stage === stage)
              .map((task) => (
                <TaskRow key={task.id} orderId={orderId} task={task} canManage={canManage} canProgress={canManage || task.assigned_to === userId} assignees={assignees} today={today} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function TaskRow({ orderId, task, canManage, canProgress, assignees, today }: { orderId: string; task: ProductionTask; canManage: boolean; canProgress: boolean; assignees: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(task.notes ?? "");
  const overdue = isOverdue(task.due_date, task.status, today);

  const progress = (status: TaskStatus, withNotes?: boolean) =>
    startTransition(async () => {
      setError(undefined);
      const result = await updateTaskProgress(orderId, task.id, status, withNotes ? notes : undefined);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });

  if (editing)
    return (
      <li>
        <TaskEditor
          orderId={orderId}
          taskId={task.id}
          updatedAt={task.updated_at}
          assignees={assignees}
          initial={{
            title: task.title,
            description: task.description ?? "",
            stage: task.stage as ProductionStage,
            assignedTo: task.assigned_to ?? "",
            priority: task.priority,
            plannedStartDate: task.planned_start_date ?? "",
            dueDate: task.due_date ?? "",
            notes: task.notes ?? "",
          }}
          onDone={() => setEditing(false)}
        />
      </li>
    );

  return (
    <li className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className={task.status === "done" || task.status === "cancelled" ? "font-medium text-muted-foreground line-through" : "font-medium"}>{task.title}</p>
          <p className="text-xs text-muted-foreground">
            {task.assignee ? task.assignee.full_name || task.assignee.email : "Unassigned"}
            {task.planned_start_date && ` · start ${task.planned_start_date}`}
            {task.due_date && <span className={overdue ? "text-destructive" : undefined}> · due {task.due_date}{overdue && " (overdue)"}</span>}
            {task.completed_at && ` · completed ${task.completed_at.slice(0, 10)}`}
          </p>
          {task.description && <p className="mt-1 whitespace-pre-line">{task.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <PriorityBadge priority={task.priority} />
          {canProgress ? (
            <select className={SELECT} aria-label={`Status of ${task.title}`} value={task.status} disabled={pending} onChange={(e) => progress(e.target.value as TaskStatus)}>
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {TASK_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          ) : (
            <Badge variant="outline">{TASK_STATUS_LABELS[task.status]}</Badge>
          )}
          {canManage && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Delete ${task.title}`}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await deleteProductionTask(orderId, task.id);
                    if (!result.ok) setError(result.error);
                    else router.refresh();
                  })
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </>
          )}
          {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Saving" />}
        </div>
      </div>
      {canProgress ? (
        <div className="flex gap-2">
          <Input aria-label={`Notes for ${task.title}`} placeholder="Notes" maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button size="sm" variant="outline" disabled={pending || notes === (task.notes ?? "")} onClick={() => progress(task.status, true)}>
            Save note
          </Button>
        </div>
      ) : (
        task.notes && <p className="text-muted-foreground">Notes: {task.notes}</p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

function TaskEditor({ orderId, taskId, updatedAt, initial, assignees, onDone }: { orderId: string; taskId?: string; updatedAt?: string; initial: TaskForm; assignees: { id: string; name: string }[]; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [form, setForm] = useState(initial);
  const set = <K extends keyof TaskForm>(key: K, value: TaskForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const result = taskId && updatedAt ? await updateProductionTask(orderId, taskId, updatedAt, form) : await createProductionTask(orderId, form);
      if (!result.ok) return setError(result.error);
      onDone();
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border bg-muted/30 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`t-title-${taskId ?? "new"}`}>Title</Label>
          <Input id={`t-title-${taskId ?? "new"}`} required maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Stage</Label>
          <FilterSelect label="Stage" className="w-full" items={PRODUCTION_STAGES.map((s) => ({ value: s, label: PRODUCTION_STATUS_LABELS[s] }))} value={form.stage} onChange={(v) => v && set("stage", v as ProductionStage)} />
        </div>
        <div className="space-y-1">
          <Label>Assignee</Label>
          <FilterSelect label="Assignee" className="w-full" items={[{ value: NONE, label: "Unassigned" }, ...assignees.map((a) => ({ value: a.id, label: a.name }))]} value={form.assignedTo || NONE} onChange={(v) => set("assignedTo", v === NONE ? "" : v)} />
        </div>
        <div className="space-y-1">
          <Label>Priority</Label>
          <FilterSelect label="Priority" className="w-full" items={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} value={form.priority} onChange={(v) => v && set("priority", v as Priority)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor={`t-start-${taskId ?? "new"}`}>Planned start</Label>
            <Input id={`t-start-${taskId ?? "new"}`} type="date" value={form.plannedStartDate} onChange={(e) => set("plannedStartDate", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`t-due-${taskId ?? "new"}`}>Due</Label>
            <Input id={`t-due-${taskId ?? "new"}`} type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </div>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor={`t-desc-${taskId ?? "new"}`}>Description</Label>
          <Textarea id={`t-desc-${taskId ?? "new"}`} maxLength={5000} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {taskId ? "Save task" : "Create task"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
