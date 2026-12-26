# Signing in again before a change

Tarol-Net's `roles.FreshSignIn<TChange>(maxAge, secondFactor)` refuses a change whose person signed in too long ago or without a second factor:
401 with `WWW-Authenticate: Bearer error="insufficient_user_authentication"` (RFC 9470). Asked for by the owner for Tarol Workbook's
release of a checklist version. Before, the client refreshed its token, sent the change again and answered `Auth.Required`; the outbox
stopped its queue.

## 1. Changes (every public API and behaviour change)

* **tarol-client**: `Problem.signIn` (`SignInChallenge`: `maxAge`, `acr`), the codes `Auth.SignInAgain` and `Auth.SecondFactor`;
  `TokenProvider.signInAgain?` and `TarolClient.signInAgain?`, present when the tokens have it.
* **Behaviour**: such a 401 is not followed by `refresh()`, as a refreshed token tells of the same sign-in. In the outbox the change
  becomes `failed` and the others are sent; every other 401 pauses it as before.
* **tarol-svelte**: `form.signIn`, `form.signInAgain()`.
* **tarol-components**: `ChangeForm` (and so `CommandForm`) shows the button "Sign in again".
* **tarol-oidc**: `provider.signInAgain` redirects with `prompt=login` and the challenge's `acr_values`, and returns to the page. `max_age` is not
  sent: with it the callback refuses an ID token without `auth_time`, which Entra ID leaves out unless it is configured, and its
  documentation doesn't name the parameter. The backend judges the new access token.
* **tarol-design**: the texts `ui.signInAgain`, `Auth.SignInAgain`, `Auth.SecondFactor`, `Auth.NoSignInTime` in en and de.

### 1.1 A one-time code by e-mail

Tarol-Net's factor `email` (its `docs/migration/rest.md` §33): the challenge's `code_for` says that a code confirms the change.

* **tarol-client**: `SignInChallenge.codeFor` and `codeOnly`, the code `Auth.CodeWrong`.
* **tarol-svelte**: `form.signInCode` (`sentTo`), `form.requestCode()` (`POST /sign-in-codes`), `form.submitCode(code)`. `form.signIn` is
  `undefined` when only a code helps.
* **tarol-components**: `ChangeForm` shows "Send a code by e-mail", then the field; submitting sends the change with the code. Nothing is lost, as
  the person stays on the page.
* **tarol-design**: the texts `ui.sendCode`, `ui.sendCodeAgain`, `ui.code`, `ui.codeSent`, `Auth.CodeWrong`, `Auth.NoEmail`, `Auth.TooManyCodes`,
  `Auth.CodeNotSent`.

## 2. Limits

* The redirect leaves the page: input that is not a `draft` is lost, and the person sends the change again. A window beside the page
  would keep it; not built.
* `Action` and `query` don't show the button: `client.signInAgain?.(violation.signIn)`.
* A sign-in at a real Entra ID or Zitadel was not tried **[unverified]**.

## 3. Bundle sizes **[verified]**

| Bundle (gzip) | Before | Now | Budget before | Budget (SV-55) |
|---|---|---|---|---|
| tarol-client core | 3.00 kB | 3.2 kB | 3 kB | 3.25 kB |
| tarol-oidc with the Entra ID preset | within 9 kB | 9.03 kB | 9 kB | 9.1 kB |
| `ThemeRoot` (texts de+en) | 4.00 kB | 4.08 kB | 4.1 kB | 4.1 kB |

## 4. Tests

`client.test.ts` (the challenge, no refresh), `outbox.test.ts` (one failed change, the next is sent), `oidc.test.ts` (`prompt=login`, no `max_age`,
back to the page), `components.test.ts` (the button, only when the client can).

## 5. Skill evaluation checklist

* Task: "releasing needs a new sign-in" → `FreshSignIn` in the backend or `signIn` in the model, nothing in the UI with `ChangeForm`.
* Mistake to avoid: comparing `session.factors` or a time in the browser and calling that the protection.
