# FlexCoach decisions

Every decision the owner makes, newest first, with why. Open questions sit at the
bottom until they're answered. Decisions before 2026-11-07 were recorded only in
commit messages, `docs/RELEASES.md` and Claude's session notes.

## 2026-12-24 19:27 · Apple Health screen agreed; no "access denied" message

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** The four Profile › Apple Health boards are agreed as drawn,
  including Home's steps card pointing to the new screen. There is no
  "Health access denied" state on the Workout cards: when nothing comes
  in, the cards simply don't show.
- **Why:** iOS never tells an app that reading was denied (Health looks
  empty, on purpose, for privacy), so the earlier note's denied state
  couldn't be built. Owner: "yes all looks good".
- **Source:** feature work, B22-19.
- **Decided by:** owner.

## 2026-12-24 12:36 · Apple Health gets its own Profile screen, with two switches

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** A new Profile › Apple Health row opens a screen with two
  separate switches: one for steps and weight, one for importing workouts.
  Connecting steps and weight moves there from Home's steps card. "Not now"
  on the Workout tab's first-time card turns workout import off, and the
  card doesn't come back unless it's turned on in Profile. iOS's Health
  permission text becomes "FlexCoach reads your steps, body weight and
  workouts from Apple Health."
- **Why:** Steps and weight are a different thing from whole workouts, so
  the owner wants each turned on or off by itself, in one place. Boards
  B24HealthProfileRow, B24HealthSettings, B24HealthSettingsOff and
  B24HealthHomeSteps drawn for review.
- **Source:** feature work, B22-19.
- **Decided by:** owner.

## 2026-12-24 12:26 · Health import: the design is agreed, with shorter copy

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** The four B24Health* boards are the design for Health import:
  the first-time card on the Workout tab, the "new in Apple Health" card,
  the sheet, and the imported workout's page. The copy is cut down: the
  first card says "Workouts saved to Apple Health can be imported."; the
  sheet says "Check the workouts you want to import." and has one button,
  **Import**, which brings in the checked workouts. "Don't bring in the
  others", "Counts like any workout…" and "It stays in Apple Health" are
  gone. Imports count like any workout (plan, streak, goals, records,
  badges). Workouts left unchecked when you tap Import are put away for
  good, and only Profile › Apple Health › "Look again" brings them back. A
  workout matches a planned item only when it's the same kind on the same
  day; one done on another day comes in as an extra workout and the plan
  doesn't move.
- **Why:** Owner wanted the screens to say less and to leave out what's
  implied ("Import" means the checked ones). Owner on matching days: "why
  would a workout done on a different day count towards one on another
  day...?"
- **Source:** feature work, B22-19.
- **Decided by:** owner.

## 2026-12-20 19:37 · Cardio goals: build plan agreed, with three answers

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** The B23-2 build goes ahead as planned (goal rules, data and
  progression with records, the exercise sheet, the cardio screen, the done
  screen and preview; the Watch app and Live Activity unchanged). Time paired
  with a distance shrinks as it progresses. Goals already in plans stay
  fixed until the user picks one to grow. Cardio records (longest, farthest,
  fastest pace) count toward the record badges. Editing a goal mid-cycle
  applies from the next workout and becomes the base the next cycle grows
  from.
- **Why:** Nothing should change under the user's feet; cardio records are
  records like any other; an edit is the user's new intent.
- **Source:** build 23 feedback, B23-2 (fb-2).
- **Decided by:** owner.

## 2026-12-12 14:38 · Cardio goals: option B, one goal progresses, steps can be changed

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** The goal screen follows board B (choose up to two of
  Distance, Time, Pace; only those get a field; the third is shown as a
  line). The user picks one goal to progress, and only that one moves.
  Default steps: time 2 min, distance 0.25 mi (0.5 km), pace 10 s per mile
  faster; each can be changed on the exercise. A goal is hit when every
  goal set is met; a miss holds it. Records: longest time, farthest
  distance, fastest pace (pace on runs of 1 mile or more).
- **Why:** With two goals set it's unclear which should move, so the user
  says. The owner wants defaults but room to tune them. B reads closest to
  what they had in mind.
- **Source:** build 23 feedback, B23-2 (fb-2).
- **Decided by:** owner.

## 2026-12-12 13:10 · Cardio goals: time, distance and pace, kept in agreement, and they progress

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** A cardio exercise's goal can be any of time, distance and
  pace (speed for rides), set in any combination. They must agree: with
  two set the third follows (3 mi in 36 min is 12:00 a mile), and a
  contradiction (3 mi, 36 min and 10:00 a mile) can't be entered. Goals
  progress over cycles (more time, faster pace, more distance), replacing
  the 2026-11-07 rule that a cardio target stays where it was set. Cardio
  records (v1 #19) are folded into this work. How the goal screen looks
  and how progression steps work are still open (canvas boards B23Goal*).
- **Why:** The tester (owner) wanted real cardio goals; pace in particular
  is something they want to track. The old goal was an optional time and
  distance that never moved and was never shown during the run.
- **Source:** build 23 feedback, B23-2 (fb-2).
- **Decided by:** owner.

## 2026-12-12 12:54 · The cardio screen gets a layout per Duo posture

- **Project:** FlexCoach
- **Type:** design
- **Decision:** From the B23-4 boards on the canvas. Closed and phones:
  today's layout at full width, with the header level with the camera
  and the rings sized to fit wholly above the panel. Tent: rings left,
  panel right with the numbers two by two. Open upright: the phone layout,
  larger, the panel in a 480-pt column. Open sideways and book: two pages
  split at the crease, rings left and the panel right (numbers two by
  two), nothing on the crease. Flex: rings and time above the fold,
  numbers and buttons below. Outdoors the map takes the rings' place.
- **Why:** On the Duo the panel covered the rings, and sideways it spread
  across the whole width. Claude's first closed board kept clear of the
  status column; the owner's rule is that a screen with no tab bar may
  use the full width under it, so closed stays full width.
- **Source:** build 23 feedback, B23-4 (fb-4).
- **Decided by:** owner.

## 2026-12-11 10:28 · "How to" moves from the workout's rows to the exercise screen

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The "i" (how to do it) button comes off each row of the
  edit-workout list and sits next to the exercise's name on its targets
  screen (sets, rep range, starting point). On the wide plan workspace,
  where the column header carries the name, it sits beside the muscles line.
- **Why:** Each row carried i, Swap, Remove and the drag grip, so names were
  cut off ("Barbell Bench…"). The owner specified the new spot.
- **Source:** build 23 feedback, B23-1 (fb-1).
- **Decided by:** owner.

## 2026-12-11 10:28 · Restore the Dec 9 workouts in the owner's data, and heal lost ones in the app

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** Claude read the owner's Firestore data to confirm B23-3,
  then marked the two Dec 9 cardio items done on Dec 9 by hand (one-time
  write). The app now also marks a finished session's item done again
  whenever a save has lost it.
- **Why:** The cycle had been overwritten on Dec 10 by the missed-workout
  check on a phone holding a copy from before the workouts; the sessions
  themselves were intact. The owner OK'd both the read and the write.
- **Source:** build 23 feedback, B23-3 (fb-3, fb-5).
- **Decided by:** owner.

## 2026-12-07 18:48 · Health import: confirmed by hand, iPhone first, build 24

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** Health import (B22-19) moves to build 24; build 23 ships
  without it. When it's built: only cardio workouts are imported, and
  FlexCoach's own Watch workouts are skipped so nothing counts twice. Every
  import is confirmed by hand, never automatic. An imported workout marks
  that day's planned cardio item done only when it's the same kind;
  otherwise it's an extra workout. iPhone (Apple Health) only for now;
  Android (Health Connect) is noted for later. It gets a design session on
  the canvas before any code.
- **Why:** Tester asked to bring in what a Matrix machine tap saves to Apple
  Fitness (build 22 fb-13); iPhone GymKit has no third-party API, so Health
  is the way in. Claude proposed the flow and suggested moving it out of
  build 23, given a new screen, a new permission and native code that can
  only be tested on a phone. Owner: push to build 24; "always confirm each
  one manually"; "only mark the planned cardio workout done if it matches";
  "keep it to iphone only, but make a note to add it later on".
- **Source:** feature work, B22-19.
- **Decided by:** owner.

## 2026-12-07 18:26 · Route maps take Strava's cues, with an orange line

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Every route map (live run, cardio done, the workout's page,
  history and a buddy's workout) draws the route in the accent orange over a
  dark outline (white in light mode), with small white arrows along it (about
  eight, at least 80 m apart) showing the way it was run. The start is a
  green dot with a white ring; the finish is a chequered flag with a white
  ring. When the run ends within 20 m of its start, the flag sits just to one
  side so both show. During a run there's no flag or arrows: the start dot
  and a "you are here" dot with a soft halo.
- **Why:** Testers: "It's hard to tell where the start and end points are on
  this map" (build 22 fb-16) and "Get some cues from Strava app. Looks better
  on there" (fb-17); the two dots were the same shape and sat on top of each
  other on a loop. Canvas options A (dot, flag, arrows, outline, neutral
  line), B (Start and Finish tags), C (A with an orange line). Owner picked C:
  "it's how strava does it, but also adds that orange accent color of our
  app". This brings the accent back to the route, which colour A
  (2026-11-25) had made neutral.
- **Source:** feature work, B22-18.
- **Decided by:** owner.

## 2026-12-07 18:19 · Finish turns green once every set is logged

- **Project:** FlexCoach
- **Type:** design
- **Decision:** When every set of every exercise in the workout is logged, in
  whatever order they were done, the footer's "Next exercise" becomes a green
  "Finish workout" button, wherever you are in the list. The Finish button
  that already shows on the last exercise turns green too, and so does the
  one under the list on a wide window. Skipped exercises don't count as
  left to do. The header and the rest timer are unchanged.
- **Why:** Tester wanted to see that everything is done without opening the
  exercise list (build 22 af-1). Claude drew a "Workout complete" pill in the
  rest timer's place on the canvas (boards "All sets done"); the owner chose
  something simpler: "we just change the footer 'next exercise' button to a
  green finish button ... when all sets of every exercise have been logged".
- **Source:** feature work, B22-20.
- **Decided by:** owner.

## 2026-12-01 22:27 · Swap a cardio item from its preview

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:** A cardio item's preview has a quiet "Swap" button between
  Start workout and Not today, styled like Not today. It opens the same
  exercise picker a strength swap uses, offering cardio only; the pick (from
  the list or its detail page) stands in for today, shown with "In place of
  <planned> for this workout" and its own target from the last time it was
  done. The workout starts as the swapped exercise and is named after it
  ("Treadmill Running") in history and on the done screen. The plan and the
  cycle don't change; the item counts as done for the day. Swap shows only
  while the workout can be started; swapping back to the planned exercise
  clears it.
- **Why:** Tester wanted to switch a planned outdoor run to a treadmill when
  the weather doesn't allow it (build 22 af-2). Owner: there was no way to
  swap a cardio exercise; it should work exactly like a strength swap,
  without touching the plan, from a "Swap" (not "Switch") button on the
  preview. Placement options were a quiet button under Start (A) or an orange
  link in the exercise card (B); owner picked A, and to call the workout by
  the exercise done rather than the plan's name.
- **Source:** feature work, B22-21.
- **Decided by:** owner.

## 2026-12-01 · A cardio workout's page: Duration on top, everything measured below

- **Project:** FlexCoach
- **Type:** design
- **Decision:** A cardio workout's page shows its Duration (Start to Stop, the
  one time a cardio workout has) centred and large at the top, then the
  cardio done screen's table (distance, pace or speed, avg and max heart
  rate, calories; console-scanned numbers keep their camera mark; empty
  rows left out), reactions, and an outdoor run's route map. The entry card
  is gone, since it repeated the top; it comes back only while editing. The
  done screen gains Max heart rate and its time is labelled Duration too.
- **Why:** Tester: "All the data collected should be displayed here i.e.
  calories, avg pace" (build 22 fb-14). Owner: keep it consistent, drop the
  card that repeats the top, lean on option A's table, Duration centred and a
  little bigger; "cardio workouts are their own thing ... there's only 1
  time. Call it duration"; scanned numbers stay marked; add max heart rate to
  the done screen.
- **Source:** feature work, B22-17.
- **Decided by:** owner. Relabelling the done screen's Time as Duration is
  Claude's reading of "only 1 time. Call it duration".

## 2026-11-27 · Past streaks on a grey band

- **Project:** FlexCoach
- **Type:** design
- **Decision:** On the Streaks calendar, every past streak (a run of two days
  or more, other than the current one) sits on a quiet grey band in the same
  pill shape as the current streak's green band. A key under the calendar
  names both ("Current streak", "Past streaks"). The day sheet no longer says
  "Day N of your current streak".
- **Why:** Tester: past streaks should be lined on the calendar but look
  different from an active one (build 22 fb-6). Canvas options A outlined,
  B grey band, C underline; owner picked B, kept the key, and asked for the
  day line to go ("we don't even need 'day 3 of your current streak'").
  A streak is two days or more, as already established.
- **Source:** feature work, B22-16.
- **Decided by:** owner.

## 2026-11-27 · Workout done gets muscles and exercises; history shows done sets only

- **Project:** FlexCoach
- **Type:** design
- **Decision:** (1) Workout done keeps everything it has (check, time,
  Sets/Volume, records, Done pinned) and adds, below, "Muscles worked" (Home's
  body card without title, All or chevrons, listing every muscle the workout
  hit) and "Exercises" (each as its card on the workout's history page).
  (2) The muscles card loses its bars, on Home too; the muscles stay under the
  body. The All muscles list keeps its bars. (3) The history exercise card
  loses the green checks; the set that first broke a record gets a trophy
  icon (no word); a later set at the same value is not a record. Sets that
  weren't done aren't shown, and an exercise with nothing logged is left out
  (a skipped one still shows as skipped; editing still shows every set).
- **Why:** Testers found the done screen bare and missing data (build 22
  fb-4, fb-20). Canvas options A recap, B body first, C against last time;
  the owner chose a mix: "keep what we have now ... we just want to add
  more", reuse the Home muscles card and the history exercise display. Owner:
  muscles beside the body "looks too cramped"; "you can only break a record
  once"; "a set that wasn't done shouldn't even be displayed"; leave out an
  exercise with nothing logged; keep Done pinned; show all muscles.
- **Source:** feature work, B22-15.
- **Decided by:** owner. Keeping the bars on the All muscles list is Claude's
  reading of "the only change to the component is removing the progress bar"
  as being about the card.

## 2026-11-27 · Set card becomes a plain table

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The workout's set card drops its box: a full-width table on
  the page with SET / LB / REPS named once in a header (no unit under every
  number), a line between rows, numbers centred in their fields, done sets
  as plain numbers, and the same square check as before, 40 pt in a 44 pt
  tap area. Warm-ups stay first in the same table. "+ Warm-up set" and
  "+ Add set" sit under it. Timed sets and cardio keep their own card.
- **Why:** Tester: the card "looks too AI" (build 22 fb-3). On the canvas row
  "Set card redesign (build 22)" the owner picked A (table) over one set at a
  time and a ledger, then asked for the square check kept ("basically the same
  component we have currently"), centred numbers, a scroll-wheel version
  (2.5 lb / 1 rep steps) and warm-ups in their own table. After seeing them:
  "let's just keep it without scrolling wheels", and "just keep warmups how
  they are now as part of the same table".
- **Source:** feature work, B22-14.
- **Decided by:** owner.

## 2026-11-25 · Skip an exercise mid-workout: swipe, Skipped section, cleared sets

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** On the workout's Exercises list, a plan exercise swipes left
  to a grey Skip; it moves to a Skipped section at the bottom ("Skipped ·
  target stays for next time"), and swiping it again shows Unskip (a light
  neutral button), which puts it back in its place. Added exercises keep
  their red Delete. Skipping clears anything typed or logged for it, back to
  fresh sets from its target. A skipped exercise isn't judged, so its target
  holds. Every exercise can be skipped. Back/Next, the progress strip and
  count, the finish warning, the lock screen and the Watch all leave skipped
  ones out. The workout's detail page lists them last as skipped.
- **Why:** Tester: "We need a way to skip an exercise during a workout"
  (build 22 fb-8). Owner: swipe to skip and unskip, like removing an added
  exercise, with a Skipped section; drawn on the canvas row "Skip an exercise
  mid-workout (build 22)". On logged sets the owner chose "clear any number
  that inputted. skipping implies that im not going to do it" over keeping
  them; Unskip "neutral is good"; "i should be able to skip everything".
- **Source:** feature work, B22-8.
- **Decided by:** owner. Claude's calls: a skipped row isn't tappable (swipe
  or the screen reader's Unskip action brings it back), and when every
  exercise is skipped the screen shows "Skipped" with an Unskip button.
  Finishing still needs at least one set logged, as before.

## 2026-11-25 · Colour A: where the orange stays

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Applying colour A across the app (the canvas drew only Home).
  Orange stays on actions (buttons, text links, the header back button,
  cardio controls), the streak, and new-record moments (record pages, the
  cycle report pop-up, record trophies). Everything else goes neutral: data
  (body map, charts, progress bars, record values) uses new `data` tokens;
  selected chips and the calendar day use an inverted fill, selected rows a
  soft grey (`selected`, `selectedTint`); tinted cards become plain cards;
  icon and number discs go grey; spinners and the counting rest timer go
  neutral. The app icon, avatar art and badge art keep their orange. Light
  mode's focused tab icon is ink (near-black).
- **Why:** After the 257 orange uses were sorted, Claude proposed this split.
  Owner: selected states "neutral", new-record moments "keep them orange",
  rest timer "make it neutral", and "ink in light mode is fine". Inverted
  fill for chips vs a soft grey for rows is Claude's reading of "neutral".
  The data colours are tokens, so colour can come back later in one place
  (the owner kept that option open).
- **Source:** feature work, B22-13.
- **Decided by:** owner.

## 2026-11-25 · Tab bar and colour: darker glass in dark mode, orange only for actions

- **Project:** FlexCoach
- **Type:** design
- **Decision:** (1) Tab bar: light mode stays as it is. In dark mode the bar
  gets a slightly darker tint and stays Liquid Glass on iOS (Android's solid
  bar goes a little darker too). Only the tint changes; the header is not
  restyled. (2) The chosen tab's icon is white, not orange (drawn in the ink
  colour, so it reads near-black in light mode; the Profile photo's ring
  follows it). (3) Colour option A, "Spark": orange is kept for actions and
  the streak; your data (body map, bars) goes light-to-graphite and the Today
  card becomes a plain card with Start and Not today.
- **Why:** Testers found the app too orange and bland (build 22 fb-2) and asked
  for a darker bar with a lighter selection like YouTube (fb-12). Weighed on the
  canvas row "Tab bar and colour (build 22)": bar A (white icon) vs B
  (orange icon), light mode dark vs unchanged, colour Now / A Spark / B Teal.
  Owner: keep light mode as is, darker tint for dark mode only, still glass;
  white focused icon; "let's do A. i reserve the right to bring some color
  back in future builds as i use it and may see opportunity for color".
- **Source:** feature work, B22-12 and B22-13.
- **Decided by:** owner (ink for the light-mode focused icon is Claude's
  reading of "white icon").

## 2026-11-25 · A quick workout makes the day a training day

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:** A quick workout finished today shows in the Workout tab's
  Today card like a planned item: a done row named for its kind ("Quick
  strength workout", "Quick stretch workout", "Quick cardio workout"; older
  ones with no kind stay "Quick workout"), with the line "Done · not in your
  plan", opening what was logged. The day no longer reads "Rest day". The
  same name is used on the This cycle row and Home's "Done today" card.
- **Why:** Owner: "if i did a workout, it's no longer a rest day. it should
  just say quick strength/stretch/cardio workout or something like that.
  treat like a regular workout that i did with a plan. the only difference
  is that this one was unplanned".
- **Source:** follow-up to B22-1 (build 22 feedback fb-18).
- **Decided by:** owner (the "Done · not in your plan" line is Claude's wording).

## 2026-11-25 · Log weight: a date field that opens the native picker

- **Project:** FlexCoach
- **Type:** design and architectural
- **Decision:** The day pills on Log weight are replaced by a field showing
  the chosen day ("Today", "Yesterday", else the full date) with a calendar
  icon. Tapping it opens the system date picker: Android's date dialog; on
  iOS, which has no picker dialog, the system calendar opens under the field
  and closes when a day is picked. Any day up to today can be chosen. Adds
  the `@react-native-community/datetimepicker` native library.
- **Why:** Tester: "This day pill picker is bad... pick any date I want".
  Owner: OK to add the library, and "i want a field (not a text box
  obviously), that shows the selected date. when tapping it, the native date
  picker comes up". The inline calendar on iOS is Claude's means to that.
- **Source:** B22-5 (build 22 feedback fb-7).
- **Decided by:** owner.

## 2026-11-25 · Heavier but below the rep range goes back to the asked weight

- **Project:** FlexCoach
- **Type:** functional (progression)
- **Decision:** At the cycle review, a set done heavier than asked that fell
  below the bottom of the rep range is a miss, and the next target puts it
  back at the weight it was asked for (reps as for any other miss).
- **Why:** After B22-9/B22-10 such a set kept the heavier weight with reps
  one below the ask. Owner: "if someone goes up a weight and they fail the
  low end rep range then next time, the app should go back to the weight
  that was asked".
- **Source:** follow-up to B22-9 / B22-10 (build 22 feedback).
- **Decided by:** owner.

## 2026-11-25 09:15 · Build 22 feedback: triage and behaviour calls

- **Project:** FlexCoach
- **Type:** functional (progression, scheduling, session) and design
- **Decision:**
  - The workout preview gets "Not today" (the same Move or skip prompt as
    Home). (B22-6)
  - A skipped workout dated today or earlier in the current cycle can be
    started; starting it brings it back. (B22-7)
  - Skipping an exercise mid-workout works like removing an added exercise:
    swipe to skip, swipe again to unskip; skipped exercises move to their own
    Skipped section. Designed on the canvas before it's built. (B22-8)
  - At the cycle review, a set done at more weight than asked with reps still
    inside the rep range counts as a hit, and the next target keeps the new
    weight. (B22-9)
  - A miss no longer drops to the bottom of the rep range: it goes one rep
    below the ask, or holds when most sets hit the ask. (B22-10)
  - The per-set weight ramp carried from the last cycle stays; no first-time
    "gauging" mode. (B22-11)
  - Apple Health workout import is a v1 item, the route for Matrix (GymKit)
    machines, since iPhone GymKit has no third-party API. (B22-19)
- **Why:** Tester notes from build 22. Owner: "yea that works" on the hit
  and miss rules (a tester did fewer reps because they went heavier); "let's
  just keep it as is. it's fine" on the ramp; skip-exercise to mirror the
  existing remove gesture and be designed on the canvas.
- **Source:** build 22 feedback (fb-5, -8, -10, -11, -13, -15, -19).
- **Decided by:** owner.

## 2026-11-14 · Screens opened from Profile cover the tab bar

- **Project:** FlexCoach
- **Type:** design (navigation)
- **Decision:** History, Notifications, What buddies see, Privacy and Contact
  us (and the workout and cycle screens History opens) move from the Profile
  tab's stack to the root stack, like Account, Units and My plans already
  were, so none of them shows the tab bar. The Profile tab's stack now holds
  only Profile. The "review what buddies see" prompt opens the root screen,
  and back returns to where it was.
- **Why:** Owner: "every screen in the profile tab shouldnt have the tab bar.
  i.e. notifications, what buddies see, privacy, contact us, and history all
  show the tab bar". Matches the standing rule that detail screens are pushed
  on the root stack.
- **Source:** bug fix before build 22.
- **Decided by:** owner.

## 2026-11-14 · Tab bar: icons only, your photo on Profile, as built

- **Project:** FlexCoach
- **Type:** design and architectural
- **Decision:** The tab bar shows icons only. Each tab's title stays its
  accessibility name. With an uploaded photo the Profile tab shows it in a
  circle, with an orange ring (the theme accent) when Profile is selected.
  Without a photo, or with a built-in avatar, it shows the person glyph,
  filled when selected like the other tabs. The native tab bar can't round an
  image, so a small native module (`NativeTabAvatar`, iOS and Android) draws
  both versions from the photo and caches them. Without the ring the photo
  nearly fills the icon; with it, the photo steps in to make room, as on
  Instagram (owner: "the image when it's not active is a little too small").
  A new photo makes new icons.
- **Why:** Owner: "change the profile tab icon to the user's profile photo
  (if they have one only...) similar to how instagram/reddit/youtube does
  it", "can we just have the tab bar be icons?"; signed off on the canvas
  board and said "build the tab bar".
- **Source:** feature work, before build 22.
- **Decided by:** owner (the native module is Claude's means to the design).

## 2026-11-14 · Build 21 feedback: fixes, green toggles, tab bar direction

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:**
  - A cycle whose workouts are all resolved but has no report time gets one
    at once when the Workout tab opens, and the paths that could resolve the
    last workout without stamping it now stamp it: pushing a day, moving a day,
    and a plan edit that rebuilds the cycle. (B21-1)
  - The console reader takes a number in front of a label only when the label
    is its unit ("330 CAL"); in front of a name ("9 Total Distance") it is an
    icon read as a digit. (B21-2)
  - The selected tab keeps its filled icon. A one-glyph-per-tab change was
    tried for the iOS 26 glitch and reverted: the library hands iOS both images
    once, so the swap is unlikely to be the cause, and filled-when-selected is
    the app's icon rule. B21-3 stays open until the tester reports back on
    build 22. (owner: "restore the filled icons and reopen B21-3")
  - Every toggle is the platform's own switch with no colours of ours (iOS
    system green, Android's Material switch), for consistency. They had been
    orange in Notifications and Sharing and the app's green in the console
    sheet; owner: "i just want the toggles to look native". The console
    sheet's rows are laid out like the shared switch row. (B21-4)
  - Pre-set text reactions go on the list for after build 22. (B21-5)
  - Next, canvas first: the Profile tab shows your uploaded photo, in a circle
    with an orange ring when selected. Without a photo (or with a built-in
    avatar), it shows the person icon. The tab bar shows icons only, with no
    labels.
- **Why:** Build 21 tester feedback. Owner: "yes go ahead" to the fixes; "we
  need consistency throughout the app, so make the notification toggles
  green"; "we can add the pre-set text reactions to the task list after build
  22"; on the tab bar: "i agree with your suggestion", "can we just have the
  tab bar be icons?"
- **Source:** bug fixes, build 21 feedback B21-1 to B21-5; feature request for
  the Profile tab.
- **Decided by:** owner (the fix mechanics are Claude's).

## 2026-11-14 · Softer corners across the app (design pass)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Corners are about half as round as before. The theme radii are
  now `sm` 4, `md` 6, `lg` 8, `xl` 12 (were 8, 12, 16, 24). So cards are 8,
  buttons, fields and tables 6, small icon tiles 4, and sheets 12. The few
  hard-coded corners (the cardio glass panel, route map and console photo on
  the cardio done screen, the plan check rows, the chart tooltip) now use the
  tokens. Pills stay fully round: chips, tags, the section switch (History,
  How to, Cycle review) and the progress bars. So do circles (checks,
  numbered items, avatars, round buttons). The Watch app keeps its own
  corners.
- **Why:** The owner wanted the app less round, and compared now, softer and
  sharp on the canvas ("Corners" row): "i like the softer look". Softer pills
  were drawn too; the owner chose to keep the section switch and pills as they
  are.
- **Source:** design pass, not a task on the list.
- **Decided by:** owner.

## 2026-11-14 · Units can be changed after onboarding (v1 #11)

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:** A "Units" row on Profile's Settings card, between "What
  buddies see" and "Account", opens a Units screen with Weight (Pounds /
  Kilograms) and Distance (Miles / Kilometres). Distance is included with
  weight. While a workout is running the choices are locked, with "Finish
  your workout to change units." Each tap saves at once; a failed save puts
  the old choice back and says so. No caption under the card (owner removed
  "Everything you've logged shows in the new unit right away. Nothing is
  converted or lost."). Nothing stored changes: weights are kept in
  kg and distances in metres, and the unit only changes how they're shown.
- **Why:** Units could only be set in onboarding. The lock is there because a
  weight typed but not yet saved mid-workout is plain text, and would be read
  in the new unit. Owner answered yes to the Profile placement, to including
  distance, and to the lock. Account was not used because it's about sign-in.
- **Source:** feature work, v1 #11.
- **Decided by:** owner.

## 2026-11-14 · Cycle review sections, as built (v1 #9)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** Built as signed off. The cycle line and the headline card
  (workouts, records, lb moved) stay fixed above the sections, and each
  section scrolls on its own, as on History. Summary is today's Stats card and
  New records. Targets is today's rows, with Expected and Actual as a
  two-column table (a missed Actual in amber), and Adjust plan under them.
  Workouts is History's rows, now with each workout's volume. Start cycle N
  stays pinned at the bottom of every section. An empty Targets or Workouts
  section says so in one line.
- **Why:** Owner: "the card should stay fixed"; "everything looks good, you
  can build it".
- **Source:** feature work, v1 #9.
- **Decided by:** owner (the empty-section lines are Claude's; flagged to the
  owner).

## 2026-11-14 · Cycle review: sections (v1 #9)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The cycle review is split into sections (option B on the
  canvas, "Cycle review pass (v1 #9)" row). They use the app's existing
  segmented pager (`SegmentedPager`, as on History and the how-to screen):
  Summary, Targets, Workouts. Summary keeps today's Stats card (Training and
  Schedule groups) and the New records list. Targets keeps today's rows; the
  only change is that each row's Expected and Actual columns become a table,
  with Expected and Actual as its column headers. Adjust plan sits under the
  targets. Workouts is the same rows as History's Workouts list. Option A (one
  page, targets behind a sheet) was not picked.
- **Why:** Owner: "I like the sections format. we should use the existing
  sections component"; "for the targets, let's just use what we have now, but
  with slight tweaks. make the expected and actual columns into a table";
  "just the workouts list like they are in history"; "for the summmary
  section, let's use the stats UI that we have now"; "i feel like adjust plan
  should be under the targets section". The screen was "still too
  busy" (build 16, build 17 TF-14).
- **Source:** feature work, v1 #9.
- **Decided by:** owner.

## 2026-11-13 · Workout done, as built (v1 #8)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** Built as signed off. The record pages and the summary are one
  screen, so the Watch's "close summary" and the badge hold work as before. A
  record's gain is worked out on the values as shown in the user's unit, so
  "+5 lb from 30 lb" always adds up; a gain that rounds to nothing, or a
  record with no old best, shows no pill. The summary table follows the
  board: Sets, Volume (left out at 0, a bodyweight-only workout), Avg heart
  rate and Calories from the Watch. Max heart rate, which the old screen
  showed, isn't on the board, so it's gone. The record pages are always
  black, like the badge celebration, in light mode too. With one record the
  page reads "New record", with no count or dots.
- **Why:** Owner: "yes go ahead" to the file-by-file proposal.
- **Source:** feature work, v1 #8.
- **Decided by:** owner (Max heart rate and the one-record wording were
  Claude's reading of the board; flagged to the owner).

## 2026-11-13 · Workout done: a page per record, then summary A (v1 #8)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Finishing a workout with new records first shows one
  full-screen page per record (the "DonePR1"/"DonePR3" boards in the "Workout
  done (v1 #8)" canvas row): a black ground, the trophy in an orange halo,
  "New record · n of N", the exercise, the new value, and a green "+gain from
  previous" pill. You swipe or tap "Next record" between pages; Skip jumps to
  the summary, and the last page's button is "See your workout". Then comes
  summary option A, in the style of the cardio done screen: the check, "{name}
  done", the time in large type, a table (Sets, Volume, plus Avg heart rate and
  Calories when a Watch was used), a "n new records" list with each value and
  its gain, and Done. There's no Replay link. With no new records the screen
  opens straight on the summary. Badge celebrations still come after leaving
  it.
- **Why:** Owner: "record pages work as drawn", "i prefer A for the summary",
  "we can remove the 'Replay' button". Option B (stat tiles plus one records
  card) was not picked. The owner also pointed out that a strength workout
  never holds cardio now (cardio is its own item with its own done screen
  since v1 #10), so this screen has no cardio rows.
- **Source:** feature work, v1 #8 (build 17 TF-11, TF-20).
- **Decided by:** owner.

## 2026-11-08 17:30 · Workout missed modal, as built (v1 #7)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** Built from option A as signed off: a native modal "Workout
  missed" (close button in the header) with the gold "Missed · {date}" label,
  the day's items with their kind icons, then an "Actions" section: Do it/them
  today (says what happens to today's items), Pick another day (the existing
  calendar opens in place, with the existing note on what the chosen day
  holds), Skip it/them. Skip asks first ("Skip … ? It's counted as missed and
  the cycle carries on."). Closing the modal changes nothing. On a weekly
  plan's last day Pick another day is left out, as before. The old bottom
  sheet is gone; the prompt now opens the modal on the root stack.
- **Why:** Owner: "yes skip them should ask if they're sure. designs look
  good, you can build". Added the Actions header on request.
- **Source:** feature work, v1 #7 (build 17 TF-5).
- **Decided by:** owner.

## 2026-11-08 17:00 · Missed workout: option A, as a modal (v1 #7)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The missed-workout prompt is redesigned as option A on the
  canvas ("Missed workout sheet (v1 #7)" row): the gold "MISSED · {date}"
  label and the missed day's items, then three choice rows that each say what happens (Do them today,
  Pick another day, Skip them). It is a modal (the app's native modal with
  its title and close button), not a bottom sheet, titled "Workout missed".
  Pick another day opens the app's existing calendar in place, not a new day
  picker. Only Pick another day has a disclosure caret (it opens in place);
  the other two rows act when tapped, so they have no chevron.
- **Why:** Owner: "i like A", with the modal, the title, the existing
  calendar, and a question about what the chevrons do.
- **Source:** design, v1 #7 (build 17 TF-5).
- **Decided by:** owner.

## 2026-11-08 16:20 · Build 21 on the phone: location asked on open, halo on the badge viewer

- **Project:** FlexCoach
- **Type:** functional and design (bug reports)
- **Decision:**
  - Outdoor cardio asks for location as soon as its screen opens, not on
    Start (replacing the 10.8 call), so the prompt comes when the owner
    expects it. If location is off, Start says so once a workout with "Open
    Settings"; the run is still timed. The native module gains `authorize`,
    which asks without recording.
  - The badge viewer gets the same halo as the celebration, in the badge's
    glow colour; locked badges have none. The halo is one shared component.
- **Why:** Owner on build 21: "if i select outdoor running, i don't get asked
  location permissions" and "there's no glow on the badges screens". The build
  carried the permission text, background mode and module. The real cause,
  found from the owner's follow-up ("it works for just 'Running', but not
  'Running, Outdoor'"): old-library exercises that have a twin in the new
  library carry a `legacy:` prefix on their id when picked, and the cardio kind
  lookup didn't strip it, so "Running, Outdoor" read as indoor cardio (no GPS,
  no prompt). Fixed in cardioKind; it also fixes "Running, Treadmill" and the
  like losing distance and pace, and the Watch recording them as general
  cardio.
- **Source:** bug fixes after build 21.
- **Decided by:** owner (timing and Settings alert proposed by Claude).

## 2026-11-08 15:30 · Build feedback before the archive (v1 #10)

- **Project:** FlexCoach
- **Type:** design and bug fixes
- **Decision:**
  - Route maps caption is now only "Your maps are always saved for you in
    History." (owner: "Off unless you turn it on" said nothing).
  - Plan review schedule: more room per row, and each item on a day on its own
    line, never cut off.
  - Scan the console: a camera error no longer looks like a cancel. With no
    camera (the simulator) the photo library opens instead; Android asks for
    the camera first; a refusal or an error says so.
  - Starting from the Watch: while "Starting on your phone" shows, the Watch
    asks the phone for the workout every 2 seconds, over the Watch-to-phone
    channel that carried the start, instead of only waiting for the phone's
    push (which never came on the simulators). Unproven on real devices.
- **Why:** Owner's notes from trying the build on the simulators.
- **Source:** bug fixes and copy, v1 #10.
- **Decided by:** owner (fixes chosen by Claude).

## 2026-11-08 14:50 · Splitting existing plans, as built (10.11)

- **Project:** FlexCoach
- **Type:** functional and architectural
- **Decision:** Each plan is split once, automatically, the first time the
  app opens with this build and no workout going. Cardio in a strength
  workout becomes its own cardio item on the same days (before the workout
  if it came before every strength exercise, after otherwise, target kept);
  stretches in a strength workout become one stretching workout, "{Workout}
  stretches", by the same rule; a cardio-only workout becomes its cardio
  items in its place; timed drills stay; every workout is typed. One cardio
  item per workout it came from. An active plan's cycle is laid out again
  from today by the plan-edit path. Plans synced from a buddy are skipped and
  follow their source. The plan as it was is kept on the plan document as a
  JSON backup (no new Firestore collection, so no rules change). The Notice
  lists what moved as drawn; rotation plans name "Day 2 and Day 4", a
  cardio-only workout reads "in place of …", and with several plans split
  each line ends with the plan's name. No Undo.
- **Why:** Owner: "yes go ahead" to the proposal, on top of the 2026-11-07
  decisions (19:00 and 22:00).
- **Source:** feature work, v1 #10.11.
- **Decided by:** owner (backup on the plan document chosen by Claude to avoid
  a rules deploy).

## 2026-11-08 14:10 · Route maps sharing switch and its Notice, as built (10.9)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** What buddies see gets a Location section with "Route maps"
  ("Allow buddies to see the map of your outdoor cardio exercises."), off by
  default, with the caption "Off unless you turn it on. Your maps are always
  saved for you in History." Like Sets, Reps and Weight it is greyed while
  Finished workouts is off, since maps ride on those feed lines. A shared
  route never includes its first and last 200 m along the path; a route too
  short to have a middle isn't shared at all. Turning it off strips maps from
  old feed lines on the way out of the screen, as the other switches do.
  Buddies see the map in that exercise's card; your own History shows "Buddies
  see this map too" under the map only while Route maps is on. The Route maps
  Notice (both lines as drawn, "Got it" and "Open What buddies see") goes to
  accounts made before 2026-11-08.
- **Why:** Built from the signed-off boards and the 2026-11-07 decisions.
- **Source:** feature work, v1 #10.9.
- **Decided by:** owner (greyed with Finished workouts off, and nothing shared
  for very short routes, proposed by Claude).

## 2026-11-08 13:40 · The reusable Notice sheet (10.10)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:** One Notice sheet for announcing changes, as drawn: the info
  mark and "Notice", an optional intro, the changes in a box with a check
  each, an optional footnote, "Got it" and an optional second button. It is
  the existing BottomSheet widened with a title icon and no close button
  (swiping it away counts as "Got it"). Notices are listed in
  config/notices.ts; each shows once per account (seen ids on the profile, so
  not again on another phone), one per visit to the Workout tab, never while
  a workout is going. Accounts made after a notice went out never see it. A
  notice's button can open What buddies see, which now also sits on the root
  stack so back returns to the Workout tab. The list ships empty; 10.9 and
  10.11 add theirs.
- **Why:** Owner: "yes to both, go ahead" (new accounts skip older notices;
  build 10.10 and 10.9 back to back).
- **Source:** feature work, v1 #10.10.
- **Decided by:** owner.

## 2026-11-08 13:00 · Outdoor routes: phone GPS, Watch GPS when there is one (10.8)

- **Project:** FlexCoach
- **Type:** functional, design and architectural
- **Decision:** Outdoor cardio records its route with the phone's GPS by
  default; when a Watch is tracking the workout, the Watch's GPS is used
  instead (the phone stops once the Watch's readings come in, and the Watch's
  whole route replaces them when its clock stops). The Watch also saves the
  route with its workout in Health. Recording carries on with the screen off:
  on iOS with "while using" permission and the location indicator; on Android
  as a location foreground service with a "Recording your route"
  notification. Maps are react-native-maps (Apple Maps on iOS, Google Maps on
  Android, key in android/local.properties as FLEXCOACH_GOOGLE_MAPS_API_KEY).
  The route is a line marking the path taken, simplified to about 10 m and
  saved as an encoded polyline on the entry. The live map follows the newest
  point and can't be panned; the prompt for location comes with Start; with
  location refused the rings show. Without a Watch distance, the phone's GPS
  measures the distance (a Watch or scanned distance wins). The map sits
  under the table on the done screen and in the entry's card in History.
- **Why:** Owner's answers: "default to the phone GPS, but if the user has a
  watch, use the watch GPS instead"; background recording and
  react-native-maps approved; "it needs to be a line marking the path they
  took".
- **Source:** feature work, v1 #10.8.
- **Decided by:** owner.

## 2026-11-08 12:10 · Cardio done screen and console scan, as built (10.7)

- **Project:** FlexCoach
- **Type:** design and architectural
- **Decision:** A session that is one cardio entry finishes on its own done
  screen, as drawn: the check (left off outdoors), the time alone and centred,
  a table of what was measured (rows with nothing to show are left out), and
  "Scan the console" on machines until something scanned is in. After a photo,
  the "From the console" sheet lists what was found with a switch each; a
  scanned row is tappable to edit and has an X to remove. A photo with no
  readable numbers gets an alert with Retake. The Watch's final distance, if it
  lands after End, is picked up on this screen too. Text recognition is a new
  local native module on both platforms (Vision on iOS, linked explicitly; ML
  Kit 16.0.1 with the bundled model on Android); the camera is the system one
  through the image picker already in the app, never saved to Photos. The
  camera permission text now also mentions reading a cardio machine's console.
- **Why:** Built from the boards the owner signed off.
- **Source:** feature work, v1 #10.7.
- **Decided by:** owner (gaps proposed by Claude: hiding empty rows, the
  no-reading alert).

## 2026-11-08 11:20 · Console scan: what it fills (10.7)

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:** A console scan fills distance, calories and average speed;
  incline is skipped even though the scanned board shows it; time always comes
  from the app's clock. A scanned number replaces the Watch's, and removing it
  brings the Watch's back. Scanned distance becomes the set's distance
  (History, records and buddies use it). Text is read on the device (Apple
  Vision on iOS, ML Kit with its model bundled on Android); the photo is never
  uploaded or kept. The confirm step and editing a scanned number are drawn
  as two new boards before building ("Cardio · after a scan, keep the numbers
  you want" and "Cardio · a scanned number tapped, to edit it").
  Signed off with two copy changes: the confirm sheet reads "The numbers you
  choose to keep will replace the existing numbers. Time stays as the app
  timed it."; the edit sheet has no caption.
- **Why:** Owner: "yes draw it, skip incline, go with the rest". Incline
  follows the earlier note that cardio shows only what a Watch measures, plus
  calories.
- **Source:** feature work, v1 #10.7.
- **Decided by:** owner.

## 2026-11-08 10:50 · The cardio screen and the Watch's live numbers (10.6)

- **Project:** FlexCoach
- **Type:** design, functional and architectural
- **Decision:** A session that is one cardio entry (a cardio plan item, or a
  quick cardio with one exercise) runs on its own full screen, built from the
  signed-off boards: the name in a glass pill, the kind's icon in rings that
  pulse with the heart rate, and one glass panel (solid on Android) with the
  time, the kind's stats and round Start, Pause and End. The Watch now sends
  heart rate, calories and distance to the phone every 3 seconds while the
  clock runs; they are only shown, never queued or saved. For what the boards
  don't draw:
  - No Watch, or Android: stats show "—" and the rings stay still.
  - Paused: Resume and End. End asks first ("This finishes the workout.").
  - The clock counts up; the "Time's up" alert at the target stays.
  - Outdoor kinds show the rings until the map (10.8).
  - Back leaves it running, like a strength workout.
  - Cardio inside older strength workouts keeps its card until 10.11.
  - End goes to today's done screen until 10.7; ship 10.6 and 10.7 together.
  - Swimming is added as a kind; the Watch records it as general cardio for
    now (it needs a pool length to count laps), so its distance stays "—".
  - The live numbers ride the existing Watch request channel, so the native
    module's interface (and its generated code) is unchanged.
- **Why:** Owner approved the proposal: "yes go ahead, include the watch
  stream".
- **Source:** feature work, v1 #10.6.
- **Decided by:** owner (gaps proposed by Claude).

## 2026-11-08 10:05 · Workout tab: today's items as rows (10.5)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Built from the signed-off "Workout tab, a day with three"
  board. Each of today's items is a row: its number in the day (a green check
  once done), the name with its kind icon, a line under it ("6 exercises ·
  about 55 min", "Target 2.5 mi in 25:00", or "Done"), and a chevron. A row
  opens the preview (Start lives there) or, once done, the logged session.
  One "Not today" under the rows while anything is left. For the cases the
  board doesn't draw:
  - A skipped item: grey number and "Skipped"; it opens the preview without
    Start.
  - Wide and tablet layouts use the same card; the old split with Start on
    the right had no buttons left to hold.
  - The future-item caption on the preview now reads "This moves to today.
    Everything else stays where it is." (it still said "swaps places", wrong
    since 10.4).
  - Everything else stays as it is: the "X of Y workouts done" count, and the
    Resume card standing in for the today card while an item is in progress.
- **Why:** Owner: "anything that doesn't need changing, just leave it. you can
  go ahead".
- **Source:** feature work, v1 #10.5.
- **Decided by:** owner (gaps proposed by Claude).

## 2026-11-08 09:40 · Reminders read in the plural for a day with several items (10.4c)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Reminders name everything still to do that day ("Legs and
  Run"). When there is more than one item, the lines that refer back to them
  switch to the plural: "are still open", "haven't happened yet", "Skip them
  or move them", "They slipped by yesterday", "hyped about these". Each kind
  keeps the same set of variants, so the variant picked for a date is
  unchanged.
- **Why:** The copy was written for one workout, so joined names read as
  "Legs and Run is still open". Claude asked whether to write plural forms or
  leave it; the owner said to write them.
- **Source:** feature work, v1 #10.4c.
- **Decided by:** owner (wording drafted by Claude).

## 2026-11-08 09:10 · Schedule editors keep the old rotation row (10.4b)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The rotation editor keeps its existing row: Day n, the X to
  remove the day, and the drag grip on the right. Tapping a closed day opens
  it to the numbered pills. An open day can't be dragged or closed by tapping
  the row, and its X is hidden; an up-chevron in the grip's place is the only
  way to close it. The fixed-weekday editor is as drawn (Sun to Sat bar with
  dots, the day's numbered pills, "Nothing picked is a rest day."). The cycle
  help (?) and its caption stay under both editors.
- **Why:** Owner: the first build moved the grip left and swapped the X for
  a "Remove day" button; "you should've just left that design. and just
  tapping the day would expand it to the pills view." Locking an open day was
  the owner's follow-up.
- **Source:** v1 #10, step 10.4b.
- **Decided by:** owner.

## 2026-11-08 09:10 · Schedule days are stored as maps (10.4a fix)

- **Project:** FlexCoach
- **Type:** architectural
- **Decision:** In Firestore each schedule day is written as `{ ids: [...] }`
  rather than a bare list; the app still works with lists. The conversion
  sits in `planRepository`, the only place plans are written.
- **Why:** Firestore can't hold a list inside a list; the 10.4a shape made
  every plan save abort the app on the owner's simulator.
- **Source:** bug found testing 10.4b.
- **Decided by:** Claude (a fix with no visible change).

## 2026-11-08 08:30 · Starting a workout early never moves today's away (10.4)

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** Starting a future workout today puts it on today alongside
  whatever is already there. Today's workout no longer swaps to the future
  day, including on one-workout-a-day plans; the future day is left empty.
- **Why:** Owner: moving a workout to today shouldn't move the one for today
  away. It follows from several items a day.
- **Source:** v1 #10, step 10.4a.
- **Decided by:** owner.

## 2026-11-08 07:38 · Several items per day: details (10.4)

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** (a) The schedule format changes so a day holds a list of
  items. Older builds may read a new plan wrongly, and that is accepted. (b)
  "Not today" works on the whole day: one button moves (or skips) every item
  on today that isn't done, as a group, and the rest of the cycle shifts a day
  as it does now. Items already done stay put. (c) Home's
  Today card keeps its design and points to the next unfinished item: after
  the first of three is done it shows the second, then the third. (d)
  Starting a future item early moves only that item to today. Its day's other
  items stay where they are.
- **Why:** (a) Testers update as soon as a build ships, so writing an old-style
  copy isn't worth the complexity. (b) The owner first asked for one button per
  item, then changed it to one for the day to keep it simple: you move the
  day, not the workouts, and the old shift logic stays. (c) It needs no design change. (d) If the
  second of tomorrow's three is done today, the other two stay on tomorrow.
- **Source:** v1 #10, step 10.4.
- **Decided by:** owner.

## 2026-11-07 22:00 · Plan split ships without a switch (10.11)

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** The split of existing plans (10.11) is not put behind a
  switch or tried on the owner's account first; it goes out in the next build
  for everyone. The rest of the 19:00 decision stands (backup first, notice,
  never mid-workout, synced plans follow their source).
- **Why:** Owner's call: release the next build with it.
- **Source:** v1 #10, step 10.11.
- **Decided by:** owner.

## 2026-11-07 21:30 · Quick workout keeps its name (10.2)

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** A quick workout is called "Quick workout" whatever kind is
  picked (not "Quick strength" or the cardio exercise's name). Its kind is kept
  on the session and limits its picker.
- **Why:** Owner's choice.
- **Source:** v1 #10, step 10.2.
- **Decided by:** owner.

## 2026-11-07 21:05 · 10.1 details, and Legacy Swap's button goes

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** (a) A new workout has no type until the user picks Strength or
  Stretching; Add stays off with the hint "Pick a workout type." (b) In a
  strength picker the catalog's Cardio type chip, which holds the timed drills,
  is labelled "Timed drills". (c) Swapping during a workout offers only
  exercises of the same kind as the one swapped. (d) Workouts made before types
  keep an unfiltered picker until the split (10.11) types them. Separately, the
  Legacy Swap button comes off the Workout tab.
- **Why:** Owner agreed to the four proposals; every tester has finished
  migrating and swapping, so Legacy Swap is no longer needed.
- **Source:** v1 #10, step 10.1; Legacy Swap (v1 #6b).
- **Decided by:** owner.

## 2026-11-07 20:55 · Cardio redesign designs signed off (v1 #10)

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Every board in the two "Cardio redesign" canvas rows is signed
  off and is the spec for the build (docs/TASKS.md, 10.1 to 10.11).
- **Why:** Owner: "designs are signed off. looks good".
- **Source:** v1 #10.
- **Decided by:** owner.

## 2026-11-07 20:45 · Route maps: default, notice, hidden ends (v1 #10)

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:** Route maps is off by default, and a second Notice (the reusable
  sheet) tells users routes are now saved and how to share them. Buddies never
  see the first and last ~200 m of a route; the owner sees all of it. In What
  buddies see, only the new Location section is added ("Allow buddies to see the
  map of your outdoor cardio exercises."). On the done and History screens the
  route map sits under the stats table; in History, "Buddies see this map too"
  sits directly under the map and shows only while Route maps is on.
- **Why:** A route can show where someone lives; sharing it is opt-in.
- **Source:** v1 #10.
- **Decided by:** owner.

## 2026-11-07 20:30 · Outdoor routes and who sees them (v1 #10)

- **Project:** FlexCoach
- **Type:** functional and design
- **Decision:** An outdoor cardio session keeps its GPS route. The route shows
  on the done screen and on the session in History. "What buddies see" gets a
  Location section with a Route maps switch deciding whether buddies see the
  map of outdoor runs, walks and rides. The rest of the cardio redesign boards
  are signed off ("other than this, looks good"); the done-screen note about
  scanned numbers is removed.
- **Why:** The app now uses location, so the route is worth keeping, and
  sharing it must be the user's choice.
- **Source:** v1 #10.
- **Decided by:** owner. Route maps off by default is Claude's suggestion,
  flagged to the owner.

## 2026-11-07 20:10 · Cardio redesign: second canvas notes (v1 #10)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:**
  - Workouts step: the add card is the existing one with "Workout type"
    (Strength / Stretching) added above the name; nothing else changes.
  - Rotation: a closed day shows its items as names, comma separated; pills only
    when open.
  - Workout tab: "Done" (not "Done · see workout"); no "any order" line.
  - The split message becomes a reusable **Notice** sheet (info icon, title
    "Notice") for future notices to testers. Copy: "Cardio and stretching
    exercises now sit apart from strength exercises."
  - Cardio shows only what a Watch measures, plus calories: no incline, floors,
    level or rower pace. Heart rate and calories on every kind; distance and pace
    or speed only where the Watch measures them (outdoor, treadmill, swimming).
  - Every cardio kind uses the same bottom timer panel, Liquid Glass on iOS so
    the map shows through, solid on Android. Indoor kinds fill the space above
    with a graphic (the kind's icon in rings that pulse with the heart rate).
  - "Scan the console" only on machine cardio, hidden once there is scanned
    data, back when all of it is removed. Scanned numbers can be edited or
    removed.
  - Done screen: the time alone on top, centred; everything else in a table, the
    numbers without a grey box.
- **Why:** Owner's second review of the boards.
- **Source:** v1 #10.
- **Decided by:** owner.

## 2026-11-07 19:40 · Cardio redesign: first canvas notes (v1 #10)

- **Project:** FlexCoach
- **Type:** design and functional
- **Decision:**
  - No "What are you adding?" sheet in the plan editor. In Workouts (2 of 4),
    the add-workout card asks the name and the kind; a second button, "Add
    cardio exercise", adds cardio on its own.
  - Quick workout opens a full screen "What kind of workout are you doing?":
    Strength workout (Lifts, plyometrics and timed drills), Stretching workout
    (Mobility and stretches), Cardio.
  - Schedule, fixed weekdays: the weekdays sit in a row at the top (the
    SegmentedPager used on History and How to); the chosen day shows pills to
    select its items. Rotation keeps its rows, showing numbered pills.
  - The Review step stays as it is.
  - Workout tab: a day's items are rows with a chevron, no Start or Preview
    buttons; a row opens the preview screen, which has Start. Items can be done
    in any order. "This cycle" keeps its current design.
  - The split notice drops "Same target." and the Undo button (the backup is
    still kept).
  - Cardio screen: the exercise name is the header title; no How to or Swap;
    no stat source labels (GPS, Watch); heart rate on every kind; Start, Pause
    and End are round icon buttons at the bottom; no "of 30:00", no hint
    captions, no "Log it without the timer"; outdoor kinds put the map behind
    the whole screen; End opens a full done screen like a finished workout.
- **Why:** Owner's review of the first boards.
- **Source:** v1 #10.
- **Decided by:** owner.

## 2026-11-07 19:00 · Splitting existing plans (v1 #10)

- **Project:** FlexCoach
- **Type:** functional and architectural
- **Decision:** Existing plans are split automatically, once per plan: cardio
  exercises leave their workout and become cardio items on the same days
  (before the workout if they were first in it, after otherwise), keeping their
  target; a cardio-only workout becomes its cardio items; stretches in a
  strength workout become their own stretching workout on the same days, by the
  same before/after rule; timed drills stay. History is untouched. The current
  cycle keeps every past and settled day and lays out the rest again (the same
  path as a plan edit). The original plan is backed up first, a one-time notice
  explains the change with Undo, nothing runs mid-workout, buddy-synced plans
  follow their source, and the whole thing sits behind a switch in
  config/features.ts, tried on the owner's account first.
- **Why:** The owner wants plans clean without breaking anyone's.
- **Source:** v1 #10.
- **Decided by:** owner.

## 2026-11-07 18:45 · Cardio redesign: the details (v1 #10)

- **Project:** FlexCoach
- **Type:** functional and architectural
- **Decision:**
  1. Adding to a plan asks the kind first: a strength workout, a stretching
     workout, or a cardio exercise (added on its own). For the user that is the
     only change: they pick the kind, and the picker never mixes kinds.
  2. Strength workouts take the Strength, Plyometrics, Powerlifting and
     Strongman types.
  3. Timed conditioning drills (burpees, jump rope, battle ropes, mountain
     climbers, shadowboxing, HIIT and the like) belong with strength.
  4. Several items on a day run as separate sessions, in the order set;
     workouts behave exactly as now. The Workout tab shows the day's items
     (to be designed on the canvas). A missed day is handled as a whole. One
     finished item keeps the streak.
  5. A cardio item has a target, but it never progresses on its own: it stays
     where it was set.
  6. Existing plans that mix cardio into workouts: the owner likes splitting
     them out automatically but must not break anyone's plan; the safe way to
     do it is proposed separately (open below).
  7. Quick workout asks the kind too, reusing the same first step and the same
     filtered picker.
  8. Cardio kinds as proposed (outdoor run/walk and ride with a map; treadmill;
     indoor bike; elliptical; stairs; rower and ski erg; swimming; drills done
     in place become timed drills; Skating rides outdoors, Prowler Sprint is a
     drill), drawn by ONE cardio component that shows the stats each exercise
     needs.
  - No PRD for this; TASKS.md and this file are the record.
- **Why:** Owner's answers to the v1 #10 proposal.
- **Source:** v1 #10.
- **Decided by:** owner.

## 2026-11-07 18:20 · Cardio redesign: four functional changes (v1 #10)

- **Project:** FlexCoach
- **Type:** functional and architectural
- **Decision:** (1) Cardio is its own thing, apart from strength training. A
  workout created in a plan says what kind it is (cardio, stretching or
  strength), and its exercise picker only offers that kind. (2) A plan day can
  hold more than one item, e.g. a stretching workout then Lower Body on the same
  day. (3) A cardio exercise is added to the plan on its own (e.g. Treadmill
  Running) and put on a day, rather than living inside a workout. (4) Cardio
  keeps the shared timer screen, with small differences per kind (an outdoor
  run or walk tracks the route on a map, an indoor one doesn't); the cardio
  exercises are to be listed and sorted into kinds.
- **Why:** The owner's direction for the cardio redesign, so cardio is a first
  class part of a plan rather than an exercise tucked into a lifting workout.
- **Source:** v1 #10 (cardio redesign), after build 20.
- **Decided by:** owner. Details still open below.

## 2026-11-07 18:00 · Badge celebration glow

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The badge celebration gets a soft, still halo behind the badge
  (canvas option A, over rotating rays or a floor glow), in the badge
  material's own glow colour from badgeArt.ts (bronze warm, sapphire blue,
  diamond icy), as drawn on the canvas.
- **Why:** The screen read as flat black. A still halo lifts it without
  competing with the badge's spin.
- **Source:** build 20 fb-6 (B20-14).
- **Decided by:** owner (option A). The material colour, rather than the app's
  orange, is what the chosen board showed; flagged to the owner.

## 2026-11-07 17:40 · Buddy card badges stay as they are

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The Iron Card keeps showing one badge per family, its highest
  tier, so it never shows more badges than there are families (10 today). No
  new layout. The canvas row "Buddy card badges" (options A to C and an All
  badges screen) is kept for reference, not built.
- **Why:** The worry was badges piling up to 20 to 40. The card already
  collapses each family to its top tier, so it only grows when a family is
  added.
- **Source:** build 20 fb-4 (B20-13).
- **Decided by:** owner.

## 2026-11-07 17:05 · Streak line and where the fire shows

- **Project:** FlexCoach
- **Type:** design
- **Decision:** The current streak is marked on the Streaks calendar with a soft
  green band behind its days (canvas option A, over a thin line through them).
  The fire shows on the Streaks screen, the Home streak tile and the buddy card /
  Buddies list streak pill. Stages have no names anywhere. The first flame
  drawings were rejected; new flame designs are being drawn.
- **Why:** Owner's pick on the canvas boards StreakLineA/B and StreakFirePlaces.
- **Source:** build 20 fb-1 (B20-12).
- **Decided by:** owner.

## 2026-11-07 16:40 · Streak fire stages

- **Project:** FlexCoach
- **Type:** design
- **Decision:** A streak shows fire from 2 days, in stages that grow more intense
  at 2, 10, 25, 50 and 100 days. The streak calendar also gets a line through the
  current streak. Designed on the canvas before building.
- **Why:** Tester feedback asked for a line through the current streak and fire
  after a number of days; the owner wants the fire to reward longer streaks.
- **Source:** build 20 fb-1 (B20-12).
- **Decided by:** owner.

## 2026-11-07 16:10 · Multi-select exercise filters

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** In the exercise filters, several chips in one section can be on
  at once (e.g. Dumbbell and Machine), showing exercises that match any of
  them. No redesign; same chips.
- **Why:** A tester wanted dumbbell and machine exercises together; one chip per
  section forced two searches.
- **Source:** build 20 fb-9 (B20-15).
- **Decided by:** owner.

## 2026-11-07 16:10 · Build 20 design order

- **Project:** FlexCoach
- **Type:** design
- **Decision:** Canvas sessions in this order: streak calendar (line through the
  current streak, fire), buddy card badge layout, glow on the badge celebration.
- **Why:** Owner's priority.
- **Source:** build 20 fb-1, fb-4, fb-6 (B20-12 to 14).
- **Decided by:** owner.

## 2026-11-07 16:10 · Cardio feedback and the calf press note set aside

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** Build 20's cardio notes (end button, logging without the timer,
  Apple Fitness import) are not fixed one by one; the cardio redesign (v1 #10)
  starts after the build 20 bugs. The 145 lb calf press note (B20-3) is ignored:
  a one-off the tester can fix on her side.
- **Why:** The cardio screen is being redone anyway; the calf press came from old
  data mapped before build 19.
- **Source:** build 20 fb-2, fb-8, fb-12, fb-14.
- **Decided by:** owner.

## 2026-11-07 16:10 · Cycle review says what was missed

- **Project:** FlexCoach
- **Type:** functional (copy)
- **Decision:** A missed lift's reason names what fell short: "Missed your rep
  target in 1 of 2 sessions", "Missed your weight target …", or "Missed your rep
  and weight target …". Replaces "A rep or two short in 1 of 2 sessions: same
  target again".
- **Why:** The old line was vague; the lifter should see exactly what they missed.
- **Source:** build 20 fb-5 (B20-6). Commit ec4b00a.
- **Decided by:** owner.

## 2026-11-07 16:10 · A lighter weight is a miss

- **Project:** FlexCoach
- **Type:** functional
- **Decision:** A target is the whole thing: every set at its reps and its
  weight. A set done at a lighter weight misses, even with the reps. When the
  target holds, a lighter set goes back to the weight it was asked for.
- **Why:** A hip thrust asked at 3×8 @ 120 lb and done at 3×8 @ 95 lb read "Beat"
  (fixed in f892c50 to "Hit"); owner: "if the target is 3 sets, 10 reps, 80
  pounds, the goal is the entire thing. all need to be true."
- **Source:** build 20 fb-15 (B20-2). Commit ec4b00a.
- **Decided by:** owner. (Holding at the asked weight was Claude's reading of
  "same target again"; flagged to the owner.)

## 2026-11-07 15:55 · Build 20 feedback: standing approval to fix, commit and push

- **Project:** FlexCoach
- **Type:** functional (process)
- **Decision:** For the build 20 feedback, Claude fixes each item, commits and
  pushes it on its own without waiting for approval, unless the fix needs a
  design or behaviour change; those come back to the owner first.
- **Why:** 15 tester notes, most of them bugs or small direct asks. The owner
  wants them moving and only wants to be pulled in for real choices. Same
  arrangement as for build 19.
- **Source:** build 20 feedback.
- **Decided by:** owner.

## 2026-11-07 15:50 · The master task list moves into the repo

- **Project:** FlexCoach
- **Type:** functional (process)
- **Decision:** `docs/TASKS.md` is the official master task list, created from the
  list the owner ordered on 2026-10-14 (until now kept only in Claude's memory),
  with the build 20 feedback added at the top. `docs/DECISIONS.md` (this file)
  starts today.
- **Why:** The master rules expect both files in every project; FlexCoach had
  neither, and the list was hard to find.
- **Source:** build 20 feedback session.
- **Decided by:** owner.

## Open questions

- None.
