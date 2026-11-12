# MAP BRIEF — Singapore to Johor data centres

Plain language, no jargon, about ten minutes. This is the WHY/WHO/WHAT context.
It is not CLAUDE.md (agent law) and not PLAN.md (engineering): it is the *reason*
the map deserves to exist.

## WHY — the reason this map exists
- The ONE question this map answers: when Singapore stopped approving new data
  centres in 2019, where did the demand go?
- Why does it need to be a map (and not a chart, table, or article)? The answer
  is a distance. The demand went across the border to Johor, Malaysia, 20 to 40 km
  away. A map shows that at a glance. A chart would not.
- What should someone feel or do after 30 seconds with it? TODO (Micky to confirm
  the intended takeaway or call to action).

## WHO — the audience
- Primary audience (be specific): TODO (Micky to name the audience).
- What do they already know? Which jargon is safe, which is banned? TODO
- Cold-visitor check: a stranger arrives with zero context. What three things must
  they understand within three seconds? TODO (Micky to confirm; draft for review:
  two markets, one border, the 2019 moratorium).

## WHAT — the content
- The data: `data-source/sample-dataset.json`. 20 real facilities, 10 per market
  (Singapore and Johor), taken from Micky's own facility database, with published
  market roll-ups. A sample, not the full market. Singapore export as of
  2026-11-10, Johor as of 2026-11-11. Format: JSON, one list per market. Licence: TODO.
- Features on the map (points / lines / areas) and what each represents: points
  only. One pin per facility, coloured by status and marked by facility type.
  Sites with several buildings collapse to one campus marker with a count.
- THE one interaction (there is only one): the year scrubber, 1995 to 2026.
  Facilities fade in as they were announced, with 2019 marked.
- Supporting surfaces: a dock at the bottom shows both markets side by side, live
  and pipeline capacity, never summed. A detail panel per facility shows capacity
  and its basis, provenance, location, timeline and benchmarks against the other
  facilities.
- The primary number (the CounterStrip stat): TODO. Candidates are the two
  markets' live and pipeline capacity, shown side by side. Never one combined figure.
- The legend entries: status colours and facility-type marks, plus the campus
  count marker. Exact entries: TODO until the status and type vocabularies are
  confirmed in stage 1.
- Story pins (max 4), if any: TODO
- Colours the DATA needs: status colours only, taken from the theme status accents
  (operational, construction, announced, halted). The chrome is themed and off-limits.

## NON-NEGOTIABLES
1. Never invent precision. If a location is only known to the district, say so on
   screen. If a capacity has no stated basis, say that too.
2. Never silently correct the source data. If a record looks wrong, warn in the
   pipeline and leave the record as it is.
3. Derived numbers must reconcile with the published market roll-ups, or the map
   says on screen that it fell back to them.
4. The two markets are never added together.

## CONSTRAINTS
- Ship target / deadline: TODO
- Explicitly OUT of scope: TODO (Micky to list). Implied by the above: any
  combined Singapore plus Johor total, and any figure not in the source data.
