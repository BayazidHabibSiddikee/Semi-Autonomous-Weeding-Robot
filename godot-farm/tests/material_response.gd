extends SceneTree
func _initialize() -> void:
	call_deferred("_check")
func _check() -> void:
	var scene := load("res://field.tscn") as PackedScene
	var field := scene.instantiate()
	root.add_child(field)
	await process_frame
	var table: Array = field.get("soil_response")
	if table.size() != 101:
		push_error("Blood table failed to load")
		quit(1)
		return
	field.set("soil_moisture", 1.0)
	field.call("_update_soil")
	var soil: StandardMaterial3D = field.get("soil_material")
	var row: StandardMaterial3D = field.get("row_material")
	if absf(soil.albedo_color.r - 0.52) > 0.001 or absf(soil.roughness - 0.70) > 0.001 or row.albedo_color != soil.albedo_color:
		push_error("Wet soil response mismatch")
		quit(1)
		return
	field.set("soil_moisture", 0.0)
	field.call("_update_soil")
	if absf(soil.albedo_color.r - 1.0) > 0.001 or absf(soil.roughness - 0.98) > 0.001:
		push_error("Dry soil response mismatch")
		quit(1)
		return
	print("Blood table loaded and moisture updates both field and rows")
	quit(0)
