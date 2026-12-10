import Link from "next/link";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { ArrowLeft, ScrollText } from "lucide-react";

const actionStyles: Record<string, string> = {
  approved: "bg-green-500/10 text-green-400 border-green-500/20",
  approve_campaign: "bg-green-500/10 text-green-400 border-green-500/20",
  approved_override: "bg-green-500/10 text-green-400 border-green-500/20",
  rejected: "bg-red-500/10 text-red-400 border-red-500/20",
  reject_campaign: "bg-red-500/10 text-red-400 border-red-500/20",
  deployed: "bg-[#a78bfa]/10 text-[#a78bfa] border-[#a78bfa]/20",
};

function ActionBadge({ action }: { action: string }) {
  return (
    <span
      className={`inline-block rounded-full border px-3 py-1 text-xs ${
        actionStyles[action] ?? "border-white/10 bg-white/5 text-gray-300"
      }`}
    >
      {action.replaceAll("_", " ")}
    </span>
  );
}

export default async function AdminActionHistoryPage() {
  const { data: actions, error } = await supabaseAdmin
    .from("admin_actions")
    .select("id, admin_id, action, target_type, target_id, reason, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 pt-24 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="mb-2 flex items-center gap-3 text-3xl font-black text-white">
            <ScrollText className="h-8 w-8 text-[#a78bfa]" />
            Admin Action History
          </h1>
          <p className="text-gray-400">
            Recent admin actions recorded for governance and audit.
          </p>
        </div>
        <Link
          href="/admin-dashboard/audit-log"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:bg-white/5 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Audit Log
        </Link>
      </div>

      <div className="overflow-hidden rounded-3xl border border-white/5 bg-[#1a2030]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="p-4 font-medium">Timestamp</th>
                <th className="p-4 font-medium">Admin</th>
                <th className="p-4 font-medium">Action</th>
                <th className="p-4 font-medium">Target</th>
                <th className="p-4 font-medium">Reason / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {error ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-red-400">
                    Unable to load admin action history: {error.message}
                  </td>
                </tr>
              ) : !actions?.length ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-gray-500">
                    No admin actions recorded.
                  </td>
                </tr>
              ) : (
                actions.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap p-4 font-mono text-xs text-gray-400">
                      {entry.created_at ? new Date(entry.created_at).toLocaleString() : "—"}
                    </td>
                    <td className="p-4 font-mono text-xs text-gray-400">{entry.admin_id}</td>
                    <td className="p-4">
                      <ActionBadge action={entry.action} />
                    </td>
                    <td className="p-4 text-gray-300">
                      <span className="capitalize">{entry.target_type}</span>
                      <span className="ml-2 font-mono text-xs text-gray-500">{entry.target_id}</span>
                    </td>
                    <td className="max-w-md p-4 text-gray-400">{entry.reason || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
