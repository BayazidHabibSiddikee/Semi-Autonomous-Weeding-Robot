extends RefCounted
## The local career is independent of scene nodes. Prices are game balancing values.

const SAVE_PATH := "user://farm-career.json"
const PLOT_COSTS := [0, 35, 55, 80, 110, 145]
const PLOT_LEVELS := [1, 1, 2, 2, 3, 4]
const MACHINES := {"pump":60,"harvester":95}
# Order matches blood/economy/rules.blood.
const REGIONS := ["Bangladesh","India","Netherlands"]
const PARTS := {
	"frame": [{"name":"Timber frame","cost":8,"mass":12.0}, {"name":"Steel frame","cost":16,"mass":20.0}],
	"drive": [{"name":"Small wheels","cost":6,"mass":4.0}, {"name":"Wide wheels","cost":10,"mass":7.0}],
	"sensor": [{"name":"Camera","cost":10,"mass":1.0}, {"name":"Lidar","cost":18,"mass":2.0}]
}
var coins := 30
var day := 1
var sales := 0
var crates := 0
var runs := 0
var region := "Bangladesh"
var debt := 0
var plots: Array = ["empty", "locked", "locked", "locked", "locked", "locked"]
var assembly: Array = []
var controller := "steady"
var hint_keys: Array = []
var machines: Array = []
var rules: Dictionary = {}

func _init() -> void:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://farm_rules.json"))
	if parsed is Dictionary and parsed.get("yield_units",[]).size() == 6 and parsed.get("regions",[]).size() == 3:
		rules = parsed
	else:
		push_error("Missing Blood economy rules.")
		rules = {"yield_units":[1,2,4,8,16,32],"regions":[
			{"daily":2,"monthly":3,"tax":5,"crate":24},
			{"daily":3,"monthly":4,"tax":6,"crate":27},
			{"daily":4,"monthly":6,"tax":8,"crate":32}]}

func plot_yield(index: int) -> int:
	return int(rules.yield_units[index])

func region_rates() -> Dictionary:
	return rules.regions[REGIONS.find(region)]

func level() -> int:
	return mini(4, 1 + int(sales / 3) + int(runs > 0))

func plant(index: int) -> String:
	var cost: int = 4 * plot_yield(index)
	if plots[index] != "empty" or coins < cost:
		return "Not enough coins for seeds."
	coins -= cost
	plots[index] = "planted"
	return "Seeds planted. Water the plot next."

func water(index: int) -> String:
	if plots[index] != "planted":
		return "Plant seeds first."
	plots[index] = "watered"
	return "Watered. Advance the day to grow the crop."

func open_plots() -> int:
	return plots.size() - plots.count("locked")

func land_units() -> int:
	var total := 0
	for i in range(plots.size()):
		if plots[i] != "locked":
			total += plot_yield(i)
	return total

func area_hectares() -> float:
	return float(land_units()) * 0.25

func advance_day() -> String:
	var rates: Dictionary = region_rates()
	var upkeep: int = int(rates.daily) * land_units()
	if day % 30 == 0:
		upkeep += int(rates.monthly) * land_units()
	var paid := mini(coins,upkeep)
	coins -= paid
	debt += upkeep - paid
	day += 1
	for i in range(plots.size()):
		if plots[i] == "watered":
			plots[i] = "ripe"
	return "Day advanced. Expenses: %d coins%s." % [upkeep, " (unpaid balance added)" if paid < upkeep else ""]

func harvest(index: int) -> String:
	if plots[index] != "ripe":
		return "Wait for the crop to ripen."
	plots[index] = "empty"
	crates += plot_yield(index)
	return "Harvest stored. Sell your crates at the market."

func sell() -> String:
	if crates < 1:
		return "Harvest a crop first."
	var count := crates
	var rates: Dictionary = region_rates()
	var gross: int = count * int(rates.crate)
	var tax := int(ceil(float(gross) * float(rates.tax) / 100.0))
	var repayment := mini(debt,int((gross-tax)/2))
	debt -= repayment
	crates = 0
	coins += gross - tax - repayment
	sales += count
	return "Sold %d crate(s): +%d coins after %d tax and %d debt." % [count,gross-tax-repayment,tax,repayment]

func unlock(index: int) -> String:
	if plots[index] != "locked":
		return "This plot is already open."
	var open_count := plots.count("empty") + plots.count("planted") + plots.count("watered") + plots.count("ripe")
	if index != open_count or sales < 1:
		return "Sell your first crop and open plots in order."
	if level() < PLOT_LEVELS[index]:
		return "Reach level %d to expand." % PLOT_LEVELS[index]
	if coins < PLOT_COSTS[index]:
		return "Not enough coins to expand."
	coins -= PLOT_COSTS[index]
	plots[index] = "empty"
	return "Farm expanded."

func part_at(x: int, z: int, sensor: bool = false) -> int:
	for i in range(assembly.size()):
		var part: Dictionary = assembly[i]
		if int(part.x) == x and int(part.z) == z and (part.category == "sensor") == sensor:
			return i
	return -1

func place(category: String, choice: int, x: int, z: int) -> String:
	if not PARTS.has(category) or choice < 0 or choice >= PARTS[category].size() or x < 0 or x >= 5 or z < 0 or z >= 3:
		return "Choose a valid part and square."
	var cell := part_at(x,z)
	if category == "sensor":
		if cell < 0 or assembly[cell].category != "frame" or part_at(x,z,true) >= 0:
			return "Place the sensor on a free frame square."
	else:
		if cell >= 0:
			return "That square is occupied."
		if assembly.is_empty():
			if category != "frame" or x != 2 or z != 1:
				return "Start with a frame in the center."
		else:
			var attached := false
			for part in assembly:
				if part.category == "frame" and abs(int(part.x)-x)+abs(int(part.z)-z) == 1:
					attached = true
			if not attached:
				return "Place it next to a frame."
			if category == "drive" and not _beside_frame(x,z,assembly):
				return "Attach wheels to the side of a frame."
	var cost: int = PARTS[category][choice].cost
	if coins < cost:
		return "Need %d more coins." % (cost-coins)
	coins -= cost
	assembly.append({"category":category,"choice":choice,"x":x,"z":z})
	return "Part attached."

func remove_part(x: int, z: int) -> String:
	var index := part_at(x,z,true)
	if index < 0:
		index = part_at(x,z)
	if index < 0:
		return "This square is empty."
	var part: Dictionary = assembly[index]
	if part.category == "frame":
		if part_at(x,z,true) >= 0:
			return "Remove the sensor first."
		var remaining := assembly.duplicate(true)
		remaining.remove_at(index)
		var frames: Array = remaining.filter(func(p: Dictionary) -> bool: return p.category == "frame")
		if frames.is_empty() and not remaining.is_empty():
			return "Keep a frame attached."
		if not frames.is_empty():
			var reached := [Vector2i(int(frames[0].x),int(frames[0].z))]
			var changed := true
			while changed:
				changed = false
				for frame in frames:
					var pos := Vector2i(int(frame.x),int(frame.z))
					if pos in reached:
						continue
					for seen in reached:
						if abs(pos.x-seen.x)+abs(pos.y-seen.y) == 1:
							reached.append(pos)
							changed = true
							break
			if reached.size() != frames.size():
				return "Remove outer frames first."
			for other in remaining:
				if other.category == "drive" and not _beside_frame(int(other.x),int(other.z),frames):
					return "Remove the attached wheels first."
	coins += int(PARTS[part.category][int(part.choice)].cost)
	assembly.remove_at(index)
	return "Part removed and coins refunded."

func _beside_frame(x: int, z: int, frames: Array) -> bool:
	for frame in frames:
		if frame.category == "frame" and int(frame.x) == x and abs(int(frame.z)-z) == 1:
			return true
	return false

func ready_rover() -> bool:
	var frames := 0
	var wheels := 0
	var sensors := 0
	var wheel_rows: Array = []
	for part in assembly:
		match part.category:
			"frame": frames += 1
			"drive":
				wheels += 1
				if not int(part.z) in wheel_rows:
					wheel_rows.append(int(part.z))
			"sensor": sensors += 1
	return frames > 0 and wheels >= 2 and wheel_rows.size() >= 2 and sensors > 0

func rover_mass() -> float:
	var total := 0.0
	for part in assembly:
		total += float(PARTS[part.category][int(part.choice)].mass)
	return total

func buy_machine(kind: String) -> String:
	if not MACHINES.has(kind) or kind in machines:
		return "Machine unavailable."
	if level() < 2:
		return "Reach level 2 to buy machinery."
	var cost: int = MACHINES[kind]
	if coins < cost:
		return "Need %d more coins." % (cost-coins)
	coins -= cost
	machines.append(kind)
	return "Machine purchased."

func run_machine(kind: String) -> String:
	if not kind in machines:
		return "Buy this machine in Farm office first."
	var count := 0
	for i in range(plots.size()):
		if kind == "pump" and plots[i] == "planted":
			water(i)
			count += 1
		elif kind == "harvester" and plots[i] == "ripe":
			harvest(i)
			count += 1
	return ("%s worked on %d plot(s)." % [kind.capitalize(),count]) if count > 0 else "No plots need this machine yet."

func recover() -> String:
	if coins >= 5 or crates > 0 or plots.has("planted") or plots.has("watered") or plots.has("ripe"):
		return "Starter supplies are only available when you cannot continue."
	coins += 12
	return "Cooperative starter grant: 12 coins."

func save_game() -> void:
	var data := {"version":2,"coins":coins,"day":day,"sales":sales,"crates":crates,"runs":runs,"plots":plots,"assembly":assembly,"controller":controller,"region":region,"debt":debt,"hints":hint_keys,"machines":machines}
	var file := FileAccess.open(SAVE_PATH + ".tmp", FileAccess.WRITE)
	if file == null:
		push_warning("Could not open farm save.")
		return
	file.store_string(JSON.stringify(data))
	file.close()
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.rename_absolute(SAVE_PATH, SAVE_PATH + ".bak")
	if DirAccess.rename_absolute(SAVE_PATH + ".tmp", SAVE_PATH) != OK:
		push_warning("Could not finish farm save.")

func load_game() -> void:
	for path in [SAVE_PATH, SAVE_PATH + ".bak"]:
		if not FileAccess.file_exists(path):
			continue
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
		if not data is Dictionary or data.get("version") != 2:
			continue
		var loaded_plots: Variant = data.get("plots")
		var loaded_parts: Variant = data.get("assembly")
		if not loaded_plots is Array or loaded_plots.size() != 6 or not loaded_parts is Array or loaded_parts.size() > 30:
			continue
		var valid := true
		for p in loaded_plots:
			if not p in ["locked","empty","planted","watered","ripe"]:
				valid = false
		for part in loaded_parts:
			if not part is Dictionary or not PARTS.has(part.get("category")):
				valid = false
				continue
			if int(part.get("choice",-1)) < 0 or int(part.get("choice",-1)) >= PARTS[part.category].size() or int(part.get("x",-1)) < 0 or int(part.get("x",-1)) >= 5 or int(part.get("z",-1)) < 0 or int(part.get("z",-1)) >= 3:
				valid = false
		if not valid:
			continue
		coins = maxi(0, int(data.get("coins", 30)))
		day = maxi(1, int(data.get("day", 1)))
		sales = maxi(0, int(data.get("sales", 0)))
		crates = maxi(0, int(data.get("crates", 0)))
		runs = maxi(0, int(data.get("runs", 0)))
		region = str(data.get("region","Bangladesh")) if REGIONS.has(data.get("region")) else "Bangladesh"
		debt = maxi(0,int(data.get("debt",0)))
		plots = loaded_plots
		assembly = loaded_parts
		var stored_machines: Variant = data.get("machines",[])
		if stored_machines is Array:
			machines = stored_machines.filter(func(kind: Variant) -> bool: return kind is String and MACHINES.has(kind))
		var stored_hints: Variant = data.get("hints",[])
		if stored_hints is Array:
			hint_keys = stored_hints.filter(func(key: Variant) -> bool: return key is String and key.length() < 80)
		controller = "eco" if data.get("controller") == "eco" else "steady"
		return
