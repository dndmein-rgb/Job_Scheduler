import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api/client";

type VerifyResponse = { success: true; data: { verified: true } };
type MessageResponse = { success: true; data: { message: string } };

export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");

  const verify = useQuery({
    queryKey: ["verify-email", token],
    enabled: !!token,
    retry: false,
    queryFn: () =>
      apiFetch<VerifyResponse>("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      }),
  });

  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const resend = useMutation({
    mutationFn: () =>
      apiFetch<MessageResponse>("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    onSuccess: (res) => setSent(res.data.message),
  });

  function onResend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    resend.mutate();
  }

  if (token) {
    return (
      <div className="mx-auto mt-24 max-w-sm space-y-4">
        <h1 className="text-2xl font-semibold">Email verification</h1>
        {verify.isPending && <p className="text-slate-400">Verifying…</p>}
        {verify.isSuccess && (
          <>
            <p className="text-emerald-300">Your email is verified.</p>
            <Link to="/login" className="text-indigo-400 hover:underline">
              Continue to sign in
            </Link>
          </>
        )}
        {verify.isError && (
          <>
            <p className="text-red-300">{(verify.error as Error).message}</p>
            <p className="text-sm text-slate-400">Request a new link below.</p>
          </>
        )}
        {verify.isError && <ResendForm />}
      </div>
    );
  }

  return (
    <div className="mx-auto mt-24 max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Resend verification</h1>
      <ResendForm />
    </div>
  );

  function ResendForm() {
    return (
      <form className="space-y-3" onSubmit={onResend}>
        {sent ? (
          <p className="text-sm text-slate-300">{sent}</p>
        ) : (
          <>
            <input
              type="email"
              required
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button
              type="submit"
              disabled={resend.isPending}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
            >
              {resend.isPending ? "Sending…" : "Send new link"}
            </button>
          </>
        )}
      </form>
    );
  }
}