// frontend/lib/verification.ts
// Server-side KYC / KYB gate for Next.js server actions.
// Reads the LIVE database value on every call (service-role client, never a client-supplied
// flag), so the moment an admin revokes verification the very next action is blocked.
// Import ONLY from server code ('use server' files / route handlers).
import { supabaseAdmin } from "@/utils/supabase/admin";

export type VerificationCheck = { ok: true } | { ok: false; error: string };

/** User must have identity_verified = true and must not be trading-restricted. */
export async function checkKycVerified(userId: string): Promise<VerificationCheck> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("identity_verified, trading_restricted")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return { ok: false, error: "Unable to verify your identity status. Please try again." };
  if (!data.identity_verified) {
    return { ok: false, error: "Your identity verification (KYC) is not active. Complete or renew KYC in your profile to continue." };
  }
  if (data.trading_restricted) return { ok: false, error: "Your account is restricted. Please contact support." };
  return { ok: true };
}

/** Business owner must have KYC *and* a business with kyb_verified = true. */
export async function checkKybVerified(userId: string): Promise<VerificationCheck> {
  const kyc = await checkKycVerified(userId);
  if (!kyc.ok) return kyc;

  const { data: businesses, error } = await supabaseAdmin
    .from("businesses")
    .select("kyb_verified")
    .eq("owner_id", userId);

  if (error) return { ok: false, error: "Unable to verify your business status. Please try again." };
  if (!businesses?.some((b) => b.kyb_verified === true)) {
    return { ok: false, error: "Your business verification (KYB) is not active. Complete or renew KYB in your profile to continue." };
  }
  return { ok: true };
}
