import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  MessageSquare,
  Sparkles,
  Send,
  Square,
  AlertCircle,
  BookMarked,
  Loader2,
  X,
  Pencil,
  Check,
  Copy,
} from "lucide-react";

import {
  getNotebookDetail,
  uploadNotebookSource,
  deleteSource,
  listNotebookSources,
  createNotebookConversation,
  deleteConversation,
  updateNotebook,
  getConversationMessages,
  chatInConversation,
  type NotebookDetailResponse,
  type SourceResponse,
  type ConversationResponse,
  type MessageResponse,
  type CitationItem,
  MAX_SOURCE_FILE_SIZE,
  ALLOWED_SOURCE_EXTENSIONS,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { MarkdownContent } from "@/components/ui/MarkdownContent";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { StudyStudioPanel } from "./StudyStudioPanel";
import {
  SourcesRail,
  SourceViewerModal,
  DeleteSourceDialog,
} from "@/features/sources/components";

export function NotebookWorkspacePage() {
  const { id: notebookId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const conversationParam = searchParams.get("conversation") || searchParams.get("c");

  // Notebook Detail State
  const [notebook, setNotebook] = useState<NotebookDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Responsive panel switcher and wide-desktop collapse state
  const [activeTab, setActiveTab] = useState<"sources" | "chat" | "studio">("chat");
  const [sourcesCollapsed, setSourcesCollapsed] = useState(false);
  const [studioCollapsed, setStudioCollapsed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : true,
  );

  // Sources & Source Selection State
  const [sources, setSources] = useState<SourceResponse[]>([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const hasInitializedSelectionRef = useRef(false);
  const [sourceToView, setSourceToView] = useState<SourceResponse | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sourceToDelete, setSourceToDelete] = useState<SourceResponse | null>(null);
  const [deletingSource, setDeletingSource] = useState(false);
  const [highlightedSourceId, setHighlightedSourceId] = useState<string | null>(null);

  // Conversations State
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [creatingChat, setCreatingChat] = useState(false);
  const [chatToDelete, setChatToDelete] = useState<ConversationResponse | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);

  // Messages & Chat State
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [inputPrompt, setInputPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [streamingCitations, setStreamingCitations] = useState<CitationItem[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Keep two side panels from squeezing the discussion on tablet-sized screens.
  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 1280);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Citation Detail Modal State
  const [selectedCitation, setSelectedCitation] = useState<CitationItem | null>(null);

  // Chat/Notebook Rename State
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitleValue, setEditTitleValue] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);

  const handleStartRename = () => {
    if (!notebook) return;
    setEditTitleValue(notebook.title);
    setIsEditingTitle(true);
  };

  const handleSaveRename = async () => {
    if (!notebookId || !editTitleValue.trim()) {
      setIsEditingTitle(false);
      return;
    }
    setSavingTitle(true);
    try {
      const updated = await updateNotebook(notebookId, { title: editTitleValue.trim() });
      setNotebook((prev) => (prev ? { ...prev, title: updated.title } : null));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversationId ? { ...c, title: updated.title } : c
        )
      );
      setIsEditingTitle(false);
    } catch {
      setChatError("Failed to rename chat workspace.");
    } finally {
      setSavingTitle(false);
    }
  };

  // Scroll Container & User Scroll Position Tracking
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);

  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    // User is near bottom if within 80px
    isNearBottomRef.current = distanceFromBottom <= 80;
  };

  // Auto-scroll to bottom of message list
  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  // Auto-scroll on new messages / streaming tokens only if already near bottom
  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom("smooth");
    }
  }, [messages, streamingText]);

  // When switching conversation or on initial load, force scroll to bottom
  useEffect(() => {
    isNearBottomRef.current = true;
    scrollToBottom("auto");
  }, [activeConversationId]);

  // Initial Notebook Fetch
  const loadNotebookData = async (isPolling = false) => {
    if (!notebookId) return;
    if (!isPolling) setLoading(true);
    try {
      const data = await getNotebookDetail(notebookId);
      setNotebook(data);
      setSources(data.sources);
      if (!hasInitializedSelectionRef.current) {
        setSelectedSourceIds(data.sources.map((s) => s.id));
        hasInitializedSelectionRef.current = true;
      }
      setConversations(data.conversations);

      // Select active conversation if none selected or if conversationParam is present in data.conversations
      if (conversationParam && data.conversations.some((c) => c.id === conversationParam)) {
        setActiveConversationId(conversationParam);
      } else if (!activeConversationId && data.conversations.length > 0) {
        setActiveConversationId(data.conversations[0].id);
        setSearchParams({ conversation: data.conversations[0].id }, { replace: true });
      }
    } catch (err: unknown) {
      if (!isPolling) {
        setError(err instanceof Error ? err.message : "Failed to load notebook workspace.");
      }
    } finally {
      if (!isPolling) setLoading(false);
    }
  };

  useEffect(() => {
    hasInitializedSelectionRef.current = false;
    loadNotebookData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebookId]);

  // Synchronize active conversation with browser back/forward and URL changes
  useEffect(() => {
    if (conversationParam && conversationParam !== activeConversationId) {
      if (conversations.some((c) => c.id === conversationParam)) {
        setActiveConversationId(conversationParam);
      }
    }
  }, [conversationParam, conversations, activeConversationId]);

  // Polling for pending sources
  useEffect(() => {
    const hasPending = sources.some((s) => s.processing_status === "pending");
    if (!hasPending || !notebookId) return;

    const interval = setInterval(async () => {
      try {
        const updatedSources = await listNotebookSources(notebookId);
        setSources(updatedSources);
      } catch {
        // Ignore polling error
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [sources, notebookId]);

  // Fetch messages when active conversation changes
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }

    let isMounted = true;
    setLoadingMessages(true);
    setChatError(null);

    getConversationMessages(activeConversationId)
      .then((msgs) => {
        if (isMounted) {
          setMessages(msgs);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setChatError(err?.message || "Failed to load messages.");
        }
      })
      .finally(() => {
        if (isMounted) setLoadingMessages(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeConversationId]);

  // Handle Source Upload
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !notebookId) return;
    const file = files[0];
    setUploadError(null);

    // Client-side validations
    if (file.size > MAX_SOURCE_FILE_SIZE) {
      setUploadError(
        `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 20 MB limit.`
      );
      return;
    }

    const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
    if (!ALLOWED_SOURCE_EXTENSIONS.includes(ext)) {
      setUploadError(
        `File type "${ext}" is not supported. Supported: ${ALLOWED_SOURCE_EXTENSIONS.join(", ")}`
      );
      return;
    }

    setUploadProgress(0);
    try {
      const newSource = await uploadNotebookSource(notebookId, file, (pct) => {
        setUploadProgress(pct);
      });
      setSources((prev) => [newSource, ...prev]);
      setSelectedSourceIds((prev) => [newSource.id, ...prev]);
      setUploadProgress(null);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : "Failed to upload document source.");
      setUploadProgress(null);
    }
  };

  // Handle Source Deletion
  const handleDeleteSourceConfirm = async () => {
    if (!sourceToDelete) return;
    setDeletingSource(true);
    try {
      await deleteSource(sourceToDelete.id);
      setSources((prev) => prev.filter((s) => s.id !== sourceToDelete.id));
      setSelectedSourceIds((prev) => prev.filter((id) => id !== sourceToDelete.id));
      setSourceToDelete(null);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : "Failed to delete source.");
    } finally {
      setDeletingSource(false);
    }
  };

  const handleToggleSelectSource = (sourceId: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId],
    );
  };

  const handleSelectAllSources = (selectAll: boolean) => {
    setSelectedSourceIds(selectAll ? sources.map((s) => s.id) : []);
  };

  // Handle Select Conversation
  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    setSearchParams({ conversation: id }, { replace: true });
    setActiveTab("chat");
  };

  // Handle Create Conversation
  const handleCreateChat = async () => {
    if (!notebookId || creatingChat) return;
    setCreatingChat(true);
    try {
      const newChat = await createNotebookConversation(
        notebookId,
        `Chat ${conversations.length + 1}`
      );
      setConversations((prev) => [newChat, ...prev]);
      setActiveConversationId(newChat.id);
      setSearchParams({ conversation: newChat.id }, { replace: true });
      setMessages([]);
      setActiveTab("chat"); // Switch to chat tab on mobile
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : "Failed to create new chat.");
    } finally {
      setCreatingChat(false);
    }
  };

  // Handle Delete Conversation
  const handleDeleteChatConfirm = async () => {
    if (!chatToDelete) return;
    setDeletingChat(true);
    try {
      await deleteConversation(chatToDelete.id);
      const remaining = conversations.filter((c) => c.id !== chatToDelete.id);
      setConversations(remaining);
      if (activeConversationId === chatToDelete.id) {
        const nextId = remaining.length > 0 ? remaining[0].id : null;
        setActiveConversationId(nextId);
        if (nextId) {
          setSearchParams({ conversation: nextId }, { replace: true });
        } else {
          setSearchParams({}, { replace: true });
        }
      }
      setChatToDelete(null);
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : "Failed to delete conversation.");
    } finally {
      setDeletingChat(false);
    }
  };

  // Handle Send Chat Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = inputPrompt.trim();
    if (!prompt || isGenerating) return;

    // Ensure we have an active conversation, or create one automatically
    let currentConvId = activeConversationId;
    if (!currentConvId) {
      if (!notebookId) return;
      try {
        const newChat = await createNotebookConversation(notebookId, "Course Discussion");
        setConversations((prev) => [newChat, ...prev]);
        setActiveConversationId(newChat.id);
        currentConvId = newChat.id;
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set("conversation", newChat.id);
            return next;
          },
          { replace: true }
        );
      } catch {
        setChatError("Failed to initiate chat conversation.");
        return;
      }
    }

    // Add user message optimistically
    const tempUserMsg: MessageResponse = {
      id: "temp-user-" + Date.now(),
      conversation_id: currentConvId,
      role: "user",
      content: prompt,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setInputPrompt("");
    setChatError(null);
    setIsGenerating(true);
    setStreamingText("");
    setStreamingCitations([]);
    isNearBottomRef.current = true;
    setTimeout(() => scrollToBottom("smooth"), 50);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let accumulatedText = "";
      let accumulatedCitations: CitationItem[] = [];

      const stream = chatInConversation(
        currentConvId,
        prompt,
        undefined,
        undefined,
        controller.signal
      );

      for await (const event of stream) {
        if (event.type === "delta") {
          accumulatedText += event.text;
          setStreamingText(accumulatedText);
        } else if (event.type === "citations") {
          accumulatedCitations = event.citations;
          setStreamingCitations(event.citations);
        } else if (event.type === "error") {
          setChatError(event.message);
        } else if (event.type === "done") {
          // Finished streaming
        }
      }

      // Add final assistant message
      if (accumulatedText) {
        const assistantMsg: MessageResponse = {
          id: "temp-assistant-" + Date.now(),
          conversation_id: currentConvId,
          role: "assistant",
          content: accumulatedText,
          created_at: new Date().toISOString(),
          citations: accumulatedCitations.length > 0 ? accumulatedCitations : undefined,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      }
    } catch (err: unknown) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setChatError(err instanceof Error ? err.message : "Chat request failed.");
        setInputPrompt((prev) => prev || prompt);
      }
    } finally {
      setIsGenerating(false);
      setStreamingText("");
      setStreamingCitations([]);
      abortControllerRef.current = null;
    }
  };

  // Abort Generation
  const handleAbort = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  // Highlight matching source when citation is clicked
  const handleCitationClick = (citation: CitationItem) => {
    setSelectedCitation(citation);
    setHighlightedSourceId(citation.source_id);
    setSourcesCollapsed(false);
    setActiveTab("sources"); // Switch tab on mobile so source is visible

    // Clear highlight after 4 seconds
    setTimeout(() => {
      setHighlightedSourceId(null);
    }, 4000);
  };

  // Highlight source clicked from Study Studio
  const handleStudioSourceClick = (sourceId: string) => {
    setHighlightedSourceId(sourceId);
    setSourcesCollapsed(false);
    setActiveTab("sources");
    setTimeout(() => {
      setHighlightedSourceId(null);
    }, 4000);
  };

  const handleCopyAssistantMessage = (msg: MessageResponse) => {
    navigator.clipboard.writeText(msg.content);
    setCopiedMsgId(msg.id);
    setTimeout(() => setCopiedMsgId(null), 1800);
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center min-h-[60vh] space-y-3 flex-col">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-xs text-muted-foreground font-medium">
          Loading notebook workspace...
        </p>
      </div>
    );
  }

  if (error || !notebook) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4 my-12">
        <div className="w-12 h-12 rounded-2xl bg-destructive/15 text-destructive flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-foreground">
            Notebook Not Found
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            {error || "The requested notebook could not be retrieved or you lack permission to view it."}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate("/notebooks")}>
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to Notebooks
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-background">
      {/* ─── Top Workspace Bar ────────────────────────────────────────────── */}
      <header className="h-14 border-b border-border/70 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 glass-panel z-10">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 overflow-hidden">
          <Tooltip content="Back to Chats" placement="bottom">
            <Link
              to="/"
              aria-label="Back to Chats"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </Tooltip>

          <div className="flex items-center gap-2 overflow-hidden">
            <span className="p-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary shrink-0">
              <BookOpen className="w-4 h-4 text-primary" />
            </span>
            <div className="truncate flex items-center gap-1.5">
              {isEditingTitle ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={editTitleValue}
                    onChange={(e) => setEditTitleValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveRename();
                      if (e.key === "Escape") setIsEditingTitle(false);
                    }}
                    autoFocus
                    disabled={savingTitle}
                    className="text-xs sm:text-sm font-bold bg-muted/60 border border-primary/40 rounded px-2 py-0.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <Tooltip content="Save title" placement="bottom">
                    <button
                      type="button"
                      onClick={handleSaveRename}
                      disabled={savingTitle}
                      aria-label="Save chat title"
                      className="p-1 rounded text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </Tooltip>
                  <Tooltip content="Cancel rename" placement="bottom">
                    <button
                      type="button"
                      onClick={() => setIsEditingTitle(false)}
                      aria-label="Cancel renaming"
                      className="p-1 rounded text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </Tooltip>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 group cursor-pointer" onClick={handleStartRename}>
                  <h1 className="text-xs sm:text-sm font-bold tracking-tight text-foreground truncate">
                    {notebook.title}
                  </h1>
                  <Tooltip content="Rename chat" placement="bottom">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartRename();
                      }}
                      aria-label="Rename chat workspace"
                      className="opacity-60 hover:opacity-100 p-0.5 rounded text-muted-foreground hover:text-foreground transition-opacity cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </Tooltip>
                </div>
              )}
              {notebook.description && !isEditingTitle && (
                <p className="text-[10px] text-muted-foreground truncate hidden sm:block">
                  {notebook.description}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Tab Selector (Visible on < lg screens) */}
        <div role="group" aria-label="Notebook panels" className="flex xl:hidden items-center bg-muted/60 p-0.5 rounded-xl border border-border/60 shrink-0">
          <button
            type="button"
            aria-pressed={activeTab === "sources"}
            onClick={() => setActiveTab("sources")}
            className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors motion-reduce:transition-none whitespace-nowrap ${
              activeTab === "sources"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sources ({sources.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "chat"}
            onClick={() => setActiveTab("chat")}
            className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors motion-reduce:transition-none whitespace-nowrap ${
              activeTab === "chat"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "studio"}
            onClick={() => setActiveTab("studio")}
            className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors motion-reduce:transition-none whitespace-nowrap ${
              activeTab === "studio"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Studio
          </button>
        </div>

        {/* Desktop Quick Stats & Theme Toggle */}
        <div className="hidden xl:flex items-center gap-2.5">
          <Badge variant="outline" className="text-[10px] py-0.5 px-2 font-medium">
            <FileText className="w-3 h-3 mr-1 text-muted-foreground" />
            {sources.length} {sources.length === 1 ? "source" : "sources"}
          </Badge>
          <Badge variant="outline" className="text-[10px] py-0.5 px-2 font-medium">
            <MessageSquare className="w-3 h-3 mr-1 text-muted-foreground" />
            {conversations.length} {conversations.length === 1 ? "chat" : "chats"}
          </Badge>
        </div>
      </header>

      {/* ─── 3-Column Workspace Grid ──────────────────────────────────────── */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* ─── LEFT PANEL: Collapsible Sources Rail ───────────────────────── */}
        <SourcesRail
          sources={sources}
          highlightedSourceId={highlightedSourceId}
          selectedSourceIds={selectedSourceIds}
          onToggleSelectSource={handleToggleSelectSource}
          onSelectAllSources={handleSelectAllSources}
          isCollapsed={isDesktop && sourcesCollapsed}
          onToggleCollapse={() => setSourcesCollapsed((prev) => !prev)}
          uploadProgress={uploadProgress}
          uploadError={uploadError}
          onDismissUploadError={() => setUploadError(null)}
          onUploadFile={handleFileUpload}
          onViewSource={(src) => setSourceToView(src)}
          onDeleteSource={(src) => setSourceToDelete(src)}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onCreateConversation={handleCreateChat}
          onDeleteConversation={(conv) => setChatToDelete(conv)}
          isCreatingChat={creatingChat}
          className={activeTab !== "sources" ? "hidden xl:flex" : "flex"}
        />

        {/* ─── CENTER PANEL: Grounded AI Chat (Flex-1) ────────────────────── */}
        <main
          className={cn(
            "flex-1 flex flex-col h-full min-h-0 min-w-0 bg-background overflow-hidden relative",
            activeTab !== "chat" ? "hidden xl:flex" : "flex",
          )}
        >
          {/* Active Chat Header */}
          <div className="h-12 border-b border-border/60 px-4 flex items-center justify-between gap-2 shrink-0 glass-panel-subtle">
            <div className="flex items-center gap-2 truncate">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-bold text-foreground truncate">
                {conversations.find((c) => c.id === activeConversationId)?.title || "Active Discussion"}
              </span>
              <span className="text-[10px] text-muted-foreground hidden sm:inline">
                &bull; Grounded across {sources.filter((s) => s.processing_status === "completed").length} active sources
              </span>
            </div>

            {sources.length === 0 && (
              <Badge variant="outline" className="text-[10px] border-amber-500/30 text-amber-500 shrink-0">
                No sources attached
              </Badge>
            )}
          </div>

          {/* Messages Thread */}
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            className="flex-1 overflow-y-auto min-h-0 p-4 md:p-6 space-y-4"
          >
            {loadingMessages && (
              <div className="flex items-center justify-center h-48 space-x-2">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span className="text-xs text-muted-foreground">Loading chat messages...</span>
              </div>
            )}

            {!loadingMessages && messages.length === 0 && !streamingText && (
              <div className="max-w-md mx-auto text-center py-12 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Grounded Course Assistant
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Ask questions grounded directly in your uploaded course materials. Answers will include precise citations to your sources.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-2 text-left">
                  {[
                    "Summarize the key concepts across my lecture notes.",
                    "What are the main exam topics covered in these sources?",
                    "Explain the most difficult concept step-by-step.",
                  ].map((suggestion, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setInputPrompt(suggestion);
                      }}
                      className="p-2.5 rounded-xl border border-border/80 bg-card/60 text-xs text-foreground hover:bg-card hover:border-primary/40 transition-colors text-left cursor-pointer"
                    >
                      &ldquo;{suggestion}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Rendered Messages */}
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const msgCopied = copiedMsgId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex gap-3 mx-auto w-full",
                    sourcesCollapsed && studioCollapsed ? "max-w-4xl" : "max-w-3xl",
                    isUser ? "justify-end flex-row-reverse" : "justify-start",
                  )}
                >
                  {/* Avatar */}
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                      isUser
                        ? "bg-primary text-primary-foreground"
                        : "bg-primary/15 border border-primary/30 text-primary"
                    }`}
                  >
                    {isUser ? "U" : <Sparkles className="w-3.5 h-3.5 text-primary" />}
                  </div>

                  {/* Message Bubble */}
                  <div
                    className={cn(
                      "space-y-2 rounded-2xl p-4 text-xs leading-relaxed max-w-[85vw]",
                      sourcesCollapsed && studioCollapsed ? "sm:max-w-2xl" : "sm:max-w-xl",
                      isUser
                        ? "bg-primary text-primary-foreground font-medium rounded-tr-sm shadow-xs"
                        : "glass-card text-foreground rounded-tl-sm shadow-[0_4px_20px_rgba(0,0,0,0.18)]",
                    )}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/30 text-[10px]">
                          {msg.citations && msg.citations.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-primary font-semibold">
                              <BookMarked className="w-3 h-3 text-primary" />
                              Document-Grounded ({msg.citations.length} {msg.citations.length === 1 ? "citation" : "citations"})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <Sparkles className="w-3 h-3 text-primary/70" />
                              General Academic AI
                            </span>
                          )}

                          <Tooltip content={msgCopied ? "Copied" : "Copy response"} placement="top">
                            <button
                              type="button"
                              onClick={() => handleCopyAssistantMessage(msg)}
                              aria-label="Copy AI response"
                              className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            >
                            {msgCopied ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span className="text-emerald-500">Copied</span>
                              </>
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          </Tooltip>
                        </div>
                        <MarkdownContent content={msg.content} />
                      </>
                    )}

                    {/* Citations below assistant message */}
                    {!isUser && msg.citations && msg.citations.length > 0 && (
                      <div className="pt-2 mt-2 border-t border-border/40">
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                          <BookMarked className="w-3 h-3 text-primary" />
                          Grounded Citations:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cite, cIdx) => (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() => handleCitationClick(cite)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-semibold glass-pill hover:scale-[1.03] active:scale-[0.98] transition-all cursor-pointer shadow-xs"
                              title={`Chunk #${cite.chunk_index}: Click to inspect source`}
                            >
                              <span className="font-bold">[{cIdx + 1}]</span>
                              <span className="truncate max-w-[120px]">{cite.display_title}</span>
                              <span className="text-[9px] opacity-80">p.{cite.chunk_index + 1}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Live Streaming Message */}
            {isGenerating && streamingText && (
              <div className="flex gap-3 max-w-3xl mr-auto">
                <div className="w-7 h-7 rounded-lg bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-primary animate-pulse" />
                </div>
                <div className="space-y-2 rounded-2xl p-4 text-xs leading-relaxed max-w-[85vw] sm:max-w-xl glass-card text-foreground rounded-tl-sm shadow-[0_4px_20px_rgba(0,0,0,0.18)]">
                  <div className="flex items-center gap-1.5 pb-1.5 border-b border-border/30 text-[10px]">
                    {streamingCitations.length > 0 ? (
                      <span className="inline-flex items-center gap-1 text-primary font-semibold">
                        <BookMarked className="w-3 h-3 text-primary" />
                        Document-Grounded ({streamingCitations.length})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Sparkles className="w-3 h-3 text-primary/70" />
                        General Academic AI
                      </span>
                    )}
                  </div>
                  <MarkdownContent content={streamingText} />
                  <span className="inline-block w-1.5 h-3 bg-primary ml-1 animate-pulse" />

                  {/* Citations during stream */}
                  {streamingCitations.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-border/40">
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <BookMarked className="w-3 h-3 text-primary" />
                        Identified Grounding Sources:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {streamingCitations.map((cite, cIdx) => (
                          <span
                            key={cIdx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-primary/10 border border-primary/25 text-primary"
                          >
                            <span>[{cIdx + 1}]</span>
                            <span className="truncate max-w-[120px]">{cite.display_title}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Error Banner in Chat */}
            {chatError && (
              <div className="p-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-2 max-w-md mx-auto">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{chatError}</span>
                </div>
                <Tooltip content="Dismiss error" placement="left">
                  <button
                    type="button"
                    onClick={() => setChatError(null)}
                    aria-label="Dismiss error"
                    className="p-1 hover:text-foreground cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Tooltip>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Floating Glass Composer Box */}
          <div className="p-3 md:p-4 border-t border-border/60 bg-transparent shrink-0">
            <form
              onSubmit={handleSendMessage}
              className={cn(
                "mx-auto relative flex items-center",
                sourcesCollapsed && studioCollapsed ? "max-w-4xl" : "max-w-3xl",
              )}
            >
              <input
                type="text"
                placeholder={
                  sources.length > 0
                    ? "Ask anything grounded in your course materials..."
                    : "Ask academic questions (upload sources to ground responses)..."
                }
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                disabled={isGenerating}
                className="w-full pl-4 pr-24 py-3.5 text-xs rounded-2xl glass-composer text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/60 transition-all shadow-[0_4px_24px_rgba(0,0,0,0.18)]"
              />

              <div className="absolute right-2 flex items-center gap-1">
                {isGenerating ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAbort}
                    className="h-8 px-2.5 text-[11px] text-destructive border-destructive/40 hover:bg-destructive/10"
                  >
                    <Square className="w-3 h-3 mr-1 fill-destructive text-destructive" />
                    Stop
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="lime"
                    size="sm"
                    disabled={!inputPrompt.trim()}
                    className="h-8 px-3 text-[11px] font-bold"
                  >
                    <Send className="w-3 h-3 mr-1" />
                    Send
                  </Button>
                )}
              </div>
            </form>
          </div>
        </main>

        {/* ─── RIGHT PANEL: Collapsible Study Studio ──────────────────────── */}
        <aside
          className={cn(
            "shrink-0 border-l border-border/80 flex flex-col h-full min-h-0 overflow-hidden transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none",
            isDesktop && studioCollapsed ? "w-14" : "w-full xl:w-80 2xl:w-96",
            isDesktop && studioCollapsed ? "opacity-95" : "opacity-100",
            activeTab !== "studio" ? "hidden xl:flex" : "flex",
          )}
        >
          {notebook && (
            <StudyStudioPanel
              notebookId={notebook.id}
              notebookTitle={notebook.title}
              sources={sources}
              selectedSourceIds={selectedSourceIds}
              isCollapsed={isDesktop && studioCollapsed}
              onToggleCollapse={() => setStudioCollapsed((prev) => !prev)}
              onSourceClick={handleStudioSourceClick}
            />
          )}
        </aside>
      </div>

      {/* Delete Source Dialog */}
      <DeleteSourceDialog
        source={sourceToDelete}
        open={Boolean(sourceToDelete)}
        onOpenChange={(open) => {
          if (!open) setSourceToDelete(null);
        }}
        onConfirm={handleDeleteSourceConfirm}
        isDeleting={deletingSource}
      />

      {/* Source Viewer Modal */}
      <SourceViewerModal
        source={sourceToView}
        open={Boolean(sourceToView)}
        onOpenChange={(open) => {
          if (!open) setSourceToView(null);
        }}
        onDeleteRequest={(src) => {
          setSourceToView(null);
          setSourceToDelete(src);
        }}
      />

      {/* Delete Chat Dialog */}
      <Dialog
        open={Boolean(chatToDelete)}
        onOpenChange={(open) => {
          if (!open) setChatToDelete(null);
        }}
        title="Delete Chat"
        description="Permanently remove this conversation and its message history."
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Are you sure you want to delete{" "}
            <strong className="text-foreground font-bold">
              {chatToDelete?.title}
            </strong>
            ? All messages in this thread will be permanently deleted.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setChatToDelete(null)}
              disabled={deletingChat}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteChatConfirm}
              isLoading={deletingChat}
            >
              Delete Chat
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Citation Detail Modal */}
      <Dialog
        open={Boolean(selectedCitation)}
        onOpenChange={(open) => {
          if (!open) setSelectedCitation(null);
        }}
        title="Source Citation Detail"
        description="Grounding context used to generate this response."
      >
        {selectedCitation && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl border border-border/80 bg-muted/40 space-y-1">
              <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider block">
                Source Document
              </span>
              <p className="text-xs font-bold text-foreground">
                {selectedCitation.display_title}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Grounding Chunk #{selectedCitation.chunk_index}
                {selectedCitation.section ? ` &bull; Section: ${selectedCitation.section}` : ""}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedCitation(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
