# Tasks

A task gets its tick when its whole test has passed. Each open one says what is missing, and often what was seen already.

## 1. Try what nobody has tried

- [ ] 1.1 Release a small `api` with a copy of its type that is older than the type in the cluster. See that OpenRiti runs the older copy, or write down what it does instead.
  - Open: not tried. Every cell so far uses the types that the clusters have.
- [ ] 1.2 Write a `job` whose clock is on in production only. See that it starts at its minute in production, and not once in non-production, over a whole day.
  - Open: `payouts/payout-file` is such a job. Nobody has looked at it over a whole day yet.
- [x] 1.3 Write a `web` with a sign-in for one team. See that Leila is refused at the page for Settlement, and that payouts never saw the request.
  - Seen on 25 December at the desk of `payouts`, in staging and in production, in a real browser: Leila read "This page is for Settlement". That the page behind the door sees nothing of such a call was seen with a practice page that prints what it reads.
- [x] 1.4 Fill a database, destroy its cluster, and bring it back from the file store beside the clusters. See that at most five minutes are missing.
  - Seen on 25 December, three times, with a trial database of 225,000 rows: its program and its disk were taken away, once with everything around it. It answered again after 38 to 50 seconds. Missing were the last four seconds, then 3 minutes and 51 seconds at the worst moment, then nothing (`copies/back` in `platform-clusters`).
- [ ] 1.5 Retire an app with a database. See that a locked copy is still there after its namespace is gone.
  - Open: no app with a database has been retired yet.

## 2. Component types

- [x] 2.1 Write `api`, `web`, `worker` and `job` with their schemas and defaults. The test "accept every default" passes for each: closed in both directions, own identity, no root, small, and started with the name of the component only. None needs a command as a health check, or a file laid over its program, because `platform-clusters/last-check` refuses both. On 25 December an `api` ran like this, with a public side and in two versions.
- [ ] 2.2 Give each type its meaning of healthy. A slow api, a page that does not open, a waiting message and a job that hangs: the test sees each of them as not healthy.
  - Open: a slow start and a job that is stopped half way have a test, and a message that waited rang its alarm on 25 December. A slow api, a page that does not open and a job that hangs were not tried.
- [ ] 2.3 Write `custom` with all ten rules on. A container that wants root is refused, and the answer names SEC-07.
  - Open: the type is there. The shared build refuses it until somebody has written how such an image is built, so no app can use it yet.
- [ ] 2.4 Publish two versions of `api`. See that an app stays on the old one until its `ci.yml` moves, and that its cell file names the version.
  - Open: every cell file names the version of its type. There is one `api` that apps use so far, so nobody has moved from one to the next.
- [ ] 2.5 Make the handbook's page about the types from these files. Change a default, and see that the page changes.
  - Open: the handbook makes its page from these files. No test changes a default and looks at the page.

## 3. Resource types

- [ ] 3.1 Write the three types, and name in the signed package of `platform-clusters` the images they stand on and how each one starts. Without that line none starts in production. Then give each component its own password for a database, a topic and files. A component that does not name them under `uses` is refused, and so is a laptop.
  - Seen on 25 December: each component has a login of its own for a database, a topic and files. A component without the line found no way to the database, and nobody without a login, or with that of another app, got in. Open: the signed package of `platform-clusters`, which is not there yet.
- [ ] 3.2 Test a topic, on a small server of its own, with two workers, one of them stopped for a while. See that both get every message, and that a broken one is put aside after five tries. It stands on the morning list, and its worker gets it when a person sends it again from there. No message that still waits goes because it is old.
  - Seen in tests, with a real server: two workers get every message, and a broken one is put aside after five tries. Open: sending it again from the morning list. Pave can't do that yet.
- [ ] 3.3 Copy each database and all files of production to the file store beside the clusters. See that a new line is there within five minutes, and that `pave why` shows the day on which a copy was last read.
  - Seen on 25 December: every database of production, and its files, have their copies beside the clusters, and at most four minutes were missing. Open: the day on which a copy was last read, in `pave why`.
- [ ] 3.4 Let a full database grow from `small` to `large`, and compare what is in it before and after. A size whose limit is too small for that is refused with exit code 6.
  - Open: not tried.
- [ ] 3.5 Take a database out that has a short `keep`. See that it is locked, that the record names the day of its deletion, and that it is gone on that day.
  - Open: not tried.

## 4. Starter code

- [ ] 4.1 Write the starter code in Java and in Node for each type but `custom`. All eight build, pass every check and run unchanged. Without `--language` the test gets Node for a page, and Java for the rest. The same answers given twice make the same files, letter for letter.
  - Seen: the seven that are here build, pass their checks and run, and the same answers make the same files. Open: a page in Java. A page starts in Node only, so there are seven and not eight.
- [ ] 4.2 Write the first requirement of an app with the test that plays it, `AGENTS.md`, and the two pages in `docs/`. OpenSpec's own strict check passes in a new app, and a test runs every command on these pages there.
  - Seen on 25 December: a new app has its first requirement with its test, `AGENTS.md` and both pages, and OpenSpec's strict check passes in it. Open: a test that runs every command of these pages in a new app.
- [x] 4.3 Write the first steps for a database, and its test data. Start two copies of an app at once, and see that each step ran once. Then see that `pave app run` makes the same tables on a laptop.
- [ ] 4.4 Send a first call. See that the page of the app shows it with its trace, and that an api for agents answers in MCP.
  - Seen on 25 December: the page of `ledger` showed its first calls with their traces, and `merchant-app` answers agents in MCP. Open: the starter code has no MCP, so a team still writes that part itself.
- [x] 4.5 Let an `api` ask who calls, in both languages. A test shows it a pass for this app, for another app, from an app that `openTo` does not name, for something it may not do, one that has ended, one signed by somebody else, and none. Only the first gets in, and a 403 names the line that would open it. Then the same once on a real cluster, with a pass that the cluster gave.
  - Seen on 25 December: the tests pass in both languages, and at `ledger` in staging only the right pass got in. Without one 403, one for another app 401, a changed one 401, a caller without a line 403 with its name, and one that had ended 401.
- [x] 4.6 Send one message twice, and run one job twice. The test sees the work done once, and nothing changed by the second run.

## 5. The paths and their night run

- [x] 5.1 Write the three path files. The check of `company-specs/path-contract` passes for each.
- [ ] 5.2 Put the practice app that stays into production, once, with a person's yes. Then try the practice yes for a release of refunds, for a new image of that app in production, and for a practice app that opens to the outside or calls a real partner. All four are refused, and Security hears of it.
  - Open: no real person has given such a yes yet, and there is no practice yes that could be refused.
- [ ] 5.3 Write the night run on that app, for the tutorial and all three paths. It calls the app 60 times a minute. See that each path ran, that the release kept the hour, and that only this app runs in the morning.
  - Open: `paths/walk.ts` walks one path when somebody starts it. Nothing starts it at night.
- [ ] 5.4 Let the first run of a month start an app from nothing and retire it. See that nothing of it runs afterwards, and that its repository is closed and can still be read. Leave another practice app alone, and see that `platform-cli/clock` retires it after 7 days.
  - Open: it waits for 5.3. Pave asks the team of a practice app that nobody used for seven days (tested in `platform-cli`), and retires none by itself yet.
- [ ] 5.5 Break each path once, on purpose. See that Platform has it at nine, with the right step.
  - Open: it waits for 5.3.
- [ ] 5.6 Make a page for each path with its last 100 runs, and one for each month. The second shows the usual time and the slowest, beside the target: of each path, of each wait for a second person, the reader and the approver (half a working day at most), and from a merge to customers (one working day). Compare both by hand with the run records of one week.
  - Open: there are no runs to count yet.
- [ ] 5.7 Count the rest for the page of the month: tasks that teams finished without asking us (9 in 10, questions in the chat counted by hand), what went around the paths, and the hours each person got back a week. There the target is 4, for 50 people in product teams, and we have 9. Waiting stands apart, and a lost job is never a saving. See that a repository made by hand and a component of type `custom` stand there with their reasons, and that the team is asked after a month what was missing.
  - Open: there is nothing to count yet.
- [ ] 5.8 Let the night run put each path back one version, and forward again. See that a practice app made with one version still ships a change with the other.
  - Open: it waits for 5.3.

## 6. What needs other people, and waits for them

- [ ] 6.1 Give `AGENTS.md` and the two pages in `docs/` to somebody who does not know the app. It passes when they run it and mend a fault without a question.
  - Open: it waits for somebody who does not know the app.
- [ ] 6.2 Let two teams finish each path without our help. Check both run records, and only then open the path to everybody. After a quarter ask the three product teams whether they would choose the paths again, and see that the page shows each answer.
  - Open: it waits for two teams of real people.

## 7. The five apps on one laptop

- [x] 7.1 Start all five with one command. Play a day, a storm in which each program is switched off once, and what one app asks another one. It passes when the books of all apps and of the partners match, name by name and penny by penny.
  - Seen on 25 December: all 19 tests, with the five apps as they stood on `main`.
- [x] 7.2 Take each app from the repository that the list in `company-org` names, and from no other one. See that all five apps start with the names of today.
  - Seen on 25 December: all 19 tests, with the five apps fetched by the names that stand in the list.
