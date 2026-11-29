# Semi-Autonomous Weeding Robot

A weed-detection and precision-elimination agricultural robot. Two operational generations in one repository:

1. **Project-RIPRA / Weed_Detection** — original gantry on rails: camera detects weeds, gantry moves in X/Y, laser fires at fixed Z.
2. **Navigation/ & weed_detection_bot/** — current design: an autonomous wheeled **rover** that navigates crop furrows using edge vision (YOLOv8 + MaixSense-A075V 3D Depth camera), executes Boustrophedon serpentine field coverage, and eliminates weeds with a co-axial rotating turret (mechanical grinder / thermal flame).

- **Live Web Dashboard / Demo**: [https://semi-autonomous-weeding-robot.vercel.app/](https://semi-autonomous-weeding-robot.vercel.app/)
- **Hugging Face Models & Benchmarks**: [bayazidhs04/semi-autonomous-weeding-robot-models](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models)

---

## 🎥 Live System & Field Demo Videos

- **Hardware & Field Demo (2026-11-28)**: [hardware_field_demo_2026_11_28.mp4](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models/resolve/main/proof_videos/hardware_field_demo_2026_11_28.mp4)
- **System Screen Recording (2026-11-29)**: [system_screen_recording_2026_11_29.mp4](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models/resolve/main/proof_videos/system_screen_recording_2026_11_29.mp4)
- **Field Video Evaluation (`yolo26n` vs `yolo26s`, side-by-side)**: [comparison_yolo26n_vs_yolo26s.mp4](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models/resolve/main/proof_videos/comparison_yolo26n_vs_yolo26s.mp4)

### Model Benchmarks & Evaluation Graphs

![Unseen Test Set Accuracy](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models/resolve/main/charts/accuracy_comparison.png)
![Runtime Benchmark](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models/resolve/main/charts/runtime_benchmark.png)
![Field Video Evaluation](https://huggingface.co/bayazidhs04/semi-autonomous-weeding-robot-models/resolve/main/charts/field_video_eval.png)

---

## 📱 End-to-End Workflow: Zero-Effort Phone Photo to Autonomous Execution

```
[Farmer snaps 1 photo on Phone]  ──► (No corner selection needed!)
         │
         ▼ (HTTP POST /image to Pi over Wi-Fi Hotspot)
[Raspberry Pi 5 Onboard Pipeline]
         ├──► 1. Automatic Field Boundary Detection (ExG + minAreaRect Contour)
         │       - Detects field boundary polygon automatically
         │       - Computes Homography & warps to 2D Top-Down Bird's-Eye-View (BEV)
         │
         ├──► 2. Crop Row Segmentation & Regularization
         │       - Identifies crop ridges vs. furrows using ExG projection
         │
         ├──► 3. Phone User Selects Start & End Points (2 Clicks)
         │       - User clicks Start Point (e.g. Row 1, Furrow 1) and End Point on phone
         │       - Pi generates optimal Boustrophedon serpentine route between them
         │
         ├──► 4. Live 3D Real-Time Furrow Guidance (MaixSense-A075V Depth @ 30°)
         │       - Slices crop walls (>60mm elevation) to center rover (±25mm error)
         │       - Automatically detects row ends (<520mm wall) for corner U-turns
         │
         ├──► 5. Edge AI Weed Targeting (YOLOv8 best.pt)
         │       - Pinpoints stem base (X_ground, Y_fwd) in 3D ground coordinates
         │       - Groups targets into 30mm forward bands sorted by minimum turret slew
         │
         ├──► 6. Passive Bad-Chili Surveillance
         │       - Checks side canopy for chlorosis/necrosis; auto-records 3s MP4 clips
         │
         ├──► 7. Live FastAPI Feeds → Phone App Display
         │       - /video_feed : Live camera stream + weed targets + cut points
         │       - /map_feed   : Live top-down field map with rover position & weeds
         │       - /cut_plan   : JSON telemetry (heading, turret angle, cut queue)
         │
         ▼ (UART Serial /dev/ttyUSB0 @ 115200)
[ESP32 Motor & Turret Controller]
         ├── 8-Way Rover Drive : 0° (Fwd), 45°/315° (Steer), 90°/270° (U-Turn Pivot), 180° (Rev)
         ├── Cylinder Turret   : Rotates MG996R sector gear (-35° to +35°) over weed stem base
         └── Dual Relay Board  : Relay 1 (Grinder Motor) / Relay 2 (Thermal Flame Valve)
```

### Detailed Step-by-Step Execution

#### Step 1: 1-Click Photo Upload (No Manual Corner Selection)
1. **Snap Field Photo**: The farmer simply points their phone camera at the field from the edge and takes a photo in the app (`android_app/`).
2. **Instant Upload to Pi**: The phone uploads the raw image directly to the Raspberry Pi over the Wi-Fi hotspot (`POST /image`).
3. **Automatic Pi-Side Field Boundary Detection**:
   * The Pi calculates the Excess Green vegetation index (`ExG = 2G - R - B`) and Otsu thresholding.
   * `cv2.findContours` + `cv2.minAreaRect` automatically identifies the bounding boundary of the planted field.
   * Sorts the contour corners into Top-Left, Top-Right, Bottom-Right, Bottom-Left automatically — **zero manual corner-clicking required**.
4. **Automatic BEV Homography**: The Pi runs `cv2.warpPerspective` to flatten the angled photo into a calibrated top-down Bird's-Eye-View (BEV) map.

#### Step 2: 2-Tap Waypoint Selection (Start Point & End Point)
1. **Interactive Tap on Phone**: The phone displays the top-down field map generated by the Pi.
2. **User Clicks Only 2 Points**:
   * **Start Point**: Where the rover is placed (e.g. entrance of Row 1).
   * **End Point**: Where the mission should finish (e.g. exit of Row 8).
3. **Boustrophedon Serpentine Path Generation**:
   * The Pi's path planner connects the Start and End points across all intermediate crop rows.
   * Calculates row-end turn waypoints, headland margins, and traversal direction sequence (+Y then -Y).

#### Step 3: Autonomous Furrow Navigation & Corner Turns (MaixSense-A075V)
1. **Real-Time 3D Depth Ridge Slicing**:
   * The onboard MaixSense-A075V camera (mounted at $20\text{ cm}$ height, angled $30^\circ$ downward) delivers $320 \times 240$ millimeter depth data.
   * Crop ridges stand $>60\text{ mm}$ above the furrow soil. The Pi calculates steering offset:
     $$\text{steer\_error} = \text{dist}_{\text{left\_wall}} - \text{dist}_{\text{right\_wall}}$$
2. **8-Way Discrete ESP32 Commands**:
   * Centered ($|\text{error}| \le 25\text{ mm}$) $\implies \mathbf{0^\circ}$ (Forward straight).
   * Drifting left ($\text{error} < -25\text{ mm}$) $\implies \mathbf{45^\circ}$ (Veer right).
   * Drifting right ($\text{error} > +25\text{ mm}$) $\implies \mathbf{315^\circ}$ (Veer left).
3. **Automatic Headland U-Turns**:
   * When crop walls terminate ahead ($\text{max\_wall\_y} < 520\text{ mm}$), the Pi detects row-end.
   * Executes a slip-free U-turn: $\mathbf{90^\circ}$ (Pivot Right) on odd rows or $\mathbf{270^\circ}$ (Pivot Left) on even rows, drives across the headland to the next row, aligns into the furrow, and continues until reaching the designated **End Point**.

#### Step 4: YOLOv8 Weed Detection & Prioritization
1. **Trained YOLOv8 Weights (`best.pt`)**: Detects weed instances at 12–18 FPS directly on the Pi.
2. **$30^\circ$ Stem Base Geometry**: Converts pixel coordinates $[x_1, y_1, x_2, y_2]$ and depth $D$ into ground millimeters:
   $$X_{\text{ground}} = \frac{(u - 160) \cdot D}{280}, \quad Y_{\text{fwd}} = D \cos(30^\circ) - Y_c \sin(30^\circ)$$
3. **Monotonic Priority Queue ("Which to Cut First")**:
   * Weeds are grouped into $30\text{ mm}$ forward distance bands.
   * The rover visits the closest band first, sweeping the cylinder turret with minimum rotation slew before driving forward to the next band.

#### Step 5: Passive Crop Health Surveillance (Bad-Chili Detection)
1. **3D Crop Ridge Isolation**: The scanner inspects elevated side foliage ($|X| > 80\text{ mm}, Z > 80\text{ mm}$) outside weed bounding boxes.
2. **Chlorosis/Necrosis Ratio**: Fast HSV color ratio checks for yellowing mosaic virus or brown blight.
3. **Evidence Video Recording**: When unhealthy foliage is spotted ($>28\%$ bad ratio), the Pi automatically extracts the last 3 seconds from its rolling frame buffer and saves an MP4 video clip + JPG snapshot into `bad_chilli_clips/` while pinning a warning marker on the live map.

#### Step 6: Rover Actuation & Cutting Execution (ESP32)
1. **Approach**: The rover drives forward until $\text{drive\_to\_cut} \le 15\text{ mm}$ (weed stem directly under the tool ring).
2. **Aim Turret**: The Pi commands `TURRET <deg>`, rotating the MG996R sector gear to center the tool directly over the stem base.
3. **Eliminate**: The Pi sends `CUT <GRINDER|FLAME> <duration_ms>`, triggering Relay 1 (high-speed rotary grinder) or Relay 2 (thermal flame valve) to destroy the weed without damaging crop roots.
4. **Resume**: The rover immediately rotates to the next weed in the same band, or drives forward along the planned Boustrophedon route until reaching the **End Point**.

---

## Demo videos

| Video / Demo | What it shows |
|--------------|---------------|
| [test_video.mp4](weed_detection_bot/videos/test_video.mp4) | Real-world field camera weed detection test run with YOLOv8 |
| [rover_weeding_anim.mp4](Navigation/sim/rover_weeding_anim.mp4) | Blender 3D animation of the rover weeding a field |
| [field_sim_mission.mp4](Navigation/sim/field_sim_mission.mp4) | Full autonomous mission in the Python field simulator: the rover drives the rows, scans with its virtual camera, aims the gimbal and fires the laser at every weed (minimap below shows live position) |

### Weed Detection Field Test
![Weed Detection Demo](weed_detection_bot/videos/weed_detection_demo.gif)

*Preview from `weed_detection_bot/videos/test_video.mp4` evaluated with YOLOv8 model.*

![Field simulator mission](Navigation/sim/field_sim_mission_thumb.png)

## Repo layout

```
Navigation/            the rover (current focus)
├── src/
│   ├── state_machine.py     IDLE→FORWARD→STOP→SCAN→AIM→FIRE loop
│   ├── row_navigator.py     row-following, row-end turns, serpentine coverage
│   ├── rover_motors.py      DC motor control via ESP32 serial
│   ├── servo_gimbal.py      pan-tilt servo aiming (real + simulator)
│   ├── ultrasonic.py        VL53L0X / HC-SR04 distance readings
│   ├── esp32_bridge.py      serial protocol Pi ↔ ESP32
│   └── field_simulator.py   virtual field: soil, crop rows, weeds, ToF, camera
├── esp32_firmware/          firmware for the ESP32 motor/servo driver
├── sim/                     virtual-field runner, Blender scene, videos
│   ├── run_field_sim.py     run a full mission headless / live / recorded
│   ├── build_field_scene.py Blender 3D field + rover scene
│   └── rover_weeding_anim.mp4, field_sim_mission.mp4
├── rover_config.yaml        pins, speeds, thresholds, serial port
└── ROADMAP.md               architecture shift, budget, week plan

Weed_Detection/         detection pipeline + laser control (reused by the rover)
weed_detection_bot/     autonomous edge AI + cloud retraining weed detection bot (YOLOv8 + Pi 5 + ESP32)
Project-RIPRA/          original gantry-era project material
case_study/             supporting case study material
```

## FreeCAD simulation (real CAD rover + field)

`Navigation/sim/freecad_field_sim.py` builds the mission in **FreeCAD** using
the real chassis model from `weed_robot_chassis.FCStd` (scaled mm -> m):

* 6 x 8 m field, 9 crop rows of plants, 27 weeds
* the rover: 33 real CAD parts (TT gearboxes, DC motors, 4 wheels, bridges)
* the boustrophedon coverage path in red
* the rover drives the rows, spinning its wheels and firing the laser at
  every weed it passes

```bash
# inside FreeCAD (GUI) - build + animate + save frames
freecad                                  # then in the Python console:
#   import sys; sys.path.append("<repo>/Navigation/sim")
#   import freecad_field_sim as sim; sim.build_scene_and_animate()

# headless (geometry only)
./FreeCAD.AppImage --console Navigation/sim/freecad_field_sim.py
```

Video: `Navigation/sim/freecad_weeding_mission.mp4` (180 frames, top view).

## Run the virtual mission (no hardware needed)

```bash
# headless mission + recorded video (rover camera view on top, minimap below)
python3 Navigation/sim/run_field_sim.py --record Navigation/sim/field_sim_mission.mp4

# live OpenCV view ('q' to quit)
python3 Navigation/sim/run_field_sim.py --view

# different field layout
python3 Navigation/sim/run_field_sim.py --seed 7
```

The simulator wires the real `RoverStateMachine` into a virtual 3x2 m field,
so the exact code that will run on the rover is what gets exercised here.

## Hardware stack

```
MaixSense-A075V (20cm, 30° down) ─── USB ───► Raspberry Pi 5
                                               ├── YOLOv8 weed detection (best.pt)
                                               ├── 3D BEV furrow tracking & headland corners
                                               ├── Passive chili canopy health scanner
                                               ├── Boustrophedon map generator
                                               ├── FastAPI server → /video_feed /map_feed /cut_plan
                                               └── ESP32 (Serial /dev/ttyUSB0 @ 115200)
                                                         ├── 8-way direction: 0/45/90/135/180/225/270/315°
                                                         ├── Turret yaw servo (MG996R, 120° sector gear)
                                                         └── Relay 1: Grinder motor / Relay 2: Flame valve
```

| File | Purpose |
|------|---------|
| [`weed_detection_bot/pi_brain/pi_boustrophedon_brain.py`](weed_detection_bot/pi_brain/pi_boustrophedon_brain.py) | Main Pi runtime — weed targeting, navigation, canopy scanner, map server |
| [`weed_detection_bot/video_test.py`](weed_detection_bot/video_test.py) | Offline YOLOv8 test on `test_video.mp4` |
| [`weed_detection_bot/yolo_models/best.pt`](weed_detection_bot/yolo_models/best.pt) | Your trained YOLOv8 weed detection weights |
| [`weed_detection_bot/yolo_models/smartweeder_best.pt`](weed_detection_bot/yolo_models/smartweeder_best.pt) | Upstream SmartWeeder weights (alternate) |
| [`weed_detection_bot/esp32_code/allmotor_control.ino`](weed_detection_bot/esp32_code/allmotor_control.ino) | ESP32 firmware — servo, relay, serial command parser |
| [`weed_detection_bot/pi5_code/raspberry_pi_prog.py`](weed_detection_bot/pi5_code/raspberry_pi_prog.py) | Standalone Pi detection + GPIO runner (no MaixSense) |
| [`weed_detection_bot/cloud_trainer/app.py`](weed_detection_bot/cloud_trainer/app.py) | Streamlit annotation & Kaggle retraining pipeline |
| [`urdf/weed_laser_robot.urdf.xacro`](urdf/weed_laser_robot.urdf.xacro) | Full rover URDF: chassis + 4 wheels + turret + MaixSense + Gazebo plugins |

### Run the Pi Brain (on Raspberry Pi)

```bash
cd weed_detection_bot/pi_brain
pip install ultralytics fastapi uvicorn opencv-python-headless requests numpy
python3 pi_boustrophedon_brain.py
# Then open on phone: http://<pi-ip>:8080/video_feed   (live detections)
#                     http://<pi-ip>:8080/map_feed      (boustrophedon map)
#                     http://<pi-ip>:8080/cut_plan      (JSON: weed queue & ESP32 heading)
```

### Run offline video test (no Pi needed)

```bash
cd weed_detection_bot
python3 video_test.py
# Output: runs/weed_v1/video_test/detected_video.mp4
```

### ROS 2 / Gazebo Simulation

```bash
# Check turret + MaixSense joints in RViz2
ros2 launch urdf_tutorial display.launch.py model:=urdf/weed_laser_robot.urdf.xacro
```

See [Navigation/ROADMAP.md](Navigation/ROADMAP.md) for the full plan and
[Navigation/sim/README.md](Navigation/sim/README.md) for simulator details.
