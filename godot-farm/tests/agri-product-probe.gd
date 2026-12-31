extends SceneTree

func _initialize() -> void:
	call_deferred("run_flow")

func run_flow() -> void:
	var farm = load("res://tests/agri-product-probe-farm.gd").new()
	root.add_child(farm)
	farm.portrait = true
	var career = farm.career
	career.rank_floor = 3
	career.coins = 200
	career.crates = 8
	career.crop_stock = {"0":4,"1":4,"2":0}
	var site: Vector2 = career.available_yard_position(career.yard_center(0),0)
	career.place_building("workshop",0,0,false,-1,[],"original",site,"",true)
	career.sync_projects(float(career.buildings[0].ready_at)+1)
	var overlay := PanelContainer.new()
	root.add_child(overlay)
	var layout := VBoxContainer.new()
	overlay.add_child(layout)
	var scroll := ScrollContainer.new()
	layout.add_child(scroll)
	var body := VBoxContainer.new()
	scroll.add_child(body)
	var footer := VBoxContainer.new()
	layout.add_child(footer)
	farm.overlay = overlay
	farm.overlay_body = body
	farm.blend_footer = footer
	farm.blend_panel_open = true
	farm.blend_workshop_slot = 0
	farm.blend_draft_mix = [0,0,0]
	farm.blend_draft_process = "dried"
	farm._fill_blend_workshop()
	var add_tomato := body.find_child("BlendAdd0",true,false) as Button
	if add_tomato == null or add_tomato.disabled:
		print("PRODUCT FAILED: tomato control missing")
		quit(1)
		return
	add_tomato.pressed.emit()
	await process_frame
	var add_beans := body.find_child("BlendAdd1",true,false) as Button
	if add_beans == null or add_beans.disabled:
		print("PRODUCT FAILED: beans control missing")
		quit(1)
		return
	add_beans.pressed.emit()
	await process_frame
	if farm.blend_draft_mix != [1,1,0]:
		print("PRODUCT FAILED: custom mix ",farm.blend_draft_mix)
		quit(1)
		return
	var next := find_button(footer,"Next · Finish product")
	if next == null or next.disabled:
		print("PRODUCT FAILED: finish unavailable")
		quit(1)
		return
	next.pressed.emit()
	var name_field: LineEdit = null
	for child in overlay.find_children("*","LineEdit",true,false):
		name_field = child
		break
	if name_field == null:
		print("PRODUCT FAILED: name field missing")
		quit(1)
		return
	name_field.text = "Field mix"
	name_field.text_changed.emit("Field mix")
	var make := find_button(footer,"Make product")
	if make == null or make.disabled:
		print("PRODUCT FAILED: production unavailable")
		quit(1)
		return
	make.pressed.emit()
	if career.blend_jobs.size() != 1 or str(career.blend_jobs[0].lot.name) != "Field mix":
		print("PRODUCT FAILED: named job not queued")
		quit(1)
		return
	career.blend_jobs[0].ready_at = Time.get_unix_time_from_system()-1
	farm._fill_blend_workshop()
	var sell := find_button(body,"Sell all")
	if sell == null or sell.disabled:
		print("PRODUCT FAILED: ready sale unavailable")
		quit(1)
		return
	sell.pressed.emit()
	if not career.blend_jobs.is_empty() or career.sales < 2:
		print("PRODUCT FAILED: sale did not settle")
		quit(1)
		return
	print("PRODUCT OK: custom ingredients → finish → rename → queue → sell")
	overlay.queue_free()
	farm.queue_free()
	await process_frame
	await process_frame
	quit()

func find_button(parent: Node, prefix: String) -> Button:
	for child in parent.find_children("*","Button",true,false):
		if str(child.text).begins_with(prefix) or str(child.text).contains("\n" + prefix):
			return child
	return null
