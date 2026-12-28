extends Node3D
## A small material study, not a calibrated soil or crop simulator.
var soil_material: StandardMaterial3D
var row_material: StandardMaterial3D
var soil_moisture: float = 0.35
var soil_response: Array = []
var status: Label

func _ready() -> void:
	var response: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://soil_response.json"))
	if response is Array and response.size() == 101:
		soil_response = response
	else:
		push_warning("Blood soil response table missing or invalid; using visual fallback.")
	_create_environment()
	_create_field()
	_create_ui()
	_update_soil()

func _create_environment() -> void:
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#b9d9e7")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#d9ebdc")
	environment.ambient_light_energy = 0.24
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	world.environment = environment
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, -32, 0)
	sun.light_energy = 0.45
	sun.shadow_enabled = true
	add_child(sun)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 14.0
	camera.position = Vector3(10, 12, 15)
	add_child(camera)
	camera.look_at(Vector3(0, 0, 0), Vector3.UP)
	camera.current = true

func _material(color: Color, roughness: float, metallic: float = 0.0) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = roughness
	mat.metallic = metallic
	return mat

func _box(parent: Node3D, size: Vector3, at: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.position = at
	instance.material_override = mat
	parent.add_child(instance)
	return instance

func _soil_texture() -> ImageTexture:
	var noise := FastNoiseLite.new()
	noise.seed = 3241
	noise.frequency = 0.075
	noise.fractal_octaves = 3
	var image := Image.create(128, 128, false, Image.FORMAT_RGB8)
	for y in range(128):
		for x in range(128):
			var n: float = clampf(0.5 + noise.get_noise_2d(float(x), float(y)) * 0.5, 0.0, 1.0)
			image.set_pixel(x, y, Color(0.28 + n * 0.16, 0.16 + n * 0.10, 0.085 + n * 0.07))
	return ImageTexture.create_from_image(image)

func _create_field() -> void:
	var grass := _material(Color.WHITE, 1.0)
	grass.albedo_texture = load("res://assets/meadow-albedo.png") as Texture2D
	grass.uv1_scale = Vector3(5, 5, 1)
	_box(self, Vector3(18, 0.16, 16), Vector3(0, -0.18, 0), grass)
	soil_material = _material(Color.WHITE, 0.96)
	soil_material.albedo_texture = load("res://assets/loam-albedo.png") as Texture2D
	soil_material.uv1_scale = Vector3(4, 4, 1)
	_box(self, Vector3(9.6, 0.15, 7.8), Vector3(0, -0.02, 0), soil_material)
	row_material = _material(Color.WHITE, 0.98)
	row_material.albedo_texture = soil_material.albedo_texture
	row_material.uv1_scale = Vector3(4, 1, 1)
	var leaf := _material(Color("#4e8442"), 0.85)
	var stem := _material(Color("#5b7b3e"), 0.9)
	for row in range(6):
		var z: float = -3.2 + row * 1.28
		_box(self, Vector3(9.0, 0.11, 0.53), Vector3(0, 0.06, z), row_material)
		for col in range(9):
			_crop(Vector3(-4.0 + col * 1.0, 0.13, z), stem, leaf)
	var wood := _material(Color("#926b40"), 0.9)
	var steel := _material(Color("#8c9692"), 0.48, 0.65)
	_box(self, Vector3(2.2, 1.4, 1.5), Vector3(-6.1, 0.65, -2.8), wood)
	_box(self, Vector3(2.5, 0.15, 1.75), Vector3(-6.1, 1.42, -2.8), steel)

func _crop(at: Vector3, stem: Material, leaf: Material) -> void:
	var plant := Node3D.new()
	plant.position = at
	add_child(plant)
	_box(plant, Vector3(0.055, 0.6, 0.055), Vector3(0, 0.3, 0), stem)
	for i in range(4):
		var leaf_mesh := SphereMesh.new()
		leaf_mesh.radius = 0.13
		leaf_mesh.height = 0.26
		var item := MeshInstance3D.new()
		item.mesh = leaf_mesh
		item.material_override = leaf
		item.position = Vector3((i % 2 * 2 - 1) * 0.15, 0.22 + i * 0.09, 0)
		item.rotation_degrees.z = -35.0 if i % 2 == 0 else 35.0
		item.scale = Vector3(1.5, 0.35, 0.7)
		plant.add_child(item)

func _create_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var panel := PanelContainer.new()
	panel.position = Vector2(16, 16)
	panel.custom_minimum_size = Vector2(310, 0)
	layer.add_child(panel)
	var column := VBoxContainer.new()
	panel.add_child(column)
	var title := Label.new()
	title.text = "AgriFarma • field material study"
	column.add_child(title)
	status = Label.new()
	column.add_child(status)
	var water := Button.new()
	water.text = "Add water"
	water.pressed.connect(func() -> void:
		soil_moisture = minf(1.0, soil_moisture + 0.15)
		_update_soil()
	)
	column.add_child(water)
	var dry := Button.new()
	dry.text = "Dry soil"
	dry.pressed.connect(func() -> void:
		soil_moisture = maxf(0.0, soil_moisture - 0.15)
		_update_soil()
	)
	column.add_child(dry)

func _update_soil() -> void:
	var index: int = clampi(roundi(soil_moisture * 100.0), 0, 100)
	var shade: float = lerpf(1.0, 0.52, soil_moisture)
	var roughness: float = lerpf(0.98, 0.70, soil_moisture)
	if soil_response.size() == 101 and soil_response[index] is Dictionary:
		var entry: Dictionary = soil_response[index]
		shade = float(entry.get("brightness", 100)) / 100.0
		roughness = float(entry.get("roughness", 98)) / 100.0
	soil_material.albedo_color = Color(shade, shade, shade)
	soil_material.roughness = roughness
	row_material.albedo_color = soil_material.albedo_color
	row_material.roughness = soil_material.roughness
	status.text = "Soil moisture: %d%% (visual study)" % roundi(soil_moisture * 100.0)
