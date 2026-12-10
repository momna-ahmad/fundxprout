import { createClient } from "@/utils/supabase/server";
import { History, ScrollText } from "lucide-react";
import Link from "next/link";

export default async function AuditLogPage() {
  const supabase = await createClient();
  const { data: campaigns, error: campaignsError } = await supabase
    .from("campaigns")
    .select("id, title, owner, funding_goal, valuation, created_at, status")
    .eq("status", "in_review")
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 pt-24 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="mb-2 flex items-center gap-3 text-3xl font-black text-white">
            <ScrollText className="h-8 w-8 text-[#a78bfa]" />
            Audit Log
          </h1>
          <p className="text-gray-400">
            Campaign review queue and governance history.
          </p>
        </div>
        <Link
          href="/admin-dashboard/audit-log/history"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#a78bfa]/30 bg-[#a78bfa]/10 px-4 py-2.5 text-sm font-semibold text-[#c4b5fd] transition hover:bg-[#a78bfa]/20"
        >
          <History className="h-4 w-4" />
          Admin Action History
        </Link>
      </div>

      <section>
        <h2 className="mb-4 text-lg font-bold text-white">Campaigns Awaiting Review</h2>
        <div className="overflow-hidden rounded-3xl border border-white/5 bg-[#1a2030]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="p-4 font-medium">Submitted</th>
                  <th className="p-4 font-medium">Company</th>
                  <th className="p-4 font-medium">Valuation</th>
                  <th className="p-4 font-medium">Funding Goal</th>
                  <th className="p-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {campaignsError ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-red-400">
                      Unable to load campaigns awaiting review: {campaignsError.message}
                    </td>
                  </tr>
                ) : !campaigns?.length ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-gray-500">
                      No campaigns awaiting review.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((campaign) => (
                    <tr key={campaign.id} className="hover:bg-white/[0.02]">
                      <td className="whitespace-nowrap p-4 font-mono text-xs text-gray-400">
                        {campaign.created_at ? new Date(campaign.created_at).toLocaleString() : "—"}
                      </td>
                      <td className="p-4 font-medium text-white">{campaign.title}</td>
                      <td className="p-4 text-gray-400">{campaign.valuation ?? "—"}</td>
                      <td className="p-4 text-gray-400">{campaign.funding_goal ?? "—"}</td>
                      <td className="p-4">
                        <Link
                          href={`/admin-dashboard/audit-log/detail/${campaign.id}?ownerId=${encodeURIComponent(campaign.owner)}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-semibold text-gray-300 transition hover:bg-white/5 hover:text-white"
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
