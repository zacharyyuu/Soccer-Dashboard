# Soccer CV Pipeline — Claude Code Prompts & Guide

## Overview

This guide walks you through building a computer vision pipeline that processes match footage and outputs structured tracking data for your soccer analytics dashboard. Each phase includes the exact prompt to give Claude Code, what the code does, and what you'll get out of it.

**Your pipeline:**
```
Match Video (.mp4)
    → Phase 1: Player & Ball Detection (YOLO)
    → Phase 2: Multi-Object Tracking (ByteTrack)
    → Phase 3: Team Classification (KMeans Clustering)
    → Phase 4: Pitch Mapping / Homography
    → Phase 5: Speed & Distance Calculation
    → Phase 6: Basic Event Detection (Rules-Based)
    → Phase 7: Data Export to Dashboard Schema
    → Output: CSV matching your unified schema
```

**Tech Stack:** Python, Ultralytics (YOLO), OpenCV, Supervision (Roboflow), NumPy, Pandas, scikit-learn

**Where to Run:** Google Colab (free GPU) or local machine with GPU

---

## Pre-Setup Prompt

Give this to Claude Code first to set up the project structure:

```
I'm building a computer vision pipeline for soccer match analysis.
The pipeline will process match video footage and output structured
CSV data matching my dashboard's unified schema.

Please set up the project structure:

soccer-cv-pipeline/
├── config/
│   ├── schema.py          # Unified data schema definition
│   └── constants.py       # Pitch dimensions, coordinate systems
├── pipeline/
│   ├── detector.py        # YOLO detection
│   ├── tracker.py         # ByteTrack multi-object tracking
│   ├── team_classifier.py # KMeans jersey color classification
│   ├── homography.py      # Pitch mapping / perspective transform
│   ├── speed_distance.py  # Physical metrics calculation
│   ├── event_detector.py  # Rules-based event detection
│   └── exporter.py        # CSV export matching dashboard schema
├── utils/
│   ├── video.py           # Video reading/writing utilities
│   └── visualization.py   # Debug visualization helpers
├── main.py                # Main pipeline orchestrator
├── requirements.txt       # Dependencies
└── README.md

Create requirements.txt with:
- ultralytics (for YOLO)
- supervision (for tracking and annotation)
- opencv-python
- numpy
- pandas
- scikit-learn (for KMeans)
- scipy

Also create config/constants.py with:
- Standard pitch dimensions (120 x 80 in StatsBomb coordinates)
- FPS constant (25)
- Detection confidence thresholds
- Team color placeholders

Do NOT write the actual pipeline code yet — just the project structure,
requirements, and config files. I'll prompt you for each component.
```

### What this does:
Sets up a clean, modular project. Each pipeline step is its own file so you can develop and debug independently. The config file centralizes all the magic numbers (pitch size, confidence thresholds) so you can tune them without digging through code.

---

## Phase 1: Player & Ball Detection

### Prompt:

```
Build pipeline/detector.py — the detection module for my soccer CV pipeline.

Requirements:
- Use Ultralytics YOLOv8 (or YOLOv11 if available) for object detection
- Detect three classes: players, goalkeepers, ball, referees
- Use a pre-trained model first (yolov8x.pt) — I can fine-tune later
- For soccer-specific detection, also support loading a custom model
  from Roboflow (I'll provide the model ID later)
- Each detection should output: bounding box (x1,y1,x2,y2),
  confidence score, class label, and bottom-center point
  (this represents the player's foot position on the pitch)
- Filter detections below configurable confidence threshold
  (default 0.5 for players, 0.3 for ball since ball is harder)
- Process video frame by frame
- Include a simple test: run detection on a single frame and
  draw bounding boxes to verify it works

The function signature should be:
  detect_frame(frame: np.ndarray) -> List[Detection]

Where Detection is a dataclass with:
  bbox, confidence, class_id, class_name, foot_position

Explain each key decision in code comments.
```

### What this code does:

**YOLO (You Only Look Once)** is a neural network that looks at an image and predicts where objects are in a single pass. Think of it like a human glancing at a photo and instantly identifying "there's a person there, another there, and a ball over there."

The model outputs **bounding boxes** — rectangles around each detected object — along with a confidence score (how sure it is) and a class label (player, ball, referee).

We extract the **bottom-center point** of each bounding box because that approximates where the player's feet are on the pitch. This is the position we'll later map to pitch coordinates.

**Why confidence thresholds matter:** The ball is small and fast, so the model is less confident about ball detections. We use a lower threshold (0.3) for the ball to catch more detections, accepting some false positives that we'll filter later.

### What you'll have after this phase:
For every frame of your video, a list of detected players and the ball with their pixel positions. You can draw boxes on the frame to visually verify detection quality.

---

## Phase 2: Multi-Object Tracking

### Prompt:

```
Build pipeline/tracker.py — the tracking module.

Requirements:
- Use the Supervision library's ByteTrack implementation
  (supervision.tracker.byte_tracker.ByteTrack)
- Take detection results from Phase 1 and assign persistent
  tracking IDs across frames
- Each player should keep the same ID throughout the video
  (e.g., "Player #3" in frame 1 is still "Player #3" in frame 500)
- Handle players temporarily disappearing (occlusion) — ByteTrack
  should maintain their ID when they reappear within a configurable
  number of frames (default: 30 frames = ~1.2 seconds)
- Output a TrackedObject dataclass:
  tracker_id, bbox, confidence, class_id, class_name, foot_position
- Store tracking history: for each tracker_id, maintain a list of
  (frame_number, foot_position) tuples — this becomes the raw data
  for heat maps and distance calculations later
- Include a test: process 100 frames and print how many unique
  tracker IDs were assigned (should be roughly 20-25 for a soccer
  match: 22 players + refs)

The function signature should be:
  track_frame(detections: List[Detection], frame_number: int)
    -> List[TrackedObject]

And a method to get history:
  get_tracking_history() -> Dict[int, List[Tuple[int, Point]]]
```

### What this code does:

Detection finds objects in each frame independently — it doesn't know that the player in frame 1 is the same player in frame 2. **Tracking** solves this by assigning persistent IDs.

**ByteTrack** works by predicting where each player will be in the next frame based on their velocity and direction. When new detections arrive, it matches them to predictions using a combination of position overlap (IoU — Intersection over Union) and appearance similarity. If a detection matches a prediction well, the same ID continues. If a player disappears briefly (behind another player), ByteTrack keeps the ID "alive" for a configurable number of frames, hoping they'll reappear.

The **tracking history** is crucial — it stores every position for every tracked player across the entire video. This single data structure is the foundation for heat maps (where did this player go?), distance (how far did they travel?), and speed (how fast between positions?).

### What you'll have after this phase:
Every detected player now has a consistent ID across frames. You can visualize a single player's movement across the entire match.

---

## Phase 3: Team Classification

### Prompt:

```
Build pipeline/team_classifier.py — jersey color based team assignment.

Requirements:
- For each tracked player, extract the jersey color from their
  bounding box (crop the top 40% of the bbox — this captures
  the shirt and avoids shorts/boots which may differ)
- Convert the cropped region from BGR to HSV color space
  (HSV is much better than RGB for color clustering because
  it separates color from brightness)
- Use KMeans clustering (k=3) on the first N frames (default 100)
  to identify three color clusters: Team A, Team B, and
  Referees/Goalkeepers
- Assign the two largest clusters as Team A and Team B
  (the smallest cluster is usually refs/GKs)
- For each subsequent frame, classify each player into the
  nearest cluster
- Handle edge cases: goalkeeper may wear different color from
  their team — allow manual override mapping
- Output should add a team_id field to each TrackedObject:
  0 = Team A (home), 1 = Team B (away), 2 = referee/other
- Include a visualization test: draw team-colored bounding boxes
  (e.g., red for home, blue for away, yellow for refs)

The function should work in two phases:
  fit(frames: List[np.ndarray], detections: List[List[Detection]])
    # Learns the team colors from initial frames
  classify(detection: Detection, frame: np.ndarray) -> int
    # Returns team_id for a single detection
```

### What this code does:

You need to know which team each player belongs to. Since we can't read jersey numbers reliably, we use **jersey colors** instead.

**KMeans clustering** is an algorithm that groups similar data points together. We feed it the average colors of all detected jerseys, and it automatically finds the 2-3 dominant color groups. In a typical match, these will be: home team jerseys, away team jerseys, and referee kits.

We use **HSV color space** instead of RGB because HSV separates the actual color (Hue) from brightness (Value). This means a player in sunlight and a player in shadow wearing the same jersey will still cluster together — their Hue is the same even though their brightness differs.

**The top 40% crop** is a practical trick: we only look at the shirt area of the bounding box. Looking at the full box would include shorts, boots, and pitch grass, which would confuse the clustering.

### What you'll have after this phase:
Every tracked player is now labeled as "home team," "away team," or "referee." You can draw team-colored bounding boxes to verify.

---

## Phase 4: Pitch Mapping (Homography)

### Prompt:

```
Build pipeline/homography.py — perspective transformation to map
pixel coordinates to real pitch coordinates.

Requirements:
- Implement a homography transformation that converts pixel (x,y)
  from the video frame to pitch coordinates in the StatsBomb
  system (0-120 x 0-80)
- Two modes:
  Mode A — Manual calibration (simpler, start with this):
    - User provides 4+ reference points mapping pixel positions
      to known pitch positions (e.g., corner flags, penalty spots,
      center circle)
    - Use cv2.findHomography() to compute the transformation matrix
    - Apply cv2.perspectiveTransform() to convert any pixel point
      to pitch coordinates
  Mode B — Automatic field detection (stretch goal):
    - Detect pitch lines using Hough Line Transform or a
      pre-trained field detection model
    - Automatically identify corner points and compute homography
    - This is harder and can be added later

- For a STATIC camera (tripod, not moving):
  Compute homography once and apply to all frames

- For a MOVING camera (pan/zoom):
  Need to recompute homography periodically or use optical flow
  to estimate camera movement between frames
  (Flag this as a future enhancement — start with static camera)

- Handle the half-time direction change:
  Include a parameter for period (1 or 2) that flips coordinates
  so the attacking team always goes left-to-right in the data

- Output: a function that converts any pixel point to pitch coords
  transform_point(pixel_x, pixel_y) -> (pitch_x, pitch_y)

- Include validation: transform the known reference points back
  and check the error is < 1 yard

For Mode A, include a helper script that:
  1. Opens a video frame as an image
  2. Lets the user click on reference points
  3. Prompts for the corresponding pitch coordinates
  4. Saves the calibration to a JSON file
```

### What this code does:

Your video shows the pitch from an angle — players far away appear smaller, parallel lines converge. **Homography** is the mathematical transformation that "flattens" this perspective view back into a top-down pitch map.

Think of it like this: you know that the corner flag in your video (at pixel position 150, 400) corresponds to the actual pitch coordinate (0, 0). And the center spot (at pixel 600, 300) corresponds to pitch coordinate (60, 40). Given 4+ of these reference point pairs, OpenCV can compute a **3x3 transformation matrix** that maps ANY pixel position to its real pitch coordinate.

**cv2.findHomography()** uses these reference point pairs to solve the transformation equation. **cv2.perspectiveTransform()** then applies this transformation to convert player foot positions from pixel space to pitch space.

**Why this is the hardest part:** If your camera moves, zooms, or shakes, the transformation changes every frame. A static camera on a tripod is essential for reliable homography. This is why camera setup is 80% of the battle.

### What you'll have after this phase:
Every player's position is now in real pitch coordinates (0-120 x 0-80). You can plot all positions on a 2D pitch diagram and it should look like a real match.

---

## Phase 5: Speed & Distance Calculation

### Prompt:

```
Build pipeline/speed_distance.py — physical metrics from tracking data.

Requirements:
- Take the tracking history from Phase 2 (now in pitch coordinates
  from Phase 4) and calculate per-player physical metrics
- Distance covered:
  - For each player, sum the Euclidean distance between consecutive
    pitch positions across all frames
  - Convert from coordinate units to meters
    (StatsBomb 120x80 ≈ 105m x 68m, so 1 unit ≈ 0.875m for x,
    1 unit ≈ 0.85m for y)
  - Apply a smoothing filter to remove jitter from noisy detections
    (use a rolling average over 5 frames before calculating distance)
  - Output: total distance in meters per player per half and full match
- Speed:
  - Calculate instantaneous speed between consecutive frames:
    speed = distance_between_frames / time_between_frames
  - Time between frames = 1/FPS (e.g., 1/25 = 0.04 seconds)
  - Convert to km/h
  - Calculate: average speed, max speed, number of sprints
    (define sprint as speed > 25 km/h for > 1 second)
  - Apply smoothing to avoid unrealistic speed spikes from
    tracking noise
- Smoothing approach:
  - Use Savitzky-Golay filter or simple rolling average
  - Window size of 5-7 frames works well for 25fps video
  - This removes the "teleporting" effect when tracking briefly
    loses a player and re-acquires them nearby

Output as a dataclass PerPlayerPhysicals:
  player_tracker_id, team_id, total_distance_m,
  avg_speed_kmh, max_speed_kmh, sprint_count,
  distance_per_minute: List[float]  # for distance timeline chart
```

### What this code does:

Now that you have real-world pitch positions for every player at every frame, calculating speed and distance is geometry.

**Distance** is simply the sum of straight-line distances between consecutive positions. If a player was at (30, 40) in frame 1 and (31, 40.5) in frame 2, they moved about 1.1 coordinate units. We convert this to meters using the known pitch dimensions.

**Speed** is distance divided by time. At 25fps, each frame is 0.04 seconds apart. If a player moved 0.5 meters in one frame, their instantaneous speed is 0.5/0.04 = 12.5 m/s = 45 km/h. But wait — that's unrealistically fast! This is why **smoothing** is critical.

**Why smoothing matters:** Tracking is noisy. A player might be detected at slightly different positions even when standing still, creating phantom movement. Or tracking might lose a player for 2 frames and re-acquire them 3 pixels away, creating a speed spike. The Savitzky-Golay filter smooths these jumps while preserving real movement patterns — it's essentially a smart rolling average that maintains the shape of acceleration/deceleration curves.

**Sprint detection** uses a simple threshold: if smoothed speed exceeds 25 km/h for more than 1 second (25+ consecutive frames), count it as a sprint. This is the standard definition used in professional football analytics.

### What you'll have after this phase:
Per-player physical stats: total distance, average/max speed, sprint count. These go directly into your dashboard's physical performance panel.

---

## Phase 6: Basic Event Detection

### Prompt:

```
Build pipeline/event_detector.py — rules-based event detection
from tracking data.

Requirements:
- Detect events by analyzing the spatial relationships between
  tracked players and the ball across frames
- Events to detect:

1. POSSESSION:
   - Ball is "possessed" by the nearest player within a threshold
     distance (default: 3 coordinate units ≈ 2.5 meters)
   - When possession changes from Team A player to Team B player,
     record a "possession_change" event
   - Track possession percentage per team as
     frames_in_possession / total_frames

2. PASS DETECTION:
   - A pass is inferred when:
     a) Ball is near Player A (possession)
     b) Ball moves away from Player A
     c) Ball arrives near Player B (same team)
     d) Time between (a) and (c) is < 3 seconds
   - Record: passer (tracker_id), receiver (tracker_id),
     start position, end position, timestamp
   - Classify as complete (same team receives) or
     incomplete (opposition receives or ball goes out)

3. SHOT DETECTION:
   - A shot is inferred when:
     a) Ball is in the attacking third (x > 80 in StatsBomb coords)
     b) Ball moves rapidly toward the goal line
     c) Ball speed > threshold toward goal
   - Record: shooter (tracker_id), position, timestamp
   - Note: outcome detection (goal/save/miss) is very hard from
     single camera — flag these for manual review

4. BALL RECOVERY:
   - When possession changes, the player who gains possession
     for the new team gets a "ball_recovery" event
   - Record: player (tracker_id), position, timestamp

5. PHASE OF PLAY:
   - "attacking" = team has ball in opponent's half
   - "defending" = opposition has ball in your half
   - "transition" = possession just changed
   - Track time spent in each phase per team

Important constraints:
- Ball tracking is unreliable. Include a confidence score for
  each detected event
- When ball is not detected, use interpolation between last known
  and next known position
- All events should output in the unified schema format with:
  frame_number, minute, second, team_id, tracker_id, event_type,
  x, y, end_x, end_y, confidence

Return events as a list of EventRecord dataclass instances.
```

### What this code does:

This is where tracking data becomes tactical data. Instead of visual recognition ("I see a pass happening"), you're inferring events from movement patterns.

**Possession** is the simplest: whoever is closest to the ball "has" it. When the closest player switches from one team to the other, that's a possession change.

**Pass detection** chains together three observations: Player A had the ball, the ball traveled, Player B (same team) now has the ball. The tricky part is setting the right thresholds — how close does "near" mean? How fast must the ball travel? These are tunable parameters that you'll adjust by comparing your detected passes against what you see in the video.

**Shot detection** uses zone + direction: if the ball is in the attacking third and moving toward the goal, it's likely a shot. This catches most shots but will also produce false positives (crosses, clearances heading toward goal). That's why we include a confidence score.

**Why this is 60-75% accurate at best:** Without reliable ball tracking, many of these inferences are guesses. A deflection looks like a pass. A clearance heading toward goal looks like a shot. A long ball that bounces near a player looks like a reception. This is fundamentally why manual tagging for tactical events is still valuable — your rules-based detector gives you a first draft, and you (or another human) verifies and corrects it.

### What you'll have after this phase:
A list of detected events (passes, shots, possessions, ball recoveries) with positions, timestamps, and confidence scores. These are noisy but provide a starting point that you can manually refine.

---

## Phase 7: Data Export

### Prompt:

```
Build pipeline/exporter.py — export all pipeline data to CSV
matching the unified dashboard schema.

Requirements:
- Export three CSV files:

1. tracking_data.csv (one row per player per frame):
   match_id, frame_number, minute, second, tracker_id, team_id,
   pitch_x, pitch_y, speed_kmh
   This is the raw tracking data — used for heat maps, speed charts,
   distance calculations in the dashboard.

2. events.csv (one row per detected event):
   match_id, event_id, period, minute, second, team_id, tracker_id,
   event_type, x, y, end_x, end_y, body_part, outcome, sub_type,
   confidence, source
   Where source = "cv_auto" to distinguish from manual tags.
   This matches the unified schema so the dashboard treats it
   identically to manual data.

3. player_summary.csv (one row per player):
   match_id, tracker_id, team_id, total_distance_m,
   avg_speed_kmh, max_speed_kmh, sprint_count,
   total_passes_detected, total_shots_detected,
   minutes_played

- Also export a match_metadata.json with:
  match_id, date, home_team, away_team, video_file,
  processing_timestamp, model_version, confidence_note

- Include a merge utility that combines CV-generated events.csv
  with manually tagged events CSV, deduplicating events that
  appear in both (same minute + same event_type + position
  within 5 units = likely duplicate)

- The merge should prefer manual tags over CV-detected ones
  when duplicates are found (human is more accurate)

- Validate all outputs against the schema before writing
```

### What this code does:

This is the bridge between your CV pipeline and your dashboard. It takes all the raw detection, tracking, classification, and event data and structures it into clean CSVs that your dashboard can directly ingest.

**Three separate files** because they serve different purposes: tracking_data is high-frequency (25 rows per second per player — massive file), events are sparse (maybe 500-1000 per match), and player_summary is just one row per player.

**The merge utility is key** — it combines your automated CV events with your manual tags. When both sources detect the same shot (same minute, same location), it keeps the manual tag because it has better detail (body part, outcome, assist type). When the CV detects something you didn't manually tag (a ball recovery you missed), it adds it. When you manually tagged something the CV missed (a dribble), it adds that too. The result is better than either source alone.

**The source field** ("cv_auto" vs "manual") lets your dashboard show where each data point came from. This is useful for your capstone — you can display confidence levels and show the human-in-the-loop approach.

---

## Phase 8: Main Pipeline Orchestrator

### Prompt:

```
Build main.py — the orchestrator that runs the full pipeline.

Requirements:
- Accept command line arguments:
  --video: path to match video file
  --match_id: unique match identifier
  --calibration: path to homography calibration JSON
  --output_dir: where to save CSV outputs
  --home_team: home team name
  --away_team: away team name
  --period: which half (1 or 2), or "full" to process both
  --visualize: if True, output an annotated video with
    bounding boxes, team colors, and IDs for debugging
  --skip_events: if True, skip event detection (just tracking)

- Pipeline execution order:
  1. Load video and calibration
  2. For each frame:
     a. Run detection (Phase 1)
     b. Run tracking (Phase 2)
     c. Run team classification (Phase 3)
     d. Transform positions via homography (Phase 4)
     e. Store tracking data
  3. After all frames processed:
     a. Calculate speed/distance (Phase 5)
     b. Run event detection (Phase 6)
     c. Export all data (Phase 7)

- Include progress bar (tqdm) showing frames processed
- Log processing stats: total frames, FPS achieved,
  players detected, events detected
- Handle errors gracefully — if one frame fails detection,
  skip it and continue

- Estimated processing time for a 90-minute match at 25fps:
  ~135,000 frames. On a Google Colab GPU this should take
  30-60 minutes. Include a time estimate in the output.

Create a simple example usage in the README:
  python main.py --video match.mp4 --match_id "U18_2026_02_16"
    --calibration calibration.json --output_dir ./output
    --home_team "FC Youth" --away_team "City Academy"
```

### What this code does:

This ties everything together into a single command you run. Feed it a video file and calibration data, wait 30-60 minutes, and get three CSV files ready for your dashboard.

The frame-by-frame loop is the core: for each of the ~135,000 frames in a 90-minute match, it detects objects, tracks them, classifies teams, and maps positions to pitch coordinates. This is the compute-intensive part that needs a GPU.

After processing all frames, the batch operations (speed calculation, event detection, export) run on the accumulated data and are much faster since they're just math on arrays.

---

## Running on Google Colab

### Prompt for Claude Code:

```
Create a Google Colab notebook (soccer_cv_pipeline.ipynb) that:
1. Installs all dependencies
2. Mounts Google Drive (to access video files and save outputs)
3. Clones the project repo (or uploads the files)
4. Includes a calibration cell where I can click reference points
   on a frame from my video
5. Runs the full pipeline
6. Displays sample outputs:
   - One annotated frame with bounding boxes and team colors
   - A heat map generated from the tracking data
   - A summary of detected events
7. Saves all CSV outputs to Google Drive

Include clear markdown cells explaining each step for someone
who has never used Colab before.
```

---

## Expected Outputs & Dashboard Mapping

| CV Pipeline Output | Dashboard Visualization | Accuracy |
|---|---|---|
| tracking_data.csv (positions) | Heat maps | ~85-90% |
| tracking_data.csv (positions) | Player position maps | ~85-90% |
| player_summary.csv (distance) | Distance charts | ~80% (needs calibration) |
| player_summary.csv (speed) | Speed charts | ~75-80% (smoothed) |
| events.csv (passes) | Pass maps (supplemented by manual) | ~60-75% |
| events.csv (shots) | Shot map (supplemented by manual) | ~80-85% |
| events.csv (possession) | Possession timeline | ~75-85% |
| events.csv (recoveries) | Defensive action maps | ~65-75% |

---

## Order of Development

**Week 1:** Phases 1-3 (Detection, Tracking, Team Classification)
These are the most straightforward and give you immediate visual results — you can see bounding boxes and team colors on the video.

**Week 2:** Phases 4-5 (Homography, Speed/Distance)
This is the hardest technical work but unlocks the physical metrics. Film your match this weekend with a stable, elevated camera to get good footage for calibration.

**Week 3:** Phases 6-7 (Event Detection, Export)
Build the rules-based event detection and export pipeline. Test against your manually tagged match data to measure accuracy.

**Week 4:** Integration testing and calibration
Run the full pipeline on your match footage. Compare CV output against your one Metrica ATD purchase (ground truth). Tune thresholds. Build the merge utility to combine CV + manual data.

---

## Tips for Working with Claude Code

1. **Prompt one phase at a time.** Don't try to build the whole pipeline in one prompt. Build Phase 1, test it, then move to Phase 2.

2. **Share error messages.** When something breaks, paste the full error traceback to Claude Code — it's excellent at debugging Python errors.

3. **Ask for tests.** After each phase, ask Claude Code to write a simple test that verifies the output looks correct.

4. **Iterate on thresholds.** The detection confidence, tracking persistence, team classification, and event detection thresholds all need tuning. Ask Claude Code to make these configurable parameters, not hardcoded values.

5. **Use visualization for debugging.** Ask Claude Code to add visualization helpers that draw detections/tracking/events on the video frames. This is how you verify each phase is working correctly before moving to the next.
