extends SceneTree
## Bake crop illustrations from the same meshes used in the field.
const Models := preload("res://farm_models.gd")

func _initialize() -> void:
	call_deferred("render")

func render() -> void:
	var viewport := SubViewport.new()
	viewport.size = Vector2i(128,112)
	viewport.own_world_3d = true
	viewport.transparent_bg = true
	viewport.msaa_3d = Viewport.MSAA_2X
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#e7eedf")
	env.ambient_light_energy = 0.85
	var world := WorldEnvironment.new()
	world.environment = env
	viewport.add_child(world)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-48,-35,0)
	light.light_energy = 1.1
	viewport.add_child(light)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 1.05
	camera.position = Vector3(1.7,1.4,2.1)
	viewport.add_child(camera)
	camera.look_at(Vector3(0,0.35,0))
	camera.current = true
	var meshes := [Models.crop_mesh(true),Models.bean_mesh(true),Models.rice_mesh(true)]
	var names := ["tomato","beans","rice"]
	for i in range(meshes.size()):
		var plant := MeshInstance3D.new()
		plant.mesh = meshes[i]
		viewport.add_child(plant)
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
		viewport.get_texture().get_image().save_png("res://assets/crop-" + names[i] + ".png")
		viewport.remove_child(plant)
		plant.queue_free()
	quit()
