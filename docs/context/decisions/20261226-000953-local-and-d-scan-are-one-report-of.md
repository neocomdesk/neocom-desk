# Scope decisions — Local and D-Scan are one report of facts

_Recorded 2026-12-26. Replaces the danger read of 2026-10-09._

- **A Local paste and a D-Scan paste make one report, not two views.** The pilot needs both at once, and pasting one must not throw the other away. A paste from a different known system starts again.
- **Facts, never verdicts.** No danger level, no headline sentence, no "leave" tripwires, no target list. The report says what can pin, what closed in, what was launched and who in Local is dangerous, and the pilot decides.
- **A ship missing from a scan is "not on this scan", never "left".** D-Scan has a range and an angle, so absence proves nothing.
- **Pasted fleet members are removed before anything is counted or shared,** and the fleet is kept for the session only.
- **The share keeps the `dscan` type and its `text` field.** Local names, times and system are optional extras, so the Firestore rules and older links stay as they are.
