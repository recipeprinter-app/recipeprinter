"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  signInWithCustomToken,
  updatePassword,
  type User,
} from "firebase/auth";
import {
  EmailCodeEntry,
  refreshCookPilotAuthUser,
  sendCookPilotPasswordReset,
  type AcceptedCode,
} from "@/components/CookPilotAuth";
import { Dialog } from "@/components/Dialog";
import { PasswordField } from "@/components/PasswordField";
import { ICON_SIZE, SpinnerIcon, XIcon } from "@/components/icons";
import { emailNeedsConfirming, MIN_PASSWORD_LENGTH, newPasswordProblem, passwordStatus } from "@/lib/accountPassword";
import { track } from "@/lib/analytics";
import { normalizeEmail, sendEmailCode } from "@/lib/emailCode";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { authFailureCode, friendlyAuthError } from "@/lib/friendlyErrors";

type Task = "add" | "change" | "confirm";

const TITLE: Record<Task, string> = {
  add: "Add a password",
  change: "Change your password",
  confirm: "Confirm your email",
};

/**
 * The password and email rows of Settings: add a password to an account made
 * with a code, change one, or confirm the address of an account that started
 * with a password and so was never asked for a code. Nothing here for a Google
 * or Apple account, which has no password to look after.
 */
export function AccountPassword({ user }: { user: User }) {
  const [task, setTask] = useState<Task | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const status = passwordStatus(user);
  if (status === "provider") return null;

  const open = (next: Task) => {
    setDone(null);
    setTask(next);
  };
  return (
    <div className="mt-cp-4 flex flex-col gap-cp-3 border-t border-line pt-cp-4">
      <div className="flex items-center justify-between gap-cp-3">
        <div className="min-w-0">
          <p className="text-cp-small font-bold text-ink">Password</p>
          <p className="text-cp-small text-ink-soft">
            {status === "set" ? "You can sign in with your password or an emailed code." : "You sign in with an emailed code."}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-compact shrink-0"
          onClick={() => open(status === "set" ? "change" : "add")}
        >
          {status === "set" ? "Change password" : "Add a password"}
        </button>
      </div>
      {emailNeedsConfirming(user) && (
        <div className="flex items-center justify-between gap-cp-3">
          <div className="min-w-0">
            <p className="text-cp-small font-bold text-ink">Confirm your email</p>
            <p className="text-cp-small text-ink-soft">
              Make sure <span className="break-all">{user.email}</span> is right, so you can always get back into your account.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-compact shrink-0" onClick={() => open("confirm")}>
            Confirm email
          </button>
        </div>
      )}
      {done && <p className="text-cp-small text-ink-soft" role="status">{done}</p>}
      {task && (
        <PasswordDialog
          user={user}
          task={task}
          onClose={() => setTask(null)}
          onDone={(message) => {
            refreshCookPilotAuthUser();
            setTask(null);
            setDone(message);
          }}
        />
      )}
    </div>
  );
}

function PasswordDialog({
  user,
  task,
  onClose,
  onDone,
}: {
  user: User;
  task: Task;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const email = normalizeEmail(user.email ?? "");
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: "current" | "new"; message: string } | null>(null);
  const [resetSent, setResetSent] = useState(false);
  /** A code is out: 0 until one is. */
  const [sentAtMs, setSentAtMs] = useState(0);
  const submittingRef = useRef(false);

  const fail = (field: "current" | "new", message: string) => {
    setError({ field, message });
    document.getElementById(field === "current" ? "account-current-password" : "account-new-password")?.focus();
  };

  /** Mails a code and shows its screen. Throws what the send threw. */
  async function askForCode() {
    const result = await sendEmailCode(email);
    if (result.status !== "sent") throw Object.assign(new Error(), { code: "functions/resource-exhausted" });
    setSentAtMs(Date.now());
  }

  async function run(work: () => Promise<void>, fallback: string) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      const wrongCurrent = task === "change" && /invalid-credential|wrong-password/.test(authFailureCode(err));
      if (wrongCurrent) fail("current", "That isn't your current password. Try again, or reset it below.");
      else fail("new", friendlyAuthError(err, fallback));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function save(signedIn: User) {
    await updatePassword(signedIn, password);
    track("account_password_saved", { from: "settings", change: task === "add" ? "added" : "changed" });
    onDone("Password saved.");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (task === "confirm") return void run(askForCode, "We couldn't send a code. Please try again.");
    if (task === "change" && !current) return fail("current", "Enter your current password.");
    const problem = newPasswordProblem(password);
    if (problem) return fail("new", problem);
    void run(async () => {
      if (task === "change") {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? email, current));
      }
      try {
        await save(user);
      } catch (err) {
        // Signed in a while ago: Firebase wants proof it's still them, and a
        // code is the only one an account without a password has.
        if (authFailureCode(err) !== "auth/requires-recent-login") throw err;
        await askForCode();
      }
    }, "We couldn't save that password. Please try again.");
  }

  async function codeAccepted(result: AcceptedCode) {
    if (task === "confirm") {
      await user.reload();
      return onDone("Email confirmed.");
    }
    const { user: fresh } = await signInWithCustomToken(getFirebaseAuth(), result.token);
    await save(fresh);
  }

  return (
    <Dialog
      onClose={onClose}
      closeDisabled={busy}
      label={TITLE[task]}
      portal
      className="sheet-scrim"
      panelClassName="sheet sheet--sm"
    >
      <button
        type="button"
        className="absolute right-3 top-3 icon-close-btn"
        onClick={onClose}
        aria-label="Close"
        disabled={busy}
      >
        <XIcon size={ICON_SIZE.md} />
      </button>
      <div className="pr-cp-7">
        <h3 className="font-extrabold tracking-[-0.02em] text-cp-dialog-title">{TITLE[task]}</h3>
        {sentAtMs > 0 && task === "add" ? (
          <p className="text-cp-small text-ink-soft mt-1">One quick check that it&rsquo;s you, then your password is saved.</p>
        ) : null}
        {sentAtMs === 0 && task === "confirm" ? (
          <p className="text-cp-small text-ink-soft mt-1">
            We&rsquo;ll send a 6-digit code to <span className="break-all">{email}</span>.
          </p>
        ) : null}
      </div>
      {sentAtMs > 0 ? (
        <EmailCodeEntry
          email={email}
          sentAtMs={sentAtMs}
          autoFocus
          busy={busy}
          setBusy={setBusy}
          onSent={() => setSentAtMs(Date.now())}
          onAccepted={codeAccepted}
        />
      ) : (
        <form className="flex flex-col gap-cp-3" noValidate onSubmit={submit}>
          {task === "change" && (
            <div>
              <PasswordField
                id="account-current-password"
                kind="current"
                label="Current password"
                value={current}
                onChange={(value) => {
                  setCurrent(value);
                  setError(null);
                }}
                autoFocus
                error={error?.field === "current" ? error.message : null}
              />
              {resetSent ? (
                <p className="mt-2 text-cp-caption text-ink-soft" role="status">
                  A reset link is on its way to {email}. It can take a minute, and it might land in spam.
                </p>
              ) : (
                <button
                  type="button"
                  className="mt-2 text-cp-caption text-ink-soft underline underline-offset-2 bg-transparent border-0 p-0"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await sendCookPilotPasswordReset(email);
                      setResetSent(true);
                    }, "We couldn't send the reset email. Please try again.")
                  }
                >
                  Forgot your password?
                </button>
              )}
            </div>
          )}
          {task !== "confirm" ? (
            <PasswordField
              id="account-new-password"
              kind="new"
              label="New password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                setError(null);
              }}
              autoFocus={task === "add"}
              error={error?.field === "new" ? error.message : null}
              hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            />
          ) : (
            error && <p className="field-error" role="alert">{error.message}</p>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
            {task === "confirm" ? "Send code" : "Save password"}
          </button>
        </form>
      )}
    </Dialog>
  );
}
