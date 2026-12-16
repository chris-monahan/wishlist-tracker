# Project

This project is a basic christmas wishlist trakcing app. 

The aim is to have a basic but well made tracking app for shared wishlist among a select
group of people. Currently it will be a very limited distribution.

## Git handling and history

- As much as possible, commits should represent a complete logical piece of work, ideally
  scoped to well-defined components or functionality.
- You may add commits freely. Add a commit at sensible points when a piece of work is
  finished. E.g. if asked to add a feature, don't wait for authorisation to commit.
- You may find that it makes sense to split a piece of work into multiple commits, perhaps
  if the work spans multiple logical layers or can be done in stages. When doing so, always
  try to keep each commit correct and consistent. However, don't create extra work just in
  order to do so (e.g. writing or fixing tests that only make sense for a transitory
  interface behaviour that exists between commits).
- If a piece of work involves renaming files, always do so in a separate commit so that
  history can record the rename clearly.
- It is expected that you may revise, reorganise and amend commits that you have just made.
  Committing and editing unpushed commits from your own session is cheap and low risk. Once
  something is pushed, however, it should be considered final unless an exception is given.
- Where you are beginning a piece of complex work, it may make sense to start a separate
  branch for it. Please suggest this, but don't assume or create a branch without checking
  with the owner.
- Always report the commits and branches you have made along with exact references.
- Branches for specific features, fixes and other pieces of work may be off a development 
  branch (e.g. 'dev' or 'development' etc). If this branch is present then The default branch 
  should only have merge commits from this development branch and no isolated commits directly 
  placed on it. Exceptions may be made with authorisation from the owner.
- Don't rewrite or remove pushed history without the owner's approval for that specific
  step: no force-push, no rebasing or amending pushed commits, no deleting branches.
- Pull requests are merged with merge commits, not squash or rebase, so each commit keeps
  its message and attribution.
- The owner merges or says when to. Prior authorisation on a merge point may be specified
  ahead of time for a particular piece of work. E.g. "after this, merge when tests are
  passing".

## Commit format

Conventional git style: subject in the imperative, 50 characters or fewer, no
trailing full stop; blank line; body wrapped at 72. 

Explain *why*, not just what, but also be judicious in what details are mentioned.

Don't add comments based on ephemeral details of how something was achieved. 
Base your message on the final state of the changes e.g. you encountered an 
error that causes you to rethink your approach partway through authoring the 
commit. You probably don't need to mention the old approach and your mistake. 
Only mention details of how something was done if that is an important detail 
a reviewer or new developer should know in order to understand why something 
has been implemented the way it has been.

Every AI generated commit should end with this block:

```
___
AI authored in part or wholly; with human guidance. 🤖

AI-Model: <model name and version>
AI-Harness: <harness name and version>
AI-Session: <session ID>
```

Yes, that conventionally includes the robot emoji. The emoji can be optionally 
omitted if there is any issue with including that or it has been requested to 
be removed.

In some sessions the 'with human guidance' may be requested to be ommitted, but 
leave it in unless told otherwise.

- **`AI-Session` must be a unique identifier for the session that made the commit**. 
Ideally a clickable URL / URI.
  
   - For Claude code agents: Get the 'claude://' URI from the session-management 
  tool with `"self"` (its `link` field), or the app's session link.
  
   - For other agents: use whatever is appropriate for the harness as long 
  as it uniquely identifies the session.

- **Never wrap the `AI-Session` line**, even though it runs past 72 columns.
  Trailers are exempt from the body wrap.

- **`AI-Model` is the model that actually authored the change.**

- **The separator is exactly `___`.** Not `---`, which git treats as the
  message/diffstat delimiter and strips from the commit entirely on
  `git format-patch` → `git am`. Not `-`, which CommonMark renders as a stray
  bullet. Three underscores render as a horizontal rule and survive both.

- **No `Co-authored-by:`.** Deliberately omitted; the owner does not want the
  GitHub co-authorship mechanic here.