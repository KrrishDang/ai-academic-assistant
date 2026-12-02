import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Plus, AlertCircle, RefreshCw } from "lucide-react";

import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import {
  listNotebooks,
  updateNotebook,
  deleteNotebook,
  type NotebookSummaryResponse,
} from "@/lib/api";
import { NotebookCard } from "@/features/notebooks/components/NotebookCard";
import { NotebookModal } from "@/features/notebooks/components/NotebookModal";
import { DeleteNotebookDialog } from "@/features/notebooks/components/DeleteNotebookDialog";
import { PublicLandingPage } from "@/pages/PublicLandingPage";
import {
  createChatWorkspace,
  retryConversationCreation,
  ChatCreationError,
} from "@/features/chat/chatService";

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg) return msg;
  }
  return fallback;
}

/**
 * AI Academic Assistant — Minimalist Recent Notebooks Dashboard.
 *
 * Displays a single focused Recent Notebooks grid with a right-aligned New Chat
 * action, clean empty/loading/error states, and authenticated access.
 */
export function DashboardPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [notebooks, setNotebooks] = useState<NotebookSummaryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Creation State & 2-Phase Failure Recovery
  const [creatingChat, setCreatingChat] = useState(false);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [failedNotebookId, setFailedNotebookId] = useState<string | null>(null);

  // Notebook Edit & Delete Modal State
  const [editingNotebook, setEditingNotebook] = useState<NotebookSummaryResponse | null>(null);
  const [deletingNotebook, setDeletingNotebook] = useState<NotebookSummaryResponse | null>(null);

  const fetchNotebooks = useCallback(async () => {
    if (!isAuthenticated) {
      setNotebooks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await listNotebooks();
      setNotebooks(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to load notebooks."));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchNotebooks();
  }, [fetchNotebooks]);

  const sortedNotebooks = useMemo(() => {
    return [...notebooks].sort((a, b) => {
      const timeA = new Date(a.updated_at || a.created_at).getTime();
      const timeB = new Date(b.updated_at || b.created_at).getTime();
      return timeB - timeA;
    });
  }, [notebooks]);

  const handleNewChat = async () => {
    if (creatingChat) return;
    setCreatingChat(true);
    setCreationError(null);
    setFailedNotebookId(null);

    try {
      const { notebook, conversation } = await createChatWorkspace();
      toast.success("Chat Created", `Notebook "${notebook.title}" is ready.`);
      navigate(`/notebooks/${notebook.id}?conversation=${conversation.id}`);
    } catch (err: unknown) {
      if (err instanceof ChatCreationError) {
        setFailedNotebookId(err.notebookId);
        setCreationError(
          "Notebook created, but initial conversation failed to initialize. You can retry safely without creating a duplicate notebook.",
        );
      } else {
        setCreationError(getErrorMessage(err, "Failed to start new chat."));
      }
    } finally {
      setCreatingChat(false);
    }
  };

  const handleRetryConversation = async () => {
    if (!failedNotebookId || creatingChat) return;
    setCreatingChat(true);
    setCreationError(null);
    try {
      const conv = await retryConversationCreation(failedNotebookId);
      toast.success("Chat Initialized", "Conversation connected successfully.");
      const notebookId = failedNotebookId;
      setFailedNotebookId(null);
      navigate(`/notebooks/${notebookId}?conversation=${conv.id}`);
    } catch (err: unknown) {
      setCreationError(
        getErrorMessage(err, "Retry failed. Please check network connectivity."),
      );
    } finally {
      setCreatingChat(false);
    }
  };

  const handleEditSubmit = async (data: { title: string; description?: string }) => {
    if (!editingNotebook) return;
    try {
      const updated = await updateNotebook(editingNotebook.id, data);
      setNotebooks((prev) =>
        prev.map((nb) => (nb.id === updated.id ? { ...nb, ...updated } : nb)),
      );
      toast.success("Notebook Updated", `Updated details for "${updated.title}".`);
      setEditingNotebook(null);
    } catch (err: unknown) {
      toast.error("Update Failed", getErrorMessage(err, "Could not update notebook."));
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingNotebook) return;
    try {
      await deleteNotebook(deletingNotebook.id);
      setNotebooks((prev) => prev.filter((nb) => nb.id !== deletingNotebook.id));
      toast.success("Notebook Deleted", `"${deletingNotebook.title}" has been removed.`);
      setDeletingNotebook(null);
    } catch (err: unknown) {
      toast.error("Delete Failed", getErrorMessage(err, "Could not delete notebook."));
    }
  };

  if (!isAuthenticated && !loading) {
    return <PublicLandingPage />;
  }

  return (
    <div
      aria-label="AI Academic Assistant Dashboard"
      className="space-y-6 pb-12 pt-2 max-w-7xl mx-auto relative z-10"
    >
      {/* ── Single Primary Header: Recent Notebooks + New Chat ─────── */}
      <section aria-labelledby="recent-notebooks-heading" className="space-y-6">
        <div className="flex items-center justify-between gap-2 sm:gap-4 border-b border-border/60 pb-4">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <h1
              id="recent-notebooks-heading"
              className="text-lg sm:text-2xl font-extrabold tracking-tight text-foreground whitespace-nowrap"
            >
              Recent Notebooks
            </h1>
            {!loading && !error && (
              <Badge variant="secondary" className="text-xs font-mono shrink-0">
                {sortedNotebooks.length}
              </Badge>
            )}
          </div>

          <Button
            variant="lime"
            size="lg"
            onClick={handleNewChat}
            disabled={creatingChat}
            className="shrink-0 h-9 px-3.5 sm:h-10 sm:px-5"
          >
            {creatingChat ? (
              <>
                <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
                <span>Creating...</span>
              </>
            ) : (
              <>
                <Plus size={16} aria-hidden="true" />
                <span>New Chat</span>
              </>
            )}
          </Button>
        </div>

        {/* ── 2-Phase Chat Creation Failure Recovery Banner ──────── */}
        {creationError && (
          <div
            role="alert"
            className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="size-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Chat Creation Notice</p>
                <p className="text-xs mt-0.5 opacity-90">{creationError}</p>
              </div>
            </div>
            {failedNotebookId && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleRetryConversation}
                disabled={creatingChat}
                className="shrink-0 text-xs gap-1.5"
              >
                <RefreshCw size={12} className={creatingChat ? "animate-spin" : ""} />
                <span>Retry</span>
              </Button>
            )}
          </div>
        )}

        {/* ── Notebooks Grid / Loading / Error / Empty States ─────── */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="rounded-2xl border border-border/60 bg-card p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-4 w-3/4 rounded-md" />
                    <Skeleton className="h-3 w-1/2 rounded-md" />
                  </div>
                </div>
                <Skeleton className="h-8 w-full rounded-md" />
                <div className="pt-3 flex justify-between items-center border-t border-border/40">
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-3 w-12 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-border/80 bg-card p-8 text-center space-y-4 max-w-lg mx-auto">
            <AlertCircle className="size-8 mx-auto text-destructive" />
            <div className="space-y-1">
              <p className="font-bold text-foreground">Unable to Load Recent Notebooks</p>
              <p className="text-xs text-muted-foreground">{error}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={fetchNotebooks}
              className="gap-1.5 text-xs mx-auto"
            >
              <RefreshCw size={12} />
              <span>Retry</span>
            </Button>
          </div>
        ) : sortedNotebooks.length === 0 ? (
          <div className="rounded-2xl border border-border/70 bg-card/70 p-6 sm:p-10 max-w-lg mx-auto mt-6">
            <EmptyState
              icon={<BookOpen className="size-7 text-primary" />}
              title="No notebooks yet"
              description="You have not created any notebooks yet. Start a new chat to create your first academic workspace."
              action={
                <Button
                  variant="lime"
                  size="default"
                  onClick={handleNewChat}
                  disabled={creatingChat}
                  className="gap-2"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>New Chat</span>
                </Button>
              }
            />
          </div>
        ) : (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${sortedNotebooks.length === 1 ? "lg:grid-cols-2" : "lg:grid-cols-3"} gap-4`}>
            {sortedNotebooks.map((notebook) => (
              <NotebookCard
                key={notebook.id}
                notebook={notebook}
                onOpen={(id) => navigate(`/notebooks/${id}`)}
                onEdit={(item) => setEditingNotebook(item)}
                onDelete={(item) => setDeletingNotebook(item)}
              />
            ))}
            {sortedNotebooks.length === 1 && (
              <aside className="min-h-48 rounded-2xl border border-dashed border-border/70 bg-card/35 p-5 flex flex-col justify-between gap-5">
                <div>
                  <span className="mb-3 flex size-9 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                    <Plus className="size-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-bold text-foreground">Start another study session</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Create a fresh chat workspace for another topic or course.</p>
                </div>
                <Button variant="outline" size="sm" onClick={handleNewChat} disabled={creatingChat} className="self-start rounded-lg">
                  <Plus size={14} aria-hidden="true" /> New Chat
                </Button>
              </aside>
            )}
          </div>
        )}
      </section>

      <section aria-label="Workspace overview" className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/45 px-4 py-3 sm:px-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
          <BookOpen className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-foreground">Your academic workspace</h2>
          <p className="text-xs text-muted-foreground">Continue a notebook or start a grounded conversation with your course materials.</p>
        </div>
      </section>

      {/* Edit Notebook Modal */}
      <NotebookModal
        open={Boolean(editingNotebook)}
        onOpenChange={(open) => !open && setEditingNotebook(null)}
        notebookToEdit={editingNotebook}
        onSubmit={handleEditSubmit}
      />

      {/* Delete Notebook Confirmation Dialog */}
      <DeleteNotebookDialog
        open={Boolean(deletingNotebook)}
        onOpenChange={(open) => !open && setDeletingNotebook(null)}
        notebook={deletingNotebook}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
