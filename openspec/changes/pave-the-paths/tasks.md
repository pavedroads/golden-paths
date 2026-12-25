# Tasks

## 1. Try what nobody has tried

- [ ] 1.1 Release a small `api` with a copy of its type that is older than the type in the cluster. See that OpenRiti runs the older copy, or write down what it does instead.
- [ ] 1.2 Write a `job` whose clock is on in production only. See that it starts at its minute in production, and not once in non-production, over a whole day.
- [ ] 1.3 Write a `web` with a sign-in for one team. See that Leila is refused at the page for Settlement, and that payouts never saw the request.
- [ ] 1.4 Fill a database, destroy its cluster, and bring it back from the file store beside the clusters. See that at most five minutes are missing.
- [ ] 1.5 Retire an app with a database. See that a locked copy is still there after its namespace is gone.

## 2. Component types

- [ ] 2.1 Write `api`, `web`, `worker` and `job` with their schemas and defaults. The test "accept every default" passes for each: closed in both directions, own identity, no root, small, and started with the name of the component only. None needs a command as a health check, or a file laid over its program, because `clusters/last-check` refuses both. On 25 December an `api` ran like this, with a public side and in two versions.
- [ ] 2.2 Give each type its meaning of healthy. A slow api, a page that does not open, a waiting message and a job that hangs: the test sees each of them as not healthy.
- [ ] 2.3 Write `custom` with all ten rules on. A container that wants root is refused, and the answer names SEC-07.
- [ ] 2.4 Publish two versions of `api`. See that an app stays on the old one until its `ci.yml` moves, and that its cell file names the version.
- [ ] 2.5 Make the handbook's page about the types from these files. Change a default, and see that the page changes.

## 3. Resource types

- [ ] 3.1 Write the three types, and name in the signed package of `clusters` the images they stand on and how each one starts. Without that line none starts in production. Then give each component its own password for a database, a topic and files. A component that does not name them under `uses` is refused, and so is a laptop.
- [ ] 3.2 Test a topic, on a small server of its own, with two workers, one of them stopped for a while. See that both get every message, and that a broken one is put aside after five tries. It stands on the morning list, and its worker gets it when a person sends it again from there. No message that still waits goes because it is old.
- [ ] 3.3 Copy each database and all files of production to the file store beside the clusters. See that a new line is there within five minutes, and that `pave why` shows the day on which a copy was last read.
- [ ] 3.4 Let a full database grow from `small` to `large`, and compare what is in it before and after. A size whose limit is too small for that is refused with exit code 6.
- [ ] 3.5 Take a database out that has a short `keep`. See that it is locked, that the record names the day of its deletion, and that it is gone on that day.

## 4. Starter code

- [ ] 4.1 Write the starter code in Java and in Node for each type but `custom`. All eight build, pass every check and run unchanged. Without `--language` the test gets Node for a page, and Java for the rest. The same answers given twice make the same files, letter for letter.
- [ ] 4.2 Write the first requirement of an app with the test that plays it, `AGENTS.md`, and the two pages in `docs/`. OpenSpec's own strict check passes in a new app, and a test runs every command on these pages there.
- [ ] 4.3 Write the first steps for a database, and its test data. Start two copies of an app at once, and see that each step ran once. Then see that `pave app run` makes the same tables on a laptop.
- [ ] 4.4 Send a first call. See that the page of the app shows it with its trace, and that an api for agents answers in MCP.
- [ ] 4.5 Let an `api` ask who calls, in both languages. A test shows it a pass for this app, for another app, from an app that `openTo` does not name, for something it may not do, one that has ended, one signed by somebody else, and none. Only the first gets in, and each no names the line that would open it. Then the same once on a real cluster, with a pass that the cluster gave.
- [ ] 4.6 Send one message twice, and run one job twice. The test sees the work done once, and nothing changed by the second run.

## 5. The paths and their night run

- [ ] 5.1 Write the three path files. The check of `specs/path-contract` passes for each.
- [ ] 5.2 Put the practice app that stays into production, once, with a person's yes. Then try the practice yes for a release of refunds, for a new image of that app in production, and for a practice app that opens to the outside or calls a real partner. All four are refused, and Security hears of it.
- [ ] 5.3 Write the night run on that app, for the tutorial and all three paths. It calls the app 60 times a minute. See that each path ran, that the release kept the hour, and that only this app runs in the morning.
- [ ] 5.4 Let the first run of a month start an app from nothing and retire it. See that nothing of it runs afterwards, and that its repository is closed and can still be read. Leave another practice app alone, and see that `pave/clock` retires it after 7 days.
- [ ] 5.5 Break each path once, on purpose. See that Platform has it at nine, with the right step.
- [ ] 5.6 Make a page for each path with its last 100 runs, and one for each month. The second shows the usual time and the slowest, beside the target: of each path, of each wait for a second person, the reader and the approver (half a working day at most), and from a merge to customers (one working day). Compare both by hand with the run records of one week.
- [ ] 5.7 Count the rest for the page of the month: tasks that teams finished without asking us (9 in 10, questions in the chat counted by hand), what went around the paths, and the hours each person got back a week. There the target is 4, for 50 people in product teams, and we have 9. Waiting stands apart, and a lost job is never a saving. See that a repository made by hand and a component of type `custom` stand there with their reasons, and that the team is asked after a month what was missing.
- [ ] 5.8 Let the night run put each path back one version, and forward again. See that a practice app made with one version still ships a change with the other.

## 6. What needs other people, and waits for them

- [ ] 6.1 Give `AGENTS.md` and the two pages in `docs/` to somebody who does not know the app. It passes when they run it and mend a fault without a question.
- [ ] 6.2 Let two teams finish each path without our help. Check both run records, and only then open the path to everybody. After a quarter ask the three product teams whether they would choose the paths again, and see that the page shows each answer.
