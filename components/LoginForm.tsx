"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth, type AuthUser } from "@/components/AuthContext";
import { apiBaseUrl } from "@/lib/api";

type AuthResponse = {
  token?: string;
  user?: AuthUser;
  error?: string;
};

type PhoneResponse = AuthResponse & {
  requestId?: number;
  expiresInSeconds?: number;
  needsProfile?: boolean;
  registrationToken?: string;
};

type PhoneStage = "number" | "otp" | "profile";

export default function LoginForm({
  returnTo,
}: {
  returnTo: string;
}) {
  const router = useRouter();
  const { user, isLoading: isAuthLoading, authenticate } = useAuth();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [requestId, setRequestId] = useState<number | null>(null);
  const [registrationToken, setRegistrationToken] = useState("");
  const [phoneStage, setPhoneStage] = useState<PhoneStage>("number");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && user) router.replace(returnTo);
  }, [isAuthLoading, returnTo, router, user]);

  const completeAuthentication = (result: AuthResponse) => {
    if (!result.token || !result.user) {
      throw new Error("The server did not return a valid sign-in session.");
    }
    authenticate(result.token, result.user);
    router.replace(returnTo);
  };

  const requestPhoneCode = async () => {
    setError("");
    setIsLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/phone/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile }),
      });
      const result = (await response.json()) as PhoneResponse;
      if (!response.ok || !result.requestId) {
        throw new Error(result.error ?? "Unable to request a verification code.");
      }
      setRequestId(result.requestId);
      setOtp("");
      setRegistrationToken("");
      setPhoneStage("otp");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to request a verification code. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhoneStart = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void requestPhoneCode();
  };

  const handlePhoneVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestId === null) return;
    setError("");
    setIsLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/phone/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, mobile, otp }),
      });
      const result = (await response.json()) as PhoneResponse;
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to verify that code.");
      }
      if (result.needsProfile && result.registrationToken) {
        setRegistrationToken(result.registrationToken);
        setPhoneStage("profile");
        return;
      }
      completeAuthentication(result);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to verify that code. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhoneRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestId === null || !registrationToken) return;
    setError("");
    setIsLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/auth/phone/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, registrationToken, name: name.trim() }),
      });
      const result = (await response.json()) as AuthResponse;
      if (!response.ok) {
        throw new Error(result.error ?? "Unable to create your account.");
      }
      completeAuthentication(result);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to create your account. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const resetPhoneFlow = () => {
    setPhoneStage("number");
    setRequestId(null);
    setOtp("");
    setRegistrationToken("");
    setError("");
  };

  const title = phoneStage === "profile" ? "Create your account" : "Continue with mobile";

  return (
    <main className="flex min-h-[calc(100vh-86px)] items-center justify-center bg-[#f7f7f7] px-5 py-12">
      <section className="w-full max-w-110 border border-[#e5e5e5] bg-white px-7 py-9 sm:px-10">
        <div className="mb-8 text-center">
          <Link href="/" className="text-[25px] font-black tracking-[0.16em] text-black">
            SHEIN
          </Link>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          <p className="mt-2 text-sm text-neutral-500">
            {phoneStage === "number"
              ? "Sign in or create an account with a one-time code."
              : phoneStage === "otp"
                ? `Enter the 6-digit code for +91 ${mobile}.`
                : "Add your name to finish setting up your mobile account."}
          </p>
        </div>

        {phoneStage === "number" && (
          <form className="space-y-4" onSubmit={handlePhoneStart}>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-700">
              Phone number
              <span className="mt-2 flex h-12 items-center border border-neutral-300 focus-within:border-black">
                <span className="border-r border-neutral-300 px-3 text-sm">+91</span>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))}
                  required
                  minLength={10}
                  maxLength={10}
                  inputMode="numeric"
                  autoComplete="tel-national"
                  aria-label="Phone number"
                  placeholder="10-digit mobile number"
                  className="h-full min-w-0 flex-1 px-3 text-sm font-normal normal-case tracking-normal outline-none"
                />
              </span>
            </label>
            {/* {process.env.NODE_ENV === "development" && ( */}
              <p className="text-center text-xs text-neutral-600" role="note">
                Demo OTP: <strong className="font-semibold text-black">123456</strong>
              </p>
            {/* )} */}
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={isLoading || isAuthLoading}
              className="h-12 w-full bg-black text-sm font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-neutral-700 disabled:cursor-wait disabled:opacity-60"
            >
              {isLoading ? "Requesting code..." : "Continue"}
            </button>
            <p className="text-center text-xs text-neutral-500">
              Development demo mode is enabled. No SMS will be sent.
              {/* {process.env.NODE_ENV === "development"
? "Development demo mode is enabled. No SMS will be sent."
                : "A one-time verification code will be sent by SMS."} */}
            </p>
          </form>
        )}

        {phoneStage === "otp" && (
          <form className="space-y-4" onSubmit={handlePhoneVerify}>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-700">
              Verification code
              <input
                type="text"
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                minLength={6}
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter 6-digit code"
                className="mt-2 h-12 w-full border border-neutral-300 px-3 text-sm font-normal normal-case tracking-normal outline-none focus:border-black"
              />
            </label>
            <p className="border border-[#e5e5e5] bg-[#fafafa] px-3 py-2 text-sm text-neutral-700" role="status">
              Code sent to +91 {mobile}. It expires in 10 minutes.
            </p>
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={isLoading || isAuthLoading}
              className="h-12 w-full bg-black text-sm font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-neutral-700 disabled:cursor-wait disabled:opacity-60"
            >
              {isLoading ? "Verifying..." : "Verify and continue"}
            </button>
            <div className="flex justify-between text-xs">
              <button type="button" onClick={resetPhoneFlow} className="underline underline-offset-2">
                Change number
              </button>
              <button
                type="button"
                onClick={() => void requestPhoneCode()}
                disabled={isLoading}
                className="underline underline-offset-2 disabled:opacity-50"
              >
                Resend code
              </button>
            </div>
          </form>
        )}

        {phoneStage === "profile" && (
          <form className="space-y-4" onSubmit={handlePhoneRegister}>
            <label className="block text-xs font-semibold uppercase tracking-wide text-neutral-700">
              Full name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                placeholder="Your name"
                className="mt-2 h-12 w-full border border-neutral-300 px-3 text-sm font-normal normal-case tracking-normal outline-none focus:border-black"
              />
            </label>
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={isLoading || isAuthLoading}
              className="h-12 w-full bg-black text-sm font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-neutral-700 disabled:cursor-wait disabled:opacity-60"
            >
              {isLoading ? "Creating account..." : "Create account"}
            </button>
            <button type="button" onClick={resetPhoneFlow} className="w-full text-xs underline underline-offset-2">
              Use a different number
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-neutral-500">
          By continuing, you agree to our Terms &amp; Conditions and Privacy Policy.
        </p>
      </section>
    </main>
  );
}
