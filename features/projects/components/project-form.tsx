"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { createProject, updateProject } from "../actions/project-actions";
import {
  projectFormSchema,
  type ProjectFormDefaults,
  type ProjectFormField,
  type ProjectFormInput,
  type ProjectFormValues,
} from "../schemas/project-form";
import { PROJECT_STATUSES, PROJECT_TYPES, STATUS_LABELS, TYPE_LABELS, statusOptions } from "../status";
import type { CustomerOption, EmployeeOption } from "../types";
import { CustomerPicker } from "./customer-picker";

const UNASSIGNED = "__none__";

type Props = {
  isAdmin: boolean;
  staff: EmployeeOption[];
  defaultValues?: ProjectFormDefaults;
  initialCustomer?: CustomerOption | null;
  /** Present when editing: the project and the `updated_at` the form was loaded with. */
  project?: { id: string; updatedAt: string; status: string };
};

const FIELD_DEFAULTS: Record<ProjectFormField, string> = {
  name: "",
  customer_id: "",
  description: "",
  project_type: "kitchen",
  status: "draft",
  assigned_to: "",
  estimated_price: "",
  actual_price: "",
  internal_notes: "",
  change_note: "",
};

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={`${id}-error`} className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function FieldLabel({ htmlFor, label, required }: { htmlFor: string; label: string; required?: boolean }) {
  return (
    <Label htmlFor={htmlFor}>
      {label}
      {required ? <span className="text-destructive"> *</span> : <span className="font-normal text-muted-foreground"> (opsional)</span>}
    </Label>
  );
}

export function ProjectForm({ isAdmin, staff, defaultValues, initialCustomer = null, project }: Props) {
  const [pending, startTransition] = useTransition();
  const [customer, setCustomer] = useState<CustomerOption | null>(initialCustomer);
  const form = useForm<ProjectFormInput, unknown, ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    mode: "onTouched",
    // Type and status come from database values limited by CHECK constraints; the resolver validates them again.
    defaultValues: { ...FIELD_DEFAULTS, ...defaultValues, customer_id: initialCustomer?.id ?? "" } as ProjectFormInput,
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(() => {
    // Send the raw form values: the Server Action validates them again with the same schema.
    const values = form.getValues();
    startTransition(async () => {
      // On success the action redirects; it only returns on failure.
      const result = project
        ? await updateProject(project.id, project.updatedAt, values)
        : await createProject(values);
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as ProjectFormField, { message }, { shouldFocus: true });
      }
      if (result.error) form.setError("root", { message: result.error });
    });
  });

  const field = (name: ProjectFormField) => {
    const id = `project-${name}`;
    const error = errors[name]?.message;
    return { id, error, aria: { "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : undefined } };
  };

  const statuses = project ? statusOptions(project.status) : PROJECT_STATUSES;
  const statusItems = statuses.map((value) => ({ value, label: STATUS_LABELS[value] }));
  const typeItems = PROJECT_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }));
  const staffItems = [{ value: UNASSIGNED, label: "Pa përgjegjës" }, ...staff.map((p) => ({ value: p.id, label: p.name }))];

  const name = field("name");
  const customerField = field("customer_id");
  const description = field("description");
  const type = field("project_type");
  const status = field("status");
  const assignee = field("assigned_to");
  const estimate = field("estimated_price");
  const actual = field("actual_price");
  const notes = field("internal_notes");
  const changeNote = field("change_note");

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {errors.root?.message && (
        <Alert variant="destructive" role="alert" className="sm:col-span-2">
          <AlertCircle aria-hidden />
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-2 sm:col-span-2">
        <FieldLabel htmlFor={name.id} label="Emri i projektit" required />
        <Input id={name.id} {...name.aria} {...form.register("name")} />
        <FieldError id={name.id} message={name.error} />
      </div>

      <div className="grid gap-2 sm:col-span-2">
        <FieldLabel htmlFor={customerField.id} label="Klienti" required />
        <CustomerPicker
          id={customerField.id}
          value={customer}
          disabled={Boolean(project)}
          invalid={Boolean(customerField.error)}
          describedBy={customerField.aria["aria-describedby"]}
          onChange={(next) => {
            setCustomer(next);
            form.setValue("customer_id", next?.id ?? "", { shouldValidate: true, shouldDirty: true });
          }}
        />
        {project && <p className="text-xs text-muted-foreground">Klienti i projektit nuk mund të ndryshohet.</p>}
        <FieldError id={customerField.id} message={customerField.error} />
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={type.id} label="Lloji i projektit" required />
        <Controller
          control={form.control}
          name="project_type"
          render={({ field: control }) => (
            <Select items={typeItems} value={control.value} onValueChange={(value) => value && control.onChange(value)}>
              <SelectTrigger id={type.id} className="w-full" {...type.aria}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {typeItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <FieldError id={type.id} message={type.error} />
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={status.id} label="Statusi" required />
        <Controller
          control={form.control}
          name="status"
          render={({ field: control }) => (
            <Select items={statusItems} value={control.value} onValueChange={(value) => value && control.onChange(value)}>
              <SelectTrigger id={status.id} className="w-full" {...status.aria}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <FieldError id={status.id} message={status.error} />
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={assignee.id} label="Përgjegjës" />
        <Controller
          control={form.control}
          name="assigned_to"
          render={({ field: control }) => (
            <Select
              items={staffItems}
              value={control.value || UNASSIGNED}
              disabled={!isAdmin}
              onValueChange={(value) => control.onChange(!value || value === UNASSIGNED ? "" : value)}
            >
              <SelectTrigger id={assignee.id} className="w-full" {...assignee.aria}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {staffItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {!isAdmin && <p className="text-xs text-muted-foreground">Vetëm administratorët mund ta ndryshojnë përgjegjësin.</p>}
        <FieldError id={assignee.id} message={assignee.error} />
      </div>

      <div className="grid gap-2">
        <FieldLabel htmlFor={estimate.id} label="Çmimi i vlerësuar (EUR)" />
        <Input id={estimate.id} inputMode="decimal" placeholder="0.00" {...estimate.aria} {...form.register("estimated_price")} />
        <FieldError id={estimate.id} message={estimate.error} />
      </div>

      {isAdmin && (
        <div className="grid gap-2">
          <FieldLabel htmlFor={actual.id} label="Çmimi real (EUR, vetëm admin)" />
          <Input id={actual.id} inputMode="decimal" placeholder="0.00" {...actual.aria} {...form.register("actual_price")} />
          <FieldError id={actual.id} message={actual.error} />
        </div>
      )}

      <div className="grid gap-2 sm:col-span-2">
        <FieldLabel htmlFor={description.id} label="Përshkrimi" />
        <Textarea id={description.id} rows={4} {...description.aria} {...form.register("description")} />
        <FieldError id={description.id} message={description.error} />
      </div>

      <div className="grid gap-2 sm:col-span-2">
        <FieldLabel htmlFor={notes.id} label="Shënime të brendshme (vetëm për stafin)" />
        <Textarea id={notes.id} rows={4} {...notes.aria} {...form.register("internal_notes")} />
        <FieldError id={notes.id} message={notes.error} />
      </div>

      {project && (
        <div className="grid gap-2 sm:col-span-2">
          <FieldLabel htmlFor={changeNote.id} label="Përshkrimi i ndryshimit" />
          <Input
            id={changeNote.id}
            placeholder="Çfarë ndryshoi dhe pse? Ruhet me versionin e ri."
            {...changeNote.aria}
            {...form.register("change_note")}
          />
          <FieldError id={changeNote.id} message={changeNote.error} />
        </div>
      )}

      <div className="flex justify-end gap-2 sm:col-span-2">
        <Link href={project ? `/projects/${project.id}` : "/projects"} className={buttonVariants({ variant: "outline" })}>
          Anulo
        </Link>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {project ? "Ruaj ndryshimet" : "Krijo projektin"}
        </Button>
      </div>
    </form>
  );
}
