# Test plan: answering a report

What should happen when people answer "Still there", "Cleared" or "I got
through", or report the same hazard twice. The last column says what the app did
before these rules were written, on 1 January 2027.

Cases A to F are automatic tests against a real database, in
`apps/api/src/routes/answerRules.test.ts`, under the same numbers. Run them with
`npm run test --workspace=apps/api`.

## A. The same person repeats an answer

|     | Situation                                       | Expected                                    | Before                                               |
| --- | ----------------------------------------------- | ------------------------------------------- | ---------------------------------------------------- |
| A1  | "I got through" twice within an hour            | Counted once, and the time doesn't move     | Failed: the time moved                               |
| A2  | "Cleared" five times                            | Still one person; the report stays          | Passed                                               |
| A3  | "Still there" again and again                   | Doesn't make the report look newer          | Failed: one person could keep a report alive forever |
| A4  | The same report sent again                      | Same as A3                                  | Failed                                               |
| A5  | The same answer after an hour                   | Counts: they may have driven past again     | Passed                                               |
| A6  | The same answer after someone said the opposite | Counts                                      | Passed                                               |
| A7  | Vehicle added after "I got through"             | Added to the same passage, at the same time | Failed: the time moved                               |

## B. Changing an answer

|     | Situation                              | Expected                                | Before |
| --- | -------------------------------------- | --------------------------------------- | ------ |
| B1  | "Cleared", then "I got through" by car | Only the last one is kept               | Passed |
| B2  | "I got through", then "Still there"    | The passage and its vehicle are removed | Passed |

## C. A report that was just cleared

|     | Situation                                         | Expected                    | Before                                                 |
| --- | ------------------------------------------------- | --------------------------- | ------------------------------------------------------ |
| C1  | Its reporter clears it, then says "I got through" | Ignored: the hazard is gone | Failed: it showed as cleared by nobody, with a passage |
| C2  | Someone else says "I got through" or "Cleared"    | Ignored                     | Failed                                                 |
| C3  | Someone says "Still there"                        | The report comes back       | Passed                                                 |
| C4  | "Still there" more than an hour later             | Refused: it left the map    | Failed                                                 |

## D. An expired report

|     | Situation  | Expected                | Before                                |
| --- | ---------- | ----------------------- | ------------------------------------- |
| D1  | Any answer | Refused, with a message | Failed: "Still there" brought it back |

## E. Distance

|     | Situation                        | Expected                | Before           |
| --- | -------------------------------- | ----------------------- | ---------------- |
| E1  | In Sousse, answering about Tunis | Refused, with a message | Failed: accepted |
| E2  | The reporter, once far away      | Refused too             | Failed           |
| E3  | At 1.9 km, then at 2.1 km        | Accepted, then refused  | Failed           |
| E4  | No position                      | Refused                 | Failed           |
| E5  | After a refusal                  | The report is unchanged | Passed           |

## F. Reporting the same hazard again

|     | Situation                       | Expected                    | Before                            |
| --- | ------------------------------- | --------------------------- | --------------------------------- |
| F1  | Someone else, three hours later | Joins the report on the map | Failed: a second marker           |
| F2  | One person, every day           | Still one report            | Failed: five markers              |
| F3  | After the old one expired       | A new report                | Passed                            |
| F4  | With a worse severity           | The worse one is shown      | Failed: ignored                   |
| F5  | Milder, from someone else       | The warning stays           | Passed                            |
| F6  | Milder, from its reporter       | Corrected                   | Failed: ignored                   |
| F7  | Offline, sent after newer news  | The severity doesn't change | Failed: it became a second report |

## G. On the screen

Check these by hand on a phone when the report sheet changes. The memory of
one's own answer is also tested in `apps/web/src/utils/myAnswers.test.ts`.

|     | Do this                                       | Expected                                             | Before                                |
| --- | --------------------------------------------- | ---------------------------------------------------- | ------------------------------------- |
| G1  | Answer a report                               | The buttons give way to "Your answer", with "Change" | Failed: the buttons stayed            |
| G2  | Close the report and open it again, or reload | Your answer is still shown                           | Failed: forgotten                     |
| G3  | "I got through"                               | The vehicle is asked once, then shown in your answer | Failed: could be sent again and again |
| G4  | "Change", then another answer                 | The new answer is shown                              | Not possible                          |
| G5  | Open a cleared report                         | Only "Still there" is offered                        | Failed: all three                     |
| G6  | Open a report more than 2 km away             | It says why you can't answer; you can still flag it  | Failed: all three                     |
| G7  | Open a report without location                | It offers to turn location on                        | Failed: all three                     |
| G8  | Make a report, then open it                   | Your answer is "Still there"                         | Failed: asked you                     |
