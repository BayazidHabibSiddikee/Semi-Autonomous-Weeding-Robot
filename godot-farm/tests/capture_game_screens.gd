extends SceneTree

func _initialize() -> void:
	call_deferred("capture")

func capture() -> void:
	var destination := OS.get_environment("AGRI_CAPTURE_DIR")
	var label := OS.get_environment("AGRI_CAPTURE_LABEL")
	if destination.is_empty() or label.is_empty():
		quit(1)
		return
	var field = load("res://field.tscn").instantiate()
	root.add_child(field)
	current_scene = field
	for frame in range(12):
		await RenderingServer.frame_post_draw
	if not save_screen(destination.path_join(label + "-farm.png")):
		quit(1)
		return
	field._open_workshop()
	for frame in range(6):
		await RenderingServer.frame_post_draw
	if not save_screen(destination.path_join(label + "-studio.png")):
		quit(1)
		return
	field.studio_landing = false
	field._fill_workshop()
	for frame in range(6):
		await RenderingServer.frame_post_draw
	if not save_screen(destination.path_join(label + "-rover.png")):
		quit(1)
		return
	field._close_workshop()
	field.career = preload("res://farm_state.gd").new()
	preload("res://tests/agri-precision-probe.gd").prepare(field.career)
	field._refresh()
	field._open_engineering_lab("",true,2)
	for frame in range(6):
		await RenderingServer.frame_post_draw
	var pick = field.overlay_body.get_node_or_null("PrecisionPick")
	if pick == null or not pick.is_visible_in_tree() or not save_screen(destination.path_join(label + "-precision.png")):
		quit(1)
		return
	pick.pressed.emit()
	if field.career.crates != 19 or field.career.rover_battery(2) != 58:
		quit(1)
		return
	print("CAPTURE OK: ", label)
	quit()

func save_screen(path: String) -> bool:
	var image := root.get_texture().get_image()
	return image != null and not image.is_empty() and image.save_png(path) == OK
