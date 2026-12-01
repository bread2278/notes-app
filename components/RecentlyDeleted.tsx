"use client";

import { useRef, useState } from "react";
import { ChevronRightIcon, Trash2Icon } from "lucide-react";
import type { Note, Pending } from "@/components/Notes";
import { noteAge } from "@/lib/note-age";
import { BIN_DAYS } from "@/lib/validation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Recently deleted": notes in the recycle bin, each with Restore and
 * Delete forever (which asks first in an alert dialog). Collapsed by default;
 * the toggle is a real button with aria-expanded.
 */
export default function RecentlyDeleted({
  notes,
  busy,
  pending,
  onRestore,
  onDeleteForever,
}: {
  notes: Note[];
  busy: boolean;
  pending: Pending | null;
  onRestore: (id: string) => Promise<boolean>;
  onDeleteForever: (id: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  // The note whose "Delete forever" dialog is open.
  const [confirming, setConfirming] = useState<Note | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const restoreButtons = useRef(new Map<string, HTMLButtonElement>());

  /** After a note leaves the bin, focus the next one's Restore (or the toggle). */
  function focusAfterRemoving(id: string) {
    const index = notes.findIndex((n) => n.id === id);
    const neighbor = notes[index + 1] ?? notes[index - 1];
    const target = neighbor ? restoreButtons.current.get(neighbor.id) : toggle.current;
    target?.focus();
  }

  async function restore(id: string) {
    if (await onRestore(id)) focusAfterRemoving(id);
  }

  async function deleteForever(note: Note) {
    setConfirming(null);
    if (await onDeleteForever(note.id)) focusAfterRemoving(note.id);
  }

  return (
    <section aria-labelledby="recently-deleted-heading" className="mt-4 flex flex-col gap-3">
      <h2 id="recently-deleted-heading" className="text-base font-semibold">
        <Button
          ref={toggle}
          variant="ghost"
          className="-ml-2.5 text-base font-semibold"
          aria-expanded={open}
          aria-controls="recently-deleted-list"
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronRightIcon
            aria-hidden="true"
            className={`transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
          />
          Recently deleted
          <span className="font-normal text-muted-foreground">({notes.length})</span>
        </Button>
      </h2>

      {open && (
        <div id="recently-deleted-list">
          {notes.length === 0 ? (
            <Card className="text-center">
              <CardContent className="flex flex-col items-center gap-2 py-4">
                <Trash2Icon aria-hidden="true" className="size-5 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  Nothing here. Deleted notes stay for {BIN_DAYS} days.
                </p>
              </CardContent>
            </Card>
          ) : (
            <ul className="flex flex-col gap-3">
              {notes.map((note) => {
                const name = note.title || "Untitled";
                const purgeOn = new Date(Date.parse(note.deleted_at!) + BIN_DAYS * DAY_MS);
                return (
                  <li key={note.id}>
                    <Card data-age={noteAge(note.created_at)}>
                      <CardContent className="flex flex-col gap-2">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                          <h3 className="min-w-0 text-base font-semibold wrap-anywhere">{name}</h3>
                          <p className="shrink-0 text-xs text-muted-foreground">
                            Deleted forever on{" "}
                            <time dateTime={purgeOn.toISOString()}>
                              {purgeOn.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                            </time>
                          </p>
                        </div>
                        {note.content && (
                          <p className="line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-card-foreground/90 wrap-break-word">
                            {note.content}
                          </p>
                        )}
                        <div className="-ml-2.5 flex gap-1">
                          <Button
                            ref={(el: HTMLButtonElement | null) => {
                              if (el) restoreButtons.current.set(note.id, el);
                              else restoreButtons.current.delete(note.id);
                            }}
                            variant="ghost"
                            size="sm"
                            onClick={() => restore(note.id)}
                            disabled={busy}
                            aria-busy={pending === `restore:${note.id}`}
                            aria-label={`Restore note: ${name}`}
                          >
                            {pending === `restore:${note.id}` && (
                              <Spinner data-icon="inline-start" aria-hidden="true" />
                            )}
                            Restore
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirming(note)}
                            disabled={busy}
                            aria-busy={pending === `purge:${note.id}`}
                            aria-label={`Delete forever: ${name}`}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            {pending === `purge:${note.id}` && (
                              <Spinner data-icon="inline-start" aria-hidden="true" />
                            )}
                            Delete forever
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* One dialog for the whole list. Esc or Cancel closes it; focus goes
          back to the button that opened it. */}
      <AlertDialog open={confirming !== null} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note forever?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{confirming?.title || "Untitled"}&rdquo; will be permanently deleted. This
              can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => confirming && deleteForever(confirming)}
            >
              Delete forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
