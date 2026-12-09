"use client";

import React, { useEffect, useState, useCallback } from "react";

interface AdminReturn {
  _id: string;
  orderNumber: string;
  customerEmail: string;
  type: "Return" | "Exchange";
  reason: string;
  status: "Requested" | "Approved" | "In Transit" | "Completed" | "Rejected";
  adminNote?: string;
  createdAt: string;
}

const STATUSES: AdminReturn["status"][] = [
  "Requested",
  "Approved",
  "In Transit",
  "Completed",
  "Rejected",
];

const ALLOWED_RETURN_TRANSITIONS: Record<
  AdminReturn["status"],
  Set<AdminReturn["status"]>
> = {
  Requested: new Set([
    "Requested",
    "Approved",
    "In Transit",
    "Completed",
    "Rejected",
  ]),
  Approved: new Set(["Approved", "In Transit", "Completed", "Rejected"]),
  "In Transit": new Set(["In Transit", "Completed", "Rejected"]),
  Completed: new Set(["Completed"]),
  Rejected: new Set(["Rejected"]),
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

function getStatusTone(status: AdminReturn["status"]): string {
  switch (status) {
    case "Approved":
    case "In Transit":
    case "Completed":
      return "font-medium text-coffee";
    case "Rejected":
      return "font-medium text-red-700";
    default:
      return "font-medium text-ink-secondary";
  }
}

export default function AdminReturnsPage() {
  const [returns, setReturns] = useState<AdminReturn[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    "All" | AdminReturn["status"]
  >("All");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, AdminReturn["status"]>
  >({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [confirmRejectId, setConfirmRejectId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!savedId) return;
    const timer = window.setTimeout(() => {
      setSavedId(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [savedId]);

  const loadReturns = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/returns?scope=admin");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load return requests.");
      } else {
        setReturns(data.returns || []);
      }
    } catch {
      setError("Network error while loading return requests.");
    } finally {
      if (!options?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReturns();
  }, [loadReturns]);

  async function saveReturnUpdate(
    req: AdminReturn,
    nextStatus: AdminReturn["status"],
    nextNote: string
  ) {
    if (updatingId) return;
    setUpdatingId(req._id);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/returns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: req._id,
          status: nextStatus,
          adminNote: nextNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not update return request.");
      } else {
        setConfirmRejectId(null);
        setDraftStatuses((prev) => {
          const next = { ...prev };
          delete next[req._id];
          return next;
        });
        setDraftNotes((prev) => {
          const next = { ...prev };
          delete next[req._id];
          return next;
        });
        setNotice(`${req.orderNumber} updated to ${nextStatus}.`);
        setSavedId(req._id);
        await loadReturns({ silent: true });
      }
    } catch {
      setError("Network error while updating return request.");
    } finally {
      setUpdatingId(null);
    }
  }

  const visibleReturns =
    statusFilter === "All"
      ? returns
      : returns.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-2 border-b border-hairline pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5">
        <div>
          <p className="text-xs text-ink-muted">After-sales care</p>
          <h1 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl">
            Returns &amp; exchanges
          </h1>
        </div>
        {notice && (
          <p role="status" className="text-xs text-coffee tabular-nums">
            {notice}
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[4px] border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(["All", ...STATUSES] as const).map((status) => {
          const count =
            status === "All"
              ? returns.length
              : returns.filter((r) => r.status === status).length;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`h-11 whitespace-nowrap rounded-[4px] border px-3 text-xs font-medium tabular-nums transition-colors duration-150 lg:h-9 ${FOCUS_RING} ${
                statusFilter === status
                  ? "border-espresso bg-espresso text-alabaster"
                  : "border-hairline bg-alabaster text-ink-secondary hover:border-espresso hover:text-espresso"
              }`}
            >
              {status} ({count})
            </button>
          );
        })}
      </div>

      <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6">
        {loading ? (
          <p role="status" className="text-xs text-ink-muted">
            Loading requests...
          </p>
        ) : visibleReturns.length === 0 ? (
          <p className="text-xs text-ink-muted">
            {returns.length === 0
              ? "No return or exchange requests yet."
              : `No requests matching status "${statusFilter}".`}
          </p>
        ) : (
          <div className="divide-y divide-hairline">
            {visibleReturns.map((req) => {
              const currentStatus = draftStatuses[req._id] ?? req.status;
              const currentNote =
                req._id in draftNotes
                  ? draftNotes[req._id]
                  : req.adminNote || "";
              const isDirty =
                currentStatus !== req.status ||
                currentNote.trim() !== (req.adminNote || "").trim();
              const isSaving = updatingId === req._id;
              const isSaved = savedId === req._id && !isSaving;
              const isConfirmingReject = confirmRejectId === req._id;
              const allowedNextStatuses = ALLOWED_RETURN_TRANSITIONS[req.status];
              const isTerminalStatus =
                req.status === "Completed" || req.status === "Rejected";

              return (
                <div key={req._id} className="space-y-3 py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between xl:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="font-medium uppercase tracking-wider text-espresso">
                          {req.orderNumber}
                        </span>
                        <span className="text-ink-muted">·</span>
                        <span className="text-ink-secondary">{req.type}</span>
                        <span className="text-ink-muted">·</span>
                        <span className={getStatusTone(req.status)}>
                          {req.status}
                        </span>
                        {isSaved && (
                          <span
                            role="status"
                            className="rounded-[3px] border border-coffee/30 bg-beige/50 px-1.5 py-0.5 text-[11px] font-medium text-coffee"
                          >
                            Saved
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 break-words text-sm text-espresso">
                        {req.reason}
                      </p>
                      <p className="mt-1 break-words [overflow-wrap:anywhere] text-xs text-ink-muted tabular-nums">
                        {req.customerEmail} ·{" "}
                        {new Date(req.createdAt).toLocaleDateString("en-GB")}
                      </p>
                      {req.adminNote && !(req._id in draftNotes) && (
                        <p className="mt-1.5 break-words text-xs text-ink-secondary">
                          <span className="font-medium text-espresso">
                            Admin note:
                          </span>{" "}
                          {req.adminNote}
                        </p>
                      )}
                    </div>

                    <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center xl:w-auto xl:shrink-0">
                      <select
                        aria-label={`Status for ${req.orderNumber}`}
                        disabled={isSaving || isTerminalStatus}
                        value={currentStatus}
                        onChange={(e) => {
                          setConfirmRejectId(null);
                          if (savedId === req._id) setSavedId(null);
                          setDraftStatuses((prev) => ({
                            ...prev,
                            [req._id]: e.target
                              .value as AdminReturn["status"],
                          }));
                        }}
                        className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-xs font-medium text-espresso focus:border-espresso disabled:cursor-not-allowed disabled:opacity-60 sm:w-36 lg:h-9 ${FOCUS_RING}`}
                      >
                        {STATUSES.map((s) => (
                          <option
                            key={s}
                            value={s}
                            disabled={
                              allowedNextStatuses
                                ? !allowedNextStatuses.has(s)
                                : false
                            }
                          >
                            {s}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        aria-label={`Admin note for ${req.orderNumber}`}
                        disabled={isSaving}
                        value={currentNote}
                        onChange={(e) => {
                          if (savedId === req._id) setSavedId(null);
                          setDraftNotes((prev) => ({
                            ...prev,
                            [req._id]: e.target.value,
                          }));
                        }}
                        placeholder="Admin note (optional)"
                        className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-xs text-espresso focus:border-espresso disabled:opacity-60 sm:w-52 lg:h-9 ${FOCUS_RING}`}
                      />

                      {isConfirmingReject ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              saveReturnUpdate(req, currentStatus, currentNote)
                            }
                            className={`h-11 whitespace-nowrap rounded-[4px] border border-red-300 bg-red-50 px-3 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors duration-150 disabled:opacity-60 lg:h-9 ${FOCUS_RING}`}
                          >
                            {isSaving ? "Saving..." : "Confirm reject"}
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => setConfirmRejectId(null)}
                            className={`h-11 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isSaving || !isDirty}
                          onClick={() => {
                            if (
                              currentStatus === "Rejected" &&
                              req.status !== "Rejected"
                            ) {
                              setConfirmRejectId(req._id);
                              return;
                            }
                            saveReturnUpdate(req, currentStatus, currentNote);
                          }}
                          className={`h-11 whitespace-nowrap rounded-[4px] bg-espresso px-3.5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-40 lg:h-9 ${FOCUS_RING}`}
                        >
                          {isSaving ? "Saving..." : "Save"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
