"use client";

import React, { useState } from "react";
import {
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  ShieldAlert,
  Stethoscope,
  UserCheck,
  UserCog,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type { AccountStatus, Profile, UserRole } from "@/types/database";

interface UsersModalProps {
  open: boolean;
  profiles: Profile[];
  currentUserEmail: string;
  isCurrentUserMainAdmin: boolean;
  onUpdateRole: (profileId: string, newRole: UserRole) => Promise<void>;
  onUpdateStatus: (
    profileId: string,
    newStatus: AccountStatus,
    roleOverride?: UserRole
  ) => Promise<void>;
  onClose: () => void;
}

const ROLES: Array<{ id: UserRole; label: string; icon: React.ReactNode }> = [
  {
    id: "medical",
    label: "Medical",
    icon: <Stethoscope className="w-3.5 h-3.5" />,
  },
  {
    id: "safety",
    label: "Safety",
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
  },
  { id: "admin", label: "Admin", icon: <UserCog className="w-3.5 h-3.5" /> },
];

export default function UsersModal({
  open,
  profiles,
  currentUserEmail,
  isCurrentUserMainAdmin,
  onUpdateRole,
  onUpdateStatus,
  onClose,
}: UsersModalProps) {
  const [pendingRoleDrafts, setPendingRoleDrafts] = useState<
    Record<string, UserRole>
  >({});

  if (!open) return null;

  const pendingProfiles = profiles.filter((p) => p.status === "pending");
  const approvedProfiles = [...profiles]
    .filter((p) => p.status === "approved")
    .sort((a, b) => {
      if (a.is_main_admin && !b.is_main_admin) return -1;
      if (!a.is_main_admin && b.is_main_admin) return 1;
      if (a.role === "admin" && b.role !== "admin") return -1;
      if (a.role !== "admin" && b.role === "admin") return 1;
      return a.email.localeCompare(b.email);
    });
  const rejectedProfiles = profiles.filter((p) => p.status === "rejected");

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center">
              <Users className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white">
                  Staff Approvals &amp; Admin Hierarchy
                </h2>
                {isCurrentUserMainAdmin && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200">
                    <Crown className="w-3 h-3 text-amber-300" />
                    Main Admin
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Any Admin can approve staff • Only Main Admin can remove or
                demote other Admins
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-5 overflow-y-auto flex-1 pr-1">
          {/* 1. PENDING APPROVALS (Any Admin can approve anyone) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Pending Admin Approval ({pendingProfiles.length})
              </p>
              {pendingProfiles.length > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200 animate-pulse">
                  Action Required
                </span>
              )}
            </div>

            {pendingProfiles.length === 0 ? (
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs text-slate-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                No staff accounts waiting for approval right now.
              </div>
            ) : (
              pendingProfiles.map((p) => {
                const chosenRole = pendingRoleDrafts[p.id] ?? p.role;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl bg-amber-950/25 border border-amber-500/45 p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-white truncate">
                            {p.full_name || p.email.split("@")[0]}
                          </p>
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">
                            Pending
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 truncate">
                          {p.email}
                        </p>
                        {p.department && (
                          <p className="text-[11px] text-amber-200/80 mt-0.5">
                            Team: {p.department}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Choose role to grant on approval */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Assign Role Upon Approval
                      </p>
                      <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                        {ROLES.map((r) => {
                          const active = chosenRole === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() =>
                                setPendingRoleDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: r.id,
                                }))
                              }
                              className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? r.id === "admin"
                                    ? "bg-red-600 text-white"
                                    : r.id === "safety"
                                    ? "bg-amber-500 text-slate-950"
                                    : "bg-sky-500 text-slate-950"
                                  : "text-slate-400 hover:text-white"
                              }`}
                            >
                              {r.icon}
                              <span>{r.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatus(p.id, "approved", chosenRole)
                        }
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer shadow"
                      >
                        <UserCheck className="w-4 h-4" />
                        Approve Access
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(p.id, "rejected")}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-200 text-xs font-bold transition cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 2. APPROVED STAFF & ADMINS */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Approved Active Staff &amp; Admins ({approvedProfiles.length})
            </p>
            {approvedProfiles.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                No approved staff yet.
              </p>
            ) : (
              approvedProfiles.map((p) => {
                const isSelf =
                  p.email.toLowerCase() === currentUserEmail.toLowerCase();
                const isTargetMainAdmin = Boolean(p.is_main_admin);
                const isTargetCoAdmin =
                  p.role === "admin" && !isTargetMainAdmin;

                // Protection rules:
                // - Main Admin is ALWAYS protected (cannot be modified or removed by anyone)
                // - Other Admins can ONLY be modified/removed by Main Admin
                // - Non-admin staff can be managed by any Admin
                const canModifyTarget =
                  !isTargetMainAdmin &&
                  !isSelf &&
                  (isCurrentUserMainAdmin || !isTargetCoAdmin);

                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3 flex flex-col gap-2.5 ${
                      isTargetMainAdmin
                        ? "bg-amber-950/20 border-amber-500/45"
                        : "bg-slate-950/75 border-slate-800"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-white truncate">
                            {p.full_name || p.email.split("@")[0]}
                          </p>
                          {isSelf && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                              You
                            </span>
                          )}
                          {isTargetMainAdmin ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 font-extrabold uppercase">
                              <Crown className="w-3 h-3 text-amber-300" />
                              Main Admin
                            </span>
                          ) : isTargetCoAdmin ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-200 font-bold uppercase">
                              Co-Admin
                            </span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                              Approved
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate">
                          {p.email}
                        </p>
                      </div>

                      {isTargetMainAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] font-bold text-amber-200 shrink-0">
                          <Lock className="w-3 h-3" />
                          Protected
                        </span>
                      ) : canModifyTarget ? (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(p.id, "rejected")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-red-950/70 border border-slate-700 hover:border-red-500/40 text-[11px] font-semibold text-slate-300 hover:text-red-200 transition cursor-pointer shrink-0"
                          title={
                            isTargetCoAdmin
                              ? "Remove Co-Admin access"
                              : "Revoke staff access"
                          }
                        >
                          <Ban className="w-3 h-3" />
                          {isTargetCoAdmin ? "Remove Admin" : "Revoke"}
                        </button>
                      ) : isTargetCoAdmin && !isSelf ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-semibold text-slate-400 shrink-0">
                          <Lock className="w-3 h-3" />
                          Main Admin only
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                      {ROLES.map((r) => {
                        const active = p.role === r.id;
                        const disabled = !canModifyTarget;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => onUpdateRole(p.id, r.id)}
                            className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition ${
                              disabled
                                ? active
                                  ? r.id === "admin"
                                    ? "bg-red-600/80 text-white cursor-not-allowed"
                                    : r.id === "safety"
                                    ? "bg-amber-500/80 text-slate-950 cursor-not-allowed"
                                    : "bg-sky-500/80 text-slate-950 cursor-not-allowed"
                                  : "text-slate-600 cursor-not-allowed"
                                : active
                                ? r.id === "admin"
                                  ? "bg-red-600 text-white cursor-pointer"
                                  : r.id === "safety"
                                  ? "bg-amber-500 text-slate-950 cursor-pointer"
                                  : "bg-sky-500 text-slate-950 cursor-pointer"
                                : "text-slate-400 hover:text-white cursor-pointer"
                            }`}
                          >
                            {r.icon}
                            <span>{r.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 3. REJECTED / REVOKED STAFF */}
          {rejectedProfiles.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-red-400">
                Rejected / Revoked ({rejectedProfiles.length})
              </p>
              {rejectedProfiles.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl bg-red-950/20 border border-red-500/30 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-200 truncate">
                      {p.full_name || p.email.split("@")[0]}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{p.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(p.id, "approved", p.role)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shrink-0"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Re-Approve
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
