import { useState } from "react";
import { X } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/App";
export default function Auth() {
  const { modal, setModal, me } = useApp();
  const [message, set] = useState(""),
    [busy, wait] = useState(false);
  const label = (
    {
      login: "Sign in",
      register: "Create account",
      forgot: "Send reset link",
      reset: "Reset password",
    } as Record<string, string>
  )[modal];
  return (
    <form
      className="modal stack"
      onSubmit={async (e) => {
        e.preventDefault();
        set("");
        wait(true);
        try {
          await api(modal, "POST", {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            token: location.hash.split("=")[1] || "",
          });
          if (modal === "forgot")
            set(
              "If a matching account exists, a reset link will arrive by email.",
            );
          else if (modal === "reset") setModal("login");
          else {
            sessionStorage.clear();
            location.assign("/#workspace");
            location.reload();
          }
        } catch (e: any) {
          set(e.message);
        } finally {
          wait(false);
        }
      }}
    >
      <div className="between">
        <h2>{label}</h2>
        <button
          type="button"
          className="icon"
          onClick={() => setModal("")}
          aria-label="Close"
        >
          <X />
        </button>
      </div>
      {modal !== "reset" && (
        <label>
          Email address
          <input type="email" name="email" required autoFocus />
        </label>
      )}
      {modal !== "forgot" && (
        <label>
          Password
          <input
            type="password"
            name="password"
            minLength={10}
            required
            placeholder="At least 10 characters"
          />
        </label>
      )}
      {message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Please wait…" : label}
      </button>
      {me?.google && (
        <a className="secondary" href="/api/google">
          Continue with Google
        </a>
      )}
      {modal === "login" && me?.reset && (
        <button type="button" onClick={() => setModal("forgot")}>
          Forgot password?
        </button>
      )}
      <button
        type="button"
        className="link"
        onClick={() => {
          set("");
          setModal(modal === "login" ? "register" : "login");
        }}
      >
        {modal === "login" ? "Create an account" : "Back to sign in"}
      </button>
      <p className="small">
        Register to keep this guest workspace. Signing into an existing account
        opens its separate files.
      </p>
    </form>
  );
}
