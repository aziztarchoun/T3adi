# T3adi

A community map that answers one question for drivers in Tunisia: can I get through? People who were just on a road tell the people about to take it.

## Language

**Report**:
A person's statement that a **Hazard** is at a given place on a road, at a given time.
_Avoid_: Alert, post, incident

**Hazard**:
The thing on the road that makes it hard or impossible to get through, such as a flood or a cut road.
_Avoid_: Problem, danger, event

**Severity**:
How hard a **Hazard** makes it to get through, according to the person who made the **Report**: caution, dangerous or blocked.
_Avoid_: Risk, confidence, status

**Passage**:
A person's statement that they got through at the place of a **Report**, at a given time, and optionally in what kind of vehicle: a car or a high vehicle. It is evidence against the **Report**, but does not end it.
_Avoid_: Passable report, safe report, "safe road"

**Answer**:
What a person says about an existing **Report**: a **Vote** or a **Passage**. Each person has one at a time, the latest, and must be near the **Report** to give it.
_Avoid_: Reaction, comment

**Vote**:
A person's answer about whether the **Hazard** of an existing **Report** is still there: **Still there** or **Cleared**.
_Avoid_: Dispute, contestation

**Still there**:
A **Vote** saying the **Hazard** was present when the voter was there.
_Avoid_: Confirm, like

**Cleared**:
A **Vote** saying the **Hazard** is gone. Unlike a **Passage**, it is about the **Hazard**, not about whether one vehicle got through. One from the reporter, or two from other people, makes it a **Cleared report**.
_Avoid_: Resolved, dispute, no longer there

**Cleared report**:
A **Report** whose **Hazard** people say is gone. It stays visible for a short time, and a **Still there** vote makes it current again.
_Avoid_: Resolved report, deleted report

**Hidden report**:
A **Report** taken off the map because several people sent a **Flag** about it.
_Avoid_: Cleared report, deleted report, banned report

**Flag**:
A person's statement that a **Report** should not be on the map because it was never true, is spam or is offensive.
_Avoid_: Dispute, vote

**Confidence**:
How sure we are that a **Report** is still true, based on its age and on what other people said. It is independent of **Severity** and has three levels: **Not confirmed yet**, **Confirmed** and **Contested**.
_Avoid_: Risk, danger level

**Not confirmed yet**:
The **Confidence** of a **Report** that only its reporter has vouched for.
_Avoid_: Unverified, low confidence

**Confirmed**:
The **Confidence** of a **Report** that at least two people have vouched for, counting its reporter.
_Avoid_: Verified, official, high confidence

**Contested**:
The **Confidence** of a **Report** when someone recorded a **Passage** or voted **Cleared** after it was last vouched for.
_Avoid_: Disputed, false
