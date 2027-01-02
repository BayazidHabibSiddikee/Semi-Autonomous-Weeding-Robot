extends SceneTree

const Lab := preload("res://engineering_lab.gd")
const Farm := preload("res://farm_state.gd")

func _initialize() -> void:
	call_deferred("run_flow")

func run_flow() -> void:
	if not bool(Lab.evaluate(4,80,false).passed) or bool(Lab.evaluate(4,80,true).passed) or not bool(Lab.evaluate(4,78,true).passed):
		print("ENGINEERING FAILED: held-out validation")
		quit(1)
		return
	var farm = Farm.new()
	farm.rank_floor = 2
	farm.complete_engineering_stage(20)
	farm.complete_engineering_stage(1)
	if farm.engineering_values.size() != 2 or farm.coins != 58:
		print("ENGINEERING FAILED: first rewards")
		quit(1)
		return
	var profile := {"rolling":1.0,"mass":10.0,"speed":1.0}
	var tuned: float = farm._shift_energy(profile,["drive","stop"],0)
	farm.engineering_values = []
	var base: float = farm._shift_energy(profile,["drive","stop"],0)
	farm.engineering_values = [20.0,1.0]
	if absf(tuned-base*0.9) > 0.00001:
		print("ENGINEERING FAILED: energy bonus")
		quit(1)
		return
	farm.save_game()
	var restored = Farm.new()
	restored.load_game()
	if restored.engineering_values != [20.0,1.0]:
		print("ENGINEERING FAILED: save reload ",restored.engineering_values)
		quit(1)
		return
	restored.rank_floor = 3
	restored.complete_engineering_stage(75)
	restored.complete_engineering_stage(2)
	restored.rank_floor = 4
	restored.complete_engineering_stage(78)
	if restored.engineering_values.size() != 4:
		print("ENGINEERING FAILED: rover gate")
		quit(1)
		return
	restored.fleet_ids = [1]
	restored.complete_engineering_stage(78)
	if restored.engineering_values.size() != 5 or restored.coins != 132 or not restored.engineering_access().length():
		print("ENGINEERING FAILED: final reward")
		quit(1)
		return
	print("ENGINEERING OK: sequential stages, held-out validation, energy bonus and save reload")
	quit()
