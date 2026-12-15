"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { useForm } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { createCustomer, updateCustomer } from "../actions/customer-actions";
import {
  CUSTOMER_FORM_FIELDS,
  customerFormSchema,
  type CustomerFormField,
  type CustomerFormInput,
  type CustomerFormValues,
} from "../schemas/customer-form";

type FieldConfig = {
  name: CustomerFormField;
  label: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  multiline?: boolean;
  wide?: boolean;
};

const FIELDS: FieldConfig[] = [
  { name: "first_name", label: "First name", autoComplete: "given-name", required: true },
  { name: "last_name", label: "Last name", autoComplete: "family-name", required: true },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { name: "address_line1", label: "Address", autoComplete: "street-address" },
  { name: "city", label: "City", autoComplete: "address-level2" },
  { name: "internal_notes", label: "Notes", multiline: true, wide: true },
];

type Props = {
  /** Present when editing. */
  customerId?: string;
  defaultValues?: Partial<Record<CustomerFormField, string | null>>;
};

export function CustomerForm({ customerId, defaultValues }: Props) {
  const [pending, startTransition] = useTransition();
  const form = useForm<CustomerFormInput, unknown, CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    mode: "onTouched",
    defaultValues: Object.fromEntries(
      CUSTOMER_FORM_FIELDS.map((field) => [field, defaultValues?.[field] ?? ""]),
    ),
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      // On success the action redirects; it only returns on failure.
      const result = customerId ? await updateCustomer(customerId, values) : await createCustomer(values);
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(field as CustomerFormField, { message }, { shouldFocus: true });
      }
      if (result.error) form.setError("root", { message: result.error });
    });
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {errors.root?.message && (
        <Alert variant="destructive" role="alert" className="sm:col-span-2">
          <AlertCircle aria-hidden />
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      )}

      {FIELDS.map((field) => {
        const error = errors[field.name]?.message;
        const id = `customer-${field.name}`;
        const inputProps = {
          id,
          "aria-invalid": Boolean(error),
          "aria-describedby": error ? `${id}-error` : undefined,
          ...form.register(field.name),
        };
        return (
          <div key={field.name} className={field.wide ? "grid gap-2 sm:col-span-2" : "grid gap-2"}>
            <Label htmlFor={id}>
              {field.label}
              {field.required ? <span className="text-destructive"> *</span> : <span className="text-muted-foreground font-normal"> (optional)</span>}
            </Label>
            {field.multiline ? (
              <Textarea rows={5} {...inputProps} />
            ) : (
              <Input type={field.type ?? "text"} autoComplete={field.autoComplete} {...inputProps} />
            )}
            {error && (
              <p id={`${id}-error`} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex justify-end gap-2 sm:col-span-2">
        <Link href={customerId ? `/customers/${customerId}` : "/customers"} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {customerId ? "Save changes" : "Create customer"}
        </Button>
      </div>
    </form>
  );
}
