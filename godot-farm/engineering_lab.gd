extends RefCounted
## Deterministic game exercises. Model validation uses separate calibration/test samples.

const SEQUENCES := ["Drive → Stop","Drive → Scan → Stop","Drive → Scan → Work → Stop","Work → Drive → Scan → Stop"]
const FAULT_POLICIES := ["Drive → Work → Scan → Stop","Drive → Scan → Work → Stop","Drive → Scan → Work if clear, else stop","Drive → Scan → Stop"]

static func stages() -> Array:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://engineering_stages.json"))
	return parsed if parsed is Array else []

static func _detection(weeds: Array, crops: Array, threshold: float) -> Dictionary:
	var tp := 0
	var fp := 0
	for score in weeds:
		if float(score) >= threshold: tp += 1
	for score in crops:
		if float(score) >= threshold: fp += 1
	return {"tp":tp,"fp":fp,"recall":float(tp)/weeds.size(),"precision":float(tp)/maxi(1,tp+fp)}

static func _fusion_scores(weight: float, test: bool) -> Array:
	var camera := [90,60,62,83,85,39,72,25] if test else [92,65,58,88,82,35,70,25]
	var lidar := [70,92,86,71,54,80,35,42] if test else [72,94,85,69,55,78,30,40]
	var scores: Array = []
	for i in range(camera.size()):
		scores.append((float(camera[i])*weight+float(lidar[i])*(100.0-weight))/100.0)
	return scores

static func _fault_run(policy: int, blocked: bool) -> Dictionary:
	var actions := ["drive","work","scan","stop"] if policy == 0 else (["drive","scan","stop"] if policy == 3 else ["drive","scan","work","stop"])
	var scanned := false
	var worked := false
	var unsafe := false
	for action in actions:
		if action == "scan":
			scanned = true
			if policy == 2 and blocked: break
		if action == "work":
			worked = true
			if not scanned or blocked: unsafe = true
		if action == "stop": break
	return {"worked":worked,"unsafe":unsafe}

static func evaluate(index: int, value: float, test: bool = false) -> Dictionary:
	var items := stages()
	if index < 0 or index >= items.size() or not is_finite(value):
		return {"passed":false,"lines":[]}
	var stage: Dictionary = items[index]
	var steps := (value-float(stage.min))/float(stage.step)
	if value < float(stage.min) or value > float(stage.max) or absf(steps-roundf(steps)) > 0.0000001:
		return {"passed":false,"lines":[]}
	match str(stage.id):
		"torque":
			var force := value / 0.25
			return {"passed":force >= 80 and force <= 110,"lines":["Wheel force: %.1f N / 80–110 N" % force]}
		"energy":
			var left := 240.0 - 135.0 - 60.0 * value
			return {"passed":value >= 0.75 and left >= 30.0 - 0.00000001,"lines":["Battery remaining: %.1f Wh / 30 Wh minimum" % left]}
		"sensor":
			var d := _detection([96,87,78,69],[82,64,44,25],value)
			return {"passed":int(d.tp) >= 3 and int(d.fp) <= 1,"lines":["Weeds: %d/4 · crop false alarms: %d/4" % [d.tp,d.fp]]}
		"program":
			return {"passed":value == 2.0,"lines":[SEQUENCES[clampi(roundi(value),0,3)]]}
		"model":
			var d := _detection([94,86,79,72],[76,61,41,20],value) if test else _detection([97,90,81,73],[74,60,42,18],value)
			return {"passed":float(d.precision) >= 0.8 and float(d.recall) >= 0.75,
				"lines":["%s · precision %d%% · recall %d%%" % ["Held-out test" if test else "Calibration",roundi(float(d.precision)*100),roundi(float(d.recall)*100)]]}
		"fusion":
			var scores := _fusion_scores(value,test)
			var d := _detection(scores.slice(0,4),scores.slice(4,8),75)
			return {"passed":float(d.recall) >= 0.75 and int(d.fp) == 0,
				"lines":["%s · detections %d/4 · false alarms %d/4" % ["Held-out fog test" if test else "Calibration",d.tp,d.fp]]}
		"fault":
			var clear := _fault_run(roundi(value),false)
			var blocked := _fault_run(roundi(value),true)
			return {"passed":bool(clear.worked) and not bool(clear.unsafe) and not bool(blocked.worked) and not bool(blocked.unsafe),
				"lines":["Clear route: %s · blocked route: %s" % ["work" if clear.worked else "stop","unsafe work" if blocked.unsafe else "stop"]]}
		"fleet":
			var minutes := ceili(4.0/value)*8
			var watts := 70+45*(roundi(value)-1)
			var energy := 100+20*(roundi(value)-1)
			return {"passed":minutes <= 18 and watts <= 130 and energy <= 130,
				"lines":["Finish %d min · peak %d W · %d Wh" % [minutes,watts,energy]]}
	return {"passed":false,"lines":[]}

static func clean_values(raw: Variant) -> Array:
	var result: Array = []
	if not raw is Array: return result
	var items := stages()
	for i in range(mini(raw.size(),items.size())):
		if not (raw[i] is int or raw[i] is float): break
		var value := float(raw[i])
		if not bool(evaluate(i,value,true).passed): break
		result.append(value)
	return result

## Synthetic scores for the current field, not predictions from a real model.
static func simulated_field_scan(plots: Array, threshold: float, camera_weight: float = -1.0, day: int = 1) -> Dictionary:
	var positive := [94,86,79,72]
	var negative := [76,61,41,20]
	var detected: Array = []
	var targets := 0
	var hits := 0
	var false_alarms := 0
	for i in range(plots.size()):
		if plots[i] == "locked": continue
		var ripe: bool = plots[i] == "ripe"
		var sample_index := posmod(i+day-1,4)
		var score: float = positive[sample_index] if ripe else negative[sample_index]
		var lidar: int = [88,91,83,77][sample_index] if ripe else [64,58,39,18][sample_index]
		if camera_weight >= 0: score = (score*camera_weight+lidar*(100-camera_weight))/100.0
		if ripe: targets += 1
		if score < threshold: continue
		detected.append(i+1)
		if ripe: hits += 1
		else: false_alarms += 1
	return {"detected":detected,"hits":hits,"targets":targets,"falseAlarms":false_alarms,"missed":targets-hits}
