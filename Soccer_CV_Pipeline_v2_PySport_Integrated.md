# Soccer CV Pipeline v2 — Claude Code Prompts & Guide
## Integrated with PySport Ecosystem (Kloppy, SkillCorner, Narya)

---

## What Changed From v1

The original guide built everything from scratch. This updated version integrates the **PySport open-source ecosystem** so you're building on top of established community tools rather than reinventing the wheel. The key additions:

- **Kloppy** replaces your custom schema/translation layer — it already standardizes data from StatsBomb, SkillCorner, Metrica, Opta, and more into a unified model
- **SkillCorner Open Data** gives you 10 matches of real broadcast tracking data for development/benchmarking (free)
- **Narya** provides a pre-trained soccer-specific CV model to compare against your YOLO pipeline
- **mplsoccer** handles pitch visualizations so you're not drawing pitches from scratch

Your pipeline is now building a **new CV processing layer** that plugs into an existing, well-maintained analytics ecosystem — which is exactly how professional data engineering works and makes your capstone significantly more credible.

---

## Updated Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      DATA SOURCES                           │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Your Match Video (.mp4)                                    │
│    → YOUR CV Pipeline (YOLO + ByteTrack + Homography)       │
│    → Narya Pipeline (comparison / validation)               │
│                                                             │
│  StatsBomb Open Data (free event data)                      │
│    → Loaded via Kloppy                                      │
│                                                             │
│  SkillCorner Open Data (free broadcast tracking, 10 matches)│
│    → Loaded via Kloppy                                      │
│                                                             │
│  Manual Event Tags (your 1-hour tagging per match)          │
│    → Converted to Kloppy-compatible format                  │
│                                                             │
│  Metrica ATD (one calibration match, $135)                  │
│    → Loaded via Kloppy                                      │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│              KLOPPY (Standardization Layer)                  │
│  All sources → Unified Data Model → Pandas/Polars DataFrame │
├─────────────────────────────────────────────────────────────┤
│                    YOUR DASHBOARD                            │
│  Heat maps, shot maps, pass networks, physical metrics,     │
│  xG model, player comparison, match reports                 │
└─────────────────────────────────────────────────────────────┘
```

---

## Updated Tech Stack

| Component | Tool | Role |
|---|---|---|
| Object Detection | Ultralytics YOLO v8/v11 | Find players & ball in video frames |
| Object Tracking | Supervision (ByteTrack) | Assign persistent IDs across frames |
| Team Classification | scikit-learn (KMeans) | Assign players to teams by jersey color |
| Pitch Mapping | OpenCV (homography) | Convert pixel → pitch coordinates |
| Comparison Model | Narya | Pre-trained soccer CV for benchmarking |
| Data Standardization | **Kloppy (PySport)** | Unified data model for all sources |
| Pitch Visualization | **mplsoccer** | Draw pitches, heat maps, shot maps |
| Open Tracking Data | **SkillCorner Open Data** | 10 free matches for development |
| Open Event Data | **StatsBomb Open Data** | Free professional event data |
| DataFrames | Pandas / Polars | Data manipulation and export |
| Compute | Google Colab (free GPU) | Run CV processing |

---

## Updated Project Structure

```
soccer-cv-pipeline/
├── config/
│   ├── constants.py          # Pitch dims, thresholds, FPS
│   └── kloppy_config.py      # Kloppy provider settings
├── pipeline/
│   ├── detector.py           # YOLO detection
│   ├── tracker.py            # ByteTrack tracking
│   ├── team_classifier.py    # KMeans jersey color
│   ├── homography.py         # Pitch mapping
│   ├── speed_distance.py     # Physical metrics
│   ├── event_detector.py     # Rules-based event detection
│   └── narya_pipeline.py     # Narya comparison pipeline (NEW)
├── data_layer/
│   ├── kloppy_loader.py      # Load any source via Kloppy (NEW)
│   ├── cv_to_kloppy.py       # Convert CV output → Kloppy model (NEW)
│   ├── manual_tag_loader.py  # Convert manual CSVs → Kloppy (NEW)
│   ├── merger.py             # Merge CV + manual + external data (NEW)
│   └── exporter.py           # Export Kloppy model → dashboard CSVs
├── benchmarks/
│   ├── skillcorner_compare.py # Compare CV vs SkillCorner (NEW)
│   ├── narya_compare.py       # Compare YOLO vs Narya (NEW)
│   └── accuracy_report.py     # Generate accuracy metrics (NEW)
├── notebooks/
│   ├── 01_explore_skillcorner.ipynb  # Explore open data (NEW)
│   ├── 02_explore_statsbomb.ipynb    # Explore event data (NEW)
│   ├── 03_run_pipeline.ipynb         # Full pipeline on Colab
│   └── 04_benchmark_results.ipynb    # Accuracy comparison (NEW)
├── utils/
│   ├── video.py              # Video reading/writing
│   └── visualization.py      # mplsoccer-based viz helpers (UPDATED)
├── main.py                   # Pipeline orchestrator
├── requirements.txt
└── README.md
```

---

## Timeline Overview (5 Weeks)

| Week | Focus | Phases | What You'll Have |
|---|---|---|---|
| **1** | Foundation + Open Data | Setup, Phase 0, Phase 1-2 | Kloppy loading SkillCorner/StatsBomb data, YOLO detecting players |
| **2** | Core CV Pipeline | Phase 3-5 | Team classification, pitch mapping, speed/distance from your video |
| **3** | Event Detection + Narya | Phase 6-7 | Rules-based events, Narya comparison pipeline |
| **4** | Data Integration | Phase 8-9 | All sources merged via Kloppy, exported to dashboard |
| **5** | Benchmarking + Polish | Phase 10-11 | Accuracy report, Colab notebook, documentation |

---

## Phase 0: PySport Foundation (Kloppy + Open Data)

### Why this comes first:
Before writing any CV code, you want working data flowing through your dashboard. Kloppy + open data gives you that immediately — professionally tagged matches you can build all your visualizations against. Then your CV pipeline becomes an additional data source that plugs into the same system.

### Prompt:

```
I'm building a soccer analytics pipeline that integrates with the
PySport ecosystem. Before building any computer vision, I need to
set up the data foundation.

Please do the following:

1. Set up the project with these dependencies in requirements.txt:
   - kloppy>=3.16          # PySport data standardization
   - mplsoccer             # Pitch visualization
   - ultralytics           # YOLO detection (for later phases)
   - supervision           # Tracking and annotation
   - opencv-python
   - numpy
   - pandas
   - polars                # Fast dataframes (Kloppy supports both)
   - scikit-learn
   - scipy
   - tqdm
   - matplotlib

2. Create data_layer/kloppy_loader.py with functions to:

   a) Load StatsBomb open event data for any available match:
      - Use kloppy.statsbomb.load_open_data() to load events
      - Convert to a Pandas DataFrame with:
        player name, team, event type, coordinates (x, y),
        end coordinates, timestamp, period
      - Kloppy normalizes coordinates to a configurable pitch
        size — set it to 120x80 (StatsBomb standard)
      - Print a summary: total events, event type breakdown,
        teams, players

   b) Load SkillCorner open tracking data:
      - Clone/download from github.com/SkillCorner/opendata
      - Use kloppy to load the tracking data
        (kloppy supports SkillCorner format natively)
      - Convert to DataFrame with:
        frame_id, timestamp, player_id, team, x, y,
        speed (if available), ball_x, ball_y
      - Print summary: total frames, players tracked,
        average players visible per frame

   c) A generic load function that auto-detects the provider:
      load_match_data(source="statsbomb"|"skillcorner"|"metrica",
                      match_id=...) -> kloppy Dataset

3. Create a simple test script that:
   - Loads one StatsBomb match (e.g., a World Cup game)
   - Loads one SkillCorner match
   - Prints the schema of each DataFrame
   - Shows they both produce compatible coordinate systems

Include detailed comments explaining what Kloppy is doing at
each step — I want to understand the data model.
```

### What this code does:

**Kloppy** is the key integration piece. Different data providers store soccer data in completely different formats — StatsBomb uses JSON with their own coordinate system (120x80), SkillCorner uses JSON with meters from pitch center, Metrica uses CSV with normalized 0-1 coordinates, Opta uses XML. Kloppy reads all of these and converts them into one unified data model.

When you call `kloppy.statsbomb.load_open_data()`, it downloads the free StatsBomb dataset, parses their proprietary JSON format, and gives you a standardized Python object with events like passes, shots, dribbles — each with coordinates normalized to whatever pitch size you specify. You can then call `.to_df()` to get a Pandas DataFrame ready for analysis.

For SkillCorner, it does the same thing but with tracking data instead of event data. The SkillCorner open dataset contains x,y positions for every visible player at every frame — approximately 25 frames per second. Kloppy reads their format and normalizes the coordinates to match your chosen system.

**Why this matters for your project:** Without Kloppy, you'd need to write separate parsers for each data source, handle coordinate conversion manually, and maintain all of that code. With Kloppy, you write one line to load from any provider, and the output is always the same shape. When you later add your own CV pipeline as a data source, you'll write a small adapter that converts your CV output into Kloppy's format — and then your dashboard doesn't need to know or care where the data came from.

**mplsoccer** is a matplotlib-based library specifically for drawing soccer pitches and plotting data on them. Instead of manually drawing a pitch rectangle and adding markings, you call `pitch.draw()` and get a regulation pitch. Then you can overlay heat maps, shot maps, pass arrows — all with a few function calls.

### What you'll have after this phase:
Two working datasets (StatsBomb events + SkillCorner tracking) loaded through a single standardized interface, ready to feed into your dashboard. You can immediately start building visualizations.

### Time estimate: 1-2 days

---

## Phase 1: Explore Open Data with Visualizations

### Prompt:

```
Create notebooks/01_explore_skillcorner.ipynb — a Jupyter notebook
that explores the SkillCorner open tracking data.

Using the kloppy_loader from Phase 0, load one SkillCorner match
and create these visualizations using mplsoccer:

1. FRAME SNAPSHOT:
   - Pick a single frame and plot all visible player positions
     on a pitch diagram
   - Color-code by team (home vs away)
   - Mark the ball position
   - Add player labels (name or number if available)

2. HEAT MAP:
   - For one player, aggregate all their positions across the
     full match into a heat map
   - Use mplsoccer's heatmap or kdeplot functions
   - This shows "where does this player spend most of their time"

3. AVERAGE POSITIONS:
   - Calculate mean x,y for each player across the match
   - Plot as a formation diagram on the pitch
   - This is the team's average shape

4. SPEED TIMELINE:
   - Calculate speed between consecutive frames for one player
   - Plot speed (km/h) over time (minutes)
   - Mark sprints (>25 km/h) in a different color

5. POSSESSION MAP:
   - Using the ball position and nearest player, estimate
     which team has possession at each frame
   - Plot a timeline showing possession changes

Include markdown cells explaining what each visualization shows
and why it matters for match analysis.

Then create notebooks/02_explore_statsbomb.ipynb that does the same
but for StatsBomb event data:
1. Shot map with xG values (use StatsBomb's built-in xG)
2. Pass map for one team (arrows from start to end position)
3. Passing network (connections between players who pass to each other)
4. Progressive passes highlighted on pitch
5. Defensive actions map (tackles, interceptions, blocks)

These notebooks serve as your dashboard prototypes — every
visualization here will eventually be in your final dashboard.
```

### What this code does:

This is your proof-of-concept phase. Before writing any CV code, you're building every visualization your dashboard needs using professionally collected data. This gives you two huge advantages:

First, you know exactly what data shape each visualization expects. When you build your CV pipeline later, you know the target — "my pipeline needs to produce a DataFrame with columns [frame_id, player_id, team, x, y] to feed the heat map function."

Second, you have working examples to show even if your CV pipeline hits problems. Your capstone can demonstrate all visualizations with real professional data, then show your CV pipeline producing the same visualizations with your own match footage — even if the CV data is noisier.

**mplsoccer's heat map** works by dividing the pitch into a grid (e.g., 25x25 bins) and counting how many times a player appeared in each bin. Bins with high counts get warm colors (red/yellow), low counts get cool colors (blue/green). This is a **kernel density estimate (KDE)** — it smooths the discrete position counts into a continuous surface so the heat map looks natural rather than blocky.

**Passing networks** are calculated by counting how many passes occurred between each pair of players. More passes = thicker line between them. This reveals the team's actual passing patterns — who is the most connected player, which partnerships are strongest, are they building through the left or right side.

### What you'll have after this phase:
A library of working visualization functions built on real data. Every plot your dashboard needs is prototyped. You also have two rich exploration notebooks that demonstrate your analytical skills for the capstone.

### Time estimate: 2-3 days

---

## Phase 2: Player & Ball Detection (YOLO)

### Prompt:

```
Build pipeline/detector.py — the detection module for my soccer
CV pipeline.

Requirements:
- Use Ultralytics YOLOv8x (or YOLOv11 if available) for detection
- Detect classes: person, sports ball (from COCO pretrained model)
  - COCO class 0 = "person" (covers players, refs, goalkeepers)
  - COCO class 32 = "sports ball"
- For each detection output a Detection dataclass:
    bbox: tuple (x1, y1, x2, y2)    # bounding box corners
    confidence: float                 # 0-1 how sure the model is
    class_id: int                     # COCO class number
    class_name: str                   # "person" or "sports ball"
    foot_position: tuple (x, y)       # bottom-center of bbox
- The foot_position is calculated as:
    x = (x1 + x2) / 2                # horizontal center
    y = y2                            # bottom edge of box
  This approximates where the player's feet touch the pitch.
- Apply configurable confidence thresholds:
    PLAYER_CONF = 0.5   # higher threshold, players are easy to detect
    BALL_CONF = 0.3      # lower threshold, ball is small and fast
- Filter out detections that are too small (< 20px height) or
  too large (> 60% of frame) — these are noise or crowd
- Function signature:
    detect_frame(frame: np.ndarray) -> List[Detection]
- Include a test function that:
    1. Reads a single frame from a video file
    2. Runs detection
    3. Draws bounding boxes on the frame (green for players,
       red for ball) with confidence scores
    4. Saves the annotated frame as a PNG
    5. Prints: "Detected X persons, Y balls"

Use the Supervision library's Detections class internally for
compatibility with ByteTrack in the next phase.
```

### What this code does:

**YOLO (You Only Look Once)** is a neural network that processes an entire image in a single forward pass and predicts all objects simultaneously. The "v8x" variant is the largest/most accurate version of YOLOv8 — the "x" means "extra large" with more parameters.

The pretrained COCO model already knows how to detect 80 object classes including "person" and "sports ball." This is why you don't need to train anything — the model already works out of the box. The trade-off: it detects ALL people (players, refs, coaches, ball boys, crowd members near the pitch edge), so you'll need the size filter and later the team classifier to sort out who's who.

**How YOLO works under the hood:** The image is divided into a grid. Each grid cell predicts a set of bounding boxes with confidence scores and class probabilities. The model then filters overlapping detections using Non-Maximum Suppression (NMS) — if two boxes overlap heavily, keep the one with higher confidence. This all happens in ~20-40 milliseconds per frame on a GPU, which is why YOLO can process video in near real-time.

**The foot_position calculation** is a critical design decision. We take the bottom-center of each bounding box because that's where the player contacts the pitch surface. When we later apply homography to convert pixel coordinates to pitch coordinates, this foot position gives us the most accurate real-world location. If we used the box center instead, we'd get a point floating above the pitch (the player's torso), and the homography transformation would place them incorrectly — especially for players far from the camera where perspective distortion is greatest.

**Why Supervision's Detections class:** The Supervision library (by Roboflow) provides a standardized `Detections` object that both YOLO and ByteTrack understand. Using it means you can pass YOLO's output directly to ByteTrack without any format conversion. It's the "Kloppy of computer vision" — standardizing data flow between tools.

### What you'll have after this phase:
A function that takes any video frame and returns a list of detected players and balls with their pixel positions and confidence scores. You can visually verify by looking at the annotated frame output.

### Time estimate: 1 day

---

## Phase 3: Multi-Object Tracking (ByteTrack)

### Prompt:

```
Build pipeline/tracker.py — multi-object tracking module.

Requirements:
- Use Supervision's ByteTrack implementation:
    from supervision import ByteTrack
- Take Detection results from Phase 2 and assign persistent
  tracking IDs across frames
- The key challenge: detection finds objects independently per
  frame. Tracking says "this person in frame 1 is the SAME
  person in frame 2" by assigning a stable tracker_id.

- ByteTrack configuration:
    track_activation_threshold = 0.25  # min confidence to start track
    lost_track_buffer = 30             # frames to keep "lost" track alive
    minimum_matching_threshold = 0.8   # IoU threshold for matching
    frame_rate = 25                    # match video FPS

- Output a TrackedObject dataclass:
    tracker_id: int          # persistent ID (e.g., 1, 2, 3...)
    bbox: tuple
    confidence: float
    class_id: int
    class_name: str
    foot_position: tuple

- Maintain a tracking history dictionary:
    history: Dict[int, List[TrackPoint]]
  Where TrackPoint is:
    frame_number: int
    timestamp: float         # frame_number / FPS
    foot_position: tuple (pixel_x, pixel_y)
  This stores every position for every tracked object across
  the entire video — the foundation for heat maps and distance.

- Function signatures:
    track_frame(detections: sv.Detections, frame_number: int)
      -> List[TrackedObject]
    get_history() -> Dict[int, List[TrackPoint]]
    get_active_tracks() -> List[int]  # currently tracked IDs

- Include diagnostics:
    - Count total unique tracker_ids assigned
    - Count "identity switches" (when a track is lost and a
      new ID is assigned to the same physical player)
    - Ideal: ~22-28 unique IDs for a full match
      (22 players + subs + refs)
    - If you see 50+ IDs, tracking is losing players too often

- Test: process 200 frames of video and print:
    "Active tracks: X | Total unique IDs: Y | Frames processed: Z"
```

### What this code does:

Detection tells you "there are 18 people in this frame." Tracking tells you "person #5 was at position (400, 300) in frame 1 and is now at position (405, 298) in frame 2." This persistence is what enables everything downstream — you can't calculate how far a player ran if you don't know which detections across frames belong to the same player.

**ByteTrack's algorithm** works in three stages per frame:

1. **Prediction:** For each existing track, predict where the object should be in the current frame based on its recent velocity (using a Kalman filter — essentially linear extrapolation with uncertainty).

2. **Matching (high confidence):** Take all high-confidence detections (above threshold) and match them to predictions using IoU (Intersection over Union — how much do the predicted and detected boxes overlap?). If overlap is high enough, assign the detection to that track.

3. **Matching (low confidence):** Take remaining unmatched detections (lower confidence) and try to match them to any unmatched tracks. This is ByteTrack's innovation — it recovers partially occluded players that other trackers would lose.

**The lost_track_buffer (30 frames = ~1.2 seconds)** is how long ByteTrack remembers a player who has disappeared. If a player is briefly hidden behind another player and reappears within 1.2 seconds, they keep their same ID. If they're gone longer than that, the track dies and they'll get a new ID when re-detected. This is an "identity switch" — the same physical player now has two different tracker IDs. Minimizing these is critical for accurate per-player statistics.

**The tracking history** is the single most valuable data structure in your entire pipeline. It's a dictionary mapping each tracker_id to a chronological list of every position they were seen at. From this one structure you derive: heat maps (plot all positions), distance (sum consecutive distances), speed (distance / time between frames), and presence maps (which frames was this player tracked in?).

### What you'll have after this phase:
Every detected person has a persistent ID. You can draw colored trails showing each player's path across 200 frames and verify tracking stability visually.

### Time estimate: 1 day

---

## Phase 4: Team Classification (KMeans)

### Prompt:

```
Build pipeline/team_classifier.py — assign players to teams
based on jersey color.

Requirements:
- For each tracked player detection, extract jersey color:
    1. Crop the bounding box from the frame
    2. Take only the top 40% of the crop (shirt area)
       Why: the bottom contains shorts/socks/boots which may
       be different colors and would confuse clustering
    3. Convert from BGR to HSV color space
       Why: HSV separates color (Hue) from brightness (Value),
       so players in shadow and sunlight cluster together
    4. Calculate the mean HSV values of the crop

- Team learning phase (first 100 frames):
    - Collect jersey colors from all player detections
    - Run KMeans clustering with k=3
    - The 3 clusters represent: Team A, Team B, Referee/Other
    - Assign the two largest clusters as teams
      (refs are usually the smallest group)
    - Store cluster centers as reference colors

- Classification phase (all subsequent frames):
    - For each player detection, extract jersey HSV
    - Find nearest cluster center using Euclidean distance
    - Assign team_id: 0 = home, 1 = away, 2 = referee/other

- Handle edge cases:
    - Goalkeepers wearing different colors: they'll likely
      cluster as "other" — include a manual override option
      to assign specific tracker_ids to teams
    - Half-time jersey changes: allow re-running the learning
      phase for the second half

- Output: adds team_id to each TrackedObject
- Function signatures:
    fit(frames: List[np.ndarray],
        detections_per_frame: List[sv.Detections]) -> None
    classify(crop: np.ndarray) -> int  # returns team_id

- Visualization test:
    Draw one frame with team-colored boxes:
    RED = home team, BLUE = away team, YELLOW = referee
    Save as PNG to verify classification accuracy
```

### What this code does:

You need to know which team each player is on. Without jersey number recognition (which is extremely hard), the most reliable method is **jersey color clustering**.

**KMeans clustering** is an unsupervised machine learning algorithm. "Unsupervised" means you don't need to tell it what the team colors are — it discovers them automatically by grouping similar colors together. You say "find 3 groups" and it iteratively moves three "center points" in color space until each center is surrounded by its most similar colors. After convergence, each center represents one dominant jersey color in the match.

**HSV color space** has three channels: Hue (the actual color — red, blue, green, etc., on a 0-180 scale in OpenCV), Saturation (how vivid the color is), and Value (how bright it is). The critical advantage: a red jersey in direct sunlight and the same red jersey in shadow have very different RGB values but very similar Hue values. Since we primarily care about "what color is this jersey?" not "how bright is this jersey?", HSV gives us much cleaner clustering.

**The top-40% crop** is a practical trick from the computer vision sports community. A typical player bounding box captures everything from head to feet. The jersey (shirt) occupies roughly the top 30-50% of the box. Below that you get shorts (which might be white for both teams), socks, and boots. Including those lower regions adds noise to your color extraction. Cropping to just the shirt area gives a cleaner color signal.

**Why k=3 and not k=2:** You might think "two teams, use k=2." But referees wear a third color, and sometimes goalkeeper kits are a fourth. Using k=3 catches the main three groups. The two largest clusters are almost always the two teams (11 players each), while the smallest is the refs (3-4 people in matching kit). Goalkeepers in unique colors may get lumped with refs — this is a known limitation that you handle with the manual override.

### What you'll have after this phase:
Every tracked player is labeled as home team, away team, or referee. You can visually verify with the team-colored bounding box frame.

### Time estimate: 1 day

---

## Phase 5: Pitch Mapping (Homography)

### Prompt:

```
Build pipeline/homography.py — transform pixel coordinates to
real pitch coordinates.

This is the hardest and most important phase. Everything
downstream depends on accurate coordinate transformation.

Requirements:

MODE A — MANUAL CALIBRATION (build this first):
- Create a calibration helper function:
    1. Extract one frame from the video
    2. Display it using matplotlib with click handlers
    3. User clicks on visible pitch landmarks and enters
       the corresponding real-world pitch coordinates
    4. Need minimum 4 points, ideally 6-8 for accuracy

  Good calibration points (visible in most camera angles):
    - Corner flags: (0,0), (120,0), (0,80), (120,80)
    - Penalty spots: (12,40), (108,40)
    - Center spot: (60,40)
    - Goal area corners: (0,30.34), (0,49.66), etc.
    - Six-yard box corners
    - Center circle intersections with halfway line

  Save calibration as JSON:
    {
      "pixel_points": [[x1,y1], [x2,y2], ...],
      "pitch_points": [[px1,py1], [px2,py2], ...],
      "video_file": "match.mp4",
      "frame_number": 0,
      "pitch_dimensions": [120, 80],
      "calibration_date": "2026-02-15"
    }

- Compute homography matrix:
    H, status = cv2.findHomography(
        pixel_points, pitch_points, cv2.RANSAC, 5.0
    )
    RANSAC handles outlier points that might be slightly wrong.

- Transform function:
    def transform_point(pixel_x, pixel_y) -> (pitch_x, pitch_y):
        point = np.array([[[pixel_x, pixel_y]]], dtype=np.float32)
        transformed = cv2.perspectiveTransform(point, H)
        return (transformed[0][0][0], transformed[0][0][1])

- Validation:
    - Transform each calibration point and measure error
    - Report mean error in pitch coordinate units
    - If error > 2.0 units (~1.75 meters), warn and suggest
      adding more calibration points

- Handle period change:
    For period 2, teams switch ends. Include a flip_coordinates()
    function that mirrors x coordinates: new_x = 120 - x
    This ensures "attacking direction" is consistent in the data.

- IMPORTANT: This assumes a STATIC camera (tripod, not moving).
  If the camera pans or zooms, you'd need to recompute
  homography every N frames or use optical flow. Flag this as
  a known limitation in comments.

MODE B — AUTOMATIC FIELD DETECTION (stretch goal, don't build
yet, but add a placeholder):
- Use line detection (Hough Transform) to find pitch lines
- Identify known intersections (corners, penalty area corners)
- Auto-compute homography without manual clicking
- This is research-level and can be Phase 12 if time permits
```

### What this code does:

Your video camera sees the pitch at an angle — parallel sidelines appear to converge toward a vanishing point, the far side of the pitch looks compressed, and the near side looks stretched. **Homography** is the mathematical operation that reverses this perspective distortion, converting any pixel position in the distorted camera view back to a true top-down pitch coordinate.

**The math:** A homography is a 3x3 matrix H that maps one plane to another. Given a point in pixel space (u, v), the corresponding pitch coordinate (x, y) is computed as:

```
[x']   [h11 h12 h13] [u]
[y'] = [h21 h22 h23] [v]
[w']   [h31 h32 h33] [1]

Then: x = x'/w', y = y'/w'
```

The division by w' is what handles the perspective transformation — it's what makes parallel lines converge and objects shrink with distance.

**cv2.findHomography()** solves for the 8 unknown values in H (h33 is normalized to 1) using your reference point pairs. With 4 points you get an exact solution; with more points, RANSAC finds the best fit while ignoring any point you may have clicked slightly wrong (outliers).

**Why this is the make-or-break phase:** If your homography is off by 5 meters, every heat map, every distance calculation, every pass map is wrong by that much. The quality of your calibration directly determines the quality of all downstream data. This is why camera setup matters so much — a stable, elevated, centered camera gives you clear views of many pitch landmarks, making calibration easy and accurate. A shaky ground-level camera might only show 2-3 landmarks clearly, giving a poor homography.

**The static camera limitation** is fundamental. Each time the camera moves (pan, tilt, zoom), the relationship between pixels and pitch coordinates changes, invalidating your homography matrix. Professional systems like SkillCorner solve this by detecting pitch lines in every frame and continuously recomputing the homography — but that's a much harder problem. For your project, "static camera on a tall tripod" is both a requirement and a perfectly reasonable constraint that you document.

### What you'll have after this phase:
A function that converts any pixel coordinate to a pitch coordinate. You can transform all your tracking history positions and plot them on a mplsoccer pitch diagram to visually verify accuracy.

### Time estimate: 2-3 days (calibration tool + testing + refinement)

---

## Phase 6: Speed & Distance Calculation

### Prompt:

```
Build pipeline/speed_distance.py — calculate physical metrics
from pitch-coordinate tracking data.

Requirements:
- Input: tracking history from Phase 3 (now transformed to pitch
  coordinates via Phase 5)
  Dict[tracker_id, List[TrackPoint]] where TrackPoint now has
  pitch_x, pitch_y instead of pixel coordinates

- COORDINATE CONVERSION:
  StatsBomb coordinates (120x80) map to real meters:
    pitch_length = 105m → 1 x-unit = 105/120 = 0.875m
    pitch_width = 68m  → 1 y-unit = 68/80 = 0.85m
  Distance between two points:
    dx_meters = (x2-x1) * 0.875
    dy_meters = (y2-y1) * 0.85
    distance = sqrt(dx_meters² + dy_meters²)

- SMOOTHING (critical for noisy tracking data):
  Before calculating speed/distance, smooth the position data:
    - Apply Savitzky-Golay filter (window=7, polynomial_order=2)
      to x and y coordinates separately
    - This removes jitter from frame-to-frame detection noise
      while preserving real movement patterns
    - Without smoothing: a "stationary" player appears to
      vibrate ±0.5m per frame, accumulating ~2-3km of phantom
      distance over 90 minutes
    - With smoothing: phantom distance drops to <500m

- DISTANCE CALCULATION:
  For each tracked player:
    total_distance = sum of distances between consecutive
      smoothed positions
  Output per player:
    - total_distance_m (full match)
    - distance_first_half_m
    - distance_second_half_m
    - distance_per_5min: List[float]  # for distance timeline chart
  Typical values: outfield player = 9-13km per match

- SPEED CALCULATION:
  instantaneous_speed = distance_between_frames / (1/FPS)
  Convert to km/h: speed_kmh = speed_ms * 3.6
  For each player:
    - avg_speed_kmh (typically 4-7 km/h)
    - max_speed_kmh (typically 28-35 km/h for fast players)
    - speed_timeline: List[float]  # speed at each frame

- SPRINT DETECTION:
  Sprint = speed > 25.2 km/h (7 m/s) sustained for > 1 second
  High-speed running = speed > 19.8 km/h (5.5 m/s)
  For each player:
    - sprint_count
    - high_speed_running_distance_m
    - sprint_distance_m

- Output as PlayerPhysicals dataclass:
    tracker_id, team_id, total_distance_m, avg_speed_kmh,
    max_speed_kmh, sprint_count, high_speed_running_m,
    distance_per_5min, speed_timeline

- Validation:
  If any player shows > 15km total distance or max speed > 40 km/h,
  flag as likely tracking error (maybe identity switch causing
  a "teleport" that inflates distance)
```

### What this code does:

Now that you have real-world pitch positions for every player at every frame, you can calculate physical performance metrics — the same metrics that GPS vests measure, but derived from video.

**Distance** is conceptually simple: sum up the straight-line distance between where a player was in frame N and where they are in frame N+1, across all frames. At 25fps over 90 minutes, that's roughly 135,000 tiny distance segments per player. The sum gives you total distance covered.

**Smoothing is absolutely critical** and here's why: even with good tracking, a player standing perfectly still won't have identical pixel coordinates in every frame. Detection noise means they might be at (50.0, 30.0) in one frame and (50.2, 29.8) in the next. That 0.3-unit "movement" is noise, not real motion — but if you sum it up across 135,000 frames, it adds kilometers of phantom distance.

The **Savitzky-Golay filter** works by fitting a low-degree polynomial (quadratic in this case) to a sliding window of 7 consecutive positions, then using the polynomial's value at the center point as the smoothed position. This means: if a player is truly stationary, the polynomial is flat and the noise is removed. If they're accelerating, the polynomial captures the curve of acceleration. It's much smarter than a simple rolling average, which would lag behind during fast direction changes.

**Sprint detection** uses the standard thresholds from professional sports science: 25.2 km/h (7 m/s) for sprints and 19.8 km/h (5.5 m/s) for high-speed running. These aren't arbitrary — they're the numbers used by GPS providers like Catapult and STATSports. Using the same thresholds means your CV-derived metrics are directly comparable to GPS data, which is great for validation and for your capstone narrative.

**The validation check** catches a common tracking failure: identity switches cause "teleportation." If tracker #5 loses a player on the left side and re-assigns that ID to a different player on the right side, the data shows a 50-meter instant jump. This single frame could add 50 meters of false distance and show a 4,500 km/h "speed." The validation catches these by flagging impossible values.

### What you'll have after this phase:
Per-player physical stats (distance, speed, sprints) derived entirely from video. You can compare these against typical values from the literature (9-13km per player per match) to sanity-check accuracy.

### Time estimate: 1-2 days

---

## Phase 7: Narya Comparison Pipeline

### Prompt:

```
Build pipeline/narya_pipeline.py — a comparison pipeline using
the open-source Narya model to benchmark against our YOLO pipeline.

Context: Narya is an open-source computer vision project specifically
trained on soccer broadcast footage. It handles player detection,
tracking, and homography estimation in one package. We want to run
the same video through both our YOLO pipeline and Narya, then compare.

Requirements:
- Install narya: pip install narya
  (Note: Narya may have dependency conflicts — if so, run it in
  a separate virtual environment or separate Colab notebook)

- Create a function that processes the same video clip through Narya:
    1. Narya's homography estimation:
       It detects pitch lines and automatically computes the
       camera-to-pitch transformation per frame
       (this is the Mode B we flagged as a stretch goal)
    2. Narya's player detection and tracking
    3. Extract player positions in pitch coordinates

- Output the Narya results in the SAME format as our YOLO pipeline:
    Dict[tracker_id, List[TrackPoint]]  # pitch coordinates

- If Narya has compatibility issues or is no longer maintained,
  create a STUB that documents:
    - What Narya would provide
    - Its architecture (ResNet for homography, YOLO-based detection)
    - Why it's relevant as a comparison
    - Links to the paper and GitHub repo
  Then use SkillCorner open data as the comparison benchmark instead.

IMPORTANT: Narya was last actively developed in 2021 and may have
compatibility issues with newer Python/PyTorch versions. Don't
spend more than 2 hours debugging Narya installation — if it
doesn't work, pivot to the stub approach and use SkillCorner data
as ground truth instead.

The comparison itself will be built in Phase 10 (benchmarking).
```

### What this code does:

**Narya** was built by Paul Garnier and Theophane Gregoir as an academic project for generating tracking data from broadcast soccer footage. It bundles three CV tasks into one pipeline: homography estimation (finding where the pitch is in each frame), player detection, and player tracking. Its big advantage is that the homography model was specifically trained on soccer broadcasts, so it can handle camera pans and zooms that would break our manual calibration approach.

**Why include it:** For your capstone, having a three-way comparison is powerful: your YOLO pipeline vs. Narya vs. SkillCorner professional data. This shows you understand the landscape of approaches, evaluated alternatives, and can quantify the trade-offs. Even if Narya doesn't install cleanly (it's older code and may have dependency issues), documenting it and explaining why you chose your approach instead demonstrates technical maturity.

**The practical reality:** Narya was a research project, not a production tool. It may not run on current versions of PyTorch/TensorFlow. The codebase hasn't been updated since 2021-2022. That's fine — if it doesn't work, use SkillCorner open data as your comparison benchmark instead. The data comparison is what matters for your capstone, not which specific model generated it.

### What you'll have after this phase:
Either a working Narya pipeline producing tracking data from your video, or a well-documented stub explaining the model with SkillCorner data ready as the comparison target. Either way, you have your benchmarking data source.

### Time estimate: 1-2 days (capped — don't go down a Narya rabbit hole)

---

## Phase 8: Rules-Based Event Detection

### Prompt:

```
Build pipeline/event_detector.py — infer tactical events from
tracking data using spatial rules.

Requirements:
- Input: tracking data with pitch coordinates and team assignments
  Dict[tracker_id, List[TrackPoint with pitch_x, pitch_y, team_id]]
  Plus ball tracking data (if available)

EVENTS TO DETECT:

1. POSSESSION:
   - Ball "belongs to" the nearest player within 3.0 coordinate
     units (~2.6 meters)
   - When the nearest player switches team, record a
     possession_change event
   - Calculate: possession_pct per team
     (frames with possession / total frames)
   - When ball is not tracked (common!), interpolate between
     last known and next known ball position

2. PASSES (only when ball tracking is available):
   - Pass = ball near Player A → ball travels → ball near
     Player B (same team)
   - Complete pass: Player B is same team as Player A
   - Incomplete: opposition player is nearest when ball arrives
   - Record: passer_id, receiver_id, start_x, start_y,
     end_x, end_y, minute, second
   - Assign confidence: 0.0-1.0 based on how clearly the
     ball trajectory matches the pass pattern
   - NOTE: without reliable ball tracking, pass detection is
     ~60-70% accurate. Flag low-confidence passes.

3. SHOTS:
   - Ball is in attacking third (x > 80) AND ball moves
     rapidly toward goal (goal center at x=120, y=40)
   - OR: player in attacking third makes a shooting motion
     (rapid arm/body movement toward goal — hard to detect,
     so primarily use ball trajectory)
   - Record: shooter_id, x, y, minute, second, confidence

4. BALL RECOVERIES:
   - When possession_change occurs, the player who gains
     possession gets a "ball_recovery" event
   - Record: player_id, x, y, minute, second, team_id

5. HIGH PRESS DETECTION:
   - When the defending team has 3+ players in the attacking
     third (x > 80) while the opponent has the ball
   - Record: team_id, start_minute, end_minute, intensity
     (number of pressing players)

6. PHASE OF PLAY:
   - Track: "build_up" (ball in own third), "progression"
     (ball in middle third), "attack" (ball in final third)
   - Record time spent in each phase per team

- Every event must include:
    event_type, minute, second, tracker_id, team_id,
    x, y, end_x, end_y, confidence, source="cv_auto"

- Output: List[DetectedEvent] sorted by timestamp

IMPORTANT CAVEAT TO DOCUMENT:
Ball tracking from a single camera is unreliable (50-70% detection).
When ball is untracked, event detection degrades significantly.
Passes and shots are the most affected. Possession and pressing
are more robust since they primarily use player positions.
This is exactly why we supplement with manual tagging.
```

### What this code does:

This phase turns raw tracking data into the tactical events your dashboard displays. Instead of a human watching the match and tagging "pass from Player 7 to Player 10 at minute 23," the code infers events from movement patterns.

**Possession detection** is the most reliable automated event because it only requires knowing where the ball is and who's nearest. Even with imperfect ball tracking, you can estimate possession reasonably well — the ball is near the home team, then it's near the away team, that's a possession change.

**Pass detection** chains together three spatial observations across time: (1) ball is near Player A, (2) ball moves away from A, (3) ball arrives near Player B on the same team. Each of these observations can be noisy — the ball might not be detected for a few frames during flight, or Player B might not be the actual receiver if two teammates are close together. The confidence score reflects how cleanly all three conditions were met. A high-confidence pass has clear ball tracking throughout; a low-confidence one might be inferred from player positions alone.

**High press detection** is an interesting team-level metric that's actually easier to detect from tracking data than from manual tagging. A human tagger has to count how many players are in the attacking third while watching play — tedious and error-prone. But with tracking data, you literally count: "at this frame, how many away-team players have x > 80?" If it's 3 or more and the home team has the ball, that's a pressing moment.

**The fundamental limitation** is ball tracking. With a single camera, the ball is tiny (often <15 pixels), moves fast, and frequently overlaps with players or disappears behind them. A 50-70% ball detection rate means you're missing the ball for 30-50% of frames. During those gaps, you can't detect passes or shots. This is why the hybrid approach (CV for positions + manual tagging for events) is the right strategy, and why you document this limitation clearly in your capstone rather than pretending it doesn't exist.

### What you'll have after this phase:
A list of auto-detected events (possessions, passes, shots, ball recoveries, pressing moments) with confidence scores. These supplement your manual tags — the merger in Phase 9 combines both sources.

### Time estimate: 3-4 days

---

## Phase 9: Kloppy Integration — CV Output to Unified Model

### Prompt:

```
Build data_layer/cv_to_kloppy.py — convert our CV pipeline output
into Kloppy's standardized data model.

This is the integration layer that makes our CV pipeline a
first-class data source alongside StatsBomb, SkillCorner, and Metrica.

Requirements:

1. TRACKING DATA CONVERTER:
   - Take our tracking history:
       Dict[tracker_id, List[TrackPoint(frame, pitch_x, pitch_y, team_id)]]
   - Convert to a Kloppy TrackingDataset object
   - Map our coordinate system to Kloppy's coordinate system
     (Kloppy handles coordinate normalization internally)
   - Include team assignment and ball position

2. EVENT DATA CONVERTER:
   - Take our detected events: List[DetectedEvent]
   - Convert to Kloppy EventDataset
   - Map our event_types to Kloppy's standardized event types:
       our "pass" → kloppy PassEvent
       our "shot" → kloppy ShotEvent
       our "ball_recovery" → kloppy RecoveryEvent
       our "possession_change" → appropriate Kloppy event
   - Preserve our confidence score as a custom qualifier

3. MANUAL TAG CONVERTER (data_layer/manual_tag_loader.py):
   - Take manually tagged CSV (from FC Python tagger or custom):
       minute, second, player, team, event_type, x, y, end_x, end_y,
       body_part, outcome
   - Convert to Kloppy EventDataset
   - Map custom event_type strings to Kloppy event classes

4. MERGER (data_layer/merger.py):
   - Take multiple Kloppy datasets (CV events + manual events)
   - Merge them with deduplication logic:
       If two events of same type occur within 3 seconds AND
       within 5 coordinate units → likely same event → keep
       the manual one (higher quality)
   - Add source metadata: "cv_auto", "manual", "statsbomb", etc.
   - Output: single merged Kloppy EventDataset

5. EXPORTER (data_layer/exporter.py):
   - Take final merged Kloppy dataset
   - Export to DataFrames using kloppy's .to_df() method
   - Also export CSVs for the dashboard:
       tracking_data.csv  (positions per frame)
       events.csv         (all events)
       player_summary.csv (aggregated stats)
   - Export match_metadata.json

Include a test that:
  1. Loads StatsBomb data via Kloppy
  2. Loads our CV output via the converter
  3. Shows both produce DataFrames with the same column structure
  4. Merges them and prints the combined event count
```

### What this code does:

This is the architectural heart of your project. It's what makes your system "source-agnostic" — your dashboard doesn't know or care whether data came from StatsBomb, SkillCorner, your CV pipeline, or manual tagging. Everything flows through Kloppy's unified model.

**The CV-to-Kloppy converter** translates your pipeline's custom data structures into Kloppy's standardized classes. Kloppy has well-defined Python classes for every soccer event (PassEvent, ShotEvent, etc.) with properties like coordinates, player references, team references, and timestamps. By converting your CV output into these classes, you gain access to Kloppy's entire ecosystem of tools — its coordinate normalization, its export functions, its compatibility with mplsoccer and other visualization libraries.

**The merger** is where the hybrid approach comes together. Your CV pipeline detects 150 passes with varying confidence. Your manual tagging captures 50 key passes with perfect detail. The merger combines them: the 40 passes that both sources detected get resolved in favor of the manual version (which has body part, pass type, and confirmed outcome). The 110 CV-only passes are included with their confidence scores. The 10 manual-only passes (ones the CV missed) are added. Result: 160 total passes, richer and more accurate than either source alone.

**The exporter** converts the merged Kloppy dataset into the CSV format your dashboard expects. Because you're using Kloppy's `.to_df()` method, you get clean DataFrames with standardized column names. This means if you later want to swap in Opta data or TRACAB data or any other provider Kloppy supports, your dashboard doesn't change at all.

**Why this architecture matters for your capstone:** This is data engineering at its best — a clean pipeline with well-defined interfaces between components. Each piece can be tested, replaced, or upgraded independently. This is the kind of architecture that gets strong marks in capstone evaluations because it shows systems thinking, not just coding ability.

### What you'll have after this phase:
A complete data pipeline: any source → Kloppy → merged dataset → dashboard CSVs. You can demonstrate loading 5 different data sources through the same interface.

### Time estimate: 2-3 days

---

## Phase 10: Benchmarking & Accuracy Report

### Prompt:

```
Build benchmarks/accuracy_report.py — compare our CV pipeline
output against professional ground truth data.

Requirements:

1. TRACKING ACCURACY (our CV vs SkillCorner):
   - Load SkillCorner open data for one match via Kloppy
   - Load our CV pipeline output for the same or similar footage
   - If we can't process the exact same match (we don't have the
     broadcast video), compare DISTRIBUTION STATISTICS instead:
     a) Average players detected per frame
        (SkillCorner: ~14 from broadcast. Ours: ~18-22 from
        wide-angle static camera — we should detect more)
     b) Tracking persistence: average track length in frames
        before identity switch
     c) Position distribution: do our heat maps have similar
        spatial patterns?
   - Report: "Our pipeline detects X players/frame vs
     SkillCorner's Y players/frame"

2. PHYSICAL METRICS ACCURACY:
   - Compare our speed/distance calculations against:
     a) Published averages from sports science literature:
        - Total distance: 9-13 km per outfield player
        - Max speed: 28-35 km/h for fast players
        - Sprint count: 20-60 per match
        - High-speed running: 800-1200m per match
     b) If GPS data available from the team: direct comparison
   - Report: per-player metrics with flags for out-of-range values

3. EVENT DETECTION ACCURACY:
   - Compare CV-detected events against manual tags for the
     same match (the match you manually tagged):
     a) Precision: of events we detected, what % were real?
     b) Recall: of events that actually happened, what % did we catch?
     c) F1 score: harmonic mean of precision and recall
   - Break down by event type:
     - Passes: expect precision ~65%, recall ~55%
     - Shots: expect precision ~80%, recall ~70%
     - Possession: expect ~80% agreement with manual assessment
     - Ball recoveries: expect precision ~60%, recall ~50%

4. NARYA COMPARISON (if Narya pipeline worked):
   - Same metrics comparing Narya output vs our YOLO output
   - Highlight: where does each approach do better?
     (Narya may handle camera movement better; our pipeline
     may detect more players with static camera)

5. GENERATE VISUAL REPORT:
   - Create a summary notebook or HTML report with:
     a) Side-by-side heat maps: our data vs SkillCorner
     b) Speed distribution histograms
     c) Event detection confusion matrix
     d) Table of precision/recall/F1 per event type
     e) Key findings and limitations

- Save report as benchmarks/accuracy_report.html and
  benchmarks/accuracy_data.json (raw numbers for dashboard)
```

### What this code does:

This is where you quantify exactly how good (and how limited) your pipeline is. Instead of vaguely claiming "it works pretty well," you produce specific numbers: "our pipeline detects 20.3 players per frame vs SkillCorner's 14.2, achieves 67% precision on pass detection, and produces total distance figures within 12% of published averages."

**Precision vs. Recall** are the two fundamental metrics for evaluating any detection system. Precision answers "when we say it's a pass, how often are we right?" — 65% means 35% of our detected passes are false positives (they weren't actually passes). Recall answers "of all the real passes in the match, how many did we find?" — 55% means we missed 45% of passes. These numbers tell you exactly where the system is strong and where it needs human supplementation.

**F1 score** is the harmonic mean of precision and recall, giving a single number that balances both. A system with 90% precision but 10% recall (very few detections, but almost all correct) gets an F1 of 18%. A system with 60% precision and 60% recall gets F1 of 60%. This prevents gaming one metric at the expense of the other.

**The comparison approach** is clever: you don't need the exact same match processed by both systems. You can compare statistical distributions — "our average players per frame is X vs SkillCorner's Y" and "our distance distribution peaks at 10.5km vs published averages of 10-11km." This gives directional evidence of accuracy without requiring identical footage.

### What you'll have after this phase:
A professional-quality accuracy report with specific metrics, visualizations, and honest assessment of limitations. This is capstone gold — evaluators love seeing honest, quantified self-assessment rather than hand-waving.

### Time estimate: 2-3 days

---

## Phase 11: Main Pipeline Orchestrator

### Prompt:

```
Build main.py — the orchestrator that runs the complete pipeline.

Requirements:
- Accept command line arguments:
  --video: path to match video file
  --match_id: unique match identifier
  --calibration: path to homography calibration JSON
  --output_dir: where to save all outputs
  --home_team: home team name
  --away_team: away team name
  --period: 1, 2, or "full"
  --manual_tags: optional path to manual event CSV
  --statsbomb_match: optional StatsBomb match ID to merge
  --visualize: output annotated debug video
  --skip_events: skip event detection (just tracking)
  --skip_narya: skip Narya comparison

- Pipeline execution order:
  1. Load video, calibration, and any external data via Kloppy
  2. Phase 2-4: For each frame:
     a. YOLO detection
     b. ByteTrack tracking
     c. Team classification
     d. Homography transform to pitch coordinates
     e. Store tracking data
     Progress bar: "Processing frames: 45,000/135,000 [33%]"
  3. Phase 6: Calculate speed/distance from tracking history
  4. Phase 8: Run event detection
  5. Phase 7: (Optional) Run Narya for comparison
  6. Phase 9: Convert all outputs to Kloppy format
  7. Phase 9: Merge CV events + manual tags + external data
  8. Phase 9: Export final CSVs and match metadata
  9. Phase 10: (Optional) Run accuracy benchmarks

- Performance logging:
  - Total processing time
  - Frames per second achieved
  - GPU memory usage
  - Players detected per frame (avg, min, max)
  - Events detected by type
  - Identity switches detected

- Error handling:
  - If one frame fails, log the error and skip it
  - If ball detection fails for >50% of frames, warn that
    event detection will be unreliable
  - If <15 players detected on average, warn about detection
    quality

- Example usage:
  python main.py \
    --video match.mp4 \
    --match_id "U18_2026_02_22" \
    --calibration calibration.json \
    --output_dir ./output \
    --home_team "FC Youth" \
    --away_team "City Academy" \
    --manual_tags manual_events.csv \
    --period full

- Estimated time: 90-minute match at 25fps = ~135,000 frames
  On Colab T4 GPU: ~45-60 minutes
  On Colab V100 GPU: ~20-30 minutes
```

### What this code does:

This ties everything together into one command. It's the "run the whole thing" script that processes a video end-to-end and produces dashboard-ready outputs. You give it a video file and get back CSVs.

The execution order is important — each phase depends on the previous one. Detection must happen before tracking (can't track what you haven't detected), tracking before classification (can't classify untracked objects), and all of those before homography (no point transforming coordinates for untracked players).

The optional Kloppy merge at the end is where the hybrid approach comes together. If you pass `--manual_tags`, those get merged with CV-detected events. If you pass `--statsbomb_match`, that professional data gets loaded alongside everything else. Your dashboard receives one clean, merged dataset regardless of how many sources contributed.

### What you'll have after this phase:
A one-command pipeline: video in, dashboard data out. Run it on any match you film.

### Time estimate: 1-2 days

---

## Phase 12: Google Colab Notebook

### Prompt:

```
Create notebooks/03_run_pipeline.ipynb — a Google Colab notebook
that runs the full pipeline with step-by-step cells.

Requirements:
1. SETUP CELL:
   - Install all dependencies
   - Mount Google Drive for video files and output
   - Clone the project repository
   - Verify GPU is available (Runtime > Change runtime type > GPU)

2. UPLOAD / SELECT VIDEO CELL:
   - Option A: Upload video from local machine
   - Option B: Select from Google Drive path
   - Display first frame and video info (resolution, FPS, duration)

3. CALIBRATION CELL:
   - Display a frame with matplotlib
   - Interactive click handler: user clicks pitch landmarks
   - Prompt for corresponding pitch coordinates
   - Compute and validate homography
   - Save calibration JSON
   - Show transformation error for each reference point

4. RUN PIPELINE CELL:
   - Execute main.py with appropriate arguments
   - Show progress bar
   - Display processing stats when complete

5. RESULTS PREVIEW CELLS:
   - Show annotated frame with team-colored bounding boxes
   - Show one player's heat map (using mplsoccer)
   - Show team average positions (formation diagram)
   - Show detected events summary table
   - Show speed/distance summary table

6. COMPARISON CELL (if SkillCorner data loaded):
   - Side-by-side our heat map vs SkillCorner heat map
   - Stats comparison table

7. EXPORT CELL:
   - Copy all CSVs to Google Drive
   - Generate download links
   - Print: "Pipeline complete! Files saved to Drive."

Include markdown explanations before every cell so someone
who has never used Colab can follow along.
```

### What you'll have after this phase:
A shareable Colab notebook that anyone can use to process their own match footage. This is a powerful capstone deliverable — evaluators can actually run your pipeline themselves.

### Time estimate: 1-2 days

---

## Complete Timeline Summary

### Week 1: Foundation + Detection (Days 1-7)
| Day | Task | Phase | Deliverable |
|---|---|---|---|
| 1-2 | Set up project, install Kloppy, load open data | Phase 0 | Working data loaders for StatsBomb + SkillCorner |
| 3-4 | Build exploration notebooks with mplsoccer | Phase 1 | Heat maps, shot maps, pass maps from open data |
| 5 | Build YOLO detector | Phase 2 | Annotated frame showing detected players/ball |
| 6 | Build ByteTrack tracker | Phase 3 | Tracked players with persistent IDs across 200 frames |
| 7 | Build team classifier | Phase 4 | Team-colored bounding boxes on test frame |

### Week 2: Core Pipeline (Days 8-14)
| Day | Task | Phase | Deliverable |
|---|---|---|---|
| 8-10 | Build homography + calibration tool | Phase 5 | Pixel-to-pitch transformation working, validated |
| 11-12 | Build speed/distance calculator | Phase 6 | Per-player physical stats with validation |
| 13-14 | **Film match this weekend with static tripod** | — | Raw video footage for pipeline processing |

### Week 3: Events + Integration (Days 15-21)
| Day | Task | Phase | Deliverable |
|---|---|---|---|
| 15-16 | Build Narya comparison (or stub + SkillCorner) | Phase 7 | Comparison data source ready |
| 17-19 | Build rules-based event detection | Phase 8 | Auto-detected passes, shots, possessions |
| 20-21 | Build Kloppy integration + merger + exporter | Phase 9 | All sources merged, dashboard CSVs exported |

### Week 4: Orchestration + Benchmarking (Days 22-28)
| Day | Task | Phase | Deliverable |
|---|---|---|---|
| 22-23 | Build main.py orchestrator | Phase 11 | One-command pipeline: video → CSVs |
| 24-25 | Run pipeline on filmed match footage | — | Real match data through full pipeline |
| 26-27 | Build accuracy report + benchmarks | Phase 10 | Quantified accuracy vs SkillCorner/literature |
| 28 | Build Colab notebook | Phase 12 | Shareable pipeline anyone can run |

### Week 5: Polish + Documentation (Days 29-35)
| Day | Task | Deliverable |
|---|---|---|
| 29-30 | Tune thresholds based on benchmark results | Improved accuracy metrics |
| 31-32 | Connect pipeline outputs to dashboard | Dashboard showing real match data |
| 33-34 | Write README, document architecture | Professional project documentation |
| 35 | Final testing and capstone preparation | Complete, polished deliverable |

---

## Expected Outputs & Dashboard Mapping

| Pipeline Output | Dashboard Visualization | Source | Accuracy |
|---|---|---|---|
| Tracking positions | Heat maps | CV pipeline | ~85-90% |
| Tracking positions | Formation / avg positions | CV pipeline | ~85-90% |
| Speed/distance | Physical performance charts | CV pipeline | ~75-85% |
| Sprint data | Sprint count / high-speed running | CV pipeline | ~70-80% |
| Detected passes | Pass maps (merged with manual) | CV + manual | ~70-80% |
| Detected shots | Shot map with xG (merged with manual) | CV + manual | ~80-85% |
| Possession | Possession timeline | CV pipeline | ~75-85% |
| Ball recoveries | Defensive action map | CV + manual | ~65-75% |
| Pressing detection | Press intensity timeline | CV pipeline | ~70-80% |
| StatsBomb events | All visualizations (development data) | Kloppy | 100% (professional) |
| SkillCorner tracking | Heat maps, formations (benchmark) | Kloppy | ~95% (professional) |

---

## Key Differences From v1

| Aspect | v1 (From Scratch) | v2 (PySport Integrated) |
|---|---|---|
| Schema/translation | Custom-built | Kloppy (industry standard) |
| Development data | None until you film | StatsBomb + SkillCorner immediately |
| Pitch visualization | Custom matplotlib | mplsoccer (purpose-built) |
| Benchmarking | Compare vs Metrica only | Compare vs SkillCorner + Narya + literature |
| Dashboard data flow | Custom CSV format | Kloppy DataFrames → CSV |
| Capstone narrative | "I built a CV pipeline" | "I built a CV pipeline that integrates with the PySport ecosystem" |
| Community credibility | Standalone project | Uses tools recognized by professional analysts |
| Maintenance | All your responsibility | Core data layer maintained by PySport community |

---

## Tips for Working with Claude Code

1. **Prompt one phase at a time.** Build Phase 0, verify it works, then Phase 1. Don't try to build everything in one session.

2. **Start with Kloppy + open data (Phase 0-1) before any CV work.** Getting data flowing through mplsoccer visualizations first means you always have working demos even if CV phases hit problems.

3. **Share error messages.** When code breaks, paste the full traceback. Claude Code is excellent at debugging Python dependency issues, especially the kind you'll encounter with Kloppy + YOLO + Narya.

4. **Test on 30-second clips first.** Don't run the full 90-minute pipeline until each phase works on a short clip. Processing 750 frames takes seconds; processing 135,000 takes an hour.

5. **Keep a threshold tuning log.** Every time you change a detection confidence, tracking persistence, or event detection threshold, note what changed and why. This becomes part of your capstone methodology section.

6. **Use SkillCorner data early and often.** It's free, professionally collected broadcast tracking data. Build your entire dashboard against it first, then swap in your own CV data later.

7. **Don't spend more than 2 hours on Narya.** If it doesn't install cleanly, use the stub approach and move on. The comparison with SkillCorner data is more valuable for your capstone anyway.

8. **Film your match from as high as possible.** Height > camera quality. A phone on a 3-meter pole beats a 4K camera at ground level. Bring a tall tripod or clamp to a railing.
