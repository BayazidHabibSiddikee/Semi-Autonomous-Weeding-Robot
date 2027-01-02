# Engineering career

Open **Farm goals → Engineering lab** in the 3D farm, or **Farm path →
Engineering lab** in the lightweight farm. The lab is optional and certificates
are earned in order. Existing careers keep their progress and can enter at their
current farm level.

| Stage | Farm level | Exercise |
| --- | --- | --- |
| Drivetrain tuning | 2 | Choose torque within the traction limit. |
| Battery budgeting | 2 | Allocate tool runtime while keeping a reserve. |
| Sensor calibration | 3 | Balance detections and crop false alarms. |
| Robot control sequence | 3 | Select the drive, scan, work and stop order. |
| ML validation | 4 | Deploy a rover, tune on calibration samples and pass a separate test set. |

Each certificate grants coins once. Completing battery budgeting reduces the
simulated rover motion energy used for field work by 10%. After ML validation,
the lab can scan the current plots with the saved threshold and show hits,
misses and false alarms.

The lab uses deterministic synthetic samples and a simplified motion model.
Its scan is not a real camera prediction, hardware calibration or model training.
The separate Model Lab and learning library provide the workflows for evaluating
external models. Save data stores the accepted settings with the farm career.

Stage definitions live in `godot-farm/engineering_stages.json`. The Godot and
lightweight implementations validate the same settings and rewards. Run the
GitHub **AgriFarma game checks** and **Pages release candidate** workflows after
changing the stages. Export a new Godot web pack when changing Godot resources.
