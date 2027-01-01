# Step 49: faults found in use

An application built on these packages worked around a few faults. Each is put right here, with a test that fails without the change. Labels as
in the [philosophy](../architecture/philosophy.md).

## 1. A history opened right after a change lacks it **[verified]**

Tarol.Audit fills its change log after the change was answered. A history that was opened at once could show everything but the newest entry,
until somebody opened it again.

**How the page knows that it is behind** (read in Tarol-Net, `AuditEndpoints.cs` and `ChangeEndpoints.cs`): a change answers its
`Tarol-Position`, which the client sends with every later read as `Tarol-Read-After`. The audit entry waits until its log passed that
position, 2 seconds at most (`ReadAfterTimeout`), and then answers what it has with `Tarol-Stale: true`, also with a 304. That is `stale` of the
history, which so far was only said.

* While an answer is `stale`, `changeHistory` asks again after 1, 2, 4, 8 and 16 seconds. An answer that isn't ends it, and so does the
  fifth: `stale` then stays `true`, and the next reason to read (the focus, a change, a message) begins anew.
* The position of a pushed message is kept until an answer reached it, so a read for another reason (the focus, `refresh()`) waits for it too.
  Before, such a read went out without it, wasn't `stale`, and the history stopped asking with the entry still missing.
* Asking again by itself isn't `loading`: what is shown stays as it is until there is something new.
* When the page is closed or asks for other objects, nothing more is asked.
* The older changes that somebody loaded with `more()` meanwhile stay. Only when more than a page is new does the history begin anew, as
  after every other revalidation: otherwise changes would be missing in between.

**What the page can't know:** a position is known only for this client's own changes (until the page is loaded again) and for a pushed message
that names one. Another person's change that came without a message has none, and the answer can't say then that the log is behind.

`list`, `query` and `all` stay as they are: they say `stale`, don't ask again, and wait once for the position of a message. It could be one of
another system's feed, which this server never reaches: every later read would then wait the two seconds.

**An empty answer that is behind:** `QueryState` says "Updating…" also over an empty list, and `ChangeHistory` leaves out "No changes yet." while the
history is `stale`: nobody can say that yet.

Tests: `tarol-svelte/test/behind.svelte.test.ts`; `tarol-components/test/history.test.ts`, "keeps still over an empty change log …";
`tarol-components/test/components.test.ts`, "says that an empty list is behind …".
