import type { Metadata } from "next";
import { loginRedirectPath } from "../login/redirect";
import { recoveryMailConfig } from "@/lib/recoveryEmail";
import RecoveryForm from "./RecoveryForm";

export const metadata: Metadata = {
  title: "Password recovery | Padhante",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function ForgotPassword({ searchParams }: {
  searchParams: Promise<{ redirect?: string; manage?: string }>;
}) {
  const params = await searchParams;
  const target = loginRedirectPath(typeof params.redirect === "string" ? params.redirect : null);
  const login = target === "/" ? "/login" : "/login?redirect=" + encodeURIComponent(target);
  return <RecoveryForm login={login} manage={params.manage === "1"} emailEnabled={Boolean(recoveryMailConfig())} />;
}
