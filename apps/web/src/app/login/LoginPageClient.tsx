"use client";
// google first, then email and password, then the other provider.
// native handoff context selects the current credential attempt; the browser
// user agent grants no identity and never selects an auth protocol.
import * as Icon from "@/lib/ui/icons";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import authStyles from "@/components/auth/AuthForms.module.css";
import AuthSurface from "@/components/auth/AuthSurface";
import { Field } from "@/components/feedback/Fact";
import type { Line } from "@/components/feedback/stage";
import { TRANSPORT_LINES } from "@/lib/api/failure";
import Button from "@/components/ui/Button";
import { buttonClassName } from "@/components/ui/control";
import Input from "@/components/ui/Input";
import { prepareBrowserSignIn } from "@/lib/auth/browserEntry";
import { useAuthForm, WRONG_ADDRESS_LINE } from "@/lib/auth/useAuthForm";
import { useReturnTarget } from "@/lib/auth/useReturnTarget";
import {
  DEFAULT_RETURN_TARGET,
  expectedAccountPath,
  WORKSPACE_ENTRY_PARAMETER,
  nativeGoogleDeepLink,
  oauthPath,
  PROVIDER_NAMES,
  type HandoffContext,
  type LoginError,
  type OAuthProvider,
  type ReturnTarget,
} from "@/lib/auth/urls";
import { useConnectivity } from "@/lib/renderEnvironment/connectivity";

const DIFFERENT_ACCOUNT = { fact: "another account is open on this device.", reason: "sign out of that workspace before switching accounts." };
const INITIAL: Record<LoginError, Line> = {
  different_account: DIFFERENT_ACCOUNT,
  oauth_start_failed: { fact: "couldn’t start sign-in." },
  sign_in_failed: { fact: "couldn’t finish sign-in." },
};
const SIGN_IN_FAILED = "couldn’t sign in.";
/** L1 owns this copy; until it is a `Line`, its title and message are one. */

function GitHubMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="currentColor"
      focusable="false"
    >
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.167 6.839 9.49.5.092.682-.217.682-.482 0-.237-.009-.866-.013-1.7-2.782.604-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.607.069-.607 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.268 2.75 1.026A9.578 9.578 0 0 1 12 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.026 2.747-1.026.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.163 22 16.418 22 12c0-5.523-4.477-10-10-10Z" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={18}
      height={18}
      focusable="false"
    >
      <path
        d="M21.81 12.23c0-.72-.06-1.4-.2-2.04H12v3.87h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.29c1.93-1.78 3.06-4.4 3.06-7.48Z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.76 0 5.08-.92 6.78-2.49l-3.29-2.56c-.91.61-2.08.98-3.49.98-2.68 0-4.95-1.81-5.76-4.24H2.84v2.64A10 10 0 0 0 12 22Z"
        fill="#34A853"
      />
      <path
        d="M6.24 13.69A5.98 5.98 0 0 1 5.91 12c0-.58.1-1.14.27-1.69V7.67H2.84A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.33l3.16-2.64Z"
        fill="#FBBC04"
      />
      <path
        d="M12 6.07c1.5 0 2.84.52 3.89 1.54l2.92-2.92C17.08 3.08 14.76 2 12 2A10 10 0 0 0 2.84 7.67l3.34 2.64C7.01 7.88 9.29 6.07 12 6.07Z"
        fill="#EA4335"
      />
    </svg>
  );
}

// a provider start is a navigation, not a form submission: /auth/oauth answers
// with a redirect to the provider's origin, and chromium holds a form
// submission's whole redirect chain to the csp's form-action 'self'. in the
// android shell the same intent goes to the native owner as a deep link.
// browser starts await account admission, so an explicit button owns navigation.
// without a resolved return target there is no destination and it is disabled.
function ProviderButton({
  provider,
  nextPath,
  handoff,
  disabled,
}: {
  provider: OAuthProvider;
  nextPath: ReturnTarget | null;
  handoff: HandoffContext | null;
  disabled: boolean;
}) {
  // a new object per failure: focus stays on the button, so each failure speaks.
  const [localFailure, setLocalFailure] = useState<object | null>(null);
  const failureId = useId();
  const href = disabled || nextPath === null ? null : handoff && provider === "google"
    ? nativeGoogleDeepLink(nextPath, handoff)
    : oauthPath(provider, nextPath, handoff);
  return <>
    <Button
      type="button"
      disabled={href === null}
      onClick={() => {
        if (href === null) return;
        if (handoff !== null) { window.location.assign(href); return; }
        if (nextPath === null) return;
        void prepareBrowserSignIn(nextPath, true).then(({ challenge, expected, remember }) => {
          remember();
          const start = new URL(expectedAccountPath(href, expected), location.origin);
          if (challenge !== null) start.searchParams.set(WORKSPACE_ENTRY_PARAMETER, challenge);
          window.location.assign(start);
        }).catch(() => setLocalFailure({}));
      }}
      emphasis={provider === "google" ? "strong" : undefined}
      size="comfortable"
      icon={provider === "google" ? <GoogleMark /> : <GitHubMark />}
      tabIndex={disabled ? -1 : undefined}
      aria-describedby={localFailure ? failureId : undefined}
    >
      {`Continue with ${PROVIDER_NAMES[provider]}`}
    </Button>
    {localFailure ? <Field id={failureId} line={{ fact: "couldn’t prepare sign-in on this device." }} /> : null}
  </>;
}

function Disclosure({
  label,
  pending,
  children,
}: {
  label: string;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <details className={authStyles.method}>
      <summary
        className={`${buttonClassName({ size: "comfortable" })} ${authStyles.disclosure}`}
        role="button"
        aria-disabled={pending || undefined}
        tabIndex={pending ? -1 : undefined}
        onClick={pending ? (event) => event.preventDefault() : undefined}
      >
        {label}
      </summary>
      {children}
    </details>
  );
}

export default function LoginPageClient({
  feedback: initial,
  nextPath,
  handoff,
}: {
  feedback: LoginError | "session_ended" | null;
  nextPath: ReturnTarget;
  handoff: HandoffContext | null;
}) {
  const connectivity = useConnectivity();
  const target = useReturnTarget(nextPath);
  const [revealed, setRevealed] = useState(false);
  const [emailError, setEmailError] = useState<Line | null>(null);
  const [passwordError, setPasswordError] = useState<Line | null>(null);
  const initialOutcome = initial && initial !== "session_ended" ? INITIAL[initial] : null;
  const [outcome, setOutcome] = useState<Line | null>(initialOutcome);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // every failure clears the password and returns focus to it.
  const { pending, submit } = useAuthForm<
    "InvalidCredentials" | "RateLimited" | "ServiceUnavailable" | "DifferentAccount"
  >((kind) => {
    // `incorrect` would be false for a banned or unconfirmed account, which the server folds in.
    let line: Line;
    if (kind === "InvalidCredentials") line = { fact: "couldn’t sign in with that email and password." };
    else if (kind === "DifferentAccount") line = DIFFERENT_ACCOUNT;
    else if (kind === "RateLimited") line = { fact: "too many sign-in attempts.", reason: "wait a while, then try again." };
    else if (kind === "Unreachable") line = TRANSPORT_LINES[connectivity === "Offline" ? "Offline" : "Unavailable"].command(SIGN_IN_FAILED);
    else if (kind === "ServiceUnavailable") line = TRANSPORT_LINES.Busy.command(SIGN_IN_FAILED);
    else if (kind === "Forbidden") line = WRONG_ADDRESS_LINE;
    else throw new Error(`Unexpected sign-in outcome ${kind}`);
    setOutcome(line);
    if (passwordRef.current) passwordRef.current.value = "";
    setRevealed(false);
    passwordRef.current?.focus();
  });
  const completedTarget = target.kind === "Ready" ? target.target : null;
  const controlsPending = pending || completedTarget === null;

  function validate(): boolean {
    const email = emailRef.current;
    const password = passwordRef.current;
    if (!email || !password) throw new Error("Sign-in controls are missing");
    const nextEmailError: Line | null = !email.value.trim()
      ? { fact: "enter your email address." }
      : email.validity.typeMismatch
        ? { fact: "enter a valid email address." }
        : null;
    const nextPasswordError: Line | null = password.value
      ? null
      : { fact: "enter your password." };
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError) email.focus();
    else if (nextPasswordError) password.focus();
    return !nextEmailError && !nextPasswordError;
  }

  return (
    <AuthSurface
      title={initial === "session_ended" ? "sign in to continue" : "Sign in"}
      description={
        handoff
          ? "Use the account connected to this Nexus."
          : "Private workspace. No public registration."
      }
    >
      <div className={authStyles.stack}>
        {outcome ? (
          <div
            className={pending ? authStyles.feedbackPending : undefined}
            aria-hidden={pending || undefined}
          >
            <Field id="password-sign-in-outcome" line={outcome} />
          </div>
        ) : null}

        <ProviderButton
          provider="google"
          nextPath={completedTarget}
          handoff={handoff}
          disabled={controlsPending}
        />

        <Disclosure
          label="Use email and password"
          pending={controlsPending}
        >
          <form
            aria-label="Sign in with email and password"
            aria-busy={pending}
            className={authStyles.form}
            method="post"
            action="/auth/password/sign-in"
            noValidate
            onSubmit={(event) => {
              if (target.kind === "Pending") return event.preventDefault();
              let remember: (() => void) | undefined;
              void submit(event, target.target, { validate,
                beforeSubmit: handoff === null ? async data => {
                  const entry = await prepareBrowserSignIn(target.target, false);
                  if (entry.expected !== null) data.set("expected_account_id", entry.expected);
                  remember = entry.remember;
                } : undefined,
                afterSuccess: () => remember?.(),
              });
            }}
          >
            {completedTarget === null || completedTarget === DEFAULT_RETURN_TARGET ? null : (
              <input type="hidden" name="next" value={completedTarget} />
            )}
            {handoff ? <><input type="hidden" name="flow" value="handoff" /><input type="hidden" name="hc" value={handoff.challenge} /></> : null}
            <label className={authStyles.field}>
              <span className={authStyles.label}>Email</span>
              <Input
                ref={emailRef}
                name="email"
                type="email"
                size="lg"
                autoComplete="email"
                autoCapitalize="none"
                inputMode="email"
                spellCheck={false}
                required
                disabled={completedTarget === null}
                onChange={() => setEmailError(null)}
                aria-invalid={emailError ? true : undefined}
                aria-describedby={
                  emailError ? "password-sign-in-email-error" : undefined
                }
              />
              {emailError ? <Field id="password-sign-in-email-error" line={emailError} /> : null}
            </label>

            <div className={authStyles.field}>
              <label
                className={authStyles.label}
                htmlFor="password-sign-in-password"
              >
                Password
              </label>
              <span className={authStyles.passwordControl}>
                <Input
                  ref={passwordRef}
                  id="password-sign-in-password"
                  className={authStyles.passwordInput}
                  name="password"
                  type={revealed ? "text" : "password"}
                  size="lg"
                  autoComplete="current-password"
                  required
                  disabled={completedTarget === null}
                  onChange={() => setPasswordError(null)}
                  aria-invalid={passwordError ? true : undefined}
                  aria-describedby={
                    [passwordError ? "password-sign-in-password-error" : null, outcome ? "password-sign-in-outcome" : null]
                      .filter(Boolean).join(" ") || undefined
                  }
                />
                <Button
                  className={authStyles.reveal}
                  size="comfortable"
                  iconOnly
                  icon={revealed ? <Icon.Hide /> : <Icon.Show />}
                  disabled={completedTarget === null}
                  aria-label={revealed ? "Hide password" : "Show password"}
                  aria-controls="password-sign-in-password"
                  onClick={() => setRevealed((current) => !current)}
                />
              </span>
              {passwordError ? <Field id="password-sign-in-password-error" line={passwordError} /> : null}
            </div>

            <Link className={authStyles.forgot} href="/forgot-password">
              Forgot password?
            </Link>
            <Button emphasis="strong" size="comfortable" type="submit" aria-busy={pending || undefined} disabled={completedTarget === null || pending}>
              Sign in
            </Button>
          </form>
        </Disclosure>

        <Disclosure
          label="Other ways to sign in"
          pending={controlsPending}
        >
          <div className={authStyles.methodBody}>
            <ProviderButton
              provider="github"
              nextPath={completedTarget}
              handoff={handoff}
              disabled={controlsPending}
            />
          </div>
        </Disclosure>

        <nav className={authStyles.footer} aria-label="Login links">
          {handoff ? null : <Link href="/android">Android</Link>}
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </div>
    </AuthSurface>
  );
}
