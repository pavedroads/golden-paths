# Design

## Context

What a team gets: the types behind the words of `app.yaml`, the first code, and the three paths. Pave turns the words into a cell file, and the clusters run it (`platform-clusters/delivery`). The engine is OpenRiti v1.4.0-m.4. On 25 December our `api` ran on a real cluster, two versions side by side.

## Goals / Non-Goals

**Goals:** accept every default, and the app is safe. No team needs to know the name of a product. We see a broken promise before a team meets it.

**Non-Goals:** the words of the file (`specs/app-file`), sharing out the calls (`platform-pave/releases`), who is called at night (`platform-clusters/alarms`), an app that brings its own code (`platform-pave/apps`), a third language.

## Decisions

**The types are OpenRiti's own kind of type, written by us.** They have schemas with defaults, and refuse what does not fit. Its samples are not enough: any website may call the sample api, and the sample database forgets everything at a restart. Inside, `api` and `web` are one type. Looked at: a Helm chart for each type, a second way beside OpenRiti.

**A new version of a type travels in the release.** OpenRiti never lets a component change its type, so `api-4` beside `api-3` would mean a new component. But each release carries a frozen copy of its type, so two versions run side by side under one name. The pipeline version in `ci.yml` points to one version of this repository, so no team keeps two numbers.

**An app is one image:** one build, one signature and one version for all its components. The cluster lets nothing stand behind the start command but the name of the component (`platform-clusters/last-check`). So the app itself brings its tables up to date, from numbered SQL files. Looked at: an image for each component, which is more to build, sign and look at.

**Behind the three resources** stand PostgreSQL through CloudNativePG, NATS JetStream, and SeaweedFS, which speaks S3. Each topic has a small server of its own. NATS keeps no list of messages it has given up on, so `topic` keeps one for the morning list (`platform-pave/portal-pages`). Copies go to the file store beside the clusters (`platform-clusters/three-clusters`). No app sees these names, so we can change them. Looked at: Kafka, too big for us.

**Starter code is a real app, not a form with gaps.** It builds and runs as it stands here, and Pave only puts in the answers. They all stand in `app.yaml`, and our version in `ci.yml`. So `pave-approval` can make the first files again and compare. Looked at: Backstage's templates, which work in the portal only, and GitHub's template repositories, which can't fill in a name.

**A caller shows a pass.** The wall lets only the named apps in, but it can't tell the called app which of them asks. So each type mounts a service account token with the called app's name as its audience, and the starter code checks it with the public keys of the cluster and compares the action with `openTo`. Looked at: a certificate for each app, which needs a second program beside every app.

**The five apps of the demo are in Node** (`--language node`), because Java needs more memory than the machine has left (`platform-clusters/demo-machine`). The practice app takes both in turn, so both stay proven.

**The five apps on one laptop** (`practice/together`) follow from their five files `app.yaml`, by the rules of the clusters. The list in `org` says where each one lies. What we find there gets started, so only a repository that is called after the app counts. Looked at: a list of our own, which somebody would have to keep right.

**Practice names.** At night nobody is there to say yes, and no robot may say it. So names with `practice-` are a world of their own.
- `pave-approval` gives the practice yes by itself, and `approval` ends as neutral.
- Each night today's starter code goes into the practice app that stays, as a change, up to staging.
- In production it stays in a version that a person approved. The run ships only this one again, with other settings. One setting makes it fail, so we see it go back. It is `tier: low`, so nobody is woken.
- The run calls it 60 times a minute, as our staff would: it never opens to the outside. With fewer calls no release could keep the hour.
- Once a month it makes an app from nothing: 12 closed repositories a year, not 365 (`org/repositories`).
- The practice partner is a small program of ours.
- Every practice app counts for Platform's budget.

**The night run works in the non-production cluster.** Pave's clock starts it. It uses the published `pave` as a person would, with a sign-in that is good for practice names only. GitHub's machines can't, because Pave has no public address.

## Risks / Trade-offs

- [A mistake in a type reaches every app] → Two people read each change. An app gets it only with a newer pipeline and a normal release.
- [Practice becomes a back door] → `pave-approval` decides what a practice yes is good for, and production checks the permit.
- [Making a repository breaks, and our run sees it a month later] → The plan is tried every night, and each start by a team counts too.
- [A lost disk takes the messages of a topic, which nobody copies] → An app writes what must not get lost into its database first.

## Not tried yet

- A `worker`, a `job`, `custom` and the three resources on a cluster, and the sign-in for staff.
- Whether OpenRiti runs a release whose copy of the type is older than the type in the cluster.
- Keeping the data of a retired app. In OpenRiti the namespace goes with the app.
- Bringing back a database with at most five minutes lost.
- A database that grows. The disks of the demo can't, so there every size gets the same disk, and Pave compares what is in it with a limit for each size.
- Every time in the promises: they are targets.
