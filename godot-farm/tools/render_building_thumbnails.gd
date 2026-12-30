extends SceneTree
const Buildings := preload("res://farm_buildings.gd")
func _initialize() -> void:
	call_deferred("render")
func render() -> void:
	var viewport := SubViewport.new()
	viewport.size = Vector2i(192,144)
	viewport.own_world_3d = true
	viewport.transparent_bg = true
	viewport.msaa_3d = Viewport.MSAA_2X
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#e7eedf")
	env.ambient_light_energy = 0.65
	var world := WorldEnvironment.new()
	world.environment = env
	viewport.add_child(world)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-48,-35,0)
	light.light_energy = 0.85
	viewport.add_child(light)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 3.25
	camera.position = Vector3(3,2.8,4)
	viewport.add_child(camera)
	camera.look_at(Vector3(0,0.75,0))
	camera.current = true
	var levels := [2,3] if "--upgrades" in OS.get_cmdline_user_args() else [1]
	var kinds := ["irrigation","harvest","silo","workshop","nursery"]
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--kind="):
			kinds = [arg.trim_prefix("--kind=")]
	for kind in kinds:
		for level in levels:
			var model := Buildings.create(kind,"original",level)
			viewport.add_child(model)
			await RenderingServer.frame_post_draw
			await RenderingServer.frame_post_draw
			var suffix := "" if level == 1 else "-level-%d" % level
			viewport.get_texture().get_image().save_png("res://assets/build-" + kind + suffix + ".png")
			viewport.remove_child(model)
			model.queue_free()
	quit()
