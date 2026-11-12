# MAP BRIEF: Singapore and Johor data centres

## WHY
- The ONE question this map answers: when Singapore stopped approving new data centres in 2019, where did the demand go? Answer: across the border to Johor, 20 to 40 km away.
- Why a map: the distance and the border are the story. A map shows it, a chart would not.
- After 30 seconds: the visitor has dragged the year scrubber past 2019 and watched Johor fill up.

## WHO
- Primary audience: TODO (not given).
- What they already know, safe and banned jargon: TODO (not given).
- Cold-visitor check, three things in three seconds: this is data centres; the two markets are Singapore and Johor; the year slider changes the map.

## WHAT
- The data: `data-source/sample-dataset.json`. 20 real facilities, 10 per market, plus 2 tenant rows in Singapore, from the owner's own facility database, with published market roll-ups. JSON. Licence: TODO.
- Features: one pin per facility, coloured by status and marked by facility type. Sites with several buildings collapse to one campus marker with a count.
- THE one interaction: the year scrubber, 1995 to 2026, which fades facilities in as they were announced, with 2019 marked.
- The primary number: live and pipeline megawatts per market, in a dock at the bottom, side by side and never summed.
- Detail panel per facility: capacity and its basis, provenance, location, timeline and benchmarks against the other facilities.
- Legend: status colours and facility-type marks.
- Story pins: none.
- Colours the data needs: one per status (operational, under_construction, planning, announced, decommissioned).

## NON-NEGOTIABLES
1. Never invent precision. If a location is only known to the district, say so on screen. If a capacity has no stated basis, say that too.
2. Never silently correct the source data. If a record looks wrong, warn in the pipeline and leave the record as it is.
3. Derived numbers must reconcile with the published market roll-ups, or the map says on screen that it fell back to them.
4. The two markets are never added together.

## CONSTRAINTS
- Ship target / deadline: TODO
- Explicitly OUT of scope: TODO
