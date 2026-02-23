# Claude Code Prompts — CV Pipeline + Dashboard Integration Review

## How to Use This Document

These are prompts you give to **Claude Code** (in your terminal / IDE). They're designed to be used in sequence. Each prompt asks Claude Code to review, explain its reasoning, and **check with you before making changes**. This way you learn what's happening and why at every step.

**Important:** Before you start, make sure Claude Code has access to:
1. Your existing dashboard project folder
2. The CV Pipeline v2 guide (the .md file we created)

---

## Prompt 1: Initial Project Audit

Give this first so Claude Code understands what exists before suggesting changes.

```
I have two things I need you to review together:

1. MY EXISTING DASHBOARD — it's in this project folder: [YOUR DASHBOARD FOLDER PATH]
   I built this with Claude Code previously. It's a soccer analytics 
   dashboard for youth (U18) match analysis.

2. MY CV PIPELINE PLAN — please read this file: [PATH TO Soccer_CV_Pipeline_v2_PySport_Integrated.md]
   This is a detailed plan for building a computer vision pipeline that 
   will process match video footage and output data for the dashboard.

Before suggesting ANY changes, I need you to do a full audit:

For the DASHBOARD, please tell me:
a) What tech stack is it built with? (React? Python? What framework?)
b) What data format does it currently expect? (CSV columns, JSON shape, etc.)
c) What visualizations currently exist? List each one.
d) How does it currently load data? (hardcoded? file upload? API?)
e) What data is it using right now? (test data? StatsBomb? empty?)
f) What's the current coordinate system? (120x80? 105x68? something else?)

For the CV PIPELINE PLAN, please tell me:
g) What data format will the pipeline output? (CSV columns, etc.)
h) What coordinate system does the pipeline use?
i) What are the key dependencies the pipeline needs?

Then, identify:
j) Any MISMATCHES between what the pipeline will output and what 
   the dashboard expects
k) Any GAPS — things the dashboard needs that the pipeline won't provide
l) Any OVERLAPS — things both systems do that could conflict

DO NOT make any code changes yet. Just report your findings and 
explain each issue you find so I can understand it. I want to learn 
from this process.
```

### What this does:
This is a diagnostic step. Claude Code reads your entire dashboard codebase and the CV pipeline plan, then maps out where they connect and where they don't. You'll learn what your dashboard actually expects (sometimes you forget what was built weeks ago) and where the pipeline's output format doesn't match.

---

## Prompt 2: Schema Alignment Review

After Claude Code reports its findings from Prompt 1, give this:

```
Thanks for the audit. Now I need you to focus on the DATA SCHEMA 
alignment between the CV pipeline and the dashboard.

The CV pipeline plan specifies that all data flows through Kloppy 
(PySport's standardization library) and outputs three CSV files:
- tracking_data.csv (positions per frame per player)
- events.csv (passes, shots, tackles, etc.)
- player_summary.csv (aggregated stats per player)

For each of these three files:

1. Show me the EXACT columns the pipeline will output
2. Show me the EXACT columns/fields the dashboard currently expects
3. Highlight every mismatch with a clear explanation of WHY 
   it matters. For example:
   - "The pipeline outputs 'tracker_id' but your dashboard expects 
     'player_name'. This matters because your shot map component 
     renders player names as labels on the pitch."

4. For each mismatch, propose a solution but explain the trade-off:
   - Option A: Change the dashboard to accept the pipeline's format
   - Option B: Change the pipeline's export to match the dashboard
   - Option C: Add a translation layer between them
   Tell me which option you recommend and why.

Again, don't change any code yet. I want to understand each 
decision before we implement it.
```

### What this does:
This is where the rubber meets the road. Your dashboard was probably built expecting manually tagged data (with player names, specific event types, etc.). Your CV pipeline outputs tracker IDs (numbers, not names) and auto-detected events (with confidence scores, not certainties). Claude Code maps every mismatch and explains the implications so you understand the architectural decisions.

### What you'll learn:
The difference between "schema design" (what fields exist) and "data semantics" (what those fields mean). A `player` field containing "Marcus Smith" is very different from a `tracker_id` field containing "14" even though both represent a player. Understanding this distinction is core to data engineering.

---

## Prompt 3: Dashboard Data Loading Changes

```
Now let's look at how the dashboard loads data.

Currently my dashboard loads data by: [Claude Code already identified 
this in Prompt 1 — it will know]

The CV pipeline will output CSV files to a folder (either locally 
or from Google Drive after Colab processing).

I need you to propose changes to the dashboard's data loading 
mechanism so it can accept data from MULTIPLE sources:
1. The CV pipeline's CSV output
2. Manual event tags from my tagger tool
3. StatsBomb open data (for development/testing)
4. Eventually Kloppy-formatted data from any provider

For each change you want to make:
- Explain WHAT you want to change
- Explain WHY this change is necessary (what breaks without it)
- Explain HOW it works (the technical mechanism)
- Show me the BEFORE and AFTER of the relevant code section
- Tell me if this change could break anything that currently works

I want to understand the data flow: where does data enter the 
dashboard, how does it get transformed, and how does each 
visualization component access it?

Please walk me through this step by step. Don't implement yet — 
just show me the plan.
```

### What this does:
This addresses the practical question you asked: "where do I upload my video?" The answer is the video goes to Colab, but the CSVs need to get into your dashboard somehow. This prompt forces Claude Code to design that connection point and explain exactly how data flows from "CSV file on your computer" to "heat map on screen."

### What you'll learn:
Data pipeline architecture — how professional applications handle multiple data sources through a single ingestion point. This is one of the most valuable and transferable skills in software engineering.

---

## Prompt 4: Visualization Compatibility Check

```
Now let's check each dashboard visualization against what the 
CV pipeline will provide.

For EVERY visualization component in my dashboard, I need you to:

1. Name the component and what it displays
2. List the exact data fields it reads
3. Check: does the CV pipeline output provide ALL of these fields?
4. If YES — confirm compatibility
5. If NO — explain what's missing and propose how to handle it:
   - Can the dashboard degrade gracefully? (show what it can, 
     skip what it can't)
   - Does the missing field come from manual tagging instead?
   - Should we add a fallback or placeholder?

I expect some visualizations will work perfectly with CV data 
(like heat maps — they just need x,y positions) and some will 
need supplemental data (like shot maps with xG — they need 
body_part and assist_type that CV can't detect).

For each visualization that needs data from BOTH sources (CV + manual), 
explain how the data merge works. When the dashboard receives a 
shot event from the CV pipeline (with x, y, minute, confidence) 
AND a shot event from manual tagging (with x, y, minute, body_part, 
outcome, assist_type) — how do these get combined into one shot 
on the shot map?

Please create a compatibility matrix / table showing:
| Visualization | CV Pipeline Data | Manual Tag Data | Status |

Don't implement yet. Show me the analysis first.
```

### What this does:
This creates a clear picture of which dashboard features will "light up" from CV data alone, which need manual tags to supplement, and which only work with manual data. This is important because it sets realistic expectations — you won't open your dashboard after running the CV pipeline and see everything perfectly populated. Some panels will be rich (heat maps, formations, speed charts), some will be partial (shot maps without xG detail), and some will be empty until you manually tag (passing networks, detailed defensive maps).

### What you'll learn:
How to think about data completeness and graceful degradation — designing systems that show what they can even when they don't have complete data, rather than breaking or showing nothing.

---

## Prompt 5: Implement Schema Bridge

Once you've reviewed and approved the plans from Prompts 1-4:

```
I've reviewed your analysis and I'm ready to implement. Let's start 
with the schema alignment changes.

Based on our review, please implement the following (one at a time, 
explain each change as you make it):

1. Create a data schema definition file that serves as the 
   contract between the CV pipeline and the dashboard. This should:
   - Define the exact CSV column names and types for all three 
     pipeline output files
   - Define the expected enums (event_types, body_parts, outcomes)
   - Include a validation function that checks any incoming data 
     conforms to the schema
   - Be importable by both the pipeline code and the dashboard code

2. For each change you make to existing dashboard code:
   - Show me the specific file and line you're changing
   - Explain what the old code did
   - Explain what the new code does
   - Explain why this change is necessary
   - Wait for my OK before moving to the next change

I want to understand each modification. If I have questions about 
WHY something works a certain way, I'll ask, and I'd like you to 
explain it in plain terms.

Start with the schema definition file, then pause for my review.
```

### What this does:
This is where actual code changes begin, but in a controlled, educational way. Claude Code makes one change at a time, explains it, and waits for your approval. You're not just getting a working system — you're understanding every architectural decision.

### What you'll learn:
Schema-driven design — the practice of defining your data contract first and building everything to conform to it. This is how professional data teams work and it's a critical concept for your capstone.

---

## Prompt 6: Add Data Upload Flow

```
Now let's add the ability for my dashboard to load CSV files from 
the CV pipeline.

I want a simple flow:
1. User clicks "Load Match" in the dashboard
2. User selects the three CSV files (tracking_data.csv, events.csv, 
   player_summary.csv) — or a folder containing them
3. Dashboard validates the files against our schema
4. If valid: data populates all visualizations
5. If invalid: show clear error messages about what's wrong

Before implementing, answer these questions for me:
- Where in the dashboard code should this upload component live?
- Should validation happen client-side (in the browser) or 
  server-side? Why?
- How do we handle the tracking_data.csv file? It could be 
  millions of rows for a full match — will the browser handle that?
  If not, what's the alternative?
- Should we add a "data source" indicator that shows which 
  visualizations are using CV data vs manual data vs no data?

Propose the implementation plan, then let's build it step by step. 
Show me each component as you create it and explain what it does.
```

### What this does:
This builds the actual connection between your Colab pipeline output and your dashboard. The key technical challenge Claude Code will flag: tracking_data.csv can be enormous (22 players × 25 frames/second × 90 minutes = ~3 million rows). Loading that into a browser might crash it. Claude Code will propose solutions like pre-aggregating the data, loading only summary statistics, or using server-side processing.

### What you'll learn:
Real-world performance considerations — why "it works" and "it works at scale" are different problems. Also, client-side vs server-side data processing, which is fundamental web development knowledge.

---

## Prompt 7: Test with StatsBomb Data

```
Before we test with real CV pipeline output (which we haven't 
built yet), let's verify the dashboard works with open data.

Please:
1. Write a script that downloads StatsBomb open data for one match 
   (suggest a good match with lots of events)
2. Convert it to our unified schema format (the three CSV files)
3. Load it into the dashboard using the upload flow we just built
4. Check: does every visualization render correctly?
5. For any visualization that doesn't work, explain why and fix it

This serves two purposes:
- We verify our schema and upload flow work end-to-end
- We get a beautifully populated dashboard we can use for 
  development and demos while we build the CV pipeline

For each fix you need to make, explain:
- What went wrong
- Why it went wrong (was it a schema mismatch? a data format 
  issue? a missing field?)
- How you're fixing it
- How we prevent this from happening with CV data later
```

### What this does:
This is your integration test. Instead of waiting weeks to build the CV pipeline before testing, you use freely available professional data to verify everything works now. StatsBomb data is perfectly tagged, so if something breaks, you know it's a dashboard/schema issue, not a data quality issue. This is a standard engineering practice — test with known-good data first.

### What you'll learn:
The importance of integration testing and the "test with known-good data" pattern. Also, you'll see exactly how StatsBomb's data structure maps to your schema, which deepens your understanding of the data model.

---

## Prompt 8: CV Pipeline Output Adapter

```
Now let's build the bridge between the CV pipeline output and our 
dashboard schema.

The CV pipeline (which I'll build separately on Google Colab) will 
use Kloppy to output standardized data. But there are things the 
CV pipeline produces that the dashboard doesn't have yet, and things 
the dashboard expects that the CV pipeline can't provide.

Please create a data adapter/converter that:

1. Takes raw CV pipeline output CSVs and converts them to our 
   dashboard schema format
2. Handles the tracker_id → player mapping:
   - The CV pipeline assigns numeric IDs (tracker_1, tracker_2...)
   - The dashboard needs player names
   - Create a simple mapping file where I can manually assign:
     tracker_1 = "Marcus Smith", tracker_2 = "James Chen", etc.
   - If no mapping exists, display as "Player #1", "Player #2"

3. Handles confidence scores:
   - CV-detected events have a confidence field (0.0-1.0)
   - Manual events don't (they're 100% confident by definition)
   - Add a visual indicator in the dashboard showing data confidence
     (maybe opacity: high confidence = solid, low = faded?)

4. Handles the merge of CV + manual data:
   - If I upload both CV events and manual events for the same match,
     deduplicate where they overlap
   - Prefer manual data when there's a conflict
   - Keep CV-only detections with their confidence score
   - Keep manual-only events at full confidence

For each piece you build, explain:
- What problem it solves
- How it works technically
- What the user experience looks like in the dashboard

Build it incrementally — one feature at a time — and check 
with me after each one.
```

### What this does:
This is the practical implementation of the "hybrid approach" — making your dashboard handle both automated CV data and manual tags gracefully. The tracker_id-to-player mapping is a key UX detail that Claude Code will help you design. The confidence visualization is what makes your dashboard honest about data quality rather than pretending everything is equally reliable.

### What you'll learn:
Data mapping/translation patterns, merge logic with conflict resolution, and how to visually communicate data quality to users. These are all professional data engineering skills.

---

## Prompt 9: Pre-Processing for Large Tracking Files

```
The CV pipeline's tracking_data.csv will be huge — potentially 
3+ million rows for a 90-minute match (22 players × 25fps × 
5400 seconds).

My dashboard runs in the browser. Loading 3 million rows of CSV 
into browser memory will probably crash it or be extremely slow.

I need you to design a pre-processing step that:

1. Takes the raw tracking_data.csv
2. Produces AGGREGATED data files that the browser can handle:
   
   a) heat_map_data.csv — for each player, the pitch is divided 
      into a grid (e.g., 12x8 bins). Count how many frames the 
      player was in each bin. This compresses millions of rows 
      into ~2000 rows (22 players × ~96 bins).
   
   b) formation_data.csv — for each player, calculate their 
      average x,y position per 5-minute interval. This gives 
      the team shape over time.
   
   c) speed_timeline.csv — for each player, calculate average 
      speed per minute (not per frame). This compresses the 
      speed data from millions of points to ~2000 rows.
   
   d) possession_timeline.csv — which team had possession 
      at each minute.

3. The pre-processing should run AFTER the CV pipeline finishes 
   (either as part of the Colab notebook or as a local script)

4. The dashboard loads these small aggregated files instead of 
   the raw tracking file

For each aggregation:
- Explain the math (how does binning work? how do you calculate 
  average position?)
- Show me how much data compression we achieve
- Explain what information we lose in the compression and 
  whether it matters for the visualization

Also: should this pre-processing happen in the Colab notebook 
(server-side, before download) or in a local script (after download 
but before dashboard upload)? Explain the trade-offs.
```

### What this does:
This solves the biggest practical problem of getting CV data into a browser-based dashboard. It's a lesson in data aggregation — transforming high-resolution raw data into the right level of summary for each visualization. A heat map doesn't need to know a player's position 25 times per second; it needs to know how often they were in each zone over the whole match.

### What you'll learn:
Data aggregation and compression, binning algorithms, the trade-off between data resolution and performance. This is essential knowledge for anyone working with large datasets — which is basically everyone in data science and engineering.

---

## Prompt 10: Final Integration Test

```
Let's do a full end-to-end test of the dashboard's ability to 
receive CV pipeline data.

Since we haven't built the actual CV pipeline yet, please:

1. Generate SYNTHETIC CV pipeline output that mimics what the 
   real pipeline would produce:
   - tracking_data.csv: simulate 22 players moving around a pitch 
     for 10 minutes (not 90 — just enough to test)
   - events.csv: generate ~50 synthetic events (passes, shots, 
     possessions) with confidence scores ranging from 0.3 to 0.95
   - player_summary.csv: generate summary stats for 22 players 
     with realistic values (distance: 1-1.5km for 10 mins, 
     speed: 4-7 km/h average)

2. Generate a tracker_id mapping file matching tracker IDs to 
   fake player names

3. Generate a small manual_events.csv with 10 manually tagged 
   events that overlap with some of the synthetic CV events

4. Run the full flow:
   a) Pre-process the tracking data into aggregated files
   b) Upload all files to the dashboard
   c) Check every visualization renders
   d) Verify the CV + manual merge works correctly
   e) Verify the confidence visualization works

5. For anything that doesn't work:
   - Explain what failed
   - Explain why
   - Fix it
   - Explain the fix

6. Finally, tell me: what is the EXACT workflow I'll follow 
   once I build the real CV pipeline on Colab?
   Step by step: what do I do after the Colab notebook finishes?

This is our dress rehearsal. After this, the dashboard is ready 
to receive real CV data whenever the pipeline is built.
```

### What this does:
This is your full dress rehearsal. Using synthetic data that mimics the real CV pipeline output, you verify that every piece of the dashboard works end-to-end. When you eventually build the actual CV pipeline on Colab, you'll swap synthetic data for real data and everything should just work. If something breaks with synthetic data, it's much easier to debug now than after you've spent 3 weeks building the pipeline.

### What you'll learn:
Test-driven development in practice — building and testing the receiving end before the producing end exists. This is a sophisticated engineering approach that will serve you well in any future project.

---

## Summary: The Sequence

| Step | Prompt | Purpose | Code Changes? |
|---|---|---|---|
| 1 | Project Audit | Understand what exists | No |
| 2 | Schema Alignment | Find mismatches | No |
| 3 | Data Loading Review | Design the data flow | No |
| 4 | Visualization Compatibility | Map what works / what doesn't | No |
| 5 | Implement Schema Bridge | Create the shared contract | Yes — schema file |
| 6 | Add Upload Flow | Build data loading UI | Yes — dashboard |
| 7 | Test with StatsBomb | Verify with known-good data | Yes — fixes |
| 8 | CV Output Adapter | Handle CV-specific data | Yes — adapter code |
| 9 | Pre-Processing | Handle large tracking files | Yes — aggregation scripts |
| 10 | Integration Test | Full end-to-end verification | Yes — fixes |

**Notice the pattern:** Prompts 1-4 are all analysis with NO code changes. You understand the full picture before touching anything. Prompts 5-10 implement changes incrementally, with explanations at every step.

This "understand first, then build" approach is how senior engineers work. Junior engineers jump straight to coding. The analysis phase prevents wasted work and bad architectural decisions.

---

## Bonus: Ongoing Learning Prompts

Use these anytime during the process when you want to understand something deeper:

```
Can you explain WHY [specific technical concept] works that way? 
I want to understand the underlying principle, not just the code.
Use an analogy if that helps.
```

```
I see you used [specific library/function/pattern]. What are the 
ALTERNATIVES and why did you choose this one? What would change 
if we used a different approach?
```

```
If I wanted to explain [specific feature/decision] to someone 
who isn't technical (like my capstone evaluator), how should 
I describe it? What's the key insight they should understand?
```

```
What would a professional data engineer do differently here? 
Are there best practices I should know about that we're 
simplifying for this project?
```
