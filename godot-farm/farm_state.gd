extends RefCounted
## The local career is independent of scene nodes. Prices are game balancing values.

const SAVE_PATH := "user://farm-career.json"
const Sensors := preload("res://farm_sensors.gd")
const EngineeringLab := preload("res://engineering_lab.gd")
const YardPaths := preload("res://yard_paths.gd")
const YardDecor := preload("res://yard_decor.gd")
const LEVEL_SALES := [0, 3, 7, 15, 31, 63, 127]
const LEVEL_PROJECTS := {
	3:{"id":"workshop","title":"Finish a produce workshop"},
	4:{"id":"product","title":"Sell a product you made"},
	5:{"id":"custom","title":"Fit a part to a farm building"},
	6:{"id":"upgrade","title":"Upgrade a farm building"},
	7:{"id":"yard_expansion","title":"Expand the building yard"}
}
const PLOT_COUNT := 12
const PLOT_COSTS := [0, 35, 55, 80, 110, 145, 190, 250, 330, 410, 500, 600, 720]
const PLOT_LEVELS := [1, 1, 2, 2, 3, 4, 5, 6, 7, 7, 7, 7]
const MACHINES := {"pump":60,"harvester":95}
const BLEND_LABELS := {"forest":"#40674a","berry":"#994b64","ocean":"#376b83","sun":"#986222"}
const BUILDINGS := {
	"irrigation":{"name":"Irrigation station","cost":60,"level":3,"effect":"Water every planted plot."},
	"harvest":{"name":"Harvest shed","cost":95,"level":4,"effect":"Harvest every ripe plot."},
	"silo":{"name":"Grain silo","cost":75,"level":5,"effect":"Earn 10% more on crop sales."},
	"workshop":{"name":"Produce workshop","cost":60,"level":2,"effect":"Make and sell your own crop blends."},
	"nursery":{"name":"Seed nursery","cost":85,"level":5,"effect":"Reduce seed costs for every plot."}
}
const BUILD_KINDS := ["workshop","irrigation","harvest","silo","nursery"]
const BUILD_MODULES := {
	"irrigation": {
		"solar":{"name":"Solar panel","cost":25,"effect":"Reduce upkeep by 8%, at least 1 coin."},
		"tank":{"name":"Water tank","cost":35,"effect":"Add one crate per harvest, up to 3 extra."}},
	"harvest": {
		"conveyor":{"name":"Conveyor","cost":30,"effect":"Add one crate per harvest, up to 3 extra."},
		"sorter":{"name":"Sorter","cost":40,"effect":"Add 3% to crop sales, up to 50% total bonus."}},
	"silo": {
		"dryer":{"name":"Drying fan","cost":35,"effect":"Add 3% to crop sales, up to 50% total bonus."},
		"solar":{"name":"Solar panel","cost":25,"effect":"Reduce upkeep by 8%, at least 1 coin."}},
	"nursery": {
		"seed_press":{"name":"Seed press","cost":30,"effect":"Save 1 coin per seed unit, up to 4 coins total."},
		"solar":{"name":"Solar panel","cost":25,"effect":"Reduce upkeep by 8%, at least 1 coin."}},
	"workshop": {
		"solar":{"name":"Solar panel","cost":25,"effect":"Reduce upkeep by 8%, at least 1 coin."},
		"mixer":{"name":"Powered mixer","cost":40,"effect":"Cut this workshop's production time by 25%."},
		"packer":{"name":"Packing bench","cost":35,"effect":"Save 2 coins on branded batches in this workshop."}}
}
const BUILD_SLOTS := 8
const LOGISTICS_DISTANCE := 3.1
# Yard coordinates use X/Z in world units. Slot IDs identify buildings;
# positions can move independently on the placement grid.
const YARD_CENTERS := [Vector2(-4.5,-6.25),Vector2(-1.5,-6.25),Vector2(1.5,-6.25),Vector2(4.5,-6.25),
	Vector2(-4.5,-9.35),Vector2(-1.5,-9.35),Vector2(1.5,-9.35),Vector2(4.5,-9.35)]
const YARD_GRID := 0.5
const YARD_GAP := 0.12

const YARD_EXPANSION_COSTS := [110,180]
const YARD_EXPANSION_LEVELS := [3,4]
const BUILD_DAYS := [0,1,2,3]
const BUILD_SECONDS_PER_DAY := 60
const LIVE_DAY_SECONDS := 60.0
const RUSH_SECONDS := 30
const RUSH_COINS := 3
# Order matches blood/economy/rules.blood.
const REGIONS := ["Bangladesh","India","Netherlands"]
const WEATHER_NAMES := ["Clear","Rain","Hot and dry"]
const WEATHER_CYCLE := [[0,0,1,0,2,1,0],[0,2,0,1,0,2,1],[0,1,0,0,1,0,1]]
const MARKET_CYCLE := [[100,95,90,105,110,100,105],[100,105,110,100,95,90,105],[100,95,100,110,115,105,90]]
const RAIN := 1
const HOT := 2
const PAINTS := ["slate","leaf","ochre","clay"]
const BUILD_PAINTS := ["original","leaf","ochre","clay","slate"]
const PARTS := {
	"frame": [{"name":"Timber frame","cost":8,"mass":12.0}, {"name":"Steel frame","cost":16,"mass":20.0}],
	"drive": [
		{"name":"Small wheels","cost":6,"mass":4.0,"torque":1.4,"grip":0.42,"rolling":0.035,"half_width":0.05},
		{"name":"Wide wheels","cost":10,"mass":7.0,"torque":2.4,"grip":0.65,"rolling":0.025,"half_width":0.095},
		{"name":"Low drag wheels","cost":9,"mass":3.5,"torque":1.15,"grip":0.36,"rolling":0.018,"half_width":0.055}
	],
	"sensor": [{"name":"Camera","cost":10,"mass":1.0}, {"name":"Lidar","cost":18,"mass":2.0}],
	"tool": [{"name":"Water nozzle","cost":12,"mass":2.0}, {"name":"Harvest claw","cost":18,"mass":3.0}, {"name":"Seed hopper","cost":16,"mass":3.0}]
}
var coins := 30
var day := 1
var live_days := true
var auto_replant := false
var day_elapsed := 0.0
var sales := 0
var rank_floor := 1
var daily_tier := 1
var daily_sales_start := 0
var daily_planted := 0
var daily_harvested := 0
var daily_created := 0
var daily_claimed: Dictionary = {}
# Career rewards are claimed in order; work completed early is remembered.
const CAREER_STEPS := [
	{"id":"level","title":"Grow your farm","detail":"Sell crops and reach farm level 2.","reward":12,"action":"level"},
	{"id":"workshop","title":"Open a produce workshop","detail":"Build a workshop in your yard and let construction finish.","reward":20,"action":"workshop"},
	{"id":"custom","title":"Build your own structure","detail":"Design a building with at least one fitted part and place it in the yard.","reward":20,"action":"build"},
	{"id":"product","title":"Sell your own product","detail":"Make a product in the workshop and sell a batch.","reward":30,"action":"blend"},
	{"id":"rover","title":"Deploy your own rover","detail":"Assemble a rover, drive it in the studio and deploy it to the farm.","reward":40,"action":"rover"},
	{"id":"workshopUpgrade","title":"Upgrade the workshop","detail":"Reach farm level 3 and upgrade a produce workshop to level 2.","reward":45,"action":"workshop"},
	{"id":"refine","title":"Refine a finished batch","detail":"Store a fresh blend and refine it at a level 2 workshop.","reward":35,"action":"blend"},
	{"id":"refinedSale","title":"Sell a refined batch","detail":"Collect your dried batch and sell or deliver it.","reward":40,"action":"blend"},
	{"id":"roverWork","title":"Put your rover to work","detail":"Send a deployed rover to plant, water or harvest a plot.","reward":45,"action":"rover"}
]
var product_batches_sold := 0
var career_claimed := 0
var career_events: Dictionary = {}
var engineering_values: Array = []
var precision_hold := false
const ROVER_BATTERY_CAPACITY := 100
const ROVER_DAILY_RECHARGE := 24
var crates := 0
var runs := 0
var region := "Bangladesh"
var region_chosen := false
var debt := 0
const LESSON_EVENTS := ["plant","water","advance","harvest","sell","expand","workshop","make_product","sell_product","studio","deploy"]
const LESSON_END := 9
var lesson_step := 0
var lesson_mask := 0
var lesson_hidden := false
var sound_enabled := true
var plots: Array = []
const CROP_NAMES := ["Tomato","Beans","Rice"]
var selected_crop := 0
var plot_seed_choices: Dictionary = {}
var plot_crops: Array = []
var growth_left: Array = []
var crop_stock: Dictionary = {}
var crop_delivery: Dictionary = {}
var delivery_next_day := 1
var assembly: Array = []
const DEFAULT_PROGRAM := ["drive","scan","stop"]
const SCAN_BLOCKS := ["scan","vision","lidar"]
const BLOCKS := ["drive","scan","vision","lidar","wait","dry","work","stop"]
var controller := "steady"
var program: Array = DEFAULT_PROGRAM.duplicate()
const MAX_DESIGNS := 12
var designs: Array = [{"id":1,"name":"Rover 1","assembly":[],"controller":"steady"}]
var active_design_id := 1
var next_design_id := 2
var deployed_design_id := 0
const MAX_FLEET := 3
var fleet_ids: Array = []
# Tested copies keep farm machines independent of workshop edits.
var fleet_snapshots: Dictionary = {}
# Preserve browser workshop and battery records during 3D save round trips.
var browser_records: Dictionary = {}
## Results of the most recent day transition, keyed by the deployed design.
var last_rover_shift: Dictionary = {}
var hint_keys: Array = []
var machines: Array = []
var buildings: Array = []
var hired_builder_capacity := 1
var yard_expansions := 0
var yard_paths: Dictionary = {}
var yard_decor: Array = []

const MAX_BUILD_MODULES := 3
const MAX_BUILD_PLANS := 8
var build_plans: Array = []
var pinned_build_plan := ""
const MAX_YARD_LAYOUTS := 4
const MAX_LAYOUT_BUILDINGS := 3
const YARD_CODE_PREFIX := "AFY1:"
const YARD_CODE_LIMIT := 2048
var yard_layouts: Array = []
var completed_on_load: Array[int] = []
## Completed construction stays here until the player opens or dismisses it.
var ready_project_slots: Array[int] = []

## Each structure exposes only its own fittings; the workshop has a third mount.
func build_module_limit(kind: String) -> int:
	return mini(MAX_BUILD_MODULES,BUILD_MODULES[kind].size()) if BUILD_MODULES.has(kind) else 0

## Accept the old single-part save format as well as the current list.
func building_modules(building: Dictionary) -> Array:
	var kind := str(building.get("kind",""))
	var raw: Variant = building.get("modules",[str(building.get("module",""))])
	if not BUILD_MODULES.has(kind) or not raw is Array:
		return []
	var result: Array = []
	for value in raw:
		var module := str(value)
		if BUILD_MODULES[kind].has(module) and not module in result and result.size() < MAX_BUILD_MODULES:
			result.append(module)
	return result

func _module_list(value: Variant) -> Array:
	if value is Array:
		return value
	if value is String:
		return [] if value.is_empty() else [value]
	return [null]

func valid_build_modules(kind: String, value: Variant) -> bool:
	if not BUILD_MODULES.has(kind):
		return false
	var requested := _module_list(value)
	if requested.size() > MAX_BUILD_MODULES:
		return false
	var seen: Array = []
	for module in requested:
		if not module is String or not BUILD_MODULES[kind].has(module) or module in seen:
			return false
		seen.append(module)
	return true

func module_count(ids: Array) -> int:
	var count := 0
	for building in buildings:
		if int(building.get("level",0)) > 0:
			for module in building_modules(building):
				if module in ids:
					count += 1
	return count

func fit_module(slot: int, module: String) -> String:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("level",0)) <= 0 or int(buildings[index].get("days_left",0)) > 0:
		return "Finish construction before fitting a part."
	var kind: String = buildings[index].kind
	var fitted := building_modules(buildings[index])
	if not BUILD_MODULES[kind].has(module) or module in fitted or fitted.size() >= MAX_BUILD_MODULES:
		return "That part cannot be fitted."
	var spec: Dictionary = BUILD_MODULES[kind][module]
	if coins < int(spec.cost):
		return "Need %d more coins." % (int(spec.cost)-coins)
	coins -= int(spec.cost)
	fitted.append(module)
	buildings[index].modules = fitted
	buildings[index].erase("module")
	career_events["custom"] = true
	return "%s fitted." % spec.name

func remove_module(slot: int, module: String = "") -> String:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("days_left",0)) > 0:
		return "Part unavailable."
	var kind: String = buildings[index].kind
	var fitted := building_modules(buildings[index])
	if module.is_empty() and not fitted.is_empty():
		module = str(fitted[0])
	if not module in fitted:
		return "No part fitted."
	var refund := floori(float(BUILD_MODULES[kind][module].cost)/2.0)
	coins += refund
	fitted.erase(module)
	buildings[index].modules = fitted
	buildings[index].erase("module")
	return "Part removed. Refunded %d coins." % refund

func open_build_slots() -> int:
	return 4 + yard_expansions * 2

func expand_yard() -> String:
	if yard_expansions >= YARD_EXPANSION_COSTS.size():
		return "The building yard is fully expanded."
	var required: int = YARD_EXPANSION_LEVELS[yard_expansions]
	var cost: int = YARD_EXPANSION_COSTS[yard_expansions]
	if level() < required:
		return "Reach farm level %d to expand the yard." % required
	if coins < cost:
		return "Need %d more coins to expand the yard." % (cost-coins)
	coins -= cost
	yard_expansions += 1
	career_events["yard_expansion"] = true
	return "Yard expanded. Two new building spots are open."
## Repeatable buyer jobs. Requirements use the same profile as the drive test.
const BUYER_CONTRACTS := {
	"water_basic":{"name":"Orchard watering","tool":0,"grip":0.40,"capacity":0.0,"mass":35.0,"premium":1.15},
	"water_wet":{"name":"Wet field watering","tool":0,"grip":0.60,"capacity":0.0,"mass":55.0,"premium":1.40},
	"harvest_basic":{"name":"Market harvest","tool":1,"grip":0.40,"capacity":0.0,"mass":40.0,"premium":1.15},
	"harvest_heavy":{"name":"Heavy harvest","tool":1,"grip":0.40,"capacity":42.0,"mass":80.0,"premium":1.45},
	"seed_basic":{"name":"Orchard seeding","tool":2,"grip":0.40,"capacity":0.0,"mass":40.0,"premium":1.15},
	"seed_wide":{"name":"Wet field seeding","tool":2,"grip":0.60,"capacity":0.0,"mass":55.0,"premium":1.40}
}
## A production order holds a quote and name even if its source design changes.
var production_order: Dictionary = {}
const MAX_PRODUCT_RECEIPTS := 8
var product_receipts: Array = []

func contract_requirements(id: String) -> String:
	if not BUYER_CONTRACTS.has(id):
		return ""
	var spec: Dictionary = BUYER_CONTRACTS[id]
	var tool: String = PARTS.tool[int(spec.tool)].name
	var text := "%s · grip ≥ %.2f · mass ≤ %.0f kg" % [tool,float(spec.grip),float(spec.mass)]
	if float(spec.capacity) > 0:
		text += " · frame capacity ≥ %.0f kg" % float(spec.capacity)
	return text

## Fit is independent of verification so players can inspect a draft's gaps.
func contract_fit(id: String) -> String:
	return contract_fit_for(id,assembly,controller)

func contract_fit_for(id: String, parts: Array, drive_mode: String) -> String:
	if not BUYER_CONTRACTS.has(id):
		return "Unknown contract."
	var spec: Dictionary = BUYER_CONTRACTS[id]
	var has_tool := false
	for part in parts:
		if part.category == "tool" and int(part.choice) == int(spec.tool):
			has_tool = true
	if not has_tool:
		return "Fit a %s." % str(PARTS.tool[int(spec.tool)].name).to_lower()
	var profile := rover_profile(parts,drive_mode)
	if float(profile.grip) + 0.001 < float(spec.grip):
		return "Increase wheel grip."
	if float(profile.capacity) < float(spec.capacity):
		return "Increase frame capacity."
	if float(profile.mass) > float(spec.mass):
		return "Reduce machine mass."
	if bool(profile.overloaded):
		return "Frame is overloaded."
	if not bool(profile.stable):
		return "Balance the machine over its wheels."
	return ""

## List matching saved designs without changing the active draft.
func buyer_designs(id: String) -> Array:
	var matches: Array = []
	for design in designs:
		var active := int(design.id) == active_design_id
		var parts: Array = assembly if active else design.assembly
		var drive_mode := controller if active else str(design.controller)
		var blocks: Array = program if active else clean_program(design.get("program",DEFAULT_PROGRAM))
		if parts.is_empty() or not contract_fit_for(id,parts,drive_mode).is_empty():
			continue
		var verified := str(design.get("verified","")) == _signature(parts,drive_mode,blocks)
		matches.append({"id":int(design.id),"name":str(design.name),"verified":verified})
	return matches

func contract_quote(id: String) -> Dictionary:
	if not BUYER_CONTRACTS.has(id) or not contract_fit(id).is_empty():
		return {}
	var base := production_quote()
	if base.is_empty():
		return {}
	var gross := ceili(float(int(base.price)+int(base.tax))*float(BUYER_CONTRACTS[id].premium))
	var tax := ceili(float(gross)*float(region_rates().tax)/100.0)
	return {"cost":int(base.cost),"price":gross-tax,"tax":tax}

func production_quote() -> Dictionary:
	if not can_deploy():
		return {}
	var parts_cost := 0
	for part in assembly:
		parts_cost += int(PARTS[part.category][int(part.choice)].cost)
	var fabrication := maxi(4, ceili(float(parts_cost) * 0.25))
	var cost := parts_cost + fabrication
	var profile := rover_profile(assembly, controller)
	var margin := clampi(roundi(float(profile.acceleration) * 4.0), 8, 24)
	var rate := float(region_rates().tax) / 100.0
	var gross := ceili(float(cost + margin) / (1.0 - rate))
	var tax := ceili(float(gross) * rate)
	return {"cost":cost, "price":gross-tax, "tax":tax}

func order_production(contract_id: String = "", quantity: int = 1) -> String:
	if not production_order.is_empty():
		return "A rover is already in production."
	if quantity < 1 or quantity > 3 or (not contract_id.is_empty() and quantity != 1):
		return "Choose one to three copies, or one for a buyer job."
	if not contract_id.is_empty():
		var gap := contract_fit(contract_id)
		if not gap.is_empty():
			return gap
	var quote := contract_quote(contract_id) if not contract_id.is_empty() else production_quote()
	if quote.is_empty():
		return "Verify this rover before producing it."
	var cost := int(quote.cost)*quantity
	if coins < cost:
		return "Need %d more coins for production." % (cost - coins)
	coins -= cost
	production_order = {"name":design_name(active_design_id),"price":int(quote.price)*quantity,
		"ready_at":Time.get_unix_time_from_system() + 20 * quantity,
		"cost":cost,"tax":int(quote.tax)*quantity,"quantity":quantity,
		"design":{"assembly":assembly.duplicate(true),"controller":controller,
			"program":program.duplicate(),"paint":design_paint(active_design_id)}}
	if not contract_id.is_empty():
		production_order["contract"] = contract_id
	return "Production started. Collect your sale in %ds." % (20 * quantity)

func production_seconds_left() -> int:
	if production_order.is_empty():
		return 0
	return maxi(0, ceili(float(production_order.get("ready_at", 0)) - Time.get_unix_time_from_system()))

func collect_production() -> String:
	if production_order.is_empty() or production_seconds_left() > 0:
		return "No rover sale is ready yet."
	var revenue := int(production_order.price)
	coins += revenue
	var note := "Sold %d × %s for %d coins." % [int(production_order.get("quantity",1)),production_order.name,revenue]
	var receipt := production_order.duplicate(true)
	receipt.erase("ready_at")
	receipt["day"] = day
	product_receipts.push_front(receipt)
	if product_receipts.size() > MAX_PRODUCT_RECEIPTS:
		product_receipts.resize(MAX_PRODUCT_RECEIPTS)
	production_order.clear()
	return note
var rules: Dictionary = {}

func _init() -> void:
	plots.resize(PLOT_COUNT)
	plots.fill("locked")
	plots[0] = "empty"
	plot_crops.resize(PLOT_COUNT)
	plot_crops.fill(0)
	growth_left.resize(PLOT_COUNT)
	growth_left.fill(0)
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://farm_rules.json"))
	if parsed is Dictionary and parsed.get("yield_units",[]).size() == PLOT_COUNT and parsed.get("regions",[]).size() == 3 and parsed.get("crops",[]).size() == 3:
		rules = parsed
	else:
		push_error("Missing Blood economy rules.")
		rules = {"yield_units":[1,2,4,8,16,32,64,96,128,160,192,224],"weather":WEATHER_CYCLE,"crops":[
			{"seed":4,"days":1,"level":1,"prices":[100,100,100]},
			{"seed":6,"days":1,"level":2,"prices":[120,130,115]},
			{"seed":5,"days":2,"level":3,"prices":[165,155,175]}],"regions":[
			{"daily":2,"monthly":3,"tax":5,"crate":24},
			{"daily":3,"monthly":4,"tax":6,"crate":27},
			{"daily":4,"monthly":6,"tax":8,"crate":32}]}

func plot_yield(index: int) -> int:
	return int(rules.yield_units[index])

func region_rates() -> Dictionary:
	return rules.regions[REGIONS.find(region)]

## Regional rates are fixed once a career starts working land.
func can_choose_region() -> bool:
	return day == 1 and sales == 0 and crates == 0 and plots.count("empty") == 1 and assembly.is_empty()

func choose_region(value: String) -> bool:
	if not value in REGIONS or not can_choose_region():
		return false
	region = value
	region_chosen = true
	return true

## Blood supplies workshop balance; defaults keep older exports usable.
func processing_rule(key: String, fallback: int) -> int:
	var processing: Dictionary = rules.get("processing", {})
	return clampi(int(processing.get(key,fallback)),0,100)

## A repeatable game forecast, not a live weather prediction.
func weather_for_day(day_number: int) -> int:
	var zone := maxi(0,REGIONS.find(region))
	var cycle: Array = rules.get("weather",WEATHER_CYCLE)
	if zone < 0 or zone >= cycle.size() or not cycle[zone] is Array or cycle[zone].size() != 7:
		cycle = WEATHER_CYCLE
	return clampi(int(cycle[zone][posmod(day_number-1,7)]),0,2)

func next_weather() -> int:
	return weather_for_day(day+1)

## Simulated weekly price movement, applied to the regional crop price.
func market_percent(crop: int, on_day: int = -1) -> int:
	var cycle: Array = rules.get("market",MARKET_CYCLE)
	if crop < 0 or crop >= MARKET_CYCLE.size():
		return 100
	if crop >= cycle.size() or not cycle[crop] is Array or cycle[crop].size() != 7:
		cycle = MARKET_CYCLE
	return clampi(int(cycle[crop][posmod((day if on_day < 0 else on_day)-1,7)]),50,150)

func market_price_numerator(crop: int, on_day: int = -1) -> int:
	var zone := maxi(0,REGIONS.find(region))
	return int(region_rates().crate) * int(crop_rule(crop).prices[zone]) * market_percent(crop,on_day)

func market_unit_price(crop: int, on_day: int = -1) -> float:
	return float(market_price_numerator(crop,on_day)) / 10000.0

func crop_rule(crop: int) -> Dictionary:
	return rules.crops[clampi(crop,0,CROP_NAMES.size()-1)]

## A plot can keep its own seed choice across harvests.
func crop_for_plot(index: int) -> int:
	return clampi(int(plot_seed_choices.get(str(index),selected_crop)),0,CROP_NAMES.size()-1)

func seed_discount() -> int:
	var spec: Dictionary = rules.get("nursery",{})
	return mini(int(spec.get("discount_cap",4)),building_level("nursery") + int(spec.get("press_saving",1))*module_count(["seed_press"]))

func seed_unit_price(crop: int) -> int:
	return maxi(1,int(crop_rule(crop).seed)-seed_discount())

func seed_cost(index: int) -> int:
	return seed_unit_price(crop_for_plot(index))*plot_yield(index)

func set_plot_seed(index: int, crop: int) -> bool:
	if index < 0 or index >= plots.size() or plots[index] != "empty":
		return false
	if crop < 0 or crop >= CROP_NAMES.size() or level() < int(crop_rule(crop).level):
		return false
	plot_seed_choices[str(index)] = crop
	return true

## Quote and assign only empty beds. Choosing seeds never spends coins.
func group_seed_quote(indices: Array, crop: int) -> Dictionary:
	if crop < 0 or crop >= CROP_NAMES.size() or level() < int(crop_rule(crop).level):
		return {}
	var beds: Array[int] = []
	var cost := 0
	for value in indices:
		var index := int(value)
		if index < 0 or index >= plots.size() or plots[index] != "empty" or index in beds:
			continue
		beds.append(index)
		cost += seed_unit_price(crop)*plot_yield(index)
	return {"beds":beds,"cost":cost}

func set_group_seeds(indices: Array, crop: int) -> int:
	var quote := group_seed_quote(indices,crop)
	if quote.is_empty():
		return 0
	for index in quote.beds:
		set_plot_seed(index,crop)
	return quote.beds.size()

func clear_plot_seed(index: int) -> void:
	plot_seed_choices.erase(str(index))

func set_farm_seeds(crop: int) -> bool:
	if not select_crop(crop):
		return false
	plot_seed_choices.clear()
	return true

func select_crop(crop: int) -> bool:
	if crop < 0 or crop >= CROP_NAMES.size() or level() < int(crop_rule(crop).level):
		return false
	selected_crop = crop
	return true

func level() -> int:
	return clampi(rank_floor,1,LEVEL_SALES.size())

func career_milestone() -> Dictionary:
	if career_claimed >= CAREER_STEPS.size():
		return {}
	return CAREER_STEPS[career_claimed]

func engineering_access() -> String:
	var stages := EngineeringLab.stages()
	if engineering_values.size() >= stages.size(): return "All certificates earned."
	var stage: Dictionary = stages[engineering_values.size()]
	if level() < int(stage.level): return "Reach farm level %d." % int(stage.level)
	var needed := 2 if str(stage.id) == "fleet" else (1 if str(stage.id) in ["model","fusion","fault"] else 0)
	if fleet_ids.size() < needed:
		return "Deploy a rover from Robot Studio first." if needed == 1 else "Deploy two rovers from Robot Studio first."
	return ""

func complete_engineering_stage(value: float) -> String:
	if not engineering_access().is_empty(): return engineering_access()
	var index := engineering_values.size()
	if not bool(EngineeringLab.evaluate(index,value,true).passed):
		return "Test failed. Adjust your design and try again."
	var stage: Dictionary = EngineeringLab.stages()[index]
	engineering_values.append(value)
	coins += int(stage.reward)
	return "Certificate earned · +%d coins." % int(stage.reward)

func career_milestone_ready() -> bool:
	var step := career_milestone()
	if step.is_empty():
		return false
	return level() >= 2 if str(step.id) == "level" else bool(career_events.get(str(step.id),false))

func claim_career_milestone() -> String:
	var step := career_milestone()
	if step.is_empty() or not career_milestone_ready():
		return "Finish the current career step first."
	career_claimed += 1
	coins += int(step.reward)
	return "Career step complete · +%d coins." % int(step.reward)

## Jobs use the level at the start of the day so targets never move mid-day.
func daily_goals() -> Array[Dictionary]:
	var tier := clampi(daily_tier,1,LEVEL_SALES.size())
	return [
		{"id":"harvest","title":"Harvest plots","progress":daily_harvested,"target":1+int((tier-1)/3),"reward":4*tier},
		{"id":"sell","title":"Sell crates or products","progress":maxi(0,sales-daily_sales_start),"target":tier,"reward":6*tier},
		{"id":"plant" if tier == 1 else "build","title":"Plant plots" if tier == 1 else "Start a building or product","progress":daily_planted if tier == 1 else daily_created,"target":1,"reward":8*tier}
	]

func claimable_daily_count() -> int:
	var count := 0
	for goal in daily_goals():
		if not bool(daily_claimed.get(goal.id,false)) and int(goal.progress) >= int(goal.target):
			count += 1
	return count

func claim_daily_goal(id: String) -> String:
	for goal in daily_goals():
		if str(goal.id) != id:
			continue
		if bool(daily_claimed.get(id,false)):
			return "Reward already claimed."
		if int(goal.progress) < int(goal.target):
			return "Finish the job first."
		daily_claimed[id] = true
		coins += int(goal.reward)
		return "Daily job complete · +%d coins." % int(goal.reward)
	return "Daily job not found."

## Permanent achievements are remembered even if a building or rover is removed.
func next_level_project() -> Dictionary:
	var next_rank := level()+1
	if not LEVEL_PROJECTS.has(next_rank):
		return {}
	var project: Dictionary = LEVEL_PROJECTS[next_rank]
	return {} if level_project_done(str(project.id)) else project

## Preserve completed farm work even if a building is later sold.
func level_project_done(id: String) -> bool:
	if bool(career_events.get(id,false)):
		return true
	if id == "yard_expansion":
		return yard_expansions > 0
	if id == "upgrade":
		for building in buildings:
			if int(building.get("level",0)) >= 2:
				return true
	return false

## Remember a working transfer route even if the buildings are later moved.
func _remember_transfer_route() -> void:
	if workshop_linked():
		career_events["transfer"] = true

func can_level_up() -> bool:
	return level() < LEVEL_SALES.size() and sales >= int(LEVEL_SALES[level()]) and next_level_project().is_empty()

func level_up() -> String:
	if not can_level_up():
		return "Finish the next level requirements first."
	rank_floor = level()+1
	_advance_farm_guide()
	return "Farm level %d reached!" % rank_floor

## Expansion teaches land purchases early. Once level 2 is reached, the
## workshop is the next useful lesson even if the player expanded another way.
func _advance_farm_guide() -> void:
	if level() >= 2 and (lesson_mask & (1 << 4)) != 0:
		lesson_mask |= 1 << 5
	lesson_step = 0
	while lesson_step < LESSON_END and (lesson_mask & (1 << lesson_step)) != 0:
		lesson_step += 1

func lesson_event(event: String) -> void:
	var index := LESSON_EVENTS.find(event)
	if index < 0 or index >= LESSON_END or lesson_step >= LESSON_END:
		return
	# Remember work done out of order so the guide cannot strand a player.
	lesson_mask |= 1 << index
	_advance_farm_guide()

func plant(index: int) -> String:
	var cost := seed_cost(index)
	if plots[index] != "empty" or coins < cost:
		return "Not enough coins for seeds."
	# The visible default becomes the career's region on the first successful planting.
	if not region_chosen and can_choose_region():
		choose_region(region)
	coins -= cost
	daily_planted += 1
	var crop := crop_for_plot(index)
	plot_crops[index] = crop
	growth_left[index] = int(crop_rule(crop).days)
	lesson_event("plant")
	if building_level("irrigation") >= 3:
		plots[index] = "watered"
		lesson_event("water")
		return "Seeds planted and watered by the station."
	plots[index] = "planted"
	return "Seeds planted. Water the plot next."

## Quote the exact affordable set shown on the main action. The selected plot
## comes first; remaining plots are considered in map order.
func planting_plan(first: int) -> Array[int]:
	var plan: Array[int] = []
	if first < 0 or first >= plots.size() or plots[first] != "empty" or coins < seed_cost(first):
		return plan
	var budget := coins - seed_cost(first)
	plan.append(first)
	for i in range(plots.size()):
		if i != first and plots[i] == "empty" and seed_cost(i) <= budget:
			plan.append(i)
			budget -= seed_cost(i)
	return plan

func plant_plan(first: int) -> String:
	var plan := planting_plan(first)
	for index in plan:
		plant(index)
	return "Planted %d plot(s)." % plan.size() if not plan.is_empty() else "No affordable plots."

func work_plots(state: String, seed_reserve: int = 0) -> String:
	var count := 0
	for i in range(plots.size()):
		if plots[i] != state:
			continue
		if state == "planted":
			water(i)
		elif state == "ripe":
			harvest(i,seed_reserve)
		else:
			break
		count += 1
	return ("%s %d plot(s)." % ["Watered" if state == "planted" else "Harvested",count]) if count > 0 else "No plots need that work."

## Match harvest order and reserve funds for explicitly planned planting.
func harvest_replant_cost(indices: Array, budget: int) -> int:
	if not auto_replant:
		return 0
	var cost := 0
	for index in indices:
		var price := seed_cost(int(index))
		if cost + price <= budget:
			cost += price
	return cost

## Quote the current plots only; newly harvested plots wait for the next shift.
func tend_plan(include_empty: bool = true) -> Dictionary:
	var ripe: int = plots.count("ripe")
	var planted: int = plots.count("planted")
	var first := -1
	for i in range(plots.size()):
		if plots[i] == "empty" and seed_cost(i) <= coins:
			first = i
			break
	var seeds: Array[int] = []
	if include_empty:
		seeds = planting_plan(first)
	var cost := 0
	for index in seeds:
		cost += seed_cost(index)
	var ripe_indices: Array[int] = []
	for i in range(plots.size()):
		if plots[i] == "ripe":
			ripe_indices.append(i)
	var replant_cost := harvest_replant_cost(ripe_indices,coins-cost)
	return {"harvest":ripe,"water":planted,"seeds":seeds,"plant_cost":cost,"replant_cost":replant_cost,"cost":cost+replant_cost}

func tend_farm(include_empty: bool = true) -> String:
	var plan := tend_plan(include_empty)
	var total := int(plan.harvest)+int(plan.water)+int(plan.seeds.size())
	if total == 0:
		return "No affordable farm work is ready."
	work_plots("planted")
	work_plots("ripe",int(plan.plant_cost))
	for index in plan.seeds:
		plant(index)
	return "Tended %d plots · %d seed coins." % [total,int(plan.cost)]

## Quote only the plots the player marked. No work is done if seeds are short.
func selected_plot_plan(indices: Array) -> Dictionary:
	var plan := {"harvest":[],"water":[],"plant":[],"cost":0}
	var seen := {}
	for value in indices:
		var index := int(value)
		if index < 0 or index >= plots.size() or seen.has(index):
			continue
		seen[index] = true
		match plots[index]:
			"ripe": plan.harvest.append(index)
			"planted": plan.water.append(index)
			"empty":
				plan.plant.append(index)
				plan.cost = int(plan.cost) + seed_cost(index)
	plan["plant_cost"] = int(plan.cost)
	plan["replant_cost"] = harvest_replant_cost(plan.harvest,coins-int(plan.cost))
	plan.cost = int(plan.cost) + int(plan.replant_cost)
	return plan

func work_selected_plots(indices: Array) -> String:
	var plan := selected_plot_plan(indices)
	if coins < int(plan.cost):
		return "Need %d more coins for seeds." % (int(plan.cost)-coins)
	var count: int = plan.harvest.size()+plan.water.size()+plan.plant.size()
	if count == 0:
		return "No selected plots need work."
	for index in plan.harvest:
		harvest(index,int(plan.plant_cost))
	for index in plan.water:
		water(index)
	for index in plan.plant:
		plant(index)
	return "Worked %d plots · %d seed coins." % [count,int(plan.cost)]

func water(index: int) -> String:
	if plots[index] != "planted":
		return "Plant seeds first."
	plots[index] = "watered"
	lesson_event("water")
	return "Watered. Crops grow in live time or when you advance the day." if live_days else "Watered. Advance the day to grow the crop."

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

## Quote the same charges used by day advancement. Future quotes assume the
## current land, buildings and region remain unchanged.
func upkeep_quote(on_day: int) -> Dictionary:
	var rates: Dictionary = region_rates()
	var units := land_units()
	var daily := int(rates.daily) * units
	var monthly := int(rates.monthly) * units if on_day % 30 == 0 else 0
	var upkeep := daily + monthly
	var extra_stations := maxi(0,building_count("irrigation")-1)
	var solar := module_count(["solar"])
	var reduction := minf(0.80,0.10*extra_stations + 0.08*solar)
	var route_saving := field_service_routes()
	var total := maxi(1,mini(upkeep-solar,ceili(float(upkeep)*(1.0-reduction)))-route_saving)
	return {"daily":daily,"monthly":monthly,"savings":upkeep-total,"total":total}

func upkeep_today() -> int:
	return int(upkeep_quote(day).total)

func next_monthly_charge() -> Dictionary:
	var charge_day := day + posmod(-day,30)
	var quote := upkeep_quote(charge_day)
	var ordinary := upkeep_quote(charge_day+1)
	return {"day":charge_day,"extra":int(quote.total)-int(ordinary.total),"total":int(quote.total)}

## Predict the crop transition before the player pays for another day.
## Rover programs run afterward and are shown separately in the field.
func next_day_preview() -> Dictionary:
	var weather := next_weather()
	var irrigation := building_level("irrigation") >= 2
	var auto_harvest := building_level("harvest") >= 2 and not holding_harvest()
	var watered := 0
	var ripe := 0
	var collected := 0
	var collected_plots: Array[int] = []
	var dried := 0
	var waiting := 0
	for i in range(plots.size()):
		var state: String = plots[i]
		if state == "planted" and (weather == RAIN or irrigation):
			state = "watered"
			watered += 1
		if state == "watered":
			if int(growth_left[i]) <= 1:
				state = "ripe"
			elif weather == HOT:
				state = "planted"
				dried += 1
		if state == "ripe":
			if auto_harvest:
				collected += 1
				collected_plots.append(i)
			else:
				ripe += 1
		elif state == "planted":
			waiting += 1
	var upkeep := upkeep_today()
	return {"weather":weather,"watered":watered,"ripe":ripe,"collected":collected,
		"replant_cost":harvest_replant_cost(collected_plots,maxi(0,coins-upkeep)),
		"dried":dried,"waiting":waiting,"upkeep":upkeep,"unpaid":maxi(0,upkeep-coins)}

## Predict the state seen by a rover after weather and building automation.
func _next_shift_state(index: int, weather: int, irrigation: int, harvest_level: int) -> String:
	var state := str(plots[index])
	if state == "planted" and (weather == RAIN or irrigation >= 2):
		state = "watered"
	if state == "watered":
		if int(growth_left[index]) <= 1:
			state = "ripe"
		elif weather == HOT:
			state = "planted"
	if state == "ripe" and harvest_level >= 2:
		if auto_replant and coins-upkeep_today() >= seed_cost(index):
			return "watered" if irrigation >= 3 else "planted"
		return "empty"
	return state

## A daily rover can also start the clock when no crop is currently growing,
## such as when a harvest is ready or a seeder has empty land.
var _shift_check_second := -1
var _shift_check_result := false

func rover_shift_available(refresh: bool = false) -> bool:
	# The live clock queries this each frame. Recalculate at most once per
	# second; edits become visible on the next clock tick.
	var second := floori(float(Time.get_ticks_msec())/1000.0)
	if refresh or second != _shift_check_second:
		_shift_check_second = second
		_shift_check_result = _check_rover_shift_available()
	return _shift_check_result

func _check_rover_shift_available() -> bool:
	if fleet_ids.is_empty():
		return false
	var weather := next_weather()
	var budget := maxi(0,coins-upkeep_today())
	if budget == 0:
		return false
	var irrigation := building_level("irrigation")
	var reserve := holding_harvest()
	var harvest_level := 0 if reserve else building_level("harvest")
	var states: Array[String] = []
	for index in range(plots.size()):
		states.append(_next_shift_state(index,weather,irrigation,harvest_level))
	for id in fleet_ids:
		var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
		var blocks: Array = snapshot.get("program",[])
		var parts: Array = snapshot.get("assembly",[])
		if not blocks.has("work") or (blocks.has("dry") and weather == RAIN) or program_sensor(parts,blocks,weather).is_empty():
			continue
		var profile := rover_profile(parts,str(snapshot.get("controller","steady")))
		var motion := _shift_energy(profile,blocks,weather)
		var charge := mini(ROVER_BATTERY_CAPACITY,rover_battery(int(id))+ROVER_DAILY_RECHARGE)
		for part in parts:
			if part.category != "tool":
				continue
			var kind := int(part.choice)
			var joules := motion + _tool_load(kind,parts)
			if (kind == 1 and reserve) or charge < ceili(joules/12.0):
				continue
			var fuel := ceili(joules/250.0)
			for index in range(states.size()):
				if states[index] == ["planted","ripe","empty"][kind] and budget >= fuel + (seed_cost(index) if kind == 2 else 0):
					return true
	return false

## The normal transition handles weather, expenses and machine work in both modes.
func live_day_active() -> bool:
	return live_days and (plots.has("watered") or (plots.has("planted") and (next_weather() == RAIN or building_level("irrigation") >= 2)) or rover_shift_available())

func live_day_seconds_left() -> int:
	return maxi(0,ceili(LIVE_DAY_SECONDS-day_elapsed))

func tick_live_day(delta: float) -> String:
	if not live_day_active():
		day_elapsed = 0.0
		return ""
	day_elapsed += clampf(delta,0.0,0.25)
	if day_elapsed < LIVE_DAY_SECONDS:
		return ""
	return advance_day()

func set_live_days(enabled: bool) -> void:
	live_days = enabled
	day_elapsed = 0.0

func advance_day() -> String:
	day_elapsed = 0.0
	sync_projects()
	var weather := next_weather()
	var rain_watered := 0
	if weather == RAIN:
		for i in range(plots.size()):
			if plots[i] == "planted":
				water(i)
				rain_watered += 1
	if building_level("irrigation") >= 2 and plots.has("planted"):
		lesson_event("water")
	if plots.has("watered") or (plots.has("planted") and building_level("irrigation") >= 2):
		lesson_event("advance")
	var upkeep := upkeep_today()
	var paid := mini(coins,upkeep)
	coins -= paid
	debt += upkeep - paid
	day += 1
	daily_tier = level()
	daily_sales_start = sales
	daily_planted = 0
	daily_harvested = 0
	daily_created = 0
	daily_claimed.clear()
	# A day of farm work also advances paid workshop orders.
	var reserve := holding_harvest()
	for design in designs:
		var id := int(design.id)
		if rover_battery(id) < ROVER_BATTERY_CAPACITY:
			_set_rover_battery(id,rover_battery(id)+ROVER_DAILY_RECHARGE)
	var workshop_now := Time.get_unix_time_from_system()
	for job in blend_jobs:
		job.ready_at = minf(float(job.ready_at), workshop_now)
	if not production_order.is_empty():
		production_order.ready_at = minf(float(production_order.get("ready_at",workshop_now)), workshop_now)
	var tool_order: Variant = browser_records.get("tool_order")
	if tool_order is Dictionary and tool_order.has("readyAt"):
		tool_order.readyAt = mini(int(tool_order.readyAt),floori(workshop_now*1000.0))
	var product_note := " Workshop orders are ready to collect." if not blend_jobs.is_empty() or not production_order.is_empty() else ""
	var collected := 0
	var replant_spent := 0
	var dried := 0
	for i in range(plots.size()):
		if plots[i] == "planted" and building_level("irrigation") >= 2:
			plots[i] = "watered"
		if plots[i] == "watered":
			growth_left[i] = maxi(0,int(growth_left[i])-1)
			if growth_left[i] == 0:
				plots[i] = "ripe"
			elif weather == HOT:
				plots[i] = "planted"
				dried += 1
		if plots[i] == "ripe" and building_level("harvest") >= 2 and not reserve:
			var before := coins
			harvest(i)
			replant_spent += before-coins
			collected += 1
	var completed := 0
	for building in buildings:
		if int(building.get("days_left",0)) > 0 and not bool(building.get("queued",false)):
			building.days_left = int(building.days_left)-1
			building.ready_at = float(building.get("ready_at",Time.get_unix_time_from_system())) - BUILD_SECONDS_PER_DAY
			if int(building.days_left) == 0:
				_complete_project(building)
				completed += 1
	_start_waiting_projects()
	var expired := not crop_delivery.is_empty() and day > int(crop_delivery.due)
	if expired:
		crop_delivery.clear()
		delivery_next_day = day
	var rover_shift := _run_rover_shift()
	var note := "Day advanced. Expenses: %d coins%s." % [upkeep, " (unpaid balance added)" if paid < upkeep else ""]
	if int(rover_shift.count) > 0:
		note += " Rovers worked %d plot(s) · %d fuel coins." % [rover_shift.count,rover_shift.fuel]
	if int(rover_shift.get("paused",0)) > 0:
		note += " %d rover(s) paused for rain." % int(rover_shift.paused)
	if int(rover_shift.blocked) > 0:
		note += " %d rover(s) could not scan in this weather." % rover_shift.blocked
	note += " Crop delivery expired." if expired else ""
	note += " Rain watered %d plot(s)." % rain_watered if rain_watered > 0 else ""
	note += " Heat dried %d growing plot(s)." % dried if dried > 0 else ""
	note += " Shed collected %d plot(s)." % collected if collected > 0 else ""
	note += " Replanting: %d coins." % replant_spent if replant_spent > 0 else ""
	note += " Rover replanting: %d coins." % int(rover_shift.replant) if int(rover_shift.replant) > 0 else ""
	return note + (" %d building project(s) complete." % completed if completed > 0 else "") + product_note

## Energy estimate shared by the shift preview and execution.
func _shift_energy(profile: Dictionary, blocks: Array, weather: int) -> float:
	var drives := maxi(1,blocks.count("drive"))
	var traction := 1.15 if weather == RAIN else (1.35 if weather == HOT else 1.0)
	var motion := float(profile.rolling)*3.5*(drives+1)*traction + 0.5*float(profile.mass)*pow(float(profile.speed),2)*(drives+1)
	var factor := 0.85 if engineering_values.size() >= 8 and fleet_ids.size() >= 2 else (0.9 if engineering_values.size() >= 2 else 1.0)
	return motion * factor

func rover_battery(id: int) -> int:
	var charges: Variant = browser_records.get("fleet_energy")
	if charges is Dictionary and (charges.get(str(id)) is float or charges.get(str(id)) is int):
		return clampi(int(charges[str(id)]),0,ROVER_BATTERY_CAPACITY)
	return ROVER_BATTERY_CAPACITY

func _set_rover_battery(id: int, charge: int) -> void:
	if not browser_records.get("fleet_energy") is Dictionary:
		browser_records["fleet_energy"] = {}
	browser_records.fleet_energy[str(id)] = clampi(charge,0,ROVER_BATTERY_CAPACITY)

func _tool_load(kind: int, parts: Array) -> float:
	return float([2.0,7.0,4.0][kind]) + (2.0 if sensor_for(parts,"lidar") == "lidar" else 0.5)

func holding_harvest() -> bool:
	return precision_hold and engineering_values.size() >= 5 and deployed_tool(1)

func _verified_rover(id: int) -> bool:
	var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
	var parts := deployed_parts(id)
	if parts.is_empty() or not _valid_parts(parts): return false
	var profile := str(snapshot.get("controller","steady"))
	var blocks := clean_program(snapshot.get("program",DEFAULT_PROGRAM))
	return snapshot.get("verified","") == _signature(parts,profile,blocks) and not bool(rover_profile(parts,profile).overloaded)

## Scanning is free. Only an explicit, verified harvest can change the field.
func precision_quote(id: int, fusion: bool) -> Dictionary:
	var threshold := 75.0 if fusion else (float(engineering_values[4]) if engineering_values.size() >= 5 else 100.0)
	var weight := float(engineering_values[5]) if fusion and engineering_values.size() >= 6 else -1.0
	var scan := EngineeringLab.simulated_field_scan(plots,threshold,weight,day)
	var plan := {"scan":scan,"indices":[],"crates":0,"fuel":0,"battery":0,"seeds":0,"reason":"",
		"review":int(scan.falseAlarms) > 0 and engineering_values.size() < 7}
	if engineering_values.size() < (6 if fusion else 5):
		plan.reason = "Earn the matching engineering certificate first."
		return plan
	var camera := false
	var lidar := false
	var claw := false
	for rover in fleet_ids:
		if not _verified_rover(int(rover)): continue
		for part in deployed_parts(int(rover)):
			if part.category == "sensor":
				camera = camera or int(part.choice) == 0
				lidar = lidar or int(part.choice) == 1
			if int(rover) == id and part.category == "tool" and int(part.choice) == 1:
				claw = true
	if not claw: plan.reason = "Deploy a rover with a harvesting claw."
	elif not camera: plan.reason = "Deploy a camera on this rover or a teammate."
	elif fusion and not lidar: plan.reason = "Add lidar to your deployed fleet for fusion."
	elif int(scan.targets) == 0: plan.reason = "Water crops and advance the day to ripen them."
	elif int(scan.hits) == 0: plan.reason = "No ripe plots detected. Harvest by hand or scan another day."
	if not str(plan.reason).is_empty(): return plan
	var parts := deployed_parts(id)
	var snapshot: Dictionary = fleet_snapshots[str(id)]
	var blocks := clean_program(snapshot.get("program",DEFAULT_PROGRAM))
	var weather := weather_for_day(day)
	if program_sensor(parts,blocks,weather).is_empty():
		plan.reason = "Camera visibility is too low today."
		return plan
	var profile := rover_profile(parts,str(snapshot.controller))
	var joules := _shift_energy(profile,blocks,weather)+_tool_load(1,parts)
	for number in scan.detected:
		var i := int(number)-1
		if plots[i] != "ripe": continue
		var total := joules * (int(plan.indices.size())+1)
		if ceili(total/250.0) > coins or ceili(total/12.0) > rover_battery(id): break
		plan.indices.append(i)
		plan.battery = ceili(total/12.0)
		plan.fuel = ceili(total/250.0)
		plan.crates += harvest_amount(i)+1
	if plan.indices.is_empty():
		plan.reason = "Advance a farm day to recharge." if ceili(joules/12.0) > rover_battery(id) else "Earn more fuel coins."
	plan.seeds = harvest_replant_cost(plan.indices,coins-int(plan.fuel))
	return plan

func precision_harvest(id: int, fusion: bool, expected: Array, reviewed: bool = false) -> String:
	var plan := precision_quote(id,fusion)
	if not str(plan.reason).is_empty(): return str(plan.reason)
	if bool(plan.review) and not reviewed: return "Review the false alarms before dispatch."
	if plan.indices != expected: return "The route changed. Scan again."
	coins -= int(plan.fuel)
	_set_rover_battery(id,rover_battery(id)-int(plan.battery))
	for index in plan.indices:
		var crop := str(int(plot_crops[index]))
		harvest(index)
		crop_stock[crop] += 1
		crates += 1
	career_events["roverWork"] = true
	return "Precision harvest · %d crates (+%d bonus) · %d battery · %d coins fuel · %d coins seeds." % [
		plan.crates,plan.indices.size(),plan.battery,plan.fuel,plan.seeds]

## An explicit Work block opts a deployed machine into the daily shift.
## Snapshot targets so rovers do not repeat work on newly changed plots.
func _run_rover_shift() -> Dictionary:
	var targets := {"water":[],"harvest":[],"plant":[]}
	var reserve := holding_harvest()
	var states := {"water":"planted","harvest":"ripe","plant":"empty"}
	for i in range(plots.size()):
		for job in states:
			if plots[i] == states[job] and not (reserve and job == "harvest"):
				targets[job].append(i)
	var count := 0
	var fuel := 0
	var replant := 0
	var blocked := 0
	var paused := 0
	var reports: Array = []
	for id in fleet_ids:
		var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
		var blocks: Array = snapshot.get("program",[])
		if not blocks.has("work"):
			continue
		var report := {"id":int(id),"jobs":{},"fuel":0,"seeds":0,"reason":""}
		reports.append(report)
		var parts: Array = deployed_parts(int(id))
		var tools: Array = []
		for part in parts:
			if part.category == "tool":
				tools.append(int(part.choice))
		if blocks.has("dry") and weather_for_day(day) == RAIN:
			var jobs := ["water","harvest","plant"]
			for tool in tools:
				if tool >= 0 and tool < jobs.size() and not targets[jobs[tool]].is_empty():
					paused += 1
					report.reason = "Rain guard paused work."
					break
			if str(report.reason).is_empty():
				report.reason = "No matching plots."
			continue
		if program_sensor(parts,blocks,weather_for_day(day)).is_empty():
			var jobs := ["water","harvest","plant"]
			for tool in tools:
				if tool >= 0 and tool < jobs.size() and not targets[jobs[tool]].is_empty():
					blocked += 1
					report.reason = "Sensor could not scan in this weather."
					break
			if str(report.reason).is_empty():
				report.reason = "No matching plots."
			continue
		var profile := rover_profile(parts,str(snapshot.get("controller","steady")))
		var motion := _shift_energy(profile,blocks,weather_for_day(day))
		var order := clean_job_order(snapshot.get("jobOrder"),parts)
		for job in order:
			var kind: int = ["water","harvest","plant"].find(job)
			if not kind in tools:
				continue
			var joules := motion + _tool_load(kind,parts)
			var charge := rover_battery(int(id))
			var worked := 0
			var paid_fuel := 0
			for index in targets[job]:
				if plots[index] != states[job]:
					continue
				var next_fuel := ceili(joules*(worked+1)/250.0)
				if ceili(joules*(worked+1)/12.0) > charge:
					report.reason = "Battery low. Advance a day to recharge."
					break
				var seeds := seed_cost(index) if job == "plant" else 0
				if coins < seeds + next_fuel - paid_fuel:
					report.reason = "Some plots need more fuel or seed coins."
					continue
				coins -= next_fuel - paid_fuel
				report.seeds += seeds
				paid_fuel = next_fuel
				match job:
					"water": water(index)
					"harvest":
						var before := coins
						harvest(index)
						replant += before-coins
						report.seeds += before-coins
					"plant": plant(index)
				worked += 1
			count += worked
			if worked > 0:
				_set_rover_battery(int(id),charge-ceili(joules*worked/12.0))
			fuel += paid_fuel
			report.jobs[job] = worked
			report.fuel += paid_fuel
		if str(report.reason).is_empty():
			var performed := 0
			for amount in report.jobs.values():
				performed += int(amount)
			if performed == 0:
				report.reason = "No matching plots."
	if count > 0:
		career_events["roverWork"] = true
	last_rover_shift = {"day":day,"rovers":reports} if not reports.is_empty() else {}
	return {"count":count,"fuel":fuel,"replant":replant,"blocked":blocked,"paused":paused}

func harvest_amount(index: int) -> int:
	return plot_yield(index) + int(building_level("harvest") >= 3) + maxi(0,building_count("harvest")-1) + mini(3,module_count(["tank","conveyor"]))

func harvest(index: int, seed_reserve: int = 0) -> String:
	if plots[index] != "ripe":
		return "Wait for the crop to ripen."
	var crop := int(plot_crops[index])
	var amount := harvest_amount(index)
	crop_stock[str(crop)] = int(crop_stock.get(str(crop),0)) + amount
	plots[index] = "empty"
	growth_left[index] = 0
	lesson_event("harvest")
	daily_harvested += 1
	crates += amount
	if auto_replant:
		if coins - seed_cost(index) >= seed_reserve:
			plant(index)
			return "Harvest stored. The next selected crop was replanted."
		return "Harvest stored. Not enough coins to replant this plot."
	return "Harvest stored. Sell your crates at the market."

## Quotes include silo bonuses, tax and debt repayment. A future quote assumes
## the same buildings and debt; advancing a day can change both.
func sale_quote(crop: int = -1, on_day: int = -1) -> Dictionary:
	var empty := {"count":0,"gross":0,"tax":0,"repayment":0,"net":0}
	if crates <= 0 or crop < -1 or crop >= CROP_NAMES.size():
		return empty
	var remaining := crates
	var count := 0
	var gross := 0
	for index in range(CROP_NAMES.size()):
		var units := mini(remaining,maxi(0,int(crop_stock.get(str(index),0))))
		remaining -= units
		if crop >= 0 and index != crop:
			continue
		count += units
		gross += floori(float(units*market_price_numerator(index,on_day))/10000.0)
	# Legacy inventories can contain crates without a crop type.
	if crop < 0:
		count += remaining
		gross += floori(float(remaining*market_price_numerator(0,on_day))/10000.0)
	return settle_sale(gross + floori(float(gross)*crop_sale_bonus()),count)

func crop_sale_bonus() -> float:
	var silo_bonus := 0.0
	for building in buildings:
		if building.kind == "silo" and int(building.level) > 0:
			silo_bonus += 0.05 + 0.05 * int(building.level)
	silo_bonus += 0.03 * module_count(["sorter","dryer"])
	return minf(0.50,silo_bonus)

func settle_sale(gross: int, count: int, debt_balance: int = -1) -> Dictionary:
	var tax := ceili(float(gross)*float(region_rates().tax)/100.0)
	var balance := debt if debt_balance < 0 else debt_balance
	var repayment := mini(balance,int((gross-tax)/2))
	return {"count":count,"gross":gross,"tax":tax,"repayment":repayment,"net":gross-tax-repayment}

func sell(crop: int = -1) -> String:
	var quote := sale_quote(crop)
	var count := int(quote.count)
	if count < 1:
		return "Harvest a crop first."
	if crop < 0:
		crop_stock.clear()
	else:
		crop_stock[str(crop)] = maxi(0,int(crop_stock.get(str(crop),0))-count)
	crates -= count
	debt -= int(quote.repayment)
	coins += int(quote.net)
	sales += count
	lesson_event("sell")
	return "Sold %d crate(s): +%d coins after %d tax and %d debt." % [count,quote.net,quote.tax,quote.repayment]

## Keep the requested recipe quantities and delivery stock out of a surplus sale.
func blend_surplus_quote(mix: Array) -> Dictionary:
	if blend_quote(mix).is_empty():
		return {"count":0,"gross":0,"tax":0,"repayment":0,"net":0,"amounts":[]}
	var amounts: Array[int] = []
	var count := 0
	var gross := 0
	for crop in range(CROP_NAMES.size()):
		var keep := maxi(0,int(mix[crop])) if crop < mix.size() else 0
		var units := maxi(0,blend_available(crop)-keep)
		amounts.append(units)
		count += units
		gross += floori(float(units*market_price_numerator(crop))/10000.0)
	var quote := settle_sale(gross+floori(float(gross)*crop_sale_bonus()),count)
	quote["amounts"] = amounts
	return quote

func sell_blend_surplus(mix: Array) -> String:
	var quote := blend_surplus_quote(mix)
	var count := int(quote.count)
	if count <= 0:
		return "No surplus crops to sell."
	for crop in range(CROP_NAMES.size()):
		var key := str(crop)
		crop_stock[key] = maxi(0,int(crop_stock.get(key,0))-int(quote.amounts[crop]))
	crates -= count
	debt -= int(quote.repayment)
	coins += int(quote.net)
	sales += count
	lesson_event("sell")
	return "Sold %d surplus crates · +%d coins." % [count,int(quote.net)]

## A batch is made from actual stored crops and keeps its quoted market value.
const MAX_BLEND_LOTS := 12
const MAX_BLEND_UNITS := 6
const MAX_BLEND_RECIPES := 8
var blend_recipes: Array = []
var blend_lots: Array = []
## Recent finished product designs displayed at the workshop, independent of stock.
var product_showcase: Array = []
## Each workshop keeps its own recent products on its display rack.
var workshop_displays: Dictionary = {}

func _product_design(lot: Dictionary) -> Dictionary:
	return {"name":str(lot.get("name","Farm blend")).strip_edges().left(24),
		"mix":clean_blend_mix(lot.get("mix",[])),"pack":"branded" if lot.get("pack","") == "branded" else "standard",
		"label":clean_blend_label(lot.get("label","forest")),"process":clean_blend_process(lot.get("process","fresh"))}

func remember_product(lot: Dictionary, workshop_slot: int = -1) -> void:
	var design := _product_design(lot)
	product_showcase.erase(design)
	product_showcase.push_front(design)
	if product_showcase.size() > 3:
		product_showcase.resize(3)
	if workshop_slot >= 0:
		var key := str(workshop_slot)
		var display: Array = workshop_displays.get(key,[]).duplicate(true)
		display.erase(design)
		display.push_front(design)
		if display.size() > 3:
			display.resize(3)
		workshop_displays[key] = display

func workshop_display(slot: int) -> Array:
	return workshop_displays.get(str(slot),[])

func workshop_job_summary(slot: int) -> Dictionary:
	var ready := 0
	var running := 0
	var now := Time.get_unix_time_from_system()
	for job in blend_jobs:
		if int(job.get("workshop_slot",production_workshop())) != slot:
			continue
		if float(job.ready_at) <= now:
			ready += int(job.count)
		else:
			running += int(job.count)
	return {"ready":ready,"running":running}
var blend_jobs: Array = []
var blend_repeats: Dictionary = {}
var blend_request_day := 0
var first_blend_started := false
var blend_name := "Farm blend"
var blend_mix: Array = [1,1,0]
var blend_pack := "standard"
var blend_process := "fresh"
var blend_label := "forest"

func blend_available(crop: int) -> int:
	if crop < 0 or crop >= CROP_NAMES.size():
		return 0
	var stock := maxi(0,int(crop_stock.get(str(crop),0)))
	if not crop_delivery.is_empty() and int(crop_delivery.crop) == crop:
		stock -= mini(stock,int(crop_delivery.units))
	return stock

## Plan a recipe's missing ingredients without buying seeds or changing plots.
## Existing crops and explicit seed plans count toward the target.
func blend_grow_plan(mix: Array) -> Dictionary:
	if clean_blend_mix(mix) != mix:
		return {}
	var needed: Array[int] = []
	for crop in range(CROP_NAMES.size()):
		needed.append(maxi(0,int(mix[crop])-blend_available(crop)))
	var available_plots: Array[int] = []
	for index in range(plots.size()):
		var state := str(plots[index])
		if state in ["planted","watered","ripe"]:
			var crop := int(plot_crops[index])
			needed[crop] = maxi(0,needed[crop]-harvest_amount(index))
		elif state == "empty":
			if plot_seed_choices.has(str(index)):
				var crop := crop_for_plot(index)
				needed[crop] = maxi(0,needed[crop]-harvest_amount(index))
			else:
				available_plots.append(index)
	var assignments: Array[Dictionary] = []
	var cost := 0
	for crop in range(CROP_NAMES.size()):
		if level() < int(crop_rule(crop).level):
			continue
		while needed[crop] > 0 and not available_plots.is_empty():
			var best := -1
			var best_score := INF
			for index in available_plots:
				var yield_count := harvest_amount(index)
				# Prefer a small plot that covers the deficit; otherwise take
				# the largest available yield to reduce the number of plots.
				var score := float(yield_count-needed[crop]) if yield_count >= needed[crop] else 100000.0-float(yield_count)
				if score < best_score:
					best_score = score
					best = index
			if best < 0:
				break
			var amount := harvest_amount(best)
			var seed_coins := seed_unit_price(crop)*plot_yield(best)
			assignments.append({"plot":best,"crop":crop,"yield":amount,"cost":seed_coins})
			cost += seed_coins
			needed[crop] = maxi(0,needed[crop]-amount)
			available_plots.erase(best)
	return {"assignments":assignments,"missing":needed,"cost":cost}

## Commit only seed choices. Planting still charges the normal seed price.
func apply_blend_grow_plan(mix: Array) -> Dictionary:
	var plan := blend_grow_plan(mix)
	if plan.is_empty():
		return {}
	for assignment in plan.assignments:
		set_plot_seed(int(assignment.plot),int(assignment.crop))
	return plan

## Compare every available recipe with selling the same crops directly.
func suggest_blend_mix(pack: String = "standard", process: String = "fresh", require_affordable: bool = true) -> Array:
	var best: Array = []
	var best_gain := -2147483648
	for tomato in range(mini(3,blend_available(0))+1):
		for beans in range(mini(3,blend_available(1))+1):
			for rice in range(mini(3,blend_available(2))+1):
				var mix := [tomato,beans,rice]
				var quote := blend_quote(mix,pack,process)
				if quote.is_empty() or not bool(quote.available) or (require_affordable and int(quote.fee) > coins):
					continue
				var gain := int(quote.extra_value)
				if gain > best_gain:
					best_gain = gain
					best = mix
	return best

func raw_mix_sale(mix: Array) -> Dictionary:
	var gross := 0
	var count := 0
	for crop in range(mix.size()):
		var units := int(mix[crop])
		count += units
		gross += floori(float(units*market_price_numerator(crop))/10000.0)
	gross += floori(float(gross)*crop_sale_bonus())
	return settle_sale(gross,count)

## Buyers rotate their preferred crop and processing method by day and region.
func blend_demand(mix: Array = [], process: String = "fresh") -> Dictionary:
	var crop := posmod(day-1+ maxi(0,REGIONS.find(region)),CROP_NAMES.size())
	var preferred := "dried" if posmod(day-1+maxi(0,REGIONS.find(region)),2) == 1 else "fresh"
	var units := 0
	for amount in mix:
		units += int(amount)
	var crop_bonus := floori(12.0*int(mix[crop])/units) if units > 0 and mix.size() == CROP_NAMES.size() else 0
	var process_bonus := 6 if process == preferred else 0
	return {"crop":crop,"bonus":crop_bonus+process_bonus,"process":preferred,"process_bonus":process_bonus}

func clean_blend_process(value: Variant) -> String:
	return "dried" if value == "dried" else "fresh"

## Resolve a production station. Older saves and quick actions use the first one.
func production_workshop(preferred: int = -1) -> int:
	var first := -1
	for building in buildings:
		var slot := int(building.slot)
		if str(building.kind) != "workshop" or int(building.get("level",0)) <= 0:
			continue
		if slot == preferred:
			return slot
		if first < 0 or slot < first:
			first = slot
	return first

func workshop_fitting(slot: int, fitting: String) -> bool:
	var index := slot_building(slot)
	return index >= 0 and str(buildings[index].kind) == "workshop" and fitting in building_modules(buildings[index])

func workshop_has_jobs(slot: int) -> bool:
	for job in blend_jobs:
		if int(job.get("workshop_slot",production_workshop())) == slot:
			return true
	return false

func blend_production_seconds(units: int, process: String = "fresh", workshop_slot: int = -1) -> int:
	var seconds := 15 + units*5 + (10+units*3 if process == "dried" else 0)
	return ceili(float(seconds)*0.75) if workshop_fitting(production_workshop(workshop_slot),"mixer") else seconds

func blend_quote(mix: Array, pack: String = "standard", process: String = "fresh", workshop_slot: int = -1) -> Dictionary:
	if pack not in ["standard","branded"] or process not in ["fresh","dried"]:
		return {}
	if mix.size() != CROP_NAMES.size():
		return {}
	var units := 0
	var types := 0
	var value := 0
	var available := true
	for crop in range(mix.size()):
		var amount := int(mix[crop])
		if amount < 0 or amount > 3 or float(mix[crop]) != float(amount):
			return {}
		units += amount
		if amount > 0:
			types += 1
			value += market_price_numerator(crop)*amount
			available = available and blend_available(crop) >= amount
	# Milling can turn one crop into a product; fresh blends need two crops.
	if units < 2 or units > MAX_BLEND_UNITS or types < (1 if process == "dried" else 2):
		return {}
	var station := production_workshop(workshop_slot)
	var station_index := slot_building(station)
	var level_value := int(buildings[station_index].level) if station_index >= 0 else 0
	var linked := station >= 0 and logistics_neighbor("workshop",building_position(station),station) >= 0
	var route_discount := units if linked else 0
	var standard_fee := units*(processing_rule("upgraded_fee",2) if level_value >= 2 else processing_rule("base_fee",3)) + (4 if pack == "branded" else 0)
	var pack_discount := 2 if pack == "branded" and workshop_fitting(station,"packer") else 0
	var drying_fee := units*processing_rule("drying_fee",2) if process == "dried" else 0
	var fee := standard_fee+drying_fee-route_discount-pack_discount
	var demand := blend_demand(mix,process)
	var gross := ceili(float((value+standard_fee*10000)*((135 if level_value >= 3 else 125)+int(demand.bonus)))/1000000.0)
	if pack == "branded":
		gross = ceili(float(gross*(100+processing_rule("packaging_bonus",8)))/100.0)
	if process == "dried":
		gross = ceili(float(gross*(100+processing_rule("drying_bonus",18)))/100.0)
	var sale := settle_sale(gross,units)
	var raw := raw_mix_sale(mix)
	# Debt repayment also increases the player's net value.
	var extra := int(sale.net)+int(sale.repayment)-fee-int(raw.net)-int(raw.repayment)
	return {"units":units,"fee":fee,"gross":gross,"demand":demand,"available":available,"sale":sale,"extra_value":extra,"route_discount":route_discount,
		"pack_discount":pack_discount,"drying_fee":drying_fee,"seconds":blend_production_seconds(units,process,station),"workshop_slot":station}

## Compare recipes with the same batch size and finish. Extra value accounts
## for the crops' raw sale value, so expensive ingredients are not free profit.
func best_blend_adjustment(units: int, pack: String, process: String, workshop_slot: int = -1) -> Dictionary:
	if units < 2 or units > MAX_BLEND_UNITS or CROP_NAMES.size() != 3:
		return {}
	var best: Dictionary = {}
	for a in range(4):
		for b in range(4):
			var c := units - a - b
			if c < 0 or c > 3:
				continue
			var mix := [a,b,c]
			var quote := blend_quote(mix,pack,process,workshop_slot)
			if quote.is_empty() or not bool(quote.available) or int(quote.fee) > coins:
				continue
			if best.is_empty() or int(quote.extra_value) > int(best.quote.extra_value):
				best = {"mix":mix,"quote":quote}
	return best

## Recipes are reusable designs; saving one never consumes crops or coins.
func clean_blend_label(value: Variant) -> String:
	if value is String:
		var label := str(value).to_lower()
		if BLEND_LABELS.has(label) or (label.length() == 7 and label.begins_with("#") and Color.html_is_valid(label)):
			return label
	return "forest"

func blend_label_color(value: Variant) -> Color:
	var label := clean_blend_label(value)
	return Color(label if label.begins_with("#") else str(BLEND_LABELS[label]))

func blend_label_name(value: Variant) -> String:
	var label := clean_blend_label(value)
	return "Custom" if label.begins_with("#") else label.capitalize()

func save_blend_recipe(title: String, mix: Array, pack: String = "standard", label: String = "forest", process: String = "fresh") -> String:
	var name_value := title.strip_edges().left(24)
	if name_value.is_empty():
		return "Enter a recipe name."
	if blend_quote(mix,pack,process).is_empty():
		return "Choose two crops, or mill one crop; use two to six crates."
	var color_id := clean_blend_label(label) if pack == "branded" else "forest"
	for index in range(blend_recipes.size()):
		if str(blend_recipes[index].name).nocasecmp_to(name_value) == 0:
			blend_recipes[index] = {"name":name_value,"mix":mix.duplicate(),"pack":pack,"label":color_id,"process":process}
			return "Recipe updated."
	if blend_recipes.size() >= MAX_BLEND_RECIPES:
		return "Recipe library is full. Remove a recipe first."
	blend_recipes.append({"name":name_value,"mix":mix.duplicate(),"pack":pack,"label":color_id,"process":process})
	return "Recipe saved."

const PRODUCT_CODE_PREFIX := "AFP1:"
const PRODUCT_CODE_LIMIT := 1024

## Product codes contain the design only. Importing never buys or produces crops.
func product_blueprint(recipe: Dictionary) -> String:
	var data := {"version":1,"name":str(recipe.get("name","")),"mix":recipe.get("mix",[]),
		"pack":str(recipe.get("pack","standard")),"label":str(recipe.get("label","forest")),
		"process":str(recipe.get("process","fresh"))}
	var code := PRODUCT_CODE_PREFIX + Marshalls.utf8_to_base64(JSON.stringify(data))
	return code if not read_product_blueprint(code).has("error") else ""

func read_product_blueprint(code: String) -> Dictionary:
	var clean := code.strip_edges()
	if clean.length() > PRODUCT_CODE_LIMIT or not clean.begins_with(PRODUCT_CODE_PREFIX):
		return {"error":"Paste a valid AgriFarma product code."}
	var payload := clean.substr(PRODUCT_CODE_PREFIX.length())
	if payload.is_empty() or payload.length()%4 != 0:
		return {"error":"The product code is incomplete."}
	var padding := false
	var pad_count := 0
	for ch in payload:
		if ch == "=":
			padding = true
			pad_count += 1
		elif padding or not "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".contains(ch):
			return {"error":"The product code is invalid."}
	if pad_count > 2:
		return {"error":"The product code is invalid."}
	var data: Variant = JSON.parse_string(Marshalls.base64_to_utf8(payload))
	if not data is Dictionary or data.get("version") != 1:
		return {"error":"This product code is not supported."}
	var mix: Variant = data.get("mix")
	if not mix is Array or mix.size() != CROP_NAMES.size():
		return {"error":"The code contains invalid ingredients."}
	for amount in mix:
		if not (amount is int or amount is float) or float(amount) != floorf(float(amount)) or float(amount) < 0 or float(amount) > 3:
			return {"error":"The code contains invalid ingredients."}
	var pack: Variant = data.get("pack")
	var process: Variant = data.get("process")
	var label: Variant = data.get("label")
	if not pack is String or not process is String or not label is String or pack not in ["standard","branded"] or process not in ["fresh","dried"] or clean_blend_label(label) != label:
		return {"error":"The code contains an invalid finish."}
	var amounts := clean_blend_mix(mix)
	if blend_quote(amounts,pack,process).is_empty():
		return {"error":"The recipe needs two to six valid crates."}
	if not data.get("name") is String:
		return {"error":"The product needs a name."}
	var title := str(data.name).replace("\n"," ").replace("\r"," ").replace("\t"," ").strip_edges().left(24)
	if title.is_empty():
		return {"error":"The product needs a name."}
	return {"name":title,"mix":amounts,"pack":pack,"process":process,"label":label if pack == "branded" else "forest"}

## Limit a production run by queue space, unreserved harvest and cash.
func blend_batch_limit(mix: Array, pack: String, process: String, workshop_slot: int = -1) -> int:
	var quote := blend_quote(mix,pack,process,workshop_slot)
	if quote.is_empty() or not has_building("workshop"):
		return 0
	var limit := maxi(0,3-workshop_job_count(workshop_slot))
	for crop in range(mix.size()):
		if int(mix[crop]) > 0:
			limit = mini(limit,floori(float(blend_available(crop))/int(mix[crop])))
	limit = mini(limit,floori(float(crates)/int(quote.units)))
	if int(quote.fee) > 0:
		limit = mini(limit,floori(float(coins)/int(quote.fee)))
	return maxi(0,limit)

## Reserve the whole run before starting any batch.
func queue_blend_run(title: String, mix: Array, pack: String, label: String, process: String, count: int, workshop_slot: int = -1) -> String:
	if count < 1 or count > blend_batch_limit(mix,pack,process,workshop_slot):
		return "Not enough stock, coins or queue space for this run."
	for batch in range(count):
		make_blend(title,mix,pack,label,false,true,process,workshop_slot)
	return "Production started: %s · %d batch(es)." % [title.strip_edges().left(24) if not title.strip_edges().is_empty() else "Farm blend",count]

func delete_blend_recipe(index: int) -> String:
	if index < 0 or index >= blend_recipes.size():
		return "Recipe not found."
	var title: String = blend_recipes[index].name
	blend_recipes.remove_at(index)
	return "%s removed." % title

## Each workshop can repeat one recipe independently.
func workshop_job_count(workshop_slot: int = -1) -> int:
	var slot := production_workshop(workshop_slot)
	var count := 0
	for job in blend_jobs:
		if int(job.get("workshop_slot",slot)) == slot:
			count += 1
	return count

func blend_repeat_for(workshop_slot: int = -1) -> Dictionary:
	var slot := production_workshop(workshop_slot)
	return blend_repeats.get(str(slot),{}) if slot >= 0 else {}

func _set_blend_repeat(recipe: Dictionary, workshop_slot: int) -> String:
	var slot := production_workshop(workshop_slot)
	if slot < 0:
		return "Build a workshop first."
	if not blend_repeat_for(slot).is_empty():
		return "Stop this workshop's repeat order first."
	if blend_quote(recipe.mix,str(recipe.pack),str(recipe.process),slot).is_empty():
		return "This recipe is invalid."
	var order := recipe.duplicate(true)
	order["workshop_slot"] = slot
	blend_repeats[str(slot)] = order
	sync_blend_repeat()
	return "Repeat order enabled for %s." % str(recipe.name)

func enable_blend_repeat(index: int, workshop_slot: int = -1) -> String:
	if index < 0 or index >= blend_recipes.size() or not has_building("workshop"):
		return "Choose a saved recipe and build a workshop first."
	return _set_blend_repeat(blend_recipes[index],workshop_slot)

## A recently made product can run automatically even if the recipe library is full.
func enable_showcase_repeat(index: int, workshop_slot: int = -1) -> String:
	if index < 0 or index >= product_showcase.size() or not has_building("workshop"):
		return "Choose a recent product and build a workshop first."
	return _set_blend_repeat(product_showcase[index],workshop_slot)

## Save the current design and start repeating it in one action. Never replace a
## different saved recipe with the same name.
func enable_draft_blend_repeat(title: String, mix: Array, pack: String, label: String, process: String, workshop_slot: int = -1) -> String:
	if not has_building("workshop") or not blend_repeat_for(workshop_slot).is_empty():
		return "Stop this workshop's repeat or build a workshop first."
	var name_value := title.strip_edges().left(24)
	if name_value.is_empty() or blend_quote(mix,pack,process).is_empty():
		return "Name a valid recipe first."
	var color_id := clean_blend_label(label) if pack == "branded" else "forest"
	for index in range(blend_recipes.size()):
		var recipe: Dictionary = blend_recipes[index]
		if str(recipe.name).nocasecmp_to(name_value) != 0:
			continue
		if recipe.mix != mix or str(recipe.pack) != pack or str(recipe.process) != process or str(recipe.label) != color_id:
			return "A different recipe has this name. Rename this product first."
		return enable_blend_repeat(index,workshop_slot)
	if blend_recipes.size() >= MAX_BLEND_RECIPES:
		return "Recipe library is full. Remove a recipe first."
	save_blend_recipe(name_value,mix,pack,color_id,process)
	return enable_blend_repeat(blend_recipes.size()-1,workshop_slot)

func stop_blend_repeat(workshop_slot: int = -1) -> String:
	var slot := production_workshop(workshop_slot)
	blend_repeats.erase(str(slot))
	# Paid batches stay available for normal collection.
	for job in blend_jobs:
		if int(job.get("workshop_slot",-1)) == slot:
			job.erase("repeat_job")
	return "Repeat stopped. Any paid batch remains in the queue."

func blend_repeat_status(workshop_slot: int = -1) -> String:
	var order := blend_repeat_for(workshop_slot)
	if order.is_empty():
		return "Repeat is off."
	var slot := int(order.workshop_slot)
	for job in blend_jobs:
		if int(job.get("workshop_slot",-1)) == slot and bool(job.get("repeat_job",false)):
			return "Waiting for storage." if float(job.ready_at) <= Time.get_unix_time_from_system() else "Producing %s." % order.name
	if blend_lots.size() >= MAX_BLEND_LOTS:
		return "Paused · storage full."
	if workshop_job_count(slot) > 0:
		return "Paused · production queue busy."
	var quote := blend_quote(order.mix,str(order.pack),str(order.process),slot)
	if quote.is_empty() or not bool(quote.get("available",false)) or crates < int(quote.get("units",0)):
		return "Paused · harvest more ingredients."
	if coins < int(quote.fee):
		return "Paused · need %d more coins." % (int(quote.fee)-coins)
	return "Ready to produce."

## Each station can advance one paid batch per tick. Offline time does not
## create additional batches.
func sync_blend_repeat() -> bool:
	var changed := false
	for order_value in blend_repeats.values():
		var order: Dictionary = order_value
		var slot := int(order.workshop_slot)
		if production_workshop(slot) != slot:
			continue
		var index := 0
		while index < blend_jobs.size():
			var job: Dictionary = blend_jobs[index]
			if int(job.get("workshop_slot",-1)) == slot and bool(job.get("repeat_job",false)) and float(job.ready_at) <= Time.get_unix_time_from_system() and blend_lots.size()+int(job.count) <= MAX_BLEND_LOTS:
				collect_blend(index,false)
				changed = true
			else:
				index += 1
		if workshop_job_count(slot) > 0 or blend_lots.size() >= MAX_BLEND_LOTS:
			continue
		var mix: Array = order.mix
		var quote := blend_quote(mix,str(order.pack),str(order.process),slot)
		if quote.is_empty() or not bool(quote.available) or crates < int(quote.units) or coins < int(quote.fee):
			continue
		var previous := blend_jobs.size()
		make_blend(str(order.name),mix,str(order.pack),str(order.label),false,true,str(order.process),slot)
		if blend_jobs.size() > previous:
			blend_jobs.back()["repeat_job"] = true
			changed = true
	return changed
	return changed

func make_blend(title: String, mix: Array, pack: String = "standard", label: String = "forest", sell_now: bool = false, queue: bool = false, process: String = "fresh", workshop_slot: int = -1) -> String:
	if not has_building("workshop"):
		return "Build a produce workshop first."
	if queue and workshop_job_count(workshop_slot) >= 3:
		return "Collect a production order first."
	if not queue and not sell_now and blend_lots.size() >= MAX_BLEND_LOTS:
		return "Sell a batch to free storage."
	var station := production_workshop(workshop_slot)
	if workshop_slot >= 0 and station != workshop_slot:
		return "That workshop is unavailable."
	var quote := blend_quote(mix,pack,process,station)
	if quote.is_empty():
		return "Choose two crops, or mill one crop; use two to six crates."
	if not bool(quote.available) or crates < int(quote.units):
		return "Harvest more unreserved crops first."
	if coins < int(quote.fee):
		return "Need %d more coins for processing." % (int(quote.fee)-coins)
	var name_value := title.strip_edges().left(24)
	if name_value.is_empty():
		name_value = "Farm blend"
	coins -= int(quote.fee)
	daily_created += 1
	for crop in range(mix.size()):
		crop_stock[str(crop)] = maxi(0,int(crop_stock.get(str(crop),0))-int(mix[crop]))
	crates -= int(quote.units)
	blend_name = name_value
	first_blend_started = true
	lesson_event("make_product")
	blend_mix = mix.duplicate()
	blend_pack = pack
	blend_process = process
	blend_label = clean_blend_label(label) if pack == "branded" else "forest"
	if queue:
		var now := Time.get_unix_time_from_system()
		var start := now
		for job in blend_jobs:
			if int(job.get("workshop_slot",production_workshop())) == station:
				start = maxf(start,float(job.ready_at))
		var lot := {"name":name_value,"mix":mix.duplicate(),"pack":pack,"label":blend_label,"process":process,"units":int(quote.units),
			"gross":int(quote.gross),"fee":int(quote.fee),"day":day,"workshop_slot":station}
		blend_jobs.append({"lot":lot,"count":1,"ready_at":start+int(quote.seconds),"workshop_slot":station})
		return "Production started: %s." % name_value
	remember_product({"name":name_value,"mix":mix,"pack":pack,"label":blend_label,"process":process},station)
	if sell_now:
		var sale := settle_sale(int(quote.gross),int(quote.units))
		coins += int(sale.net)
		debt -= int(sale.repayment)
		sales += int(quote.units)
		lesson_event("sell")
		_record_batch_sale()
		lesson_event("sell_product")
		return "Made and sold %s · +%d coins." % [name_value,int(sale.net)]
	blend_lots.append({"name":name_value,"mix":mix.duplicate(),"pack":pack,"label":blend_label,"process":process,"units":int(quote.units),
		"gross":int(quote.gross),"fee":int(quote.fee),"day":day,"workshop_slot":station})
	return "%s made. Sell it from the workshop." % name_value

## Count completed batches that fit in storage, in queue order.
func ready_blend_batches(now: float = -1.0, workshop_slot: int = -1) -> int:
	if now < 0:
		now = Time.get_unix_time_from_system()
	var total := 0
	for job in blend_jobs:
		if float(job.ready_at) <= now and (workshop_slot < 0 or int(job.get("workshop_slot",production_workshop())) == workshop_slot):
			total += int(job.count)
	return total

func collectible_blend_batches(workshop_slot: int = -1) -> int:
	var space := MAX_BLEND_LOTS - blend_lots.size()
	var total := 0
	var now := Time.get_unix_time_from_system()
	for job in blend_jobs:
		if workshop_slot >= 0 and int(job.get("workshop_slot",production_workshop())) != workshop_slot:
			continue
		var count := int(job.count)
		if float(job.ready_at) <= now and count <= space:
			total += count
			space -= count
	return total

func collect_ready_blends(workshop_slot: int = -1) -> String:
	var collected := 0
	var index := 0
	var now := Time.get_unix_time_from_system()
	while index < blend_jobs.size():
		var job: Dictionary = blend_jobs[index]
		var count := int(job.count)
		if workshop_slot >= 0 and int(job.get("workshop_slot",production_workshop())) != workshop_slot:
			index += 1
			continue
		if float(job.ready_at) <= now and blend_lots.size()+count <= MAX_BLEND_LOTS:
			var before := blend_lots.size()
			collect_blend(index,false)
			if blend_lots.size() > before:
				collected += count
				continue
		index += 1
	if collected == 0:
		return "No ready batches fit in storage."
	return "Collected %d batch(es) to storage." % collected

func stored_blend_count(workshop_slot: int = -1) -> int:
	var count := 0
	for lot in blend_lots:
		if workshop_slot < 0 or int(lot.get("workshop_slot",production_workshop())) == workshop_slot:
			count += 1
	return count

## Quote in the same order as sell_finished_blends, reducing debt per batch.
func finished_blend_sale_quote(workshop_slot: int = -1) -> Dictionary:
	var lots: Array = []
	for lot in blend_lots:
		if workshop_slot < 0 or int(lot.get("workshop_slot",production_workshop())) == workshop_slot:
			lots.append(lot)
	var now := Time.get_unix_time_from_system()
	for job in blend_jobs:
		if float(job.ready_at) <= now and (workshop_slot < 0 or int(job.get("workshop_slot",production_workshop())) == workshop_slot):
			for batch in range(int(job.count)):
				lots.append(job.lot)
	var balance := debt
	var net := 0
	var tax := 0
	var repayment := 0
	for lot in lots:
		var quote := settle_sale(int(lot.gross),int(lot.units),balance)
		net += int(quote.net)
		tax += int(quote.tax)
		repayment += int(quote.repayment)
		balance -= int(quote.repayment)
	return {"count":lots.size(),"net":net,"tax":tax,"repayment":repayment}

## Sell only finished products. Pending jobs and raw crops stay untouched.
func sell_finished_blends(workshop_slot: int = -1) -> String:
	var count := 0
	var before := coins
	var index := 0
	while index < blend_lots.size():
		if workshop_slot < 0 or int(blend_lots[index].get("workshop_slot",production_workshop())) == workshop_slot:
			sell_blend(index)
			count += 1
		else:
			index += 1
	index = 0
	var now := Time.get_unix_time_from_system()
	while index < blend_jobs.size():
		var job: Dictionary = blend_jobs[index]
		if float(job.ready_at) <= now and (workshop_slot < 0 or int(job.get("workshop_slot",production_workshop())) == workshop_slot):
			count += int(job.count)
			collect_blend(index,true)
		else:
			index += 1
	if count == 0:
		return "No finished products to sell."
	return "Sold %d batch(es) · +%d coins after tax and debt." % [count,coins-before]

func collect_blend(index: int, sell_now: bool = false) -> String:
	if index < 0 or index >= blend_jobs.size():
		return "Production order not found."
	var job: Dictionary = blend_jobs[index]
	if float(job.ready_at) > Time.get_unix_time_from_system():
		return "Production is still running."
	var count := int(job.count)
	if not sell_now and blend_lots.size()+count > MAX_BLEND_LOTS:
		return "Sell a batch to free storage."
	var lot: Dictionary = job.lot
	remember_product(lot,int(job.get("workshop_slot",production_workshop())))
	var received := 0
	for batch in range(count):
		if sell_now:
			var sale := settle_sale(int(lot.gross),int(lot.units))
			coins += int(sale.net)
			debt -= int(sale.repayment)
			sales += int(lot.units)
			received += int(sale.net)
			_record_batch_sale(lot)
			lesson_event("sell_product")
			lesson_event("sell")
		else:
			var stored := lot.duplicate(true)
			stored["workshop_slot"] = int(job.get("workshop_slot",production_workshop()))
			blend_lots.append(stored)
	blend_jobs.remove_at(index)
	return "Sold %s · +%d coins." % [lot.name,received] if sell_now else "Collected %s." % lot.name

## Deliver a finished order directly. Only the first batch receives the daily
## buyer bonus; any remaining batches in the run sell at the regular price.
func deliver_ready_blend(index: int) -> String:
	if index < 0 or index >= blend_jobs.size():
		return "Production order not found."
	var job: Dictionary = blend_jobs[index]
	var lot: Dictionary = job.lot
	if float(job.ready_at) > Time.get_unix_time_from_system():
		return "Production is still running."
	if not matches_blend_request(lot):
		return "This batch does not match the buyer request."
	var count := int(job.count)
	if count < 1:
		return "No batches to deliver."
	remember_product(lot,int(job.get("workshop_slot",production_workshop())))
	var received := 0
	for batch in range(count):
		var quote := blend_request_sale(lot) if batch == 0 else settle_sale(int(lot.gross),int(lot.units))
		coins += int(quote.net)
		debt -= int(quote.repayment)
		sales += int(lot.units)
		received += int(quote.net)
	blend_request_day = day
	_record_batch_sale(lot,count)
	lesson_event("sell_product")
	lesson_event("sell")
	blend_jobs.remove_at(index)
	return "Delivered %s · +%d coins%s." % [lot.name,received," (other batches sold at market price)" if count > 1 else ""]

func _record_batch_sale(lot: Dictionary = {}, count: int = 1) -> void:
	product_batches_sold += count
	career_events["product"] = true
	if bool(lot.get("refined",false)):
		career_events["refinedSale"] = true

## The price follows the stored lot, including any branding already paid for.
func refine_quote(index: int, preferred: int = -1) -> Dictionary:
	if index < 0 or index >= blend_lots.size():
		return {}
	var lot: Dictionary = blend_lots[index]
	if str(lot.get("process","fresh")) != "fresh" or bool(lot.get("refined",false)):
		return {}
	var slot := -1
	for building in buildings:
		if building.kind != "workshop" or int(building.level) < 2:
			continue
		var candidate := int(building.slot)
		if preferred >= 0 and preferred != candidate:
			continue
		slot = candidate
		if workshop_job_count(slot) < 3:
			break
	if slot < 0:
		return {}
	var fee := int(lot.units)*2
	var gross := ceili(int(lot.gross)*1.3)
	var before := settle_sale(int(lot.gross),int(lot.units))
	var after := settle_sale(gross,int(lot.units))
	return {"fee":fee,"gross":gross,"slot":slot,"seconds":10+int(lot.units)*4,
		"extra":int(after.net)-int(before.net)-fee,"available":coins >= fee and workshop_job_count(slot) < 3}

func refine_blend(index: int, preferred: int = -1) -> String:
	var quote := refine_quote(index,preferred)
	if quote.is_empty() or not bool(quote.available):
		return "Choose a fresh batch, a level 2 workshop and an available queue slot."
	var lot: Dictionary = blend_lots.pop_at(index)
	var start := Time.get_unix_time_from_system()
	for job in blend_jobs:
		if int(job.workshop_slot) == int(quote.slot):
			start = maxf(start,float(job.ready_at))
	coins -= int(quote.fee)
	lot.process = "dried"
	lot.refined = true
	lot.gross = int(quote.gross)
	lot.fee = int(lot.get("fee",0))+int(quote.fee)
	lot.workshop_slot = int(quote.slot)
	blend_jobs.append({"lot":lot,"count":1,"ready_at":start+int(quote.seconds),"workshop_slot":quote.slot})
	career_events["refine"] = true
	daily_created += 1
	return "Refining %s · %d seconds" % [lot.name,quote.seconds]

func sell_blend(index: int) -> String:
	if index < 0 or index >= blend_lots.size():
		return "Batch not found."
	var lot: Dictionary = blend_lots[index]
	var quote := settle_sale(int(lot.gross),int(lot.units))
	coins += int(quote.net)
	debt -= int(quote.repayment)
	sales += int(lot.units)
	lesson_event("sell")
	_record_batch_sale(lot)
	lesson_event("sell_product")
	blend_lots.remove_at(index)
	return "Sold %s for %d coins after tax and debt." % [lot.name,quote.net]

## A daily buyer accepts one named product with the requested crop and jar.
func blend_request() -> Dictionary:
	if level() < 2 or blend_request_day == day:
		return {}
	return {"crop":posmod(day-1+REGIONS.find(region),3 if level() >= 3 else 2),
		"pack":"branded" if day%2 == 0 else "standard","bonus":20}

func matches_blend_request(lot: Dictionary) -> bool:
	var request := blend_request()
	var mix: Variant = lot.get("mix",[])
	return not request.is_empty() and mix is Array and mix.size() > int(request.crop) and str(lot.get("pack","standard")) == str(request.pack) and int(mix[int(request.crop)]) > 0

func requested_blend() -> Array:
	var request := blend_request()
	if request.is_empty() or blend_available(int(request.crop)) < 1:
		return []
	for crop in range(CROP_NAMES.size()):
		if crop != int(request.crop) and blend_available(crop) > 0:
			var mix: Array = [0,0,0]
			mix[crop] = 1
			mix[int(request.crop)] = 1
			return mix
	return []

func blend_request_sale(lot: Dictionary) -> Dictionary:
	return settle_sale(ceili(float(int(lot.gross)*120)/100.0),int(lot.units))

## A production run earns the buyer bonus once; the rest sell at market price.
func blend_delivery_quote(lot: Dictionary, count: int = 1) -> Dictionary:
	var first := blend_request_sale(lot)
	var net := int(first.net)
	var balance := debt - int(first.repayment)
	for batch in range(1,maxi(1,count)):
		var regular := settle_sale(int(lot.gross),int(lot.units),balance)
		net += int(regular.net)
		balance -= int(regular.repayment)
	return {"net":net,"count":maxi(1,count)}

func deliver_blend(index: int) -> String:
	if index < 0 or index >= blend_lots.size() or not matches_blend_request(blend_lots[index]):
		return "This batch does not match the buyer request."
	var lot: Dictionary = blend_lots[index]
	var quote := blend_request_sale(lot)
	coins += int(quote.net)
	debt -= int(quote.repayment)
	sales += int(lot.units)
	blend_request_day = day
	_record_batch_sale(lot)
	lesson_event("sell_product")
	blend_lots.remove_at(index)
	lesson_event("sell")
	lesson_event("sell_product")
	return "Delivered %s · +%d coins." % [lot.name,quote.net]

func clean_blend_mix(value: Variant) -> Array:
	var result: Array = [0,0,0]
	if value is Array and value.size() == CROP_NAMES.size():
		for crop in range(result.size()):
			result[crop] = clampi(int(value[crop]),0,3)
	return result

## Offers lock their gross price and quantity when accepted. Building bonuses
## apply to market sales; delivery premiums are paid by the buyer instead.
func delivery_offer(crop: int) -> Dictionary:
	if crop < 0 or crop >= CROP_NAMES.size():
		return {}
	var terms: Dictionary = rules.get("deliveries",[{"units":3,"premium":115},{"units":4,"premium":125},{"units":5,"premium":135}])[crop]
	var tier := 1 + floori(float(maxi(0,level()-2))/2.0)
	var units := int(terms.units)*tier
	var gross := floori(float(market_price_numerator(crop)*units*int(terms.premium))/1000000.0)
	return {"crop":crop,"units":units,"gross":gross,"due":day+4,"premium":int(terms.premium)}

func accept_crop_delivery(crop: int) -> String:
	if level() < 2 or not crop_delivery.is_empty() or day < delivery_next_day:
		return "No delivery is available right now."
	var offer := delivery_offer(crop)
	if offer.is_empty() or level() < int(crop_rule(crop).level):
		return "Unlock this crop first."
	crop_delivery = offer
	return "%s delivery accepted. Due day %d." % [CROP_NAMES[crop],offer.due]

func cancel_crop_delivery() -> String:
	if crop_delivery.is_empty():
		return "No active delivery."
	crop_delivery.clear()
	delivery_next_day = day+1
	return "Delivery canceled. New offers open tomorrow."

func delivery_stock() -> int:
	if crop_delivery.is_empty():
		return 0
	return mini(crates,maxi(0,int(crop_stock.get(str(int(crop_delivery.crop)),0))))

func delivery_ready() -> bool:
	return not crop_delivery.is_empty() and day <= int(crop_delivery.due) and delivery_stock() >= int(crop_delivery.units)

func holding_delivery() -> bool:
	return not crop_delivery.is_empty() and delivery_stock() > 0

func deliver_crops() -> String:
	if crop_delivery.is_empty() or day > int(crop_delivery.due):
		return "No active delivery."
	var crop := int(crop_delivery.crop)
	var units := int(crop_delivery.units)
	if crates < units or int(crop_stock.get(str(crop),0)) < units:
		return "Harvest more %s first." % CROP_NAMES[crop]
	var quote := settle_sale(int(crop_delivery.gross),units)
	crop_stock[str(crop)] = int(crop_stock.get(str(crop),0))-units
	crates -= units
	debt -= int(quote.repayment)
	coins += int(quote.net)
	sales += units
	lesson_event("sell")
	crop_delivery.clear()
	delivery_next_day = day+1
	return "Delivered %d %s: +%d coins after %d tax and %d debt." % [units,CROP_NAMES[crop],quote.net,quote.tax,quote.repayment]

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
	lesson_event("expand")
	return "Farm expanded."

func part_at(x: int, z: int, sensor: bool = false) -> int:
	for i in range(assembly.size()):
		var part: Dictionary = assembly[i]
		if int(part.x) == x and int(part.z) == z and (part.category == "sensor" if sensor else part.category in ["frame","drive"]):
			return i
	return -1

func tool_at(x: int, z: int) -> int:
	for i in range(assembly.size()):
		var part: Dictionary = assembly[i]
		if part.category == "tool" and int(part.x) == x and int(part.z) == z:
			return i
	return -1

func _part_in(parts: Array, part: Dictionary) -> bool:
	for other in parts:
		if other.category == part.category and int(other.choice) == int(part.choice) and int(other.x) == int(part.x) and int(other.z) == int(part.z):
			return true
	return false

func _shared_farm_part(part: Dictionary) -> bool:
	var snapshot: Dictionary = fleet_snapshots.get(str(active_design_id),{})
	return _part_in(snapshot.get("assembly",[]),part)

func part_price(category: String, choice: int, x: int, z: int) -> int:
	var part := {"category":category,"choice":choice,"x":x,"z":z}
	return 0 if _shared_farm_part(part) else int(PARTS[category][choice].cost)

func part_refund(part: Dictionary) -> int:
	return 0 if _shared_farm_part(part) else int(PARTS[part.category][int(part.choice)].cost)

## Change a material or attachment in place, preserving the assembly topology.
func replacement_quote(index: int, choice: int) -> Dictionary:
	if index < 0 or index >= assembly.size():
		return {}
	var part: Dictionary = assembly[index]
	var category := str(part.category)
	if choice < 0 or choice >= PARTS[category].size() or choice == int(part.choice):
		return {}
	var cost := part_price(category,choice,int(part.x),int(part.z))
	var refund := part_refund(part)
	return {"cost":cost,"refund":refund,"balance":coins+refund-cost}

func replace_part(index: int, choice: int) -> String:
	var quote := replacement_quote(index,choice)
	if quote.is_empty():
		return "Choose a different version of this part."
	if int(quote.balance) < 0:
		return "Need %d more coins." % -int(quote.balance)
	coins = int(quote.balance)
	assembly[index].choice = choice
	return "Part changed. Test the updated machine before deploying."

func _refund_detached_farm_parts(id: int, editor_parts: Array) -> void:
	var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
	for part in snapshot.get("assembly",[]):
		if not _part_in(editor_parts,part):
			coins += int(PARTS[part.category][int(part.choice)].cost)

func placement_error(category: String, choice: int, x: int, z: int) -> String:
	if not PARTS.has(category) or choice < 0 or choice >= PARTS[category].size() or x < 0 or x >= 5 or z < 0 or z >= 3:
		return "Choose a valid part and square."
	var cell := part_at(x,z)
	if category in ["sensor","tool"]:
		if cell < 0 or assembly[cell].category != "frame" or (part_at(x,z,true) >= 0 if category == "sensor" else tool_at(x,z) >= 0):
			return "Place the attachment on a free frame square."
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
	var part := {"category":category,"choice":choice,"x":x,"z":z}
	var cost: int = 0 if _shared_farm_part(part) else int(PARTS[category][choice].cost)
	if coins < cost:
		return "Need %d more coins." % (cost-coins)
	return ""

func place(category: String, choice: int, x: int, z: int) -> String:
	var error := placement_error(category,choice,x,z)
	if not error.is_empty():
		return error
	var part := {"category":category,"choice":choice,"x":x,"z":z}
	if not _shared_farm_part(part):
		coins -= int(PARTS[category][choice].cost)
	assembly.append(part)
	return "Part attached."

## Snap a pair of wheels to opposite sides of a frame in one action.
func wheel_pair_quote(choice: int, preferred: Vector2i = Vector2i(-1,-1)) -> Dictionary:
	if choice < 0 or choice >= PARTS.drive.size():
		return {}
	var fallback: Dictionary = {}
	for frame in assembly:
		if frame.category != "frame" or int(frame.z) != 1:
			continue
		var x := int(frame.x)
		var slots: Array[Vector2i] = []
		var cost := 0
		var valid := true
		for z in [0,2]:
			var index := part_at(x,z)
			if index >= 0:
				if assembly[index].category != "drive":
					valid = false
				break
			else:
				var error := placement_error("drive",choice,x,z)
				if not error.is_empty() and not error.begins_with("Need "):
					valid = false
					break
				slots.append(Vector2i(x,z))
				cost += part_price("drive",choice,x,z)
		if not valid or slots.is_empty():
			continue
		var quote := {"slots":slots,"cost":cost}
		if preferred in slots:
			return quote
		if fallback.is_empty():
			fallback = quote
	return fallback if preferred == Vector2i(-1,-1) else {}

func place_wheel_pair(choice: int, preferred: Vector2i) -> String:
	var quote := wheel_pair_quote(choice,preferred)
	if quote.is_empty():
		return "No matching wheel positions."
	if coins < int(quote.cost):
		return "Need %d more coins." % (int(quote.cost)-coins)
	for slot in quote.slots:
		var result := place("drive",choice,slot.x,slot.y)
		if result != "Part attached.":
			return result
	return "Wheels attached."

## Quote a complete axle module beside the center spine, including both wheels.
func chassis_extension_quote(end: int = 0, frame_override: int = -1, wheel_override: int = -1) -> Dictionary:
	if frame_override < -1 or frame_override >= PARTS.frame.size() or wheel_override < -1 or wheel_override >= PARTS.drive.size():
		return {}
	# Zero preserves the original automatic placement order.
	var positions: Array = [3,4,1,0,2]
	if end > 0:
		positions = [4,3,2,1,0]
	elif end < 0:
		positions = [0,1,2,3,4]
	var first := 5
	var last := -1
	for part in assembly:
		if part.category == "frame" and int(part.z) == 1:
			first = mini(first,int(part.x))
			last = maxi(last,int(part.x))
	for x in positions:
		if (end > 0 and x <= last) or (end < 0 and x >= first):
			continue
		if part_at(x,1) >= 0 or part_at(x,0) >= 0 or part_at(x,2) >= 0:
			continue
		var parent := -1
		for neighbor in [x-1,x+1]:
			if neighbor < 0 or neighbor >= 5:
				continue
			var index := part_at(neighbor,1)
			if index >= 0 and assembly[index].category == "frame":
				parent = index
				break
		if parent < 0:
			continue
		var frame_choice := int(assembly[parent].choice)
		var wheel_choice := 0
		for part in assembly:
			if part.category == "drive":
				wheel_choice = int(part.choice)
				break
		if frame_override >= 0:
			frame_choice = frame_override
		if wheel_override >= 0:
			wheel_choice = wheel_override
		var cost := part_price("frame",frame_choice,x,1)
		cost += part_price("drive",wheel_choice,x,0) + part_price("drive",wheel_choice,x,2)
		return {"x":x,"frame":frame_choice,"wheel":wheel_choice,"cost":cost}
	return {}

func extend_chassis(end: int = 0, frame_override: int = -1, wheel_override: int = -1) -> String:
	var quote := chassis_extension_quote(end,frame_override,wheel_override)
	if quote.is_empty():
		return "No free center position for an axle."
	if coins < int(quote.cost):
		return "Need %d more coins." % (int(quote.cost)-coins)
	var previous := assembly.duplicate(true)
	var previous_coins := coins
	var x := int(quote.x)
	for spec in [["frame",int(quote.frame),1],["drive",int(quote.wheel),0],["drive",int(quote.wheel),2]]:
		var result := place(str(spec[0]),int(spec[1]),x,int(spec[2]))
		if result != "Part attached.":
			assembly = previous
			coins = previous_coins
			return result
	return "Chassis extended with a frame and two wheels."

func suggested_category() -> String:
	var frames := 0
	var wheels := 0
	var sensors := 0
	var tools := 0
	var wheel_sides: Array = []
	for part in assembly:
		match part.category:
			"frame": frames += 1
			"drive":
				wheels += 1
				if not int(part.z) in wheel_sides:
					wheel_sides.append(int(part.z))
			"sensor": sensors += 1
			"tool": tools += 1
	if frames == 0:
		return "frame"
	if wheels < 2 or wheel_sides.size() < 2:
		return "drive"
	if sensors == 0:
		return "sensor"
	if tools == 0:
		return "tool"
	return "frame"

func snap_slots(category: String, choice: int) -> Array[Vector2i]:
	var slots: Array[Vector2i] = []
	for z in range(3):
		for x in range(5):
			var error := placement_error(category,choice,x,z)
			# Show valid geometry even when the player needs more coins.
			if not error.is_empty() and not error.begins_with("Need "):
				continue
			if category == "drive":
				var sides: Array = []
				for part in assembly:
					if part.category == "drive" and not int(part.z) in sides:
						sides.append(int(part.z))
				if sides.size() == 1 and z in sides:
					continue
			slots.append(Vector2i(x,z))
	return slots

func undo_last_part() -> String:
	if assembly.is_empty():
		return "No parts to undo."
	return remove_index(assembly.size()-1)

func remove_part(x: int, z: int) -> String:
	var index := tool_at(x,z)
	if index < 0:
		index = part_at(x,z,true)
	if index < 0:
		index = part_at(x,z)
	return remove_index(index)

func remove_index(index: int) -> String:
	if index < 0 or index >= assembly.size():
		return "This square is empty."
	var x := int(assembly[index].x)
	var z := int(assembly[index].z)
	var part: Dictionary = assembly[index]
	if part.category == "frame":
		if part_at(x,z,true) >= 0 or tool_at(x,z) >= 0:
			return "Remove the attachments first."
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
	var shared := _shared_farm_part(part)
	if not shared:
		coins += int(PARTS[part.category][int(part.choice)].cost)
	assembly.remove_at(index)
	return "Part removed from the draft; it remains on the farm rover." if shared else "Part removed and coins refunded."

## Preview moves on a draft copy so invalid destinations never change the farm.
func move_slots(index: int) -> Array[Vector2i]:
	var slots: Array[Vector2i] = []
	if index < 0 or index >= assembly.size():
		return slots
	var original := assembly
	var balance := coins
	var part: Dictionary = original[index]
	assembly = original.duplicate(true)
	remove_index(index)
	if assembly.size() == original.size()-1:
		for slot in snap_slots(str(part.category),int(part.choice)):
			if slot != Vector2i(int(part.x),int(part.z)):
				slots.append(slot)
	assembly = original
	coins = balance
	return slots

func move_cost(index: int, slot: Vector2i) -> int:
	if index < 0 or index >= assembly.size():
		return 0
	var part: Dictionary = assembly[index]
	return part_price(str(part.category),int(part.choice),slot.x,slot.y) - part_refund(part)

## Find a legal single-part move that improves the support margin. The player
## previews and confirms the move through the normal editor before spending.
func balance_move_suggestion() -> Dictionary:
	var current := _rover_support(assembly)
	var best_margin := float(current.margin) + 0.005
	var best: Dictionary = {}
	for index in range(assembly.size()):
		for slot in move_slots(index):
			var cost := move_cost(index,slot)
			if cost > coins:
				continue
			var candidate := assembly.duplicate(true)
			candidate[index].x = slot.x
			candidate[index].z = slot.y
			var support := _rover_support(candidate)
			if float(support.margin) > best_margin:
				best_margin = float(support.margin)
				best = {"index":index,"slot":slot,"margin":best_margin,"cost":cost}
	return best

func move_part(index: int, slot: Vector2i) -> String:
	if index < 0 or index >= assembly.size():
		return "Choose a part to move."
	var original := assembly
	var balance := coins
	var part: Dictionary = original[index]
	assembly = original.duplicate(true)
	remove_index(index)
	if assembly.size() != original.size()-1:
		assembly = original
		coins = balance
		return "Remove attached parts or outer frames first."
	var result := place(str(part.category),int(part.choice),slot.x,slot.y)
	if result != "Part attached.":
		assembly = original
		coins = balance
		return result
	_sync_design()
	return "Part moved."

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
	return rover_profile(assembly,controller).mass

## Project part masses onto the ground and compare the center of mass with
## the convex hull of the wheel contact patches. Coordinates match RoverParts.
func _rover_support(parts: Array) -> Dictionary:
	var center := Vector2.ZERO
	var mass := 0.0
	var contacts := PackedVector2Array()
	for part in parts:
		var category := str(part.category)
		var choice := int(part.choice)
		var at := Vector2((int(part.x)-2)*0.28,(int(part.z)-1)*0.28)
		if category == "tool":
			at.x -= 0.15
		var weight := float(PARTS[category][choice].mass)
		center += at*weight
		mass += weight
		if category == "drive":
			var half_width := float(PARTS.drive[choice].half_width)
			for dx in [-0.09,0.09]:
				for dz in [-half_width,half_width]:
					contacts.append(at+Vector2(dx,dz))
	if mass > 0:
		center /= mass
	if contacts.size() < 4:
		return {"center":center,"hull":PackedVector2Array(),"margin":-1.0,"stable":false}
	var hull := Geometry2D.convex_hull(contacts)
	var margin := INF
	for i in range(hull.size()-1):
		var closest := Geometry2D.get_closest_point_to_segment(center,hull[i],hull[i+1])
		margin = minf(margin,center.distance_to(closest))
	var inside := Geometry2D.is_point_in_polygon(center,hull)
	return {"center":center,"hull":hull,"margin":margin if inside else -margin,"stable":inside and margin >= 0.01}

## Approximate game model: mass, torque, rolling resistance and support margin
## determine the acceleration limit. The track uses a conservative tipping bound.
func rover_profile(parts: Array, mode: String) -> Dictionary:
	var total := 0.0
	var wheels := 0
	var torque := 0.0
	var grip := 0.0
	var rolling := 0.0
	var frame_mass := 0.0
	var capacity := 0.0
	for part in parts:
		var part_mass := float(PARTS[part.category][int(part.choice)].mass)
		total += part_mass
		if part.category == "frame":
			frame_mass += part_mass
			capacity += 42.0 if int(part.choice) == 1 else 16.0
		if part.category == "drive":
			var wheel: Dictionary = PARTS.drive[int(part.choice)]
			wheels += 1
			torque += float(wheel.torque)
			grip += float(wheel.grip)
			rolling += float(wheel.rolling)
	var mass := maxf(1.0,total)
	var gravity := mass*9.81
	var traction := gravity*grip/maxi(1,wheels)
	var resistance := gravity*rolling/maxi(1,wheels)
	var support := _rover_support(parts)
	var tip_limit := maxf(0.1,9.81*maxf(0.0,float(support.margin))/0.22)
	var force := minf(minf(torque/0.14,traction),mass*tip_limit+resistance)
	var acceleration := maxf(0.0,(force-resistance)/mass)
	var speed := 1.2 if mode == "eco" else 1.75
	var payload := total-frame_mass
	return {"mass":mass,"wheels":wheels,"force":force,"rolling":resistance,
		"acceleration":acceleration,"speed":speed,"grip":grip/maxi(1,wheels),
		"payload":payload,"capacity":capacity,"overloaded":payload > capacity,
		"support":support,"stable":support.stable,
		"work_speed":clampf(3.0+acceleration*1.2,2.5,6.5)*(0.85 if mode == "eco" else 1.0)}

func design_controller(id: int) -> String:
	if fleet_snapshots.has(str(id)):
		return str(fleet_snapshots[str(id)].controller)
	if id == active_design_id:
		return controller
	for design in designs:
		if int(design.id) == id:
			return str(design.controller)
	return "steady"

func building_index(kind: String) -> int:
	for i in range(buildings.size()):
		if buildings[i].kind == kind:
			return i
	return -1

func slot_building(slot: int) -> int:
	for i in range(buildings.size()):
		if int(buildings[i].slot) == slot:
			return i
	return -1

func has_building(kind: String) -> bool:
	return building_level(kind) > 0

func building_count(kind: String) -> int:
	var count := 0
	for building in buildings:
		if building.kind == kind and int(building.get("level",1)) > 0:
			count += 1
	return count

func _building_at(kind: String, slot: int = -1) -> int:
	var index := slot_building(slot) if slot >= 0 else -1
	if slot < 0:
		for i in range(buildings.size()):
			if buildings[i].kind == kind and (index < 0 or int(buildings[i].level) > int(buildings[index].level)):
				index = i
	return index if index >= 0 and buildings[index].kind == kind else -1

func building_level(kind: String) -> int:
	var highest := 0
	for building in buildings:
		if building.kind == kind:
			highest = maxi(highest,int(building.get("level",1)))
	return highest

## Finished workshops and silos share a short transfer route when adjacent.
func logistics_neighbor(kind: String, point: Vector2, ignore_slot: int = -1) -> int:
	var other := "silo" if kind == "workshop" else ("workshop" if kind == "silo" else "")
	if other.is_empty():
		return -1
	for building in buildings:
		var slot := int(building.slot)
		if slot != ignore_slot and str(building.kind) == other and int(building.level) > 0 and building_position(slot).distance_to(point) <= LOGISTICS_DISTANCE:
			return slot
	return -1

## Irrigation and harvest crews share a service route when built close together.
func yard_link_partner(kind: String) -> String:
	match kind:
		"irrigation": return "harvest"
		"harvest": return "irrigation"
		"workshop": return "silo"
		"silo": return "workshop"
	return ""

func yard_link_neighbor(kind: String, point: Vector2, ignore_slot: int = -1) -> int:
	var partner := yard_link_partner(kind)
	if partner.is_empty():
		return -1
	for building in buildings:
		var slot := int(building.slot)
		if slot != ignore_slot and str(building.kind) == partner and int(building.level) > 0 and building_position(slot).distance_to(point) <= LOGISTICS_DISTANCE:
			return slot
	return -1

func field_service_linked() -> bool:
	return field_service_routes() > 0

## Match independent crews so no station or shed is counted twice.
func field_service_routes() -> int:
	return _service_routes_at()

## Count the same one-to-one routes for the current yard or a placement preview.
func _service_routes_at(kind: String = "", point: Vector2 = Vector2.ZERO, ignore_slot: int = -1, pairs: Dictionary = {}) -> int:
	var stations: Array[Vector2] = []
	var sheds: Array[Vector2] = []
	var station_slots: Array[int] = []
	var shed_slots: Array[int] = []
	for building in buildings:
		var slot := int(building.slot)
		if slot == ignore_slot or int(building.level) <= 0:
			continue
		if str(building.kind) == "irrigation":
			stations.append(building_position(slot))
			station_slots.append(slot)
		elif str(building.kind) == "harvest":
			sheds.append(building_position(slot))
			shed_slots.append(slot)
	if kind == "irrigation":
		stations.append(point)
		station_slots.append(-1)
	elif kind == "harvest":
		sheds.append(point)
		shed_slots.append(-1)
	var matched: Dictionary = {}
	for index in range(stations.size()):
		_match_service_position(index,stations,sheds,{},matched)
	for shed in matched:
		pairs[shed_slots[int(shed)]] = station_slots[int(matched[shed])]
	return matched.size()

## Harvest slot to irrigation slot, using the same matching as upkeep.
func field_service_pairs() -> Dictionary:
	var pairs := {}
	_service_routes_at("",Vector2.ZERO,-1,pairs)
	return pairs

func _match_service_position(index: int, stations: Array[Vector2], sheds: Array[Vector2], seen: Dictionary, matched: Dictionary) -> bool:
	for slot in range(sheds.size()):
		if seen.has(slot) or sheds[slot].distance_to(stations[index]) > LOGISTICS_DISTANCE:
			continue
		seen[slot] = true
		if not matched.has(slot) or _match_service_position(int(matched[slot]),stations,sheds,seen,matched):
			matched[slot] = index
			return true
	return false

## Preview the change in shared crews without charging or changing the yard.
func service_route_change(kind: String, point: Vector2, ignore_slot: int = -1) -> int:
	if kind not in ["irrigation","harvest"]:
		return 0
	return _service_routes_at(kind,point,ignore_slot)-field_service_routes()

func workshop_linked() -> bool:
	for building in buildings:
		if str(building.kind) == "workshop" and int(building.level) > 0 and logistics_neighbor("workshop",building_position(int(building.slot)),int(building.slot)) >= 0:
			return true
	return false

## Return the nearest free snapped position with a transfer route, or null.
func linked_yard_position(kind: String, rotation: int, ignore_slot: int, preferred: Vector2) -> Variant:
	var best: Variant = null
	var distance := INF
	for x in range(19):
		for z in range(-1,9):
			var point := Vector2(-4.5+float(x)*0.5,-6.25-float(z)*0.5)
			if not yard_position_valid(point,rotation,ignore_slot) or yard_link_neighbor(kind,point,ignore_slot) < 0:
				continue
			var d := point.distance_to(preferred)
			if d < distance:
				best = point
				distance = d
	return best

## Farm levels unlock crews for free; hiring can unlock them earlier.
func builder_capacity() -> int:
	var earned := 3 if level() >= 6 else (2 if level() >= 4 else 1)
	return maxi(earned,hired_builder_capacity)

func next_builder_cost() -> int:
	var capacity := builder_capacity()
	return 70 if capacity == 1 else (110 if capacity == 2 else 0)

func can_hire_builder() -> bool:
	var capacity := builder_capacity()
	return capacity < 3 and level() >= (2 if capacity == 1 else 4) and coins >= next_builder_cost()

func hire_builder() -> String:
	if not can_hire_builder():
		return "Builder unavailable. Check the farm level and coins."
	var cost := next_builder_cost()
	hired_builder_capacity = builder_capacity()+1
	coins -= cost
	return "Builder hired. %d projects can run at once." % builder_capacity()

## Construction slots are shared by new buildings and upgrades.

func builders_busy() -> int:
	var count := 0
	for building in buildings:
		if int(building.get("days_left",0)) > 0 and not bool(building.get("queued",false)):
			count += 1
	return count

func builders_available() -> int:
	return maxi(0,builder_capacity()-builders_busy())

func upgrade_cost(kind: String, slot: int = -1) -> int:
	var index := _building_at(kind,slot)
	var current := int(buildings[index].level) if index >= 0 else 0
	if current < 1 or current >= 3:
		return 0
	return int(BUILDINGS[kind].cost) if current == 2 else ceili(float(BUILDINGS[kind].cost) / 2.0)

func upgrade_building(kind: String, slot: int = -1) -> String:
	var index := _building_at(kind,slot)
	var current := int(buildings[index].level) if index >= 0 else 0
	if current < 1 or current >= 3:
		return "This building cannot be upgraded."
	if int(buildings[index].get("days_left",0)) > 0:
		return "A project is already in progress."
	if level() < current + 2:
		return "Reach farm level %d to upgrade." % (current+2)
	var cost := upgrade_cost(kind,slot)
	if coins < cost:
		return "Need %d more coins." % (cost-coins)
	coins -= cost
	var waiting := builders_available() == 0
	_start_project(index,current+1,cost)
	if waiting:
		_mark_project_queued(index)
		return "%s upgrade added to construction queue." % BUILDINGS[kind].name
	return "%s upgrade started. It will finish automatically." % BUILDINGS[kind].name

func _start_project(index: int, target: int, paid: int) -> void:
	ready_project_slots.erase(int(buildings[index].slot))
	buildings[index].erase("queued")
	buildings[index].erase("queue_order")
	buildings[index].pending_level = target
	buildings[index].days_left = BUILD_DAYS[target]
	buildings[index].project_paid = paid
	buildings[index].erase("player_helped")
	buildings[index].ready_at = Time.get_unix_time_from_system() + BUILD_DAYS[target]*BUILD_SECONDS_PER_DAY

## A shared FIFO order covers both new sites and upgrades of older buildings.
func _mark_project_queued(index: int) -> void:
	ready_project_slots.erase(int(buildings[index].slot))
	var order := 0
	for building in buildings:
		order = maxi(order,int(building.get("queue_order",0)))
	buildings[index]["queued"] = true
	buildings[index]["queue_order"] = order+1
	buildings[index].erase("ready_at")

## Reserved projects begin in queue order as soon as a builder is free.
func _start_waiting_projects(now: float = -1.0) -> int:
	if now < 0:
		now = Time.get_unix_time_from_system()
	var started := 0
	var waiting: Array[int] = []
	for index in range(buildings.size()):
		if bool(buildings[index].get("queued",false)):
			waiting.append(index)
	waiting.sort_custom(func(a: int, b: int) -> bool:
		return int(buildings[a].get("queue_order",a+1)) < int(buildings[b].get("queue_order",b+1))
	)
	for index in waiting:
		if builders_available() <= 0:
			break
		var building: Dictionary = buildings[index]
		building.erase("queued")
		building.erase("queue_order")
		var target := int(building.pending_level)
		building.days_left = BUILD_DAYS[target]
		building.ready_at = now + BUILD_DAYS[target]*BUILD_SECONDS_PER_DAY
		started += 1
	return started

func _complete_project(building: Dictionary) -> void:
	var slot := int(building.slot)
	if not slot in ready_project_slots:
		ready_project_slots.append(slot)
	building.erase("queued")
	building.erase("queue_order")
	if str(building.kind) == "workshop":
		career_events["workshop"] = true
		if int(building.pending_level) >= 2:
			career_events["workshopUpgrade"] = true
		lesson_event("workshop")
	if int(building.get("level",0)) > 0 and int(building.pending_level) > int(building.level):
		career_events["upgrade"] = true
	if not building_modules(building).is_empty():
		career_events["custom"] = true
	building.level = int(building.pending_level)
	building.pending_level = 0
	building.days_left = 0
	building.project_paid = 0
	building.erase("ready_at")
	building.erase("player_helped")
	_remember_transfer_route()

func project_seconds(slot: int, now: float = -1.0) -> int:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("days_left",0)) <= 0:
		return 0
	if bool(buildings[index].get("queued",false)):
		return 0
	if now < 0:
		now = Time.get_unix_time_from_system()
	return maxi(0,ceili(float(buildings[index].get("ready_at",now))-now))

## Each active project accepts one free contribution from the player.
func project_help_seconds(slot: int, now: float = -1.0) -> int:
	var index := slot_building(slot)
	if index < 0:
		return 0
	var building: Dictionary = buildings[index]
	if int(building.get("days_left",0)) <= 0 or bool(building.get("queued",false)) or bool(building.get("player_helped",false)):
		return 0
	return mini(15,project_seconds(slot,now))

func help_project(slot: int, now: float = -1.0) -> String:
	if now < 0:
		now = Time.get_unix_time_from_system()
	var seconds := project_help_seconds(slot,now)
	if seconds <= 0:
		return "This project cannot be helped right now."
	var index := slot_building(slot)
	var building: Dictionary = buildings[index]
	building.player_helped = true
	building.ready_at = maxf(now,float(building.get("ready_at",now))-seconds)
	sync_projects(now)
	if int(building.get("days_left",0)) == 0:
		return "%s is ready." % BUILDINGS[str(building.kind)].name
	return "Helped construction · %d seconds saved." % seconds

func project_rush_cost(slot: int, now: float = -1.0) -> int:
	return ceili(float(project_seconds(slot,now))/RUSH_SECONDS) * RUSH_COINS

## Three visual phases share the same clock as construction completion.
func project_progress(building: Dictionary, now: float = -1.0) -> float:
	if bool(building.get("queued",false)):
		return 0.0
	if int(building.get("days_left",0)) <= 0:
		return 1.0
	if now < 0:
		now = Time.get_unix_time_from_system()
	var target := clampi(int(building.get("pending_level",1)),1,3)
	var duration := float(BUILD_DAYS[target]*BUILD_SECONDS_PER_DAY)
	var remaining := float(building.get("ready_at",now+duration))-now
	return clampf(1.0-remaining/duration,0.0,1.0)

func project_stage(building: Dictionary, now: float = -1.0) -> int:
	return clampi(floori(project_progress(building,now)*3.0),0,2)

## The player approves a maximum quote; a clock change cannot increase the charge.
func rush_project(slot: int, approved_cost: int, now: float = -1.0) -> String:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("days_left",0)) <= 0:
		return "No project to finish."
	if bool(buildings[index].get("queued",false)):
		return "This project is waiting for a builder."
	var cost := project_rush_cost(slot,now)
	if cost > approved_cost:
		return "The finish price changed. Check the new price."
	if coins < cost:
		return "Need %d more coins." % (cost-coins)
	coins -= cost
	var kind := str(buildings[index].kind)
	_complete_project(buildings[index])
	_start_waiting_projects(now)
	return "%s is ready." % BUILDINGS[kind].name

## Returns the number of projects whose displayed stage changed.
func sync_projects(now: float = -1.0) -> int:
	if now < 0:
		now = Time.get_unix_time_from_system()
	var changed := 0
	for building in buildings:
		var days := int(building.get("days_left",0))
		if days <= 0 or bool(building.get("queued",false)):
			continue
		var remaining := float(building.get("ready_at",now + days*BUILD_SECONDS_PER_DAY)) - now
		var next_days := clampi(ceili(remaining / BUILD_SECONDS_PER_DAY),0,days)
		if next_days == days:
			continue
		changed += 1
		if next_days == 0:
			_complete_project(building)
		else:
			building.days_left = next_days
	return changed + _start_waiting_projects(now)

func cancel_project(slot: int) -> String:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("days_left",0)) <= 0:
		return "No project to cancel."
	var refund := int(buildings[index].get("project_paid",0))
	coins += refund
	if int(buildings[index].level) == 0:
		buildings.remove_at(index)
	else:
		buildings[index].days_left = 0
		buildings[index].pending_level = 0
		buildings[index].project_paid = 0
		buildings[index].erase("ready_at")
		buildings[index].erase("queued")
		buildings[index].erase("queue_order")
		buildings[index].erase("player_helped")
	_start_waiting_projects()
	return "Project canceled. Refunded %d coins." % refund

func building_effect(kind: String, level_value: int) -> String:
	match kind:
		"irrigation":
			return ["Water all planted plots.","Water planted plots when advancing the day.","New seeds are watered immediately."][level_value-1]
		"harvest":
			return ["Harvest all ripe plots.","Collect ripe crops when advancing the day.","Earn one extra crate per harvested plot."][level_value-1]
		"silo":
			return ["Add 10% to crop sales.","Add 15% to crop sales.","Add 20% to crop sales."][level_value-1]
		"workshop":
			return ["Make custom crop blends.","Reduce processing fees to 2 coins per crate.","Increase blend sale markup to 35%."][level_value-1]
		"nursery":
			return ["Save 1 coin per seed unit.","Save 2 coins per seed unit.","Save 3 coins per seed unit."][level_value-1] + " Maximum 4; seeds cost at least 1."
	return ""

func has_farm_machine(kind: String) -> bool:
	return kind in machines or (kind == "pump" and has_building("irrigation")) or (kind == "harvester" and has_building("harvest"))

## Returns -1 for an invalid building or fitting.
func building_quote(kind: String, modules: Variant = "") -> int:
	if not BUILDINGS.has(kind) or not valid_build_modules(kind,modules):
		return -1
	var total := int(BUILDINGS[kind].cost)
	for module in _module_list(modules):
		total += int(BUILD_MODULES[kind][module].cost)
	return total

## Describe the marginal benefits of adding this design to the current farm.
## These are the same caps and bonuses used by harvesting, sales and upkeep.
func building_design_impact(kind: String, modules: Array) -> String:
	if not valid_build_modules(kind,modules):
		return "Choose valid fittings."
	var effects: Array[String] = []
	var crates := mini(3,module_count(["tank","conveyor"]))
	var extra_crates := mini(3,module_count(["tank","conveyor"]) + int("tank" in modules) + int("conveyor" in modules)) - crates
	var bonus := crop_sale_bonus()
	var sale_after := minf(0.50,bonus + (0.10 if kind == "silo" else 0.0) + 0.03 * (int("sorter" in modules) + int("dryer" in modules)))
	match kind:
		"irrigation":
			effects.append("Water all planted plots.")
		"harvest":
			effects.append("Harvest all ripe plots.")
			if building_count("harvest") > 0:
				effects.append("+1 crate per plot from another shed.")
		"silo":
			pass
		"workshop":
			effects.append("Create and sell crop products.")
		"nursery":
			var nursery_spec: Dictionary = rules.get("nursery",{})
			var press := int(nursery_spec.get("press_saving",1))
			var saving := mini(int(nursery_spec.get("discount_cap",4)), maxi(1,building_level("nursery")) + press*(module_count(["seed_press"]) + int("seed_press" in modules))) - seed_discount()
			effects.append("Save %d coin(s) per seed unit." % saving if saving > 0 else "Seed discount is already at its cap.")
	if extra_crates > 0:
		effects.append("+%d crate per harvested plot." % extra_crates)
	elif "tank" in modules or "conveyor" in modules:
		effects.append("Extra crate bonus is already at its cap.")
	if sale_after > bonus:
		effects.append("+%d%% crop sale bonus." % roundi((sale_after-bonus)*100.0))
	elif kind == "silo" or "sorter" in modules or "dryer" in modules:
		effects.append("Crop sale bonus is already at its cap.")
	var solar := module_count(["solar"])
	var stations := maxi(0,building_count("irrigation")-1)
	if "solar" in modules or kind == "irrigation":
		var quote := upkeep_quote(day)
		var upkeep := int(quote.daily) + int(quote.monthly)
		var next_solar := solar + int("solar" in modules)
		var next_stations := stations + int(kind == "irrigation" and building_count("irrigation") > 0)
		var reduction := minf(0.80,0.10*next_stations + 0.08*next_solar)
		var next_total := maxi(1,mini(upkeep-next_solar,ceili(float(upkeep)*(1.0-reduction)))-field_service_routes())
		var saving := int(quote.total)-next_total
		if saving > 0:
			effects.append("Save %d coins on today's upkeep." % saving)
		elif "solar" in modules:
			effects.append("No further upkeep saving today.")
	if "mixer" in modules:
		effects.append("25% less production time in this workshop.")
	if "packer" in modules:
		effects.append("Save 2 coins per branded batch here.")
	return " ".join(effects)

func clean_building_name(value: Variant) -> String:
	if not value is String:
		return ""
	var result := ""
	for i in range(str(value).length()):
		var code := str(value).unicode_at(i)
		result += " " if code < 32 or code == 127 else str(value).substr(i,1)
	return result.strip_edges().left(32)

func rename_building(slot: int, title: String) -> String:
	var index := slot_building(slot)
	if index < 0:
		return "Building not found."
	buildings[index].name = clean_building_name(title)
	return "Building name saved."

## Custom finishes use a six digit RGB color and survive save and plan loading.
func valid_build_paint(value: String) -> bool:
	return value in BUILD_PAINTS or (value.length() == 7 and value.begins_with("#") and Color.html_is_valid(value))

func clean_build_paint(value: Variant) -> String:
	var finish := str(value).to_lower()
	return finish if valid_build_paint(finish) else "original"

func paint_building(slot: int, paint: String) -> String:
	var index := slot_building(slot)
	if index < 0 or not valid_build_paint(paint) or int(buildings[index].get("days_left",0)) > 0:
		return "This building cannot be painted yet."
	buildings[index].paint = clean_build_paint(paint)
	return "Building painted."

## Quote a complete edit before changing the building or spending coins.
func customization_quote(slot: int, modules: Array, paint: String) -> Dictionary:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("level",0)) < 1 or int(buildings[index].get("days_left",0)) > 0:
		return {}
	var kind := str(buildings[index].kind)
	if not valid_build_modules(kind,modules) or not valid_build_paint(paint):
		return {}
	var current := building_modules(buildings[index])
	var cost := 0
	var refund := 0
	for module in modules:
		if not module in current:
			cost += int(BUILD_MODULES[kind][module].cost)
	for module in current:
		if not module in modules:
			refund += floori(float(BUILD_MODULES[kind][module].cost)/2.0)
	return {"cost":cost,"refund":refund,"affordable":coins+refund >= cost}

func customize_building(slot: int, modules: Array, paint: String) -> String:
	var quote := customization_quote(slot,modules,paint)
	if quote.is_empty():
		return "This building cannot be customized yet."
	if not bool(quote.affordable):
		return "Need %d more coins." % (int(quote.cost)-int(quote.refund)-coins)
	var index := slot_building(slot)
	coins += int(quote.refund)-int(quote.cost)
	buildings[index].modules = modules.duplicate()
	buildings[index].erase("module")
	buildings[index].paint = clean_build_paint(paint)
	if not modules.is_empty():
		career_events["custom"] = true
	return "Building customized."

## Layouts store building designs and offsets in the first building's local
## coordinates. Placing a layout builds new structures at level one.
func clean_yard_layout(value: Variant) -> Dictionary:
	if not value is Dictionary or not value.get("items") is Array:
		return {}
	var title := clean_building_name(value.get("name",""))
	var raw: Array = value.items
	if title.is_empty() or raw.size() < 2 or raw.size() > MAX_LAYOUT_BUILDINGS:
		return {}
	var items: Array = []
	for item in raw:
		if not item is Dictionary or not BUILDINGS.has(item.get("kind")):
			return {}
		var kind := str(item.kind)
		var offset: Variant = item.get("offset")
		if not offset is Array or offset.size() != 2 or not valid_build_modules(kind,item.get("modules",[])):
			return {}
		var point := Vector2(float(offset[0]),float(offset[1]))
		if not point.is_finite() or point.length() > 16:
			return {}
		items.append({"kind":kind,"offset":[point.x,point.y],"rotation":posmod(int(item.get("rotation",0)),4),
			"modules":_module_list(item.get("modules",[])).duplicate(),"paint":clean_build_paint(item.get("paint","original")),
			"name":clean_building_name(item.get("name",""))})
	if Vector2(float(items[0].offset[0]),float(items[0].offset[1])).length() > 0.001 or int(items[0].rotation) != 0:
		return {}
	return {"name":title,"items":items}

func load_yard_layouts(value: Variant) -> Array:
	var result: Array = []
	var names: Array = []
	if not value is Array:
		return result
	for raw in value:
		var layout := clean_yard_layout(raw)
		if layout.is_empty() or str(layout.name).to_lower() in names:
			continue
		names.append(str(layout.name).to_lower())
		result.append(layout)
		if result.size() >= MAX_YARD_LAYOUTS:
			break
	return result

## Layout codes carry designs and relative positions, never farm balances.
func yard_blueprint(layout: Dictionary) -> String:
	var clean := clean_yard_layout(layout)
	if clean.is_empty():
		return ""
	var code := YARD_CODE_PREFIX + Marshalls.utf8_to_base64(JSON.stringify({"version":1,"layout":clean}))
	return code if not read_yard_blueprint(code).has("error") else ""

func read_yard_blueprint(code: String) -> Dictionary:
	var clean := code.strip_edges()
	if clean.length() > YARD_CODE_LIMIT or not clean.begins_with(YARD_CODE_PREFIX):
		return {"error":"Paste a valid AgriFarma yard code."}
	var payload := clean.substr(YARD_CODE_PREFIX.length())
	if payload.is_empty() or payload.length()%4 != 0:
		return {"error":"The yard code is incomplete."}
	var padding := false
	var pad_count := 0
	for ch in payload:
		if ch == "=":
			padding = true
			pad_count += 1
		elif padding or not "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".contains(ch):
			return {"error":"The yard code is invalid."}
	if pad_count > 2:
		return {"error":"The yard code is invalid."}
	var data: Variant = JSON.parse_string(Marshalls.base64_to_utf8(payload))
	if not data is Dictionary or data.get("version") != 1 or not data.get("layout") is Dictionary:
		return {"error":"This yard code is not supported."}
	var raw: Dictionary = data.layout
	if not raw.get("items") is Array:
		return {"error":"The code contains invalid buildings."}
	for item in raw.items:
		if not item is Dictionary or not item.get("offset") is Array or item.offset.size() != 2:
			return {"error":"The code contains invalid positions."}
		for coordinate in item.offset:
			if not (coordinate is int or coordinate is float) or not is_finite(float(coordinate)):
				return {"error":"The code contains invalid positions."}
		var rotation: Variant = item.get("rotation")
		if not (rotation is int or rotation is float) or float(rotation) != floorf(float(rotation)) or float(rotation) < 0 or float(rotation) > 3:
			return {"error":"The code contains invalid rotations."}
	var layout := clean_yard_layout(raw)
	if layout.is_empty():
		return {"error":"The code contains invalid buildings or fittings."}
	var placed: Array = []
	for item in layout.items:
		var point := Vector2(float(item.offset[0]),float(item.offset[1]))
		if not point.is_equal_approx(point.snapped(Vector2.ONE*YARD_GRID)):
			return {"error":"The layout is off the yard grid."}
		var half := yard_half_size(int(item.rotation))
		for other in placed:
			var delta: Vector2 = point-Vector2(other.point)
			var other_half: Vector2 = other.half
			if absf(delta.x) < half.x+other_half.x+YARD_GAP or absf(delta.y) < half.y+other_half.y+YARD_GAP:
				return {"error":"The buildings overlap."}
		placed.append({"point":point,"half":half})
	return layout

## Importing adds a reusable plan; building it still uses the placement quote.
func import_yard_blueprint(code: String, title: String) -> String:
	var layout := read_yard_blueprint(code)
	if layout.has("error"):
		return str(layout.error)
	var name_value := clean_building_name(title)
	if name_value.is_empty():
		return "Name the layout first."
	if yard_layouts.size() >= MAX_YARD_LAYOUTS:
		return "Layout library is full."
	for existing in yard_layouts:
		if str(existing.name).nocasecmp_to(name_value) == 0:
			return "A layout with that name already exists."
	layout.name = name_value
	yard_layouts.append(layout)
	return "Layout imported."

func save_yard_layout(slots: Array, title: String) -> String:
	var name_value := clean_building_name(title)
	if name_value.is_empty() or slots.size() < 2 or slots.size() > MAX_LAYOUT_BUILDINGS:
		return "Name the layout and select two or three buildings."
	for layout in yard_layouts:
		if str(layout.name).nocasecmp_to(name_value) == 0:
			return "A layout with that name already exists."
	if yard_layouts.size() >= MAX_YARD_LAYOUTS:
		return "Layout library is full."
	var seen: Array = []
	var items: Array = []
	var origin := Vector2.ZERO
	var facing := 0
	for value in slots:
		var slot := int(value)
		var index := slot_building(slot)
		if slot in seen or index < 0 or int(buildings[index].get("level",0)) < 1 or int(buildings[index].get("days_left",0)) > 0:
			return "Choose completed buildings."
		seen.append(slot)
		var building: Dictionary = buildings[index]
		if items.is_empty():
			origin = building_position(slot)
			facing = int(building.rotation)
		var offset := (building_position(slot)-origin).rotated(float(facing)*PI/2.0)
		items.append({"kind":str(building.kind),"offset":[offset.x,offset.y],
			"rotation":posmod(int(building.rotation)-facing,4),"modules":building_modules(building),
			"paint":str(building.get("paint","original")),"name":str(building.get("name",""))})
	return save_yard_layout_design({"name":name_value,"items":items})

## Make a temporary layout from existing buildings without saving a blueprint.
func yard_move_layout(slots: Array) -> Dictionary:
	if slots.size() < 2 or slots.size() > MAX_LAYOUT_BUILDINGS:
		return {}
	var items: Array = []
	var seen: Array = []
	var origin := Vector2.ZERO
	var facing := 0
	for value in slots:
		var slot := int(value)
		var index := slot_building(slot)
		if slot in seen or index < 0 or int(buildings[index].get("level",0)) < 1 or int(buildings[index].get("days_left",0)) > 0:
			return {}
		seen.append(slot)
		var building: Dictionary = buildings[index]
		if items.is_empty():
			origin = building_position(slot)
			facing = int(building.rotation)
		var offset := (building_position(slot)-origin).rotated(float(facing)*PI/2.0)
		items.append({"kind":str(building.kind),"offset":[offset.x,offset.y],
			"rotation":posmod(int(building.rotation)-facing,4),"modules":building_modules(building),
			"paint":str(building.get("paint","original")),"name":str(building.get("name",""))})
	return clean_yard_layout({"name":"Move buildings","items":items})

## Save a design made in the group editor or copied from the farm.
func save_yard_layout_design(value: Dictionary, replace_index: int = -1) -> String:
	var layout := clean_yard_layout(value)
	if layout.is_empty():
		return "Enter a name and choose two or three valid buildings."
	if replace_index >= yard_layouts.size():
		return "Layout no longer exists."
	if replace_index < 0 and yard_layouts.size() >= MAX_YARD_LAYOUTS:
		return "Layout library is full."
	for index in range(yard_layouts.size()):
		if index != replace_index and str(yard_layouts[index].name).nocasecmp_to(str(layout.name)) == 0:
			return "A layout with that name already exists."
	if replace_index >= 0:
		yard_layouts[replace_index] = layout
	else:
		yard_layouts.append(layout)
	career_events["layout"] = true
	return "Yard layout saved."

## Quote the whole layout before spending. Geometry is also returned when
## resources are short so the player can still position the preview.
func yard_layout_quote(layout: Dictionary, anchor: Vector2, facing: int, move_slots: Array = []) -> Dictionary:
	var clean := clean_yard_layout(layout)
	if clean.is_empty():
		return {"items":[],"cost":0,"fits":false,"error":"Invalid layout."}
	if not move_slots.is_empty():
		if yard_move_layout(move_slots).is_empty() or move_slots.size() != clean.items.size():
			return {"items":[],"cost":0,"fits":false,"error":"Choose completed buildings."}
		for i in range(move_slots.size()):
			if str(buildings[slot_building(int(move_slots[i]))].kind) != str(clean.items[i].kind):
				return {"items":[],"cost":0,"fits":false,"error":"A building has changed."}
	var free_slots: Array[int] = []
	for slot in range(open_build_slots()):
		if slot_building(slot) < 0:
			free_slots.append(slot)
	var items: Array = []
	var cost := 0
	var fits := true
	var error := ""
	for item in clean.items:
		var offset := Vector2(float(item.offset[0]),float(item.offset[1])).rotated(-float(facing)*PI/2.0)
		var point := snap_yard(anchor+offset) if move_slots.is_empty() else anchor+offset
		var rotation := posmod(facing+int(item.rotation),4)
		var half := yard_half_size(rotation)
		if not yard_position_valid(point,rotation,-1,move_slots):
			fits = false
		for other in items:
			var other_point: Vector2 = other.position
			var delta := point-other_point
			var other_half := yard_half_size(int(other.rotation))
			if absf(delta.x) < half.x+other_half.x+YARD_GAP and absf(delta.y) < half.y+other_half.y+YARD_GAP:
				fits = false
		var price := building_quote(str(item.kind),item.modules)
		cost += price if move_slots.is_empty() else 0
		if level() < int(BUILDINGS[item.kind].level):
			error = "Reach level %d for every building." % int(BUILDINGS[item.kind].level)
		items.append({"kind":item.kind,"position":point,"rotation":rotation,"modules":item.modules,
			"paint":item.paint,"name":item.name,"slot":int(move_slots[items.size()]) if not move_slots.is_empty() else (free_slots[items.size()] if items.size() < free_slots.size() else -1)})
	if not fits:
		error = "The layout overlaps a structure or leaves the yard."
	elif move_slots.is_empty() and free_slots.size() < items.size():
		error = "Expand the yard for %d free spots." % items.size()
	elif coins < cost:
		error = "Need %d more coins." % (cost-coins)
	var immediate := mini(builders_available(),items.size()) if move_slots.is_empty() else 0
	return {"items":items,"cost":cost,"fits":fits,"error":error,"immediate":immediate,"queued":items.size()-immediate if move_slots.is_empty() else 0}

## Move all transforms together after validating the final arrangement.
## Building records retain upgrades, jobs and fittings.
func move_yard_layout(layout: Dictionary, anchor: Vector2, facing: int, slots: Array) -> String:
	if slots.is_empty():
		return "Choose completed buildings."
	var quote := yard_layout_quote(layout,anchor,facing,slots)
	if not str(quote.error).is_empty():
		return str(quote.error)
	for item in quote.items:
		var index := slot_building(int(item.slot))
		var point: Vector2 = item.position
		buildings[index].position = [point.x,point.y]
		buildings[index].rotation = int(item.rotation)
	_remember_transfer_route()
	return "Buildings moved."

func find_yard_layout_spot(layout: Dictionary) -> Dictionary:
	for facing in range(4):
		for row in range(9):
			for column in range(21):
				var point := Vector2(-5.0+float(column)*0.5,-5.75-float(row)*0.5)
				var quote := yard_layout_quote(layout,point,facing)
				if bool(quote.fits):
					return {"position":point,"rotation":facing}
	return {}

func place_yard_layout(layout: Dictionary, anchor: Vector2, facing: int) -> String:
	var quote := yard_layout_quote(layout,anchor,facing)
	if not str(quote.error).is_empty():
		return str(quote.error)
	var before := buildings.duplicate(true)
	var old_coins := coins
	var old_daily := daily_created
	var old_events := career_events.duplicate(true)
	for item in quote.items:
		var note := place_building(str(item.kind),int(item.slot),int(item.rotation),false,-1,item.modules,str(item.paint),item.position,str(item.name),true)
		if not note.ends_with("started. It will finish automatically.") and not note.ends_with("added to construction queue."):
			buildings = before
			coins = old_coins
			daily_created = old_daily
			career_events = old_events
			return note
	return "Yard layout construction started."

func save_build_plan(slot: int, title: String) -> String:
	var index := slot_building(slot)
	if index < 0 or int(buildings[index].get("days_left",0)) > 0 or int(buildings[index].get("level",0)) < 1:
		return "Finish construction before saving a plan."
	var building: Dictionary = buildings[index]
	return save_build_design(str(building.kind),building_modules(building),str(building.get("paint","original")),int(building.rotation),title)

## Match the physical design, regardless of its location or upgrade level.
func matching_build_plan(slot: int) -> int:
	var index := slot_building(slot)
	if index < 0:
		return -1
	var building: Dictionary = buildings[index]
	var modules := building_modules(building)
	var paint := clean_build_paint(building.get("paint","original"))
	var rotation := posmod(int(building.rotation),4)
	for i in range(build_plans.size()):
		var plan: Dictionary = build_plans[i]
		if str(plan.kind) == str(building.kind) and plan.modules == modules and str(plan.paint) == paint and int(plan.rotation) == rotation:
			return i
	return -1

func save_build_design(kind: String, modules: Array, paint: String, rotation: int, title: String) -> String:
	var name := title.strip_edges().left(32)
	if not BUILDINGS.has(kind) or not valid_build_modules(kind,modules):
		return "Choose a valid building and parts."
	if name.is_empty():
		return "Enter a name for the plan."
	for plan in build_plans:
		if str(plan.name).to_lower() == name.to_lower():
			return "A plan with that name already exists."
	if build_plans.size() >= MAX_BUILD_PLANS:
		return "Plan library is full. Delete a plan to make room."
	build_plans.append({"name":name,"kind":kind,"modules":modules.duplicate(),
		"paint":clean_build_paint(paint),"rotation":posmod(rotation,4)})
	if pinned_build_plan.is_empty():
		pinned_build_plan = name
	return "Building plan saved."

func delete_build_plan(index: int) -> void:
	if index >= 0 and index < build_plans.size():
		var was_pinned := str(build_plans[index].name) == pinned_build_plan
		build_plans.remove_at(index)
		if was_pinned:
			pinned_build_plan = str(build_plans[0].name) if not build_plans.is_empty() else ""

func pinned_plan_index() -> int:
	for index in range(build_plans.size()):
		if str(build_plans[index].name) == pinned_build_plan:
			return index
	return -1

func pin_build_plan(index: int) -> void:
	if index >= 0 and index < build_plans.size():
		pinned_build_plan = str(build_plans[index].name)

## Editing a plan changes the library only. Existing buildings keep their design.
func update_build_plan(index: int, kind: String, modules: Array, paint: String, rotation: int, title: String) -> String:
	if index < 0 or index >= build_plans.size():
		return "Plan not found."
	var name := title.strip_edges().left(32)
	if name.is_empty():
		return "Enter a name for the plan."
	if not BUILDINGS.has(kind) or not valid_build_modules(kind,modules):
		return "Choose a valid building and parts."
	for i in range(build_plans.size()):
		if i != index and str(build_plans[i].name).to_lower() == name.to_lower():
			return "A plan with that name already exists."
	if str(build_plans[index].name) == pinned_build_plan:
		pinned_build_plan = name
	build_plans[index] = {"name":name,"kind":kind,"modules":modules.duplicate(),
		"paint":clean_build_paint(paint),"rotation":posmod(rotation,4)}
	return "Building plan updated."

func load_build_plans(value: Variant) -> Array:
	var plans: Array = []
	if not value is Array:
		return plans
	var names: Array = []
	for item in value:
		if plans.size() >= MAX_BUILD_PLANS:
			break
		if not item is Dictionary or not BUILDINGS.has(item.get("kind")):
			continue
		var name := str(item.get("name","")).strip_edges().left(32)
		var kind := str(item.kind)
		var modules: Variant = item.get("modules",[])
		if name.is_empty() or name.to_lower() in names or not valid_build_modules(kind,modules):
			continue
		names.append(name.to_lower())
		plans.append({"name":name,"kind":kind,"modules":_module_list(modules).duplicate(),
			"paint":clean_build_paint(item.get("paint","original")),"rotation":posmod(int(item.get("rotation",0)),4)})
	return plans

func yard_center(slot: int) -> Vector2:
	return YARD_CENTERS[clampi(slot,0,BUILD_SLOTS-1)]

func building_position(slot: int) -> Vector2:
	var index := slot_building(slot)
	if index >= 0:
		var value: Variant = buildings[index].get("position")
		if value is Array and value.size() == 2:
			return Vector2(float(value[0]),float(value[1]))
	return yard_center(slot)

func snap_yard(point: Vector2) -> Vector2:
	return Vector2(-4.5+round((point.x+4.5)/YARD_GRID)*YARD_GRID,
		-6.25+round((point.y+6.25)/YARD_GRID)*YARD_GRID)

func yard_half_size(rotation: int) -> Vector2:
	return Vector2(0.85,0.98) if posmod(rotation,2) == 1 else Vector2(0.98,0.85)

func decor_valid(kind: String, point: Vector2, rotation: int, ignore: int = -1) -> bool:
	if not YardDecor.SPECS.has(kind) or not point.is_finite():
		return false
	var area := YardDecor.footprint(kind,point,rotation)
	var back := -10.85 if open_build_slots() > 4 else -7.8
	if area.position.x < -5.6 or area.end.x > 5.6 or area.position.y < back or area.end.y > -4.7:
		return false
	for building in buildings:
		var center := building_position(int(building.slot))
		var half := yard_half_size(int(building.rotation))+Vector2.ONE*YARD_GAP
		if area.intersects(Rect2(center-half,half*2)):
			return false
	for i in range(yard_decor.size()):
		if i == ignore:
			continue
		var item: Dictionary = yard_decor[i]
		if area.grow(0.04).intersects(YardDecor.footprint(str(item.kind),item.position,int(item.rotation))):
			return false
	return true

func place_decor(kind: String, point: Vector2, rotation: int, moving: int = -1) -> String:
	point = snap_yard(point)
	if not decor_valid(kind,point,rotation,moving):
		return "Choose clear ground inside the yard."
	if moving >= 0:
		if moving >= yard_decor.size() or yard_decor[moving].kind != kind:
			return "Decoration not found."
		yard_decor[moving].position = point
		yard_decor[moving].rotation = posmod(rotation,4)
		return "Decoration moved."
	if level() < 2 or yard_decor.size() >= YardDecor.LIMIT:
		return "Reach level 2 or remove a decoration first."
	var cost: int = YardDecor.SPECS[kind].cost
	if coins < cost:
		return "Need %d more coins." % (cost-coins)
	coins -= cost
	yard_decor.append({"kind":kind,"position":point,"rotation":posmod(rotation,4)})
	return "Decoration placed."

func remove_decor(index: int) -> String:
	if index < 0 or index >= yard_decor.size():
		return "Decoration not found."
	var refund := floori(float(YardDecor.SPECS[yard_decor[index].kind].cost)/2.0)
	yard_decor.remove_at(index)
	coins += refund
	return "Decoration removed · +%d coins." % refund

## Check the entire footprint against the unlocked yard and other buildings.
func yard_position_valid(point: Vector2, rotation: int, ignore_slot: int = -1, ignore_slots: Array = []) -> bool:
	return yard_position_issue(point,rotation,ignore_slot,ignore_slots).is_empty()

## Explain the same footprint checks used to accept construction.
func yard_position_issue(point: Vector2, rotation: int, ignore_slot: int = -1, ignore_slots: Array = []) -> String:
	if not point.is_finite():
		return "Choose a yard spot"
	var half := yard_half_size(rotation)
	var back := -10.85 if open_build_slots() > 4 else -7.8
	if point.x-half.x < -5.6 or point.x+half.x > 5.6 or point.y-half.y < back or point.y+half.y > -4.7:
		return "Outside yard"
	for building in buildings:
		var slot := int(building.slot)
		if slot == ignore_slot or slot in ignore_slots:
			continue
		var other := building_position(slot)
		var other_half := yard_half_size(int(building.rotation))
		if absf(point.x-other.x) < half.x+other_half.x+YARD_GAP and absf(point.y-other.y) < half.y+other_half.y+YARD_GAP:
			var title := str(building.get("name",""))
			if title.is_empty():
				title = str(BUILDINGS[str(building.kind)].name)
			return "Too close to %s" % title
	var area := Rect2(point-half-Vector2.ONE*YARD_GAP,(half+Vector2.ONE*YARD_GAP)*2)
	for item in yard_decor:
		if area.intersects(YardDecor.footprint(str(item.kind),item.position,int(item.rotation))):
			return "Blocked by yard decor"
	return ""

## Magnetize nearby edges and center lines to existing buildings on the yard grid.
## Exact controller nudges bypass this helper.
func aligned_yard_position(point: Vector2, rotation: int, ignore_slot: int = -1) -> Vector2:
	var best := point
	var best_distance := 0.76
	var half := yard_half_size(rotation)
	var already_clear := yard_position_valid(point,rotation,ignore_slot)
	for building in buildings:
		var slot := int(building.slot)
		if slot == ignore_slot:
			continue
		var other := building_position(slot)
		if already_clear and (absf(point.x-other.x) < 0.001 or absf(point.y-other.y) < 0.001):
			return point
		var other_half := yard_half_size(int(building.rotation))
		var dx := ceilf((half.x+other_half.x+YARD_GAP)/YARD_GRID)*YARD_GRID
		var dz := ceilf((half.y+other_half.y+YARD_GAP)/YARD_GRID)*YARD_GRID
		var candidates := [
			Vector2(other.x,point.y),Vector2(point.x,other.y),
			Vector2(other.x-dx,other.y),Vector2(other.x+dx,other.y),
			Vector2(other.x,other.y-dz),Vector2(other.x,other.y+dz)
		]
		for candidate: Vector2 in candidates:
			var distance := candidate.distance_to(point)
			if distance > 0.001 and distance < best_distance and yard_position_valid(candidate,rotation,ignore_slot):
				best = candidate
				best_distance = distance
	return best

## Pick a nearby legal grid point when starting a placement.
func available_yard_position(preferred: Vector2, rotation: int, ignore_slot: int = -1) -> Vector2:
	if yard_position_valid(preferred,rotation,ignore_slot):
		return preferred
	var best := preferred
	var distance := INF
	for x in range(19):
		for z in range(-1,9):
			var point := Vector2(-4.5+float(x)*YARD_GRID,-6.25-float(z)*YARD_GRID)
			var d := point.distance_squared_to(preferred)
			if d < distance and yard_position_valid(point,rotation,ignore_slot):
				best = point
				distance = d
	return best

func place_building(kind: String, slot: int, rotation: int, moving: bool, source_slot: int = -1, modules: Variant = "", paint: String = "", position: Variant = null, title: String = "", queue_if_busy: bool = false) -> String:
	if not BUILDINGS.has(kind) or slot < 0 or slot >= BUILD_SLOTS:
		return "Choose a valid construction spot."
	if slot >= open_build_slots():
		return "Expand the yard to open this spot."
	var existing := _building_at(kind,source_slot) if moving else -1
	var occupied := slot_building(slot)
	if occupied >= 0 and occupied != existing:
		return "That spot is occupied."
	var at: Vector2 = position if position is Vector2 else (building_position(source_slot) if moving and slot == source_slot else yard_center(slot))
	if not yard_position_valid(at,rotation,source_slot if moving else -1):
		return "Building overlaps another structure or leaves the yard."
	if moving:
		if existing < 0:
			return "Building not found."
		buildings[existing].slot = slot
		buildings[existing].rotation = posmod(rotation,4)
		buildings[existing].position = [at.x,at.y]
		if not paint.is_empty():
			buildings[existing].paint = clean_build_paint(paint)
		_remember_transfer_route()
		return "Building moved."
	if builders_available() == 0 and not queue_if_busy:
		return "All builders are busy. Wait for a project to finish."
	var spec: Dictionary = BUILDINGS[kind]
	var total := building_quote(kind,modules)
	if total < 0:
		return "Choose a valid building part."
	if level() < int(spec.level):
		return "Reach level %d to build." % spec.level
	if coins < total:
		return "Need %d more coins." % (total-coins)
	coins -= total
	buildings.append({"kind":kind,"slot":slot,"rotation":posmod(rotation,4),"level":0,"paint":clean_build_paint(paint),"position":[at.x,at.y]})
	buildings.back().name = clean_building_name(title)
	var fitted := _module_list(modules)
	if not fitted.is_empty():
		buildings.back().modules = fitted.duplicate()
		career_events["custom"] = true
	var waiting := builders_available() == 0
	_start_project(buildings.size()-1,1,total)
	if waiting:
		_mark_project_queued(buildings.size()-1)
	daily_created += 1
	if waiting:
		return "%s added to construction queue." % spec.name
	return "%s construction started. It will finish automatically." % spec.name

func building_refund(kind: String, slot: int = -1) -> int:
	var index := _building_at(kind,slot)
	var current := int(buildings[index].level) if index >= 0 else 0
	if current < 1:
		return 0
	var base := int(BUILDINGS[kind].cost)
	var invested := base
	if current >= 2:
		invested += ceili(float(base) / 2.0)
	if current >= 3:
		invested += base
	for module in building_modules(buildings[index]):
		invested += int(BUILD_MODULES[kind][module].cost)
	return floori(float(invested) / 2.0)

func sell_building(kind: String, slot: int = -1) -> String:
	var index := _building_at(kind,slot)
	if index < 0:
		return "Building not found."
	if int(buildings[index].get("days_left",0)) > 0:
		return "Cancel the project before selling."
	if kind == "workshop" and workshop_has_jobs(int(buildings[index].slot)):
		return "Collect this workshop's batches before selling it."
	if kind == "workshop" and not blend_repeat_for(int(buildings[index].slot)).is_empty():
		return "Stop this workshop's repeat order before selling it."
	var refund := building_refund(kind,slot)
	ready_project_slots.erase(int(buildings[index].slot))
	if kind == "workshop":
		workshop_displays.erase(str(int(buildings[index].slot)))
	buildings.remove_at(index)
	coins += refund
	return "Building sold for %d coins." % refund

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
	if not has_farm_machine(kind):
		return "Build this machine in Farm office first."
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

func _sync_design() -> void:
	for design in designs:
		if int(design.id) == active_design_id:
			design.assembly = assembly
			design.controller = controller
			design.program = program
			return

func select_design(id: int) -> void:
	_sync_design()
	for design in designs:
		if int(design.id) == id:
			active_design_id = id
			assembly = design.assembly
			controller = str(design.controller)
			program = clean_program(design.get("program",DEFAULT_PROGRAM))
			return

func new_design() -> bool:
	if designs.size() >= MAX_DESIGNS:
		return false
	_sync_design()
	var id := next_design_id
	next_design_id += 1
	designs.append({"id":id,"name":"Rover %d" % id,"assembly":[],"controller":"steady"})
	select_design(id)
	return true

## Portable designs contain parts and behavior only, never verification or farm state.
const BLUEPRINT_PREFIX := "AFR1:"
const BLUEPRINT_MAX_LENGTH := 8192

func rover_blueprint() -> String:
	if not ready_rover():
		return ""
	var has_tool := false
	for part in assembly:
		has_tool = has_tool or part.category == "tool"
	var profile := rover_profile(assembly,controller)
	if not has_tool or not valid_program() or bool(profile.overloaded) or not bool(profile.stable):
		return ""
	var data := {"version":1,"name":design_name(active_design_id),"parts":assembly,
		"controller":controller,"program":program,"paint":design_paint(active_design_id),
		"jobs":design_job_order(active_design_id)}
	return BLUEPRINT_PREFIX + Marshalls.utf8_to_base64(JSON.stringify(data))

## Validate imported geometry using the same placement rules as the workshop.
func read_rover_blueprint(code: String) -> Dictionary:
	var clean := code.strip_edges()
	if clean.length() > BLUEPRINT_MAX_LENGTH or not clean.begins_with(BLUEPRINT_PREFIX):
		return {"error":"Paste a valid AgriFarma rover code."}
	var parsed: Variant = JSON.parse_string(Marshalls.base64_to_utf8(clean.substr(BLUEPRINT_PREFIX.length())))
	if not parsed is Dictionary or parsed.get("version") != 1:
		return {"error":"This blueprint format is not supported."}
	var parts: Variant = parsed.get("parts")
	var blocks: Variant = parsed.get("program")
	if not parts is Array or parts.is_empty() or parts.size() > 45 or not blocks is Array or not program_is_valid(blocks):
		return {"error":"The code contains invalid parts or behavior."}
	for part in parts:
		if not part is Dictionary or not part.get("category") is String:
			return {"error":"The code contains invalid parts."}
		for key in ["choice","x","z"]:
			var value: Variant = part.get(key)
			if not (value is int or value is float) or float(value) != floorf(float(value)):
				return {"error":"The code contains invalid part coordinates."}
	if not _valid_parts(parts):
		return {"error":"The code contains invalid parts."}
	if str(parsed.get("controller","")) not in ["steady","eco"] or str(parsed.get("paint","")) not in PAINTS:
		return {"error":"The code contains an invalid controller or finish."}
	var scratch = get_script().new()
	scratch.coins = 100000
	var pending: Array = parts.duplicate(true)
	# Frames can be listed in any order; attach each connected frame first.
	for category in ["frame","drive","sensor","tool"]:
		var progress := true
		while progress:
			progress = false
			for i in range(pending.size()-1,-1,-1):
				var part: Dictionary = pending[i]
				if str(part.category) != category:
					continue
				var result: String = scratch.place(category,int(part.choice),int(part.x),int(part.z))
				if result == "Part attached.":
					pending.remove_at(i)
					progress = true
	if not pending.is_empty() or not scratch.ready_rover():
		return {"error":"The code does not form a connected rover."}
	var has_tool := false
	for part in scratch.assembly:
		has_tool = has_tool or part.category == "tool"
	var profile: Dictionary = scratch.rover_profile(scratch.assembly,str(parsed.controller))
	if not has_tool or bool(profile.overloaded) or not bool(profile.stable):
		return {"error":"The rover needs a tool and a stable, supported frame."}
	var title := str(parsed.get("name","Rover")).strip_edges().left(32)
	return {"name":title if not title.is_empty() else "Rover","parts":scratch.assembly.duplicate(true),
		"controller":str(parsed.controller),"program":blocks.duplicate(),"paint":str(parsed.paint),
		"jobs":scratch.clean_job_order(parsed.get("jobs"),scratch.assembly),"cost":100000-int(scratch.coins)}

func import_rover_blueprint(code: String) -> String:
	var plan := read_rover_blueprint(code)
	if plan.has("error"):
		return str(plan.error)
	if designs.size() >= MAX_DESIGNS:
		return "Design library is full."
	if coins < int(plan.cost):
		return "Need %d more coins for these parts." % (int(plan.cost)-coins)
	if not new_design():
		return "Design library is full."
	coins -= int(plan.cost)
	assembly.append_array(plan.parts.duplicate(true))
	controller = str(plan.controller)
	program = plan.program.duplicate()
	set_design_paint(str(plan.paint))
	for design in designs:
		if int(design.id) == active_design_id:
			design.name = str(plan.name)
			design.jobOrder = plan.jobs.duplicate()
			break
	_sync_design()
	return "Blueprint built. Run a drive test before deploying."

## A copy buys its own parts. An identical tested design retains its verification.
func duplicate_design_cost() -> int:
	var cost := 0
	for part in assembly:
		cost += int(PARTS[part.category][int(part.choice)].cost)
	return cost

func duplicate_design() -> String:
	if designs.size() >= MAX_DESIGNS:
		return "Design library is full."
	if assembly.is_empty():
		return "There are no parts to copy."
	var cost := duplicate_design_cost()
	if coins < cost:
		return "Need %d more coins to copy this design." % (cost-coins)
	var verified := can_deploy()
	var signature := _signature(assembly,controller,program) if verified else ""
	_sync_design()
	var source_name := design_name(active_design_id)
	var copy_name := (source_name.left(25) + " copy").left(32)
	var suffix := 2
	while _design_name_exists(copy_name):
		copy_name = "%s copy %d" % [source_name.left(20),suffix]
		suffix += 1
	var copied_parts := assembly.duplicate(true)
	var copied_program := program.duplicate()
	var id := next_design_id
	next_design_id += 1
	coins -= cost
	designs.append({"id":id,"name":copy_name,"verified":signature,
		"assembly":copied_parts,"controller":controller,"program":copied_program,"paint":design_paint(active_design_id),"jobOrder":design_job_order(active_design_id)})
	select_design(id)
	return "Design copied for %d coins." % cost

func _design_name_exists(value: String) -> bool:
	for design in designs:
		if str(design.name).nocasecmp_to(value) == 0:
			return true
	return false

## Manufacture and deploy an identical verified machine in one action.
func build_farm_copy() -> String:
	if not can_deploy():
		return "Test this design before building a farm copy."
	if fleet_ids.size() >= MAX_FLEET:
		return "The farm has three rovers. Remove one first."
	if designs.size() >= MAX_DESIGNS or coins < duplicate_design_cost():
		return "Free a design slot or earn more coins first."
	var copied := duplicate_design()
	if not copied.begins_with("Design copied"):
		return copied
	var deployed := deploy_design()
	return "Farm copy built and deployed · %d coins." % duplicate_design_cost() if deployed == "Rover deployed. Its tool can now work selected plots." else deployed

func rename_design(value: String) -> void:
	var clean := value.strip_edges().left(32)
	if clean.is_empty():
		return
	for design in designs:
		if int(design.id) == active_design_id:
			design.name = clean
			return

func clean_paint(value: Variant) -> String:
	return str(value) if str(value) in PAINTS else "slate"

func clean_job_order(value: Variant, parts: Array) -> Array:
	var jobs := ["water", "harvest", "plant"]
	var supported: Array = []
	for part in parts:
		if part is Dictionary and part.get("category") == "tool":
			var choice := int(part.get("choice", -1))
			if choice >= 0 and choice < jobs.size() and not jobs[choice] in supported:
				supported.append(jobs[choice])
	var order: Array = []
	if value is Array:
		for job in value:
			if job in supported and not job in order:
				order.append(job)
	for job in ["harvest", "water", "plant"]:
		if job in supported and not job in order:
			order.append(job)
	return order

func design_job_order(id: int) -> Array:
	for design in designs:
		if int(design.id) == id:
			return clean_job_order(design.get("jobOrder"), design.assembly)
	return []

func move_design_job(from: int, to: int) -> void:
	var order := design_job_order(active_design_id)
	if from < 0 or to < 0 or from >= order.size() or to >= order.size():
		return
	var job: Variant = order.pop_at(from)
	order.insert(to,job)
	for design in designs:
		if int(design.id) == active_design_id:
			design.jobOrder = order
			return

func design_paint(id: int) -> String:
	for design in designs:
		if int(design.id) == id:
			return clean_paint(design.get("paint","slate"))
	return "slate"

func set_design_paint(value: String) -> void:
	if not value in PAINTS:
		return
	for design in designs:
		if int(design.id) == active_design_id:
			design.paint = value
			return

func deployed_paint(id: int) -> String:
	var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
	return clean_paint(snapshot.get("paint","slate"))

func delete_design() -> void:
	_sync_design()
	for i in range(designs.size()):
		if int(designs[i].id) == active_design_id:
			_refund_detached_farm_parts(active_design_id,assembly)
			fleet_snapshots.erase(str(active_design_id))
			fleet_ids.erase(active_design_id)
			deployed_design_id = int(fleet_ids[0]) if not fleet_ids.is_empty() else 0
			for part in assembly:
				coins += int(PARTS[part.category][int(part.choice)].cost)
			designs.remove_at(i)
			break
	if designs.is_empty():
		var id := next_design_id
		next_design_id += 1
		designs.append({"id":id,"name":"Rover %d" % id,"assembly":[],"controller":"steady"})
	# Select without syncing the deleted assembly into another design.
	var first: Dictionary = designs[0]
	active_design_id = int(first.id)
	assembly = first.assembly
	controller = str(first.controller)
	program = clean_program(first.get("program",DEFAULT_PROGRAM))

## Preview a configurable rover without spending coins or changing the draft.
func starter_blueprint(tool: int, frame: int = 0, drive: int = 0, sensor: int = 0, extras: Array = []) -> Array:
	if tool < 0 or tool >= PARTS.tool.size() or frame < 0 or frame >= PARTS.frame.size() or drive < 0 or drive >= PARTS.drive.size() or sensor < 0 or sensor >= PARTS.sensor.size():
		return []
	var tools: Array = [tool]
	for extra in extras:
		if not extra is int or extra < 0 or extra >= PARTS.tool.size():
			return []
		if not extra in tools:
			tools.append(extra)
	var parts: Array = [
		{"category":"frame","choice":frame,"x":2,"z":1},
		{"category":"drive","choice":drive,"x":2,"z":0},
		{"category":"drive","choice":drive,"x":2,"z":2}]
	# Each extra tool gets its own frame socket beside the center frame.
	var sockets := [2,1,3]
	for i in range(1,tools.size()):
		parts.append({"category":"frame","choice":frame,"x":sockets[i],"z":1})
		parts.append({"category":"drive","choice":drive,"x":sockets[i],"z":0})
		parts.append({"category":"drive","choice":drive,"x":sockets[i],"z":2})
	parts.append({"category":"sensor","choice":sensor,"x":2,"z":1})
	for i in range(tools.size()):
		parts.append({"category":"tool","choice":tools[i],"x":sockets[i],"z":1})
	return parts

func starter_rover_cost(tool: int, frame: int = 0, drive: int = 0, sensor: int = 0, extras: Array = []) -> int:
	var parts := starter_blueprint(tool,frame,drive,sensor,extras)
	var cost := 0
	for part in parts:
		cost += part_price(str(part.category),int(part.choice),int(part.x),int(part.z))
	return cost

func starter_rover(tool: int, frame: int = 0, drive: int = 0, sensor: int = 0, extras: Array = []) -> String:
	var parts := starter_blueprint(tool,frame,drive,sensor,extras)
	if parts.is_empty() or not assembly.is_empty():
		return "Choose an empty design and valid components."
	var profile := rover_profile(parts,controller)
	if bool(profile.overloaded):
		return "The frame cannot carry these parts. Choose a stronger frame or lighter wheels."
	if not bool(profile.stable):
		return "The center of mass is outside the wheel support area."
	var cost := starter_rover_cost(tool,frame,drive,sensor,extras)
	if coins < cost:
		return "Need %d more coins for the rover." % (cost-coins)
	var balance := coins
	for part in parts:
		var result := place(str(part.category),int(part.choice),int(part.x),int(part.z))
		if result != "Part attached.":
			assembly.clear()
			coins = balance
			return result
	return "Rover built. Run a drive test or customize it."

func starter_layout() -> String:
	if not assembly.is_empty():
		return "Start with an empty design."
	if coins < 30:
		return "The starter layout needs 30 coins."
	place("frame",0,2,1)
	place("drive",0,2,0)
	place("drive",0,2,2)
	place("sensor",0,2,1)
	return "Starter layout fitted. Change any part to make it yours."

func clean_program(value: Variant) -> Array:
	if not value is Array or value.is_empty() or value.size() > 6:
		return DEFAULT_PROGRAM.duplicate()
	var result: Array = []
	for block in value:
		if not block is String or not block in BLOCKS:
			return DEFAULT_PROGRAM.duplicate()
		result.append(block)
	return result

func valid_program() -> bool:
	return program_is_valid(program)

func program_is_valid(blocks: Array) -> bool:
	if blocks.size() < 3 or blocks.size() > 6 or not blocks.has("drive"):
		return false
	var first_scan := -1
	var last_scan := -1
	for index in range(blocks.size()):
		var block: Variant = blocks[index]
		if not block in BLOCKS:
			return false
		if block in SCAN_BLOCKS:
			if first_scan < 0:
				first_scan = index
			last_scan = index
	if blocks.back() != "stop" or blocks.count("stop") != 1 or blocks.count("work") > 1 or blocks.count("dry") > 1:
		return false
	if first_scan < 0 or blocks.find("drive") >= first_scan:
		return false
	if blocks.has("dry"):
		var guard := blocks.find("dry")
		if guard <= last_scan or (blocks.has("work") and guard >= blocks.find("work")):
			return false
	if blocks.has("work"):
		return last_scan < blocks.find("work")
	return true

## Resolve a scan block against the actual fitted hardware.
func sensor_for(parts: Array, block: String) -> String:
	var camera := false
	var lidar := false
	for part in parts:
		if part.category == "sensor":
			camera = camera or int(part.choice) == 0
			lidar = lidar or int(part.choice) == 1
	if block == "vision":
		return "camera" if camera else "none"
	if block == "lidar":
		return "lidar" if lidar else "none"
	if block == "scan":
		return "lidar" if lidar else ("camera" if camera else "none")
	return "none"

## Resolve the programmed scan, including weather, for the same near-edge
## target used by the interactive field rover. An unused sensor cannot help.
func program_sensor(parts: Array, blocks: Array, weather: int) -> String:
	var best := ""
	var best_range := 0.0
	for block in blocks:
		if not block in SCAN_BLOCKS:
			continue
		var sensor := sensor_for(parts,str(block))
		if sensor == "none":
			continue
		var reach := Sensors.effective_range(weather,sensor == "lidar")
		if reach >= 0.93 and reach > best_range:
			best = sensor
			best_range = reach
	return best

## Older programs omit Work; they perform it after the scan automatically.
func deployed_program(id: int) -> Array:
	var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
	var blocks := clean_program(snapshot.get("program",DEFAULT_PROGRAM))
	if not blocks.has("work"):
		blocks.insert(maxi(0,blocks.size()-1),"work")
	return blocks

func _signature(parts: Array, profile: String, blocks: Array) -> String:
	var entries := PackedStringArray([profile])
	for part in parts:
		entries.append("%s:%d:%d:%d" % [part.category,int(part.choice),int(part.x),int(part.z)])
	# Preserve verified designs created before the block editor was added.
	if blocks != DEFAULT_PROGRAM:
		entries.append("program=" + ",".join(PackedStringArray(blocks)))
	return "|".join(entries)

func mark_tested() -> void:
	for design in designs:
		if int(design.id) == active_design_id:
			design.verified = _signature(assembly,controller,program)
			return

func can_deploy() -> bool:
	var profile := rover_profile(assembly,controller)
	if not valid_program() or bool(profile.overloaded) or not bool(profile.stable):
		return false
	var has_tool := false
	for part in assembly:
		if part.category == "tool":
			has_tool = true
	if not has_tool:
		return false
	for design in designs:
		if int(design.id) == active_design_id:
			return str(design.get("verified","")) == _signature(assembly,controller,program)
	return false

func deployment_matches() -> bool:
	var snapshot: Dictionary = fleet_snapshots.get(str(active_design_id),{})
	return not snapshot.is_empty() and str(snapshot.get("verified","")) == _signature(assembly,controller,program) and deployed_paint(active_design_id) == design_paint(active_design_id) and clean_job_order(snapshot.get("jobOrder"),assembly) == design_job_order(active_design_id)

func deploy_design() -> String:
	if not can_deploy():
		return "Fit a tool and complete a drive test first."
	var updating := active_design_id in fleet_ids
	if not updating and fleet_ids.size() >= MAX_FLEET:
		return "The farm has three rovers. Remove one to deploy another."
	if updating:
		_refund_detached_farm_parts(active_design_id,assembly)
	else:
		fleet_ids.append(active_design_id)
	fleet_snapshots[str(active_design_id)] = {
		"assembly":assembly.duplicate(true),"controller":controller,
		"program":program.duplicate(),"verified":_signature(assembly,controller,program),"paint":design_paint(active_design_id),"jobOrder":design_job_order(active_design_id)}
	lesson_event("deploy")
	career_events["rover"] = true
	deployed_design_id = int(fleet_ids[0])
	return "Farm rover updated." if updating else "Rover deployed. Its tool can now work selected plots."

func recall_design() -> String:
	if not active_design_id in fleet_ids:
		return "This rover is not on the farm."
	_refund_detached_farm_parts(active_design_id,assembly)
	fleet_snapshots.erase(str(active_design_id))
	fleet_ids.erase(active_design_id)
	deployed_design_id = int(fleet_ids[0]) if not fleet_ids.is_empty() else 0
	return "Rover returned to the workshop."

func prioritize_design() -> String:
	if not active_design_id in fleet_ids:
		return "Deploy this rover first."
	fleet_ids.erase(active_design_id)
	fleet_ids.push_front(active_design_id)
	deployed_design_id = active_design_id
	return "This rover now gets matching jobs first."

func deployed_parts(id: int = 0) -> Array:
	var requested := deployed_design_id if id == 0 else id
	if not requested in fleet_ids:
		return []
	var snapshot: Dictionary = fleet_snapshots.get(str(requested),{})
	return snapshot.get("assembly",[])

func deployed_tool(choice: int) -> bool:
	return deployed_for_tool(choice) > 0

func deployed_for_tool(choice: int) -> int:
	for id in fleet_ids:
		for part in deployed_parts(int(id)):
			if part.category == "tool" and int(part.choice) == choice:
				return int(id)
	return 0

## Count work not already covered by buildings or daily rover programs.
func rover_job_demand() -> Array:
	var counts := [0,0,0]
	for state in plots:
		match str(state):
			"planted": counts[0] += 1
			"ripe": counts[1] += 1
			"empty": counts[2] += 1
	if next_weather() == RAIN or building_level("irrigation") >= 2 or "pump" in machines:
		counts[0] = 0
	if building_level("harvest") >= 2 or "harvester" in machines:
		counts[1] = 0
	for id in fleet_ids:
		var snapshot: Dictionary = fleet_snapshots.get(str(id),{})
		if not Array(snapshot.get("program",[])).has("work"):
			continue
		for part in deployed_parts(int(id)):
			if str(part.category) == "tool":
				var tool := int(part.choice)
				if tool >= 0 and tool < counts.size():
					counts[tool] = 0
	return counts

## Prefer collecting ripe crops over planting or watering at equal demand.
func suggested_rover_job() -> Dictionary:
	var counts := rover_job_demand()
	var best := 1
	for tool in [0,2]:
		if int(counts[tool]) > int(counts[best]):
			best = tool
	return {"tool":best,"plots":int(counts[best])}

func design_name(id: int) -> String:
	for design in designs:
		if int(design.id) == id:
			return str(design.name)
	return "Rover"

func _valid_parts(parts: Variant) -> bool:
	if not parts is Array or parts.size() > 45:
		return false
	for part in parts:
		if not part is Dictionary or not PARTS.has(part.get("category")):
			return false
		if int(part.get("choice",-1)) < 0 or int(part.get("choice",-1)) >= PARTS[part.category].size() or int(part.get("x",-1)) < 0 or int(part.get("x",-1)) >= 5 or int(part.get("z",-1)) < 0 or int(part.get("z",-1)) >= 3:
			return false
	return true

func _clean_product_record(value: Variant) -> Dictionary:
	if not value is Dictionary or not value.get("name") is String or int(value.get("price",0)) <= 0:
		return {}
	var record := {"name":str(value.name).left(32),"price":mini(100000,int(value.price))}
	if value.has("cost"):
		record["cost"] = clampi(int(value.cost),0,100000)
	if value.has("tax"):
		record["tax"] = clampi(int(value.tax),0,100000)
	if value.has("quantity"):
		record["quantity"] = clampi(int(value.quantity),1,3)
	if value.has("day"):
		record["day"] = maxi(1,int(value.day))
	if value.has("ready_at"):
		record["ready_at"] = maxf(0.0,float(value.ready_at))
	if BUYER_CONTRACTS.has(str(value.get("contract",""))):
		record["contract"] = str(value.contract)
	var design: Variant = value.get("design")
	if design is Dictionary and _valid_parts(design.get("assembly")):
		record["design"] = {"assembly":design.assembly.duplicate(true),
			"controller":"eco" if design.get("controller") == "eco" else "steady",
			"program":clean_program(design.get("program",DEFAULT_PROGRAM)),
			"paint":clean_paint(design.get("paint","slate"))}
	return record

const WEB_SAVE_KEY := "agrifarma-career-snapshot-v1"
const WEB_PENDING_KEY := "agrifarma-career-pending-v1"
var web_base := ""
var web_conflict_reported := false

func _web_get(key: String) -> String:
	if not OS.has_feature("web"):
		return ""
	var result: Variant = JavaScriptBridge.eval("(function(){try{return localStorage.getItem(%s)||''}catch(e){return ''}})()" % JSON.stringify(key),true)
	return str(result) if result is String else ""

func _web_set(key: String, value: String) -> bool:
	if not OS.has_feature("web"):
		return false
	JavaScriptBridge.eval("(function(){try{localStorage.setItem(%s,%s)}catch(e){}})()" % [JSON.stringify(key),JSON.stringify(value)],true)
	return _web_get(key) == value

func _web_clear(key: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("(function(){try{localStorage.removeItem(%s)}catch(e){}})()" % JSON.stringify(key),true)

func save_game() -> bool:
	if OS.has_feature("web") and _web_get(WEB_SAVE_KEY) != web_base:
		if not web_conflict_reported:
			web_conflict_reported = true
			JavaScriptBridge.eval("if(parent!==window)parent.postMessage({type:'agrifarma-3d-save-conflict'},location.origin)",true)
		return false
	_sync_design()
	# Starting work commits the displayed default if the player did not change it.
	if not can_choose_region():
		region_chosen = true
	var data := {"version":6,"rank_floor":rank_floor,"coins":coins,"day":day,"sales":sales,"crates":crates,"runs":runs,"plots":plots,"buildings":buildings,"designs":designs,"active_design_id":active_design_id,"next_design_id":next_design_id,"deployed_design_id":deployed_design_id,"fleet_ids":fleet_ids,"fleet_snapshots":fleet_snapshots,"region":region,"debt":debt,"hints":hint_keys,"machines":machines,"lesson_step":lesson_step,"lesson_hidden":lesson_hidden,"selected_crop":selected_crop,"plot_crops":plot_crops,"growth_left":growth_left,"crop_stock":crop_stock}
	data.merge(browser_records)
	data["product_batches_sold"] = product_batches_sold
	data["career_milestones"] = {"claimed":career_claimed,"events":career_events}
	data["engineering_lab"] = engineering_values
	data["precision_hold"] = precision_hold
	data["live_days"] = live_days
	data["auto_replant"] = auto_replant
	data["day_elapsed"] = day_elapsed
	data["region_chosen"] = region_chosen
	data["hired_builder_capacity"] = hired_builder_capacity
	data["ready_project_slots"] = ready_project_slots
	data["plot_seed_choices"] = plot_seed_choices
	data["production_order"] = production_order
	data["daily_goals"] = {"tier":daily_tier,"sales_start":daily_sales_start,"planted":daily_planted,"harvested":daily_harvested,"created":daily_created,"claimed":daily_claimed}
	data["lesson_mask"] = lesson_mask
	data["sound_enabled"] = sound_enabled
	data["product_receipts"] = product_receipts
	data["blend_recipes"] = blend_recipes
	data["blend_lots"] = blend_lots
	data["product_showcase"] = product_showcase
	data["workshop_displays"] = workshop_displays
	data["blend_jobs"] = blend_jobs
	data["blend_repeats"] = blend_repeats
	data["blend_request_day"] = blend_request_day
	data["first_blend_started"] = first_blend_started
	data["blend_name"] = blend_name
	data["blend_mix"] = blend_mix
	data["blend_pack"] = blend_pack
	data["blend_process"] = blend_process
	data["blend_label"] = blend_label
	data["crop_delivery"] = crop_delivery
	data["delivery_next_day"] = delivery_next_day
	data["last_rover_shift"] = last_rover_shift
	data["yard_expansions"] = yard_expansions
	data["yard_paths"] = yard_paths
	var decor_data: Array = []
	for item in yard_decor:
		var at: Vector2 = item.position
		decor_data.append({"kind":item.kind,"position":[at.x,at.y],"rotation":item.rotation})
	data["yard_decor"] = decor_data
	data["build_plans"] = build_plans
	data["yard_layouts"] = yard_layouts
	data["pinned_build_plan"] = pinned_build_plan
	var serialized := JSON.stringify(data)
	# Publish the browser copy first: a failed browser write must not leave an
	# older snapshot that would replace newer IndexedDB progress on next load.
	if OS.has_feature("web"):
		if not _web_set(WEB_SAVE_KEY,serialized):
			JavaScriptBridge.eval("if(parent!==window)parent.postMessage({type:'agrifarma-3d-save-conflict'},location.origin)",true)
			return false
		web_base = serialized
	var file := FileAccess.open(SAVE_PATH + ".tmp", FileAccess.WRITE)
	if file == null:
		push_warning("Could not open farm save.")
		return false
	file.store_string(serialized)
	file.close()
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.rename_absolute(SAVE_PATH, SAVE_PATH + ".bak")
	if DirAccess.rename_absolute(SAVE_PATH + ".tmp", SAVE_PATH) != OK:
		push_warning("Could not finish farm save.")
		return false
	# Keep a browser-readable copy for the lightweight farm. Pending edits are
	# kept separately until they have been loaded and validated.
	return true

func _load_web_json(raw: String) -> bool:
	var incoming := SAVE_PATH + ".incoming"
	var file := FileAccess.open(incoming,FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(raw)
	file.close()
	var accepted := _load_game_paths([incoming])
	DirAccess.remove_absolute(incoming)
	return accepted

func load_game() -> void:
	if OS.has_feature("web"):
		var pending_raw := _web_get(WEB_PENDING_KEY)
		var pending: Variant = JSON.parse_string(pending_raw) if not pending_raw.is_empty() else null
		var snapshot := _web_get(WEB_SAVE_KEY)
		web_base = snapshot
		var native := FileAccess.get_file_as_string(SAVE_PATH) if FileAccess.file_exists(SAVE_PATH) else (FileAccess.get_file_as_string(SAVE_PATH + ".bak") if FileAccess.file_exists(SAVE_PATH + ".bak") else "")
		var base := snapshot if not snapshot.is_empty() else native
		if pending is Dictionary and pending.get("data") is Dictionary:
			# A stale browser tab must never replace a newer 3D save.
			if str(pending.get("base","")) == base and _load_web_json(JSON.stringify(pending.data)) and save_game():
				_web_clear(WEB_PENDING_KEY)
				return
			JavaScriptBridge.eval("if(parent!==window)parent.postMessage({type:'agrifarma-3d-pending-conflict'},location.origin)",true)
		# The browser snapshot can be newer than this tab's IndexedDB filesystem.
		if not snapshot.is_empty() and _load_web_json(snapshot):
			save_game()
			return
		# Refresh the snapshot even for saves made before the shared view existed.
		var loaded := _load_game_paths([SAVE_PATH,SAVE_PATH + ".bak"])
		if loaded or (not FileAccess.file_exists(SAVE_PATH) and not FileAccess.file_exists(SAVE_PATH + ".bak")):
			save_game()
		return
	_load_game_paths([SAVE_PATH,SAVE_PATH + ".bak"])

## Restore the yard first. Jobs, repeat orders and displays resolve workshop
## slots against these buildings, even when opening a save in a new instance.
func _restore_yard(data: Dictionary, now: float) -> bool:
	var migrated_projects := false
	var stored_buildings: Variant = data.get("buildings",[])
	buildings = []
	ready_project_slots.clear()
	var used_slots: Array = []
	if stored_buildings is Array:
		for item in stored_buildings:
			if not item is Dictionary or not BUILDINGS.has(item.get("kind")):
				continue
			var slot := int(item.get("slot",-1))
			if slot < 0 or slot >= BUILD_SLOTS or slot in used_slots:
				continue
			# Preserve buildings in expanded spots from an older or edited save.
			while slot >= open_build_slots() and yard_expansions < YARD_EXPANSION_COSTS.size():
				yard_expansions += 1
			var current := clampi(int(item.get("level",1)),0,3)
			var record := {"kind":item.kind,"slot":slot,"rotation":posmod(int(item.get("rotation",0)),4),"level":current,"paint":clean_build_paint(item.get("paint","original"))}
			var title := clean_building_name(item.get("name",""))
			if not title.is_empty():
				record.name = title
			var saved_pos: Variant = item.get("position")
			if saved_pos is Array and saved_pos.size() == 2:
				var at := Vector2(float(saved_pos[0]),float(saved_pos[1]))
				if not yard_position_valid(at,int(record.rotation)):
					at = available_yard_position(yard_center(slot),int(record.rotation))
				record.position = [at.x,at.y]
			var fitted := building_modules(item)
			if not fitted.is_empty() and (current > 0 or int(item.get("pending_level",0)) == 1):
				record.modules = fitted
			var target := int(item.get("pending_level",0))
			if target == current+1 and target <= 3 and int(item.get("days_left",0)) > 0:
				var base: int = BUILDINGS[item.kind].cost
				record.pending_level = target
				record.days_left = clampi(int(item.days_left),1,BUILD_DAYS[target])
				if bool(item.get("player_helped",false)):
					record.player_helped = true
				record.project_paid = building_quote(str(item.kind),record.get("modules",[])) if target == 1 else (base if target == 3 else ceili(float(base)/2.0))
				if bool(item.get("queued",false)):
					record.queued = true
					record.queue_order = maxi(1,int(item.get("queue_order",slot+1)))
				else:
					var latest := now + int(record.days_left)*BUILD_SECONDS_PER_DAY
					record.ready_at = minf(float(item.get("ready_at",latest)),latest)
					migrated_projects = migrated_projects or not item.has("ready_at")
			elif current == 0:
				continue
			if current > 0 and not record.has("days_left") and item.get("awaiting_collection",false) == true:
				ready_project_slots.append(slot)
			buildings.append(record)
			used_slots.append(slot)
	var saved_ready: Variant = data.get("ready_project_slots",[])
	if saved_ready is Array:
		for value in saved_ready:
			var slot := int(value)
			var index := slot_building(slot)
			if index >= 0 and int(buildings[index].get("level",0)) > 0 and int(buildings[index].get("days_left",0)) == 0 and not slot in ready_project_slots:
				ready_project_slots.append(slot)
	var stored_decor: Variant = data.get("yard_decor",[])
	if stored_decor is Array:
		for item in stored_decor:
			if yard_decor.size() >= YardDecor.LIMIT:
				break
			if not item is Dictionary or not YardDecor.SPECS.has(item.get("kind")):
				continue
			var coords: Variant = item.get("position")
			if not coords is Array or coords.size() != 2:
				continue
			var at := snap_yard(Vector2(float(coords[0]),float(coords[1])))
			var rotation := posmod(int(item.get("rotation",0)),4)
			if decor_valid(str(item.kind),at,rotation):
				yard_decor.append({"kind":item.kind,"position":at,"rotation":rotation})
	return migrated_projects

func _load_game_paths(paths: Array) -> bool:
	completed_on_load.clear()
	for path in paths:
		if not FileAccess.file_exists(path):
			continue
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
		if not data is Dictionary or not int(data.get("version",0)) in [2,3,4,5,6]:
			continue
		var loaded_plots: Variant = data.get("plots")
		if not loaded_plots is Array or not loaded_plots.size() in [6,8,9,PLOT_COUNT]:
			continue
		var expanded_save: bool = loaded_plots.size() < PLOT_COUNT
		if expanded_save:
			loaded_plots = loaded_plots.duplicate()
			while loaded_plots.size() < PLOT_COUNT:
				loaded_plots.append("locked")
		var valid := true
		for p in loaded_plots:
			if not p in ["locked","empty","planted","watered","ripe"]:
				valid = false
		var loaded_designs: Array = []
		var selected := 1
		var next_id := 2
		if int(data.version) == 2:
			if not _valid_parts(data.get("assembly")):
				valid = false
			else:
				loaded_designs = [{"id":1,"name":"Rover 1","assembly":data.assembly,"controller":"eco" if data.get("controller") == "eco" else "steady"}]
		else:
			var records: Variant = data.get("designs")
			if not records is Array or records.is_empty() or records.size() > MAX_DESIGNS:
				continue
			var ids: Array = []
			for record in records:
				if not record is Dictionary or int(record.get("id",0)) <= 0 or int(record.id) in ids or not _valid_parts(record.get("assembly")):
					valid = false
					break
				ids.append(int(record.id))
				loaded_designs.append({"id":int(record.id),"name":str(record.get("name","Rover")).strip_edges().left(32),"assembly":record.assembly,"controller":"eco" if record.get("controller") == "eco" else "steady","verified":str(record.get("verified","")).left(2000),"program":clean_program(record.get("program",DEFAULT_PROGRAM)),"paint":clean_paint(record.get("paint","slate")),"jobOrder":clean_job_order(record.get("jobOrder"),record.assembly)})
				if record.get("verification_method") == "bench" and not str(record.get("verified","")).is_empty():
					loaded_designs.back()["verification_method"] = "bench"
			selected = int(data.get("active_design_id",0))
			if not selected in ids:
				valid = false
			if not ids.is_empty():
				next_id = maxi(int(data.get("next_design_id",2)),int(ids.max())+1)
		if not valid:
			continue
		coins = maxi(0, int(data.get("coins", 30)))
		day = maxi(1, int(data.get("day", 1)))
		# Existing careers retain manual days until the player opts in.
		live_days = bool(data.get("live_days",false))
		auto_replant = bool(data.get("auto_replant",false))
		day_elapsed = clampf(float(data.get("day_elapsed",0.0)),0.0,LIVE_DAY_SECONDS-0.01) if live_days else 0.0
		sales = maxi(0, int(data.get("sales", 0)))
		hired_builder_capacity = clampi(int(data.get("hired_builder_capacity",1)),1,3)
		rank_floor = clampi(int(data.get("rank_floor",1)),1,7) if int(data.version) >= 4 else mini(4,1+int(sales/3)+int(int(data.get("runs",0)) > 0))
		# Earlier saves unlocked levels automatically. Preserve every unlocked level.
		if int(data.version) < 5:
			rank_floor = maxi(rank_floor,2 if int(data.get("runs",0)) > 0 else 1)
			for index in range(LEVEL_SALES.size()):
				if sales >= int(LEVEL_SALES[index]):
					rank_floor = maxi(rank_floor,index+1)
		var daily: Variant = data.get("daily_goals",{})
		if not daily is Dictionary:
			daily = {}
		daily_tier = clampi(int(daily.get("tier",level())),1,LEVEL_SALES.size())
		daily_sales_start = clampi(int(daily.get("sales_start",sales)),0,sales)
		daily_planted = maxi(0,int(daily.get("planted",0)))
		daily_harvested = maxi(0,int(daily.get("harvested",0)))
		daily_created = maxi(0,int(daily.get("created",0)))
		daily_claimed = {}
		var claims: Variant = daily.get("claimed",{})
		if claims is Dictionary:
			for id in ["harvest","sell","plant","build"]:
				if bool(claims.get(id,false)):
					daily_claimed[id] = true
		crates = maxi(0, int(data.get("crates", 0)))
		runs = maxi(0, int(data.get("runs", 0)))
		region = str(data.get("region","Bangladesh")) if REGIONS.has(data.get("region")) else "Bangladesh"
		region_chosen = bool(data.get("region_chosen",true))
		debt = maxi(0,int(data.get("debt",0)))
		yard_expansions = clampi(int(data.get("yard_expansions",0)),0,YARD_EXPANSION_COSTS.size())
		yard_decor = []
		var now := Time.get_unix_time_from_system()
		var migrated_projects := _restore_yard(data,now)
		yard_paths = YardPaths.clean(data.get("yard_paths",{}),open_build_slots() > 4)
		build_plans = load_build_plans(data.get("build_plans",[]))
		yard_layouts = load_yard_layouts(data.get("yard_layouts",[]))
		pinned_build_plan = str(data.get("pinned_build_plan",""))
		if pinned_plan_index() < 0:
			pinned_build_plan = str(build_plans[0].name) if not build_plans.is_empty() else ""
		production_order = _clean_product_record(data.get("production_order",{}))
		product_receipts = []
		var saved_receipts: Variant = data.get("product_receipts",[])
		if saved_receipts is Array:
			for item in saved_receipts:
				var receipt := _clean_product_record(item)
				if not receipt.is_empty():
					product_receipts.append(receipt)
				if product_receipts.size() >= MAX_PRODUCT_RECEIPTS:
					break
		blend_name = str(data.get("blend_name","Farm blend")).strip_edges().left(24)
		blend_request_day = maxi(0,int(data.get("blend_request_day",0)))
		var old_jobs: Variant = data.get("blend_jobs",[])
		var old_lots: Variant = data.get("blend_lots",[])
		first_blend_started = bool(data.get("first_blend_started",false)) or blend_request_day > 0 or (old_jobs is Array and not old_jobs.is_empty()) or (old_lots is Array and not old_lots.is_empty())
		if blend_name.is_empty():
			blend_name = "Farm blend"
		blend_mix = clean_blend_mix(data.get("blend_mix",[1,1,0]))
		blend_pack = "branded" if data.get("blend_pack","") == "branded" else "standard"
		blend_process = clean_blend_process(data.get("blend_process","fresh"))
		blend_label = clean_blend_label(data.get("blend_label","forest")) if blend_pack == "branded" else "forest"
		blend_recipes = []
		var saved_recipes: Variant = data.get("blend_recipes",[])
		if saved_recipes is Array:
			for recipe in saved_recipes:
				if not recipe is Dictionary:
					continue
				var title := str(recipe.get("name","")).strip_edges().left(24)
				var mix := clean_blend_mix(recipe.get("mix",[]))
				var recipe_process := clean_blend_process(recipe.get("process","fresh"))
				if title.is_empty() or blend_quote(mix,"standard",recipe_process).is_empty():
					continue
				var duplicate_name := false
				for existing in blend_recipes:
					if str(existing.name).nocasecmp_to(title) == 0:
						duplicate_name = true
				if not duplicate_name:
					blend_recipes.append({"name":title,"mix":mix,"process":clean_blend_process(recipe.get("process","fresh")),"pack":"branded" if recipe.get("pack","") == "branded" else "standard",
						"label":clean_blend_label(recipe.get("label","forest")) if recipe.get("pack","") == "branded" else "forest"})
				if blend_recipes.size() >= MAX_BLEND_RECIPES:
					break
		blend_repeats = {}
		var repeat_orders: Array = []
		var saved_orders: Variant = data.get("blend_repeats",{})
		if saved_orders is Dictionary:
			repeat_orders = saved_orders.values()
		# Migrate the single repeat order from older saves.
		if repeat_orders.is_empty() and data.get("blend_repeat",{}) is Dictionary:
			repeat_orders.append(data.get("blend_repeat",{}))
		for repeat_data in repeat_orders:
			if not repeat_data is Dictionary or repeat_data.is_empty():
				continue
			var repeat_name := str(repeat_data.get("name","")).strip_edges().left(24)
			var repeat_mix := clean_blend_mix(repeat_data.get("mix",[]))
			var repeat_pack := "branded" if repeat_data.get("pack","") == "branded" else "standard"
			var repeat_process := clean_blend_process(repeat_data.get("process","fresh"))
			if not repeat_name.is_empty() and not blend_quote(repeat_mix,repeat_pack,repeat_process).is_empty():
				var slot := production_workshop(int(repeat_data.get("workshop_slot",-1)))
				if slot < 0:
					continue
				blend_repeats[str(slot)] = {"name":repeat_name,"mix":repeat_mix,"pack":repeat_pack,"process":repeat_process,
					"workshop_slot":slot,
					"label":clean_blend_label(repeat_data.get("label","forest")) if repeat_pack == "branded" else "forest"}
		blend_lots = []
		var saved_blends: Variant = data.get("blend_lots",[])
		if saved_blends is Array:
			for lot in saved_blends:
				if not lot is Dictionary:
					continue
				var mix := clean_blend_mix(lot.get("mix",[]))
				var units := 0
				var types := 0
				for amount in mix:
					units += int(amount)
					if int(amount) > 0:
						types += 1
				var gross := int(lot.get("gross",0))
				var lot_process := clean_blend_process(lot.get("process","fresh"))
				if units < 2 or units > MAX_BLEND_UNITS or types < (1 if lot_process == "dried" else 2) or gross <= 0 or gross > 2000:
					continue
				blend_lots.append({"name":str(lot.get("name","Farm blend")).strip_edges().left(24),
					"mix":mix,"process":clean_blend_process(lot.get("process","fresh")),"pack":"branded" if lot.get("pack","") == "branded" else "standard",
					"label":clean_blend_label(lot.get("label","forest")) if lot.get("pack","") == "branded" else "forest",
					"units":units,"gross":gross,"refined":lot_process == "dried" and lot.get("refined",false) == true,"fee":clampi(int(lot.get("fee",0)),0,60),
					"day":clampi(int(lot.get("day",1)),1,day),"workshop_slot":production_workshop(int(lot.get("workshop_slot",-1)))})
				if blend_lots.size() >= MAX_BLEND_LOTS:
					break
		product_showcase = []
		var saved_showcase: Variant = data.get("product_showcase",[])
		if saved_showcase is Array:
			for i in range(mini(3,saved_showcase.size())-1,-1,-1):
				var design: Variant = saved_showcase[i]
				if design is Dictionary:
					remember_product(design)
		if product_showcase.is_empty():
			for i in range(mini(3,blend_lots.size())-1,-1,-1):
				remember_product(blend_lots[i])
		workshop_displays = {}
		var saved_displays: Variant = data.get("workshop_displays",null)
		if saved_displays is Dictionary:
			for building in buildings:
				if str(building.kind) != "workshop":
					continue
				var key := str(int(building.slot))
				var display: Variant = saved_displays.get(key,[])
				if not display is Array:
					continue
				var designs_here: Array = []
				for entry in display:
					if not entry is Dictionary:
						continue
					var design := _product_design(entry)
					if not str(design.name).is_empty() and not blend_quote(design.mix,str(design.pack),str(design.process)).is_empty() and not design in designs_here:
						designs_here.append(design)
					if designs_here.size() >= 3:
						break
				if not designs_here.is_empty():
					workshop_displays[key] = designs_here
		elif production_workshop() >= 0 and not product_showcase.is_empty():
			# Older saves had a single farm wide rack.
			workshop_displays[str(production_workshop())] = product_showcase.duplicate(true)
		blend_jobs = []
		var saved_jobs: Variant = data.get("blend_jobs",[])
		if saved_jobs is Array:
			for job in saved_jobs:
				if not job is Dictionary or not job.get("lot",{}) is Dictionary:
					continue
				var lot: Dictionary = job.lot
				var mix := clean_blend_mix(lot.get("mix",[]))
				var units := 0
				var types := 0
				for amount in mix:
					units += int(amount)
					if int(amount) > 0:
						types += 1
				var gross := int(lot.get("gross",0))
				var count := int(job.get("count",0))
				var ready_at := float(job.get("ready_at",0))
				var title := str(lot.get("name","")).strip_edges().left(24)
				var lot_process := clean_blend_process(lot.get("process","fresh"))
				if units < 2 or units > MAX_BLEND_UNITS or types < (1 if lot_process == "dried" else 2) or gross <= 0 or gross > 2000 or count < 1 or count > 12 or ready_at <= 0 or title.is_empty():
					continue
				var pack := "branded" if lot.get("pack","") == "branded" else "standard"
				var slot := production_workshop(int(job.get("workshop_slot",-1)))
				if slot < 0 or workshop_job_count(slot) >= 3:
					continue
				blend_jobs.append({"lot":{"name":title,"mix":mix,"pack":pack,"process":clean_blend_process(lot.get("process","fresh")),
					"label":clean_blend_label(lot.get("label","forest")) if pack == "branded" else "forest",
					"units":units,"gross":gross,"refined":lot_process == "dried" and lot.get("refined",false) == true,"fee":clampi(int(lot.get("fee",0)),0,60),"day":clampi(int(lot.get("day",1)),1,day)},
					"count":count,"ready_at":ready_at,"workshop_slot":slot})
				if bool(job.get("repeat_job",false)) and not blend_repeat_for(slot).is_empty():
					blend_jobs.back()["repeat_job"] = true
		plots = loaded_plots
		plot_crops = []
		plot_crops.resize(PLOT_COUNT)
		plot_crops.fill(0)
		growth_left = []
		growth_left.resize(PLOT_COUNT)
		growth_left.fill(0)
		var saved_crops: Variant = data.get("plot_crops",[])
		var saved_growth: Variant = data.get("growth_left",[])
		for i in range(plots.size()):
			if plots[i] in ["planted","watered","ripe"]:
				if saved_crops is Array and saved_crops.size() in [6,8,9,PLOT_COUNT] and i < saved_crops.size():
					plot_crops[i] = clampi(int(saved_crops[i]),0,CROP_NAMES.size()-1)
				if plots[i] != "ripe":
					var days := int(crop_rule(int(plot_crops[i])).days)
					growth_left[i] = clampi(int(saved_growth[i]),1,days) if saved_growth is Array and saved_growth.size() in [6,8,9,PLOT_COUNT] and i < saved_growth.size() else 1
		crop_stock = {}
		var saved_stock: Variant = data.get("crop_stock",{})
		if saved_stock is Dictionary:
			for crop in range(CROP_NAMES.size()):
				crop_stock[str(crop)] = maxi(0,int(saved_stock.get(str(crop),0)))
		crop_delivery = {}
		delivery_next_day = clampi(int(data.get("delivery_next_day",1)),1,day+1)
		var saved_delivery: Variant = data.get("crop_delivery",{})
		if saved_delivery is Dictionary and not saved_delivery.is_empty():
			var crop := int(saved_delivery.get("crop",-1))
			var units := int(saved_delivery.get("units",0))
			var gross := int(saved_delivery.get("gross",0))
			var due := int(saved_delivery.get("due",0))
			var premium := int(saved_delivery.get("premium",0))
			if crop >= 0 and crop < CROP_NAMES.size() and units > 0 and units <= 20 and gross > 0 and gross <= 100000 and due >= day and due <= day+4 and premium >= 100 and premium <= 150:
				crop_delivery = {"crop":crop,"units":units,"gross":gross,"due":due,"premium":premium}
		selected_crop = clampi(int(data.get("selected_crop",0)),0,CROP_NAMES.size()-1)
		if level() < int(crop_rule(selected_crop).level):
			selected_crop = 0
		plot_seed_choices = {}
		var seed_choices: Variant = data.get("plot_seed_choices",{})
		if seed_choices is Dictionary:
			for index in range(PLOT_COUNT):
				var crop := int(seed_choices.get(str(index),-1))
				if crop >= 0 and crop < CROP_NAMES.size() and level() >= int(crop_rule(crop).level):
					plot_seed_choices[str(index)] = crop
		var old_guide := int(data.version) < 6
		var guide_size := 8 if old_guide else LESSON_EVENTS.size()
		lesson_step = clampi(int(data.get("lesson_step",guide_size)),0,guide_size)
		lesson_mask = int(data.get("lesson_mask",(1 << lesson_step)-1)) & ((1 << LESSON_EVENTS.size())-1)
		if not data.has("lesson_mask") and lesson_step < 6:
			# Older saves recorded only the current step. Recover proven milestones.
			if plots.has("planted"):
				lesson_mask |= 1
			if plots.has("watered") or plots.has("ripe"):
				lesson_mask |= 3
			if plots.has("ripe"):
				lesson_mask |= 7
			if crates > 0 or sales > 0:
				lesson_mask |= 15
			if sales > 0:
				lesson_mask |= 16
			if open_plots() > 1:
				lesson_mask |= 32
			while lesson_step < LESSON_EVENTS.size() and (lesson_mask & (1 << lesson_step)) != 0:
				lesson_step += 1
		if old_guide:
			# Preserve finished guides and translate the old Studio/rover bits.
			var previous_mask := lesson_mask
			if lesson_step >= 8:
				lesson_mask = (1 << LESSON_EVENTS.size())-1
			else:
				lesson_mask = previous_mask & 63
				if previous_mask & 64:
					lesson_mask |= 1 << 9
				if previous_mask & 128:
					lesson_mask |= 1 << 10
				var milestones: Variant = data.get("career_milestones",{})
				var events: Dictionary = milestones.get("events",{}) if milestones is Dictionary else {}
				if bool(events.get("workshop",false)):
					lesson_mask |= 1 << 6
				if bool(data.get("first_blend_started",false)):
					lesson_mask |= 1 << 7
				if bool(events.get("product",false)):
					lesson_mask |= 1 << 8
			lesson_step = 0
			while lesson_step < LESSON_EVENTS.size() and (lesson_mask & (1 << lesson_step)) != 0:
				lesson_step += 1
		# Studio remains available from the map after the farm guide ends.
		_advance_farm_guide()
		lesson_hidden = bool(data.get("lesson_hidden",not data.has("lesson_step")))
		sound_enabled = bool(data.get("sound_enabled",true))
		designs = loaded_designs
		active_design_id = selected
		next_design_id = next_id
		deployed_design_id = int(data.get("deployed_design_id",0))
		fleet_ids = []
		fleet_snapshots = {}
		browser_records = {}
		for key in ["fleet_energy", "tool_design", "tool_order", "tools_sold"]:
			if data.has(key):
				browser_records[key] = data[key]
		var stored_fleet: Variant = data.get("fleet_ids",[deployed_design_id])
		var stored_snapshots: Variant = data.get("fleet_snapshots",{})
		if stored_fleet is Array:
			for id in stored_fleet:
				if int(id) <= 0 or int(id) in fleet_ids or fleet_ids.size() >= MAX_FLEET:
					continue
				for design in designs:
					if int(design.id) != int(id):
						continue
					var snapshot: Variant = stored_snapshots.get(str(int(id))) if stored_snapshots is Dictionary else null
					# Older saves stored the verified design directly.
					if snapshot == null and not data.has("fleet_snapshots"):
						snapshot = design
					if not snapshot is Dictionary or not _valid_parts(snapshot.get("assembly")):
						continue
					var profile := "eco" if snapshot.get("controller") == "eco" else "steady"
					var blocks := clean_program(snapshot.get("program",DEFAULT_PROGRAM))
					var signature := _signature(snapshot.assembly,profile,blocks)
					if str(snapshot.get("verified","")) != signature or bool(rover_profile(snapshot.assembly,profile).overloaded):
						continue
					fleet_ids.append(int(id))
					fleet_snapshots[str(int(id))] = {"assembly":snapshot.assembly.duplicate(true),
						"controller":profile,"program":blocks,"verified":signature,"paint":clean_paint(snapshot.get("paint","slate")),"jobOrder":clean_job_order(snapshot.get("jobOrder"),snapshot.assembly)}
		deployed_design_id = int(fleet_ids[0]) if not fleet_ids.is_empty() else 0
		for design in designs:
			if int(design.id) == selected:
				assembly = design.assembly
				controller = str(design.controller)
				program = clean_program(design.get("program",DEFAULT_PROGRAM))
		last_rover_shift = {}
		var saved_shift: Variant = data.get("last_rover_shift",{})
		if saved_shift is Dictionary and int(saved_shift.get("day",0)) == day and saved_shift.get("rovers",[]) is Array:
			var entries: Array = []
			for entry in saved_shift.rovers:
				if entries.size() >= MAX_FLEET or not entry is Dictionary:
					break
				var id := int(entry.get("id",0))
				if id <= 0 or id >= next_design_id:
					continue
				var jobs := {}
				var stored_jobs: Variant = entry.get("jobs",{})
				if stored_jobs is Dictionary:
					for job in ["water","harvest","plant"]:
						jobs[job] = clampi(int(stored_jobs.get(job,0)),0,PLOT_COUNT)
				var reason := str(entry.get("reason",""))
				if not reason in ["","Rain guard paused work.","Sensor could not scan in this weather.","Some plots need more fuel or seed coins.","No matching plots."]:
					reason = ""
				entries.append({"id":id,"jobs":jobs,"fuel":clampi(int(entry.get("fuel",0)),0,10000),"seeds":clampi(int(entry.get("seeds",0)),0,10000),"reason":reason})
			if not entries.is_empty():
				last_rover_shift = {"day":day,"rovers":entries}
		var stored_machines: Variant = data.get("machines",[])
		if stored_machines is Array:
			machines = stored_machines.filter(func(kind: Variant) -> bool: return kind is String and MACHINES.has(kind))
		var stored_hints: Variant = data.get("hints",[])
		if stored_hints is Array:
			hint_keys = stored_hints.filter(func(key: Variant) -> bool: return key is String and key.length() < 80)
		# Older saves can prove some steps from their current farm state.
		var milestones: Variant = data.get("career_milestones",{})
		if not milestones is Dictionary:
			milestones = {}
		product_batches_sold = maxi(0,int(data.get("product_batches_sold",0)))
		career_claimed = clampi(int(milestones.get("claimed",0)),0,CAREER_STEPS.size())
		engineering_values = EngineeringLab.clean_values(data.get("engineering_lab",[]))
		precision_hold = data.get("precision_hold",false) == true
		career_events = {}
		var events: Variant = milestones.get("events",{})
		if events is Dictionary:
			for key in ["workshop","custom","product","rover","transfer","layout","upgrade","yard_expansion","workshopUpgrade","refine","refinedSale","roverWork"]:
				if bool(events.get(key,false)):
					career_events[key] = true
		if building_level("workshop") >= 2:
			career_events["workshopUpgrade"] = true
		if has_building("workshop"):
			career_events["workshop"] = true
		for building in buildings:
			if not building_modules(building).is_empty():
				career_events["custom"] = true
			if int(building.get("level",0)) >= 2:
				career_events["upgrade"] = true
		if yard_expansions > 0:
			career_events["yard_expansion"] = true
		if product_batches_sold > 0 or not product_receipts.is_empty():
			career_events["product"] = true
		if not fleet_ids.is_empty():
			career_events["rover"] = true
		_remember_transfer_route()
		if not yard_layouts.is_empty():
			career_events["layout"] = true
		var pending_slots: Array[int] = []
		for building in buildings:
			if int(building.get("days_left",0)) > 0:
				pending_slots.append(int(building.slot))
		var updated_projects := sync_projects(now)
		for slot in pending_slots:
			var index := slot_building(slot)
			if index >= 0 and int(buildings[index].get("days_left",0)) == 0:
				completed_on_load.append(slot)
		if path != SAVE_PATH + ".incoming" and (int(data.version) < 6 or expanded_save or migrated_projects or updated_projects > 0):
			save_game()
		return true
	return false
