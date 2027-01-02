extends SceneTree

const Farm := preload("res://farm_state.gd")

static func prepare(farm: Farm) -> void:
	farm.coins = 800
	farm.rank_floor = 6
	farm.sales = 70
	farm.engineering_values = [24,1,75,2,78,35,2,2]
	farm.starter_rover(0)
	farm.mark_tested()
	farm.deploy_design()
	farm.new_design()
	farm.starter_rover(1,0,0,1)
	farm.program = ["drive","scan","work","stop"]
	farm.mark_tested()
	farm.deploy_design()
	for i in range(4):
		farm.plots[i] = "ripe"
		farm.plot_crops[i] = i%3

func _initialize() -> void:
	var farm := Farm.new()
	prepare(farm)
	var camera := farm.precision_quote(2,false)
	var fusion := farm.precision_quote(2,true)
	if camera.indices != [0,1,2] or fusion.indices != [0,1,2,3] or int(fusion.crates) != 19:
		fail("Wrong target selection %s %s" % [camera,fusion])
		return
	var coins := farm.coins
	farm.precision_harvest(2,true,[0,0])
	if farm.coins != coins or farm.crates != 0:
		fail("Charged for an invalid plan")
		return
	farm.precision_hold = true
	farm.precision_harvest(2,true,fusion.indices)
	farm.precision_harvest(2,true,fusion.indices)
	if farm.coins != coins-int(fusion.fuel) or farm.crates != 19 or farm.crop_stock != {"0":11,"1":3,"2":5}:
		fail("Incorrect sale stock or duplicate charge")
		return
	var balance := 100-int(fusion.battery)
	if farm.rover_battery(2) != balance or farm.rover_battery(1) != 100 or not farm.save_game():
		fail("Battery debit or save")
		return
	var loaded := Farm.new()
	loaded.load_game()
	if loaded.rover_battery(2) != balance or loaded.crates != 19 or not loaded.holding_harvest():
		fail("Lost charge, stock or crop reservation on load")
		return
	loaded.plots[0] = "watered"
	loaded.growth_left[0] = 1
	loaded.advance_day()
	if loaded.rover_battery(2) != mini(100,balance+24) or loaded.plots[0] != "ripe":
		fail("Recharge or reserved plot")
		return
	loaded.precision_hold = false
	var before := loaded.rover_battery(2)
	loaded._run_rover_shift()
	if loaded.rover_battery(2) >= before or loaded.plots[0] != "empty":
		fail("Automated harvester did not consume battery")
		return
	var retry := Farm.new()
	prepare(retry)
	retry.engineering_values = [24,1,75,2,72]
	retry.plots[0] = "planted"
	retry.auto_replant = true
	var flagged := retry.precision_quote(2,false)
	var start := retry.coins
	retry.precision_harvest(2,false,flagged.indices)
	if not bool(flagged.review) or retry.crates != 0:
		fail("A false detection was accepted before review")
		return
	retry.precision_harvest(2,false,flagged.indices,true)
	if retry.coins != start-int(flagged.fuel)-int(flagged.seeds) or retry.plots.count("planted") != 4 or retry.crates != int(flagged.crates):
		fail("Replant accounting")
		return
	retry.fleet_snapshots["2"].verified = "stale"
	retry.plots[0] = "ripe"
	if not retry.precision_quote(2,false).indices.is_empty():
		fail("Invalid deployed snapshot used")
		return
	print("PRECISION OK: %d crates · %d fuel · %d battery · reservation, recharge, replant and save" % [
		fusion.crates,fusion.fuel,fusion.battery])
	quit()

func fail(reason: String) -> void:
	print("PRECISION FAILED: ",reason)
	quit(1)
