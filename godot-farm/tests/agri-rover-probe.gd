extends SceneTree

func _initialize() -> void:
	call_deferred("run_flow")

func run_flow() -> void:
	var farm = load("res://tests/agri-rover-probe-farm.gd").new()
	root.add_child(farm)
	farm.portrait = true
	farm.quick_hub = true
	farm.quick_builder = true
	farm.career.rank_floor = 3
	farm.career.coins = 200
	var scroll := ScrollContainer.new()
	root.add_child(scroll)
	var body := VBoxContainer.new()
	scroll.add_child(body)
	farm.overlay_body = body
	farm.workshop_controls = body
	farm._fill_workshop()
	var job := find_button(body,"Harvest")
	if job == null:
		print("ROVER FAILED: job missing")
		quit(1)
		return
	job.pressed.emit()
	var customize := find_button(body,"Customize parts")
	if customize == null:
		print("ROVER FAILED: customize missing")
		quit(1)
		return
	customize.pressed.emit()
	var sensor := find_button(body,"Sensor ·")
	if sensor == null:
		print("ROVER FAILED: sensor missing")
		quit(1)
		return
	sensor.pressed.emit()
	var lidar := find_button(body,"Lidar")
	if lidar == null:
		print("ROVER FAILED: lidar missing")
		quit(1)
		return
	lidar.pressed.emit()
	if int(farm.quick_part_choices.sensor) != 1 or not farm.career.assembly.is_empty() or farm.career.coins != 200:
		print("ROVER FAILED: preview changed wallet or selection")
		quit(1)
		return
	var before: int = farm.career.coins
	var cost: int = farm.career.starter_rover_cost(farm.quick_tool_choice,int(farm.quick_part_choices.frame),int(farm.quick_part_choices.drive),int(farm.quick_part_choices.sensor),farm.quick_kit_extra_tools)
	farm._kit_primary_action()
	if farm.career.assembly.is_empty() or farm.career.coins != before-cost:
		print("ROVER FAILED: purchase mismatch")
		quit(1)
		return
	print("ROVER OK: job → customize sensor → preview → purchase at quoted price")
	scroll.queue_free()
	farm.queue_free()
	await process_frame
	await process_frame
	quit()

func find_button(parent: Node, prefix: String) -> Button:
	for child in parent.find_children("*","Button",true,false):
		if str(child.text).begins_with(prefix):
			return child
	return null
