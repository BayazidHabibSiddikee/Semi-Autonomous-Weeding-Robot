extends SceneTree

func _initialize() -> void:
	var career = load("res://farm_state.gd").new()
	career.choose_region("Bangladesh")
	for cycle in range(12):
		career.plant(0)
		career.water(0)
		career.advance_day()
		if career.plots[0] != "ripe":
			career.water(0)
			career.advance_day()
		career.harvest(0)
		if career.crates > 2:
			career.sell(0)
		if career.can_level_up():
			career.level_up()
		if career.level() >= 2 and career.coins >= career.building_quote("workshop",["mixer"]) and career.blend_available(0) >= 2:
			break
	if career.level() < 2 or career.blend_available(0) < 2:
		print("FLOW FAILED: starter progression ",career.level()," ",career.crates)
		quit(1)
		return
	var position: Vector2 = career.available_yard_position(career.yard_center(0),0)
	var placed: String = career.place_building("workshop",0,0,false,-1,["mixer"],"leaf",position,"Mill house",true)
	if career.buildings.is_empty() or int(career.buildings[0].level) != 0:
		print("FLOW FAILED: placement ",placed)
		quit(1)
		return
	career.sync_projects(float(career.buildings[0].ready_at)+1.0)
	if not career.has_building("workshop") or not career.level_project_done("custom"):
		print("FLOW FAILED: construction")
		quit(1)
		return
	var quote: Dictionary = career.blend_quote([2,0,0],"standard","dried")
	if quote.is_empty() or not bool(quote.available):
		print("FLOW FAILED: product quote")
		quit(1)
		return
	var made: String = career.make_blend("Field flour",[2,0,0],"standard","forest",false,false,"dried")
	if career.blend_lots.size() != 1:
		print("FLOW FAILED: production ",made)
		quit(1)
		return
	var sold: String = career.sell_blend(0)
	if not career.blend_lots.is_empty() or not career.level_project_done("product"):
		print("FLOW FAILED: sale ",sold)
		quit(1)
		return
	print("FLOW OK: level ",career.level(),", custom workshop, named product and sale; coins ",career.coins)
	quit()
