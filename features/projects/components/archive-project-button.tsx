"use client";

import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { archiveProject, restoreProject } from "../actions/project-actions";

type Props = { projectId: string; name: string; archived: boolean };

/** Archive or restore with confirmation. Both actions redirect on success. */
export function ArchiveProjectButton({ projectId, name, archived }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const onConfirm = () => {
    startTransition(async () => {
      const result = archived ? await restoreProject(projectId) : await archiveProject(projectId);
      setError(result.error);
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (next) setError(undefined);
      }}
    >
      <AlertDialogTrigger render={<Button variant="outline" />}>
        {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
        {archived ? "Restore" : "Archive"}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {archived ? "Restore" : "Archive"} {name}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {archived
              ? "The project returns to the active project list and assigned employees can access it again."
              : "The project is hidden from the project list and from assigned employees and shared clients. Its customer, versions and history are kept, and an admin can restore it."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant={archived ? "default" : "destructive"} onClick={onConfirm} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {archived ? "Restore project" : "Archive project"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
