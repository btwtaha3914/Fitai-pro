"use client";
import { useState } from "react";
export function Security({ reset = false }: { reset?: boolean }) {
  const [mode, choose] = useState(reset ? "reset" : "code");
  const [result, show] = useState("");
  const [busy, wait] = useState(false);
  return (
    <section className="mt-6 min-w-0">
      <h3>{reset ? "Reset password" : "Account security"}</h3>
      {!reset && (
        <div className="actions my-4">
          {["code", "change"].map((x) => (
            <button
              key={x}
              type="button"
              disabled={busy}
              className="chip"
              aria-pressed={mode === x}
              onClick={() => {
                show("");
                choose(x);
              }}
            >
              {x === "code" ? "Recovery code" : "Change password"}
            </button>
          ))}
        </div>
      )}
      <form
        key={mode}
        className="grid gap-4 max-w-md"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fields = Object.fromEntries(new FormData(form));
          wait(true);
          show("");
          try {
            const response = await fetch("/api/v1/account/" + mode, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(fields),
            });
            const data = await response.json();
            if (!response.ok) {
              show(data.detail);
              return;
            }
            form.reset();
            if (mode === "code") show(data.code);
            else window.location.assign("/login?updated=1");
          } catch {
            show("Could not reach the account service.");
          } finally {
            wait(false);
          }
        }}
      >
        {reset ? (
          <>
            <p>Use the one-time code saved from Profile & Settings.</p>
            <label>
              Email
              <input
                name="email"
                type="email"
                required
                autoComplete="username"
              />
            </label>
            <label>
              Recovery code
              <input
                name="code"
                required
                autoComplete="one-time-code"
                minLength={20}
                maxLength={100}
              />
            </label>
          </>
        ) : (
          <label>
            Current password
            <input
              name="password"
              required
              type="password"
              autoComplete="current-password"
              minLength={12}
              maxLength={128}
            />
          </label>
        )}
        {mode === "code" ? (
          <p>
            Save the code somewhere private. You’ll only see it once. Generating
            another replaces the previous code.
          </p>
        ) : (
          <>
            <label>
              New password
              <input
                name={reset ? "password" : "new_password"}
                type="password"
                minLength={12}
                maxLength={128}
                required
                autoComplete="new-password"
              />
            </label>
            <small>
              Use 12–128 characters. This signs you out on every device and
              invalidates your recovery code.
            </small>
          </>
        )}
        <button disabled={busy} className="btn">
          {busy
            ? "Please wait…"
            : mode === "code"
              ? "Generate recovery code"
              : reset
                ? "Reset password"
                : "Update password"}
        </button>
        {result && (
          <output className="select-all break-all text-sm" role="status">
            {result}
          </output>
        )}
      </form>
    </section>
  );
}
