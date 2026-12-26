# starter-app

Purpose of the app

It belongs to the team starter-team. When it starts stands in [app.yaml](app.yaml), and what it promises stands in [openspec/](openspec/).

## Try it

You need Java 25 and Maven. The last command also needs Docker and [`pave`](https://github.com/pavedroads/platform-pave/blob/main/docs/install.md).

```sh
mvn verify
pave app run
```

Run `mvn verify` as an ordinary user. As root, the small PostgreSQL of the tests does not start.

The last command starts the app on your laptop, with a small database of its own, and runs the job once.

## Your first change

Let the job take away what is old. It takes ten minutes, and you see every part once.

1. **Say what you want.** Add this to `openspec/specs/job/spec.md`:

   ```md
   ### Requirement: Old days go

   It SHALL take away every day that is older than a year.

   #### Scenario: Yuki looks for last year

   - **GIVEN** a day that is two years old
   - **WHEN** the job runs
   - **THEN** that day is gone
   ```
2. **Write the test**, with the name of the scenario, in `tests/app/JobTest.java`:

   ```java
       @Test
       @DisplayName("Yuki looks for last year")
       void yukiLooksForLastYear() throws Exception {
           Database.query("insert into days (component, day) values ('starter-type', '2024-01-01')");
           Job.workOf(LocalDate.parse("2026-12-26"));
           assertTrue(Database.query("select day from days where day = '2024-01-01'").isEmpty());
       }
   ```
   `mvn verify` fails now. That is right.
3. **Write the code** in `src/app/Job.java`, below the first `query.run`. It belongs to the same transaction:

   ```java
               query.run("delete from days where day < ?::date - interval '1 year'", day);
   ```
4. **Send it.** Make a branch, push it, and open a pull request. In staging the platform runs the job twice. The second run must change nothing.

## What next

| You want | Do this |
|---|---|
| It starts by itself | `schedule: "30 2 * * 1-5"` in `app.yaml`: 02:30 from Monday to Friday, in London. The clock runs in production only |
| It may take longer | `objectives: {within: 45 minutes}`. After that time your team hears of it |
| Ask another app or a partner | `calls: [ledger]` in `app.yaml`, then `Calls.to("ledger", "GET /balances").within(Duration.ofSeconds(30)).send()` |
| Start it by hand | `pave app start starter-app/job` |

How to run it: [docs/run.md](docs/run.md). When it fails: [docs/when-it-fails.md](docs/when-it-fails.md). What speaks with the platform: [src/platform/](src/platform/).
