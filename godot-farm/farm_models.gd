extends RefCounted
## Shared procedural meshes. Each crop uses a few surfaces, instanced per plot.

static func material(color: Color, roughness: float, metal: float = 0.0) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = roughness
	mat.metallic = metal
	return mat

## Blood generates these presets at build time; load once for all instanced crops.
static var crop_palette: Dictionary = {}

static func crop_color(key: String, fallback: String) -> Color:
	if crop_palette.is_empty():
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://crop_materials.json"))
		if data is Dictionary:
			crop_palette = data
	return Color(str(crop_palette.get(key, fallback)))

static func crop_roughness(key: String, fallback: float) -> float:
	return float(crop_palette.get(key, fallback * 100.0)) / 100.0

## Blood controls the bounds; one tint per plant preserves the shared draw call.
static func crop_tint(shade: float, warmth: float) -> Color:
	var value := lerpf(float(crop_palette.get("shade_floor",84))/100.0,1.0,shade)
	var red := lerpf(float(crop_palette.get("red_floor",92))/100.0,1.0,warmth)
	var blue := lerpf(1.0,float(crop_palette.get("blue_floor",87))/100.0,warmth)
	return Color(value*red,value,value*blue,1.0)

static func enable_crop_tint(mesh: ArrayMesh) -> void:
	for surface in range(mesh.get_surface_count()):
		var mat := mesh.surface_get_material(surface) as StandardMaterial3D
		if mat:
			mat.vertex_color_use_as_albedo = true

## Mineral finishes share a small baked aggregate map. Blood owns the finish values.
static var mineral_profile: Dictionary = {}
static var equipment_profile: Dictionary = {}
static var equipment_materials: Dictionary = {}

## Blood supplies the finish response used on machines and building equipment.
static func equipment_material(color: Color, painted: bool = true) -> StandardMaterial3D:
	var key := color.to_html() + ("-paint" if painted else "-steel")
	if equipment_materials.has(key):
		return equipment_materials[key]
	if equipment_profile.is_empty():
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://equipment_finishes.json"))
		if data is Dictionary:
			equipment_profile = data
	var roughness := float(equipment_profile.get("paint_roughness" if painted else "steel_roughness",48 if painted else 42))/100.0
	var metallic := float(equipment_profile.get("paint_metal" if painted else "steel_metal",52 if painted else 75))/100.0
	var mat := material(color,roughness,metallic)
	mat.normal_enabled = true
	mat.normal_texture = load("res://assets/equipment-metal-normal.png") as Texture2D
	mat.normal_scale = 0.25 if painted else 0.32
	mat.roughness_texture = load("res://assets/equipment-metal-roughness.png") as Texture2D
	mat.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	equipment_materials[key] = mat
	return mat

static func mineral_values() -> Dictionary:
	if mineral_profile.is_empty():
		var data: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://mineral_surfaces.json"))
		if data is Dictionary:
			mineral_profile = data
	return mineral_profile

static func mineral_surface(color: Color, plaster: bool = false) -> StandardMaterial3D:
	mineral_values()
	var roughness := float(mineral_profile.get("plaster_roughness" if plaster else "concrete_roughness", 94 if plaster else 92)) / 100.0
	var relief := float(mineral_profile.get("plaster_relief" if plaster else "concrete_relief", 40 if plaster else 65)) / 100.0
	return surface(material(color, roughness), "mineral-albedo.png", "mineral-normal.png", relief)

static func galvanized_surface(color: Color) -> StandardMaterial3D:
	var profile := mineral_values()
	var mat := material(color, float(profile.get("galvanized_roughness",46))/100.0,
		float(profile.get("galvanized_metal",72))/100.0)
	mat.normal_enabled = true
	mat.normal_texture = load("res://assets/equipment-metal-normal.png") as Texture2D
	mat.normal_scale = float(profile.get("galvanized_relief",28))/100.0
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	return mat

## Small baked maps provide surface detail without a custom shader per object.
static func surface(mat: StandardMaterial3D, albedo: String, normal: String, strength: float = 0.6) -> StandardMaterial3D:
	mat.albedo_texture = load("res://assets/" + albedo) as Texture2D
	mat.normal_enabled = true
	mat.normal_texture = load("res://assets/" + normal) as Texture2D
	mat.normal_scale = strength
	mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	return mat

static func _segment(tool: SurfaceTool, a: Vector3, b: Vector3, radius: float) -> void:
	var cylinder := CylinderMesh.new()
	cylinder.top_radius = radius * 0.8
	cylinder.bottom_radius = radius
	cylinder.height = a.distance_to(b)
	cylinder.radial_segments = 5
	cylinder.rings = 0
	var direction := (b - a).normalized()
	var basis := Basis(Quaternion(Vector3.UP, direction))
	tool.append_from(cylinder, 0, Transform3D(basis, (a + b) * 0.5))

static func _triangle(tool: SurfaceTool, a: Vector3, b: Vector3, c: Vector3) -> void:
	tool.add_vertex(a)
	tool.add_vertex(b)
	tool.add_vertex(c)

## Shade the folded midrib and the base of each leaf in vertex colors. The
## canopy remains a single instanced mesh; no leaf textures or nodes are needed.
static func _leaf_strip(tool: SurfaceTool, previous: Array, current: Array, start_t: float, end_t: float) -> void:
	var root_floor := float(crop_palette.get("leaf_root_floor", 68))/100.0
	var vein := float(crop_palette.get("leaf_vein_light", 12))/100.0
	for corner: Vector2i in [Vector2i(0,0),Vector2i(1,0),Vector2i(1,1),
			Vector2i(0,0),Vector2i(1,1),Vector2i(0,1),
			Vector2i(0,1),Vector2i(1,1),Vector2i(1,2),
			Vector2i(0,1),Vector2i(1,2),Vector2i(0,2)]:
		var t := start_t if corner.x == 0 else end_t
		var value := lerpf(root_floor, 1.0 - vein, smoothstep(0.0, 0.65, t))
		if corner.y == 1:
			value += vein * sin(t * PI)
		tool.set_color(Color(value, value, value, 1.0))
		tool.add_vertex(previous[corner.y] if corner.x == 0 else current[corner.y])

## Three bent, tapered pieces of crop residue, shared across all planted beds.
static func mulch_mesh() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for n in range(3):
		var angle := float(n) * 1.8 + 0.3
		var along := Vector3(cos(angle), 0, sin(angle))
		var side := Vector3(-sin(angle), 0, cos(angle)) * 0.009
		var center := Vector3(float(n - 1) * 0.046, 0.012, float(n % 2) * 0.035)
		var start := center - along * (0.085 + n * 0.012)
		var middle := center + Vector3.UP * 0.014
		var end := center + along * (0.09 + n * 0.012)
		_triangle(tool, start, middle + side, middle - side)
		_triangle(tool, middle - side, middle + side, end)
	tool.generate_normals()
	var mesh := tool.commit()
	var mat := material(Color("#bda66e"), 0.98)
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mesh.surface_set_material(0, mat)
	return mesh

## Rounded, uneven ridges replace box shaped planting beds. Coordinates are in
## local metres so the same height function can place small soil aggregates.
static func bed_height(x: float, z: float, row: int, variant: int) -> float:
	var center := -0.82 + row * 0.82
	var meander := 0.018 * sin(x * 5.3 + row * 2.1 + variant)
	var across := clampf(1.0 - absf(z - center - meander) / 0.28, 0.0, 1.0)
	var end := smoothstep(0.0, 0.20, 1.23 - absf(x))
	var grain := 0.009 * sin(x * 19.0 + z * 23.0 + variant) + 0.005 * cos(x * 31.0 - z * 17.0)
	return 0.016 + (0.17 + grain) * smoothstep(0.0, 1.0, across) * end

static func planting_beds(variant: int) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in range(3):
		for ix in range(24):
			for iz in range(6):
				var points: Array[Vector3] = []
				for dx in range(2):
					for dz in range(2):
						var x := -1.23 + 2.46 * float(ix + dx) / 24.0
						var z := -0.82 + row * 0.82 - 0.30 + 0.60 * float(iz + dz) / 6.0
						points.append(Vector3(x, bed_height(x, z, row, variant), z))
				for index in [0, 2, 1, 2, 3, 1]:
					var p: Vector3 = points[index]
					tool.set_uv(Vector2(p.x / 2.46, p.z / 2.46))
					tool.add_vertex(p)
	tool.generate_normals()
	return tool.commit()

## A low, irregular earth berm softens the edge between field and meadow.
static func field_bank(variant: int) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var corners := [Vector2(-1,-1),Vector2(1,-1),Vector2(1,1),Vector2(-1,1)]
	var rings: Array = [[],[],[]]
	for side in range(4):
		for step in range(12):
			var direction: Vector2 = corners[side].lerp(corners[(side+1)%4],float(step)/12.0)
			var ripple := sin(float(side*12+step)*2.3+variant)*0.025
			for ring in range(3):
				var extent: Vector2 = [Vector2(1.42,1.37),Vector2(1.33,1.28),Vector2(1.21,1.17)][ring]
				var height: float = [-0.115,0.048+ripple*0.6,0.016][ring]
				var edge := direction * (extent + Vector2.ONE*ripple*(1.0 if ring == 0 else 0.4))
				rings[ring].append(Vector3(edge.x,height,edge.y))
	for ring in range(2):
		for i in range(48):
			var j := (i+1)%48
			for p: Vector3 in [rings[ring][i],rings[ring+1][i],rings[ring][j],
					rings[ring][j],rings[ring+1][i],rings[ring+1][j]]:
				tool.set_uv(Vector2(p.x/2.46,p.z/2.46))
				tool.add_vertex(p)
	tool.generate_normals()
	return tool.commit()

## Cotyledons and a short stem make newly planted beds distinct from mature crops.
static func seedling_mesh() -> ArrayMesh:
	var result := ArrayMesh.new()
	var stem := SurfaceTool.new()
	stem.begin(Mesh.PRIMITIVE_TRIANGLES)
	_segment(stem,Vector3.ZERO,Vector3(0,0.13,0),0.012)
	stem.commit(result)
	var stem_color := crop_color("tomato_stem","#637e3c").lerp(Color("#a3b85b"),0.35)
	result.surface_set_material(0,material(stem_color,0.9))
	var leaf := SurfaceTool.new()
	leaf.begin(Mesh.PRIMITIVE_TRIANGLES)
	for side in [-1.0,1.0]:
		var base := Vector3(0,0.095,0)
		var left := base
		var ridge := base
		var right := base
		for j in range(1,5):
			var t := float(j)/4.0
			var center := base+Vector3(side*0.15*t,0.075*sin(t*PI*0.72),0)
			var width := 0.052*sin(t*PI)
			var l := center+Vector3(0,-width*0.24,-width)
			var r := center+Vector3(0,-width*0.24,width)
			_triangle(leaf,left,l,center)
			_triangle(leaf,left,center,ridge)
			_triangle(leaf,ridge,center,r)
			_triangle(leaf,ridge,r,right)
			left = l
			ridge = center
			right = r
	leaf.generate_normals()
	leaf.commit(result)
	var leaf_color := crop_color("tomato_leaf","#416d35").lerp(Color("#a3b85b"),0.42)
	var green := material(leaf_color,crop_roughness("leaf_roughness",0.88))
	green.cull_mode = BaseMaterial3D.CULL_DISABLED
	result.surface_set_material(1,green)
	return result

## Folded leaflets distinguish a bean sprout from the paired tomato cotyledons.
static func bean_seedling_mesh() -> ArrayMesh:
	var result := ArrayMesh.new()
	var stem := SurfaceTool.new()
	stem.begin(Mesh.PRIMITIVE_TRIANGLES)
	_segment(stem,Vector3.ZERO,Vector3(0.015,0.19,0),0.011)
	stem.commit(result)
	result.surface_set_material(0,material(crop_color("bean_stem","#668043"),0.94))
	var leaves := SurfaceTool.new()
	leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(5):
		var angle := float(i)*2.39996
		var base := Vector3(0.01,0.075 if i < 2 else 0.16,0)
		var direction := Vector3(cos(angle),0.42,sin(angle)).normalized()
		var side := Vector3(-sin(angle),0,cos(angle))
		var length := 0.14 if i < 2 else 0.11
		var mid := base+direction*length*0.52+Vector3.UP*0.012
		var tip := base+direction*length
		var left := mid-side*0.038-Vector3.UP*0.012
		var right := mid+side*0.038-Vector3.UP*0.012
		_triangle(leaves,base,left,mid)
		_triangle(leaves,left,tip,mid)
		_triangle(leaves,base,mid,right)
		_triangle(leaves,mid,tip,right)
	leaves.generate_normals()
	leaves.commit(result)
	var green := material(crop_color("bean_leaf","#487039"),crop_roughness("leaf_roughness",0.90))
	green.cull_mode = BaseMaterial3D.CULL_DISABLED
	result.surface_set_material(1,green)
	return result

## Narrow arching blades give young rice a different silhouette at field scale.
static func rice_seedling_mesh() -> ArrayMesh:
	var result := ArrayMesh.new()
	var blades := SurfaceTool.new()
	blades.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(6):
		var angle := float(i)*2.39996
		var outward := Vector3(cos(angle),0,sin(angle))
		var side := Vector3(-sin(angle),0,cos(angle))
		var base := outward*0.012
		var mid := outward*0.034+Vector3.UP*(0.12+float(i%2)*0.025)
		var tip := outward*(0.075+float(i%3)*0.018)+Vector3.UP*(0.22+float(i%2)*0.035)
		var left := mid-side*0.012
		var right := mid+side*0.012
		_triangle(blades,base,left,mid)
		_triangle(blades,base,mid,right)
		_triangle(blades,left,tip,mid)
		_triangle(blades,mid,tip,right)
	blades.generate_normals()
	blades.commit(result)
	var green := material(crop_color("rice_green","#6f963e"),0.95)
	green.cull_mode = BaseMaterial3D.CULL_DISABLED
	result.surface_set_material(0,green)
	return result

## Flattened shoulders, shallow ribs and a recessed stem make the fruit read
## as a tomato at close range. This mesh is baked once into the shared crop.
static func tomato_fruit_mesh() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rings := 6
	var sides := 12
	for ring in range(rings):
		for side in range(sides):
			var points: Array[Vector3] = []
			for dr in range(2):
				for ds in range(2):
					var latitude := PI * float(ring + dr) / float(rings)
					var longitude := TAU * float(side + ds) / float(sides)
					var rib := 1.0 + 0.07 * cos(longitude * 6.0)
					var radius := 0.075 * sin(latitude) * rib
					var height := 0.067 * cos(latitude)
					height -= 0.012 * pow(maxf(cos(latitude), 0.0), 12.0)
					points.append(Vector3(radius * cos(longitude), height, radius * sin(longitude)))
			if ring > 0:
				for index in [0, 2, 1]:
					tool.add_vertex(points[index])
			if ring < rings - 1:
				for index in [1, 2, 3]:
					tool.add_vertex(points[index])
	tool.generate_normals()
	return tool.commit()

static func crop_mesh(fruiting: bool) -> ArrayMesh:
	var result := ArrayMesh.new()
	var stems := SurfaceTool.new()
	stems.begin(Mesh.PRIMITIVE_TRIANGLES)
	_segment(stems, Vector3.ZERO, Vector3(0.025, 0.72, 0), 0.022)
	for i in range(8):
		var angle := i * 2.39996
		var start := Vector3(0.02, 0.14 + i * 0.066, 0)
		var outward := Vector3(cos(angle), 0.4, sin(angle)).normalized()
		_segment(stems, start, start + outward * 0.19, 0.009)
	stems.commit(result)
	result.surface_set_material(0, material(crop_color("tomato_stem","#637e3c"), 0.92))
	var leaves := SurfaceTool.new()
	leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(10):
		var angle := i * 2.39996
		var base := Vector3(0.02, 0.16 + i * 0.055, 0)
		var forward := Vector3(cos(angle), 0.28, sin(angle)).normalized()
		var side := Vector3(-sin(angle), 0, cos(angle))
		var previous := [base, base, base]
		for j in range(1, 7):
			var t := float(j) / 6.0
			var center := base + forward * (0.35 * t) + Vector3.UP * (0.045 * sin(t * PI) - 0.065 * t * t)
			var width := sin(t * PI) * 0.082 * (0.78 if j % 2 == 0 else 1.0)
			var edge_l := center - side * width - Vector3.UP * width * 0.24
			var edge_r := center + side * width - Vector3.UP * width * 0.24
			_leaf_strip(leaves, previous, [edge_l, center, edge_r], float(j-1)/6.0, t)
			previous = [edge_l, center, edge_r]
	if fruiting:
		leaves.set_color(Color.WHITE)
		# Five pointed sepals sit on each tomato. They share the leaf surface
		# rather than adding nodes or draw calls for individual fruits.
		for i in range(4):
			var angle := i * 1.8
			var crown := Vector3(cos(angle)*0.15, 0.285+i*0.105, sin(angle)*0.15)
			for petal in range(5):
				var heading := float(petal)*TAU/5.0+angle
				var out := Vector3(cos(heading),0,sin(heading))
				var side := Vector3(-sin(heading),0,cos(heading))
				var shoulder := crown+out*0.026+Vector3.UP*0.006
				var tip := crown+out*0.064-Vector3.UP*0.014
				_triangle(leaves,crown,shoulder-side*0.012,tip)
				_triangle(leaves,crown,tip,shoulder+side*0.012)
	leaves.generate_normals()
	leaves.commit(result)
	var green := material(crop_color("tomato_leaf","#416d35"), crop_roughness("leaf_roughness",0.88))
	green.cull_mode = BaseMaterial3D.CULL_DISABLED
	result.surface_set_material(1, green)
	if fruiting:
		var fruits := SurfaceTool.new()
		fruits.begin(Mesh.PRIMITIVE_TRIANGLES)
		var fruit := tomato_fruit_mesh()
		for i in range(4):
			var angle := i * 1.8
			fruits.append_from(fruit, 0, Transform3D(Basis.IDENTITY, Vector3(cos(angle) * 0.15, 0.22 + i * 0.105, sin(angle) * 0.15)))
		fruits.commit(result)
		result.surface_set_material(2, material(crop_color("tomato_fruit","#c8442a"), crop_roughness("fruit_roughness",0.34)))
	return result

## A broad, low bush with three leaflets per branch and hanging pods.
## Both stages share the same silhouette; ripe plants add visible pods.
static func bean_mesh(ripe: bool = true) -> ArrayMesh:
	var result := ArrayMesh.new()
	var stems := SurfaceTool.new()
	stems.begin(Mesh.PRIMITIVE_TRIANGLES)
	var leaves := SurfaceTool.new()
	leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tips: Array[Vector3] = []
	for branch in range(4):
		var angle := float(branch)*TAU/4.0+0.3
		var outward := Vector3(cos(angle),0,sin(angle))
		var tip := outward*0.23+Vector3.UP*(0.40+float(branch%2)*0.10)
		_segment(stems,Vector3.ZERO,tip,0.018)
		tips.append(tip)
		for leaflet in range(3):
			var heading := angle+float(leaflet-1)*0.90
			var forward := Vector3(cos(heading),0.26,sin(heading)).normalized()
			var side := Vector3(-sin(heading),0,cos(heading))
			var base := tip-forward*0.025
			var left := base
			var center := base
			var right := base
			for step in range(1,5):
				var t := float(step)/4.0
				var ridge := base+forward*(0.23*t)+Vector3.UP*(0.035*sin(t*PI)-0.04*t*t)
				var width := 0.095*sin(t*PI)
				var l := ridge-side*width-Vector3.UP*width*0.22
				var r := ridge+side*width-Vector3.UP*width*0.22
				_leaf_strip(leaves,[left,center,right],[l,ridge,r],float(step-1)/4.0,t)
				left = l
				center = ridge
				right = r
	stems.commit(result)
	result.surface_set_material(0,material(crop_color("bean_stem","#668043"),0.94))
	leaves.generate_normals()
	leaves.commit(result)
	var green := material(crop_color("bean_leaf","#487039"),crop_roughness("leaf_roughness",0.90))
	green.cull_mode = BaseMaterial3D.CULL_DISABLED
	result.surface_set_material(1,green)
	if ripe:
		var pods := SurfaceTool.new()
		pods.begin(Mesh.PRIMITIVE_TRIANGLES)
		var pod := SphereMesh.new()
		pod.radius = 1.0
		pod.height = 2.0
		pod.radial_segments = 6
		pod.rings = 3
		for tip in tips:
			var basis := Basis(Vector3.FORWARD,0.35).scaled(Vector3(0.035,0.13,0.035))
			pods.append_from(pod,0,Transform3D(basis,tip+Vector3(0,-0.15,0)))
		pods.commit(result)
		result.surface_set_material(2,material(crop_color("bean_pod","#99b84e"),0.82))
	return result

static func rice_mesh(ripe: bool) -> ArrayMesh:
	var result := ArrayMesh.new()
	var stalks := SurfaceTool.new()
	stalks.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(7):
		var angle := i*TAU/7.0
		var tip := Vector3(cos(angle)*0.20,0.55+float(i%3)*0.06,sin(angle)*0.20)
		_segment(stalks,Vector3.ZERO,tip,0.012)
		_segment(stalks,tip*0.40,tip*0.80+Vector3(cos(angle)*0.12,0,sin(angle)*0.12),0.018)
	stalks.commit(result)
	result.surface_set_material(0,material(crop_color("rice_ripe","#86763a") if ripe else crop_color("rice_green","#6f963e"),0.95))
	if ripe:
		var grains := SurfaceTool.new()
		grains.begin(Mesh.PRIMITIVE_TRIANGLES)
		var grain := SphereMesh.new()
		grain.radius = 1.0
		grain.height = 2.0
		grain.radial_segments = 6
		grain.rings = 3
		for i in range(7):
			var angle := i*TAU/7.0
			var tip := Vector3(cos(angle)*0.20,0.55+float(i%3)*0.06,sin(angle)*0.20)
			for j in range(3):
				grains.append_from(grain,0,Transform3D(Basis.IDENTITY.scaled(Vector3(0.035,0.065,0.035)),tip+Vector3(cos(angle)*j*0.035,-j*0.04,sin(angle)*j*0.035)))
		grains.commit(result)
		result.surface_set_material(1,material(crop_color("rice_grain","#ad8b3d"),0.88))
	return result

## A shared trellis for climbing crops. End posts, diagonal braces and thin
## tension wires are baked once and instanced across the field.
static func trellis_mesh() -> ArrayMesh:
	var result := ArrayMesh.new()
	var wood := SurfaceTool.new()
	wood.begin(Mesh.PRIMITIVE_TRIANGLES)
	var wire := SurfaceTool.new()
	wire.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in range(3):
		var z := -0.82+float(row)*0.82+0.10
		for side in [-1.0,1.0]:
			var x: float = side*1.15
			_segment(wood,Vector3(x,0.02,z),Vector3(x,0.92,z),0.025)
			_segment(wood,Vector3(x,0.51,z),Vector3(x-side*0.28,0.09,z),0.018)
		for height in [0.49,0.78]:
			_segment(wire,Vector3(-1.15,height,z),Vector3(1.15,height,z),0.008)
	wood.commit(result)
	result.surface_set_material(0,surface(material(Color("#b99a70"),0.94),"timber-albedo.png","wood-normal.png",0.4))
	wire.commit(result)
	result.surface_set_material(1,material(Color("#897b59"),0.92))
	return result

## Drip tubing and emitters appear once an irrigation station is installed.
static func drip_line_mesh() -> ArrayMesh:
	var result := ArrayMesh.new()
	var tubing := SurfaceTool.new()
	tubing.begin(Mesh.PRIMITIVE_TRIANGLES)
	var emitters := SurfaceTool.new()
	emitters.begin(Mesh.PRIMITIVE_TRIANGLES)
	for row in range(3):
		var z := -0.82+float(row)*0.82+0.12
		_segment(tubing,Vector3(-1.18,0.15,z),Vector3(1.18,0.15,z),0.024)
		for x in [-0.79,0.0,0.79]:
			_segment(emitters,Vector3(x-0.035,0.155,z),Vector3(x+0.035,0.155,z),0.033)
	tubing.commit(result)
	result.surface_set_material(0,material(Color("#363b35"),0.83))
	emitters.commit(result)
	result.surface_set_material(1,material(Color("#b88642"),0.77))
	return result

static func box(parent: Node3D, size: Vector3, at: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.material_override = mat
	instance.position = at
	parent.add_child(instance)
	return instance

static func cylinder(parent: Node3D, radius: float, height: float, at: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = height
	mesh.radial_segments = 12
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.material_override = mat
	instance.position = at
	parent.add_child(instance)
	return instance

static func tree_mesh() -> ArrayMesh:
	var result := ArrayMesh.new()
	var wood := SurfaceTool.new()
	wood.begin(Mesh.PRIMITIVE_TRIANGLES)
	_segment(wood,Vector3(0,-0.1,0),Vector3(0.04,1.55,0),0.14)
	for i in range(6):
		var angle := i * TAU / 6.0
		_segment(wood,Vector3(0,0.75+i*0.09,0),Vector3(cos(angle)*0.63,1.65,sin(angle)*0.63),0.065)
	wood.commit(result)
	result.surface_set_material(0,surface(material(Color("#73523a"),0.98),"bark-albedo.png","bark-normal.png",0.8))
	var random := RandomNumberGenerator.new()
	random.seed = 1182
	var cluster := SphereMesh.new()
	cluster.radius = 1.0
	cluster.height = 2.0
	cluster.radial_segments = 7
	cluster.rings = 3
	var crowns: Array[Vector3] = []
	for group in range(2):
		var leaves := SurfaceTool.new()
		leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
		for i in range(14):
			var angle := (i+group*0.5)*TAU/14.0
			var radius := random.randf_range(0.25,0.81)
			var pos := Vector3(cos(angle)*radius,1.55+group*0.40+random.randf_range(-0.15,0.19),sin(angle)*radius)
			crowns.append(pos)
			var scale_vec := Vector3(random.randf_range(0.19,0.28),random.randf_range(0.18,0.25),random.randf_range(0.19,0.28))
			leaves.append_from(cluster,0,Transform3D(Basis.IDENTITY.scaled(scale_vec),pos))
		leaves.commit(result)
		result.surface_set_material(group+1,material(Color("#385530") if group == 0 else Color("#536d37"),0.94))
	# Thin, folded leaves break up the crown silhouette without alpha textures.
	# The entire tree is one mesh and is shared by the scenery instances.
	for tone in range(2):
		var foliage := SurfaceTool.new()
		foliage.begin(Mesh.PRIMITIVE_TRIANGLES)
		for center in crowns:
			for leaf in range(14):
				var angle := random.randf_range(0, TAU)
				var direction := Vector3(cos(angle), random.randf_range(-0.35, 0.65), sin(angle)).normalized()
				var side := Vector3(-sin(angle), 0, cos(angle))
				var base := center + direction * random.randf_range(0.13, 0.26)
				var tip := base + direction * random.randf_range(0.10, 0.18)
				var mid := base.lerp(tip, 0.48) + Vector3.UP * 0.018
				var left := mid - side * 0.047 - Vector3.UP * 0.018
				var right := mid + side * 0.047 - Vector3.UP * 0.018
				_triangle(foliage, base, left, mid)
				_triangle(foliage, left, tip, mid)
				_triangle(foliage, base, mid, right)
				_triangle(foliage, mid, tip, right)
		foliage.generate_normals()
		foliage.commit(result)
		var leaf_mat := material(Color("#57743a") if tone == 0 else Color("#78904b"), 0.91)
		leaf_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		result.surface_set_material(tone + 3, leaf_mat)
	return result

## A compact hedge segment with woody stems and folded leaves for field boundaries.
static func hedge_mesh(palette: Dictionary) -> ArrayMesh:
	var result := ArrayMesh.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 674
	var stems := SurfaceTool.new()
	stems.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(4):
		var x := -0.48+float(i)*0.32
		_segment(stems,Vector3(x,-0.07,0),Vector3(x+0.05,0.42,0),0.028)
	stems.commit(result)
	result.surface_set_material(0,material(Color("#70503a"),0.98))
	var crown := SphereMesh.new()
	crown.radius = 1.0
	crown.height = 2.0
	crown.radial_segments = 6
	crown.rings = 2
	var centers: Array[Vector3] = []
	var mass := SurfaceTool.new()
	mass.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(9):
		var pos := Vector3(-0.51+float(i%5)*0.25,rng.randf_range(0.27,0.37) if i < 5 else rng.randf_range(0.44,0.51),rng.randf_range(-0.12,0.12))
		centers.append(pos)
		mass.append_from(crown,0,Transform3D(Basis.IDENTITY.scaled(Vector3(0.22,0.19,0.21)),pos))
	mass.commit(result)
	result.surface_set_material(1,material(Color(str(palette.get("canopy","#465d31"))),0.96))
	var leaves := SurfaceTool.new()
	leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
	for center in centers:
		for j in range(8):
			var angle := rng.randf_range(0,TAU)
			var outward := Vector3(cos(angle),rng.randf_range(-0.25,0.85),sin(angle)).normalized()
			var side := Vector3(-sin(angle),0,cos(angle))
			var base := center+outward*0.14
			var tip := base+outward*rng.randf_range(0.08,0.13)
			var mid := base.lerp(tip,0.5)+Vector3.UP*0.014
			var left := mid-side*0.032-Vector3.UP*0.014
			var right := mid+side*0.032-Vector3.UP*0.014
			_triangle(leaves,base,left,mid)
			_triangle(leaves,left,tip,mid)
			_triangle(leaves,base,mid,right)
			_triangle(leaves,mid,tip,right)
	leaves.generate_normals()
	leaves.commit(result)
	var leaf_mat := material(Color(str(palette.get("leaf_light","#81964b"))),0.92)
	leaf_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	result.surface_set_material(2,leaf_mat)
	return result

static func tuft_mesh(palette: Dictionary = {}) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var base_color := Color(str(palette.get("root","#485f30")))
	var mid_light := Color(str(palette.get("mid_light","#718847")))
	var mid_dark := Color(str(palette.get("mid_dark","#657e3b")))
	var tip_light := Color(str(palette.get("tip_light","#91a358")))
	var tip_dark := Color(str(palette.get("tip_dark","#7c9348")))
	# Curved blades catch light along the edge and darken at the root.
	for i in range(7):
		var angle := i*2.39996
		var outward := Vector3(cos(angle),0,sin(angle))
		var side := Vector3(-sin(angle),0,cos(angle))*(0.012+0.002*(i%3))
		var root := outward*(0.012+0.006*(i%3))
		var middle := root+outward*0.024+Vector3.UP*(0.075+0.012*(i%3))
		var tip := root+outward*(0.055+0.014*(i%3))+Vector3.UP*(0.13+0.022*(i%3))
		var mid_color := mid_light if i%2 == 0 else mid_dark
		var tip_color := tip_light if i%3 == 0 else tip_dark
		for vertex in [[root-side,base_color],[root+side,base_color],[middle-side*0.65,mid_color],
				[root+side,base_color],[middle+side*0.65,mid_color],[middle-side*0.65,mid_color],
				[middle-side*0.65,mid_color],[middle+side*0.65,mid_color],[tip,tip_color]]:
			tool.set_color(vertex[1])
			tool.add_vertex(vertex[0])
	tool.generate_normals()
	var mesh := tool.commit()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://grass_sway.gdshader")
	mat.set_shader_parameter("breeze_strength",float(palette.get("breeze_mm",18))/1000.0)
	mesh.surface_set_material(0,mat)
	return mesh

## Low clover rosettes add a second, broader leaf shape along the path.
## Vertex colors shade the folded leaves without extra materials or textures.
static func clover_mesh() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(3):
		var angle := float(i)*TAU/3.0+0.24
		var outward := Vector3(cos(angle),0,sin(angle))
		var side := Vector3(-sin(angle),0,cos(angle))
		var base := outward*0.012+Vector3.UP*0.018
		var mid := outward*0.056+Vector3.UP*(0.061+0.008*float(i%2))
		var tip := outward*0.094+Vector3.UP*0.050
		var left := mid-side*0.032-Vector3.UP*0.009
		var right := mid+side*0.032-Vector3.UP*0.009
		var root_color := Color("#496331")
		var edge_color := Color("#4e7136") if i != 1 else Color("#5f7c3d")
		var vein_color := Color("#738c47")
		for vertex in [[base,root_color],[left,edge_color],[mid,vein_color],
				[base,root_color],[mid,vein_color],[right,edge_color],
				[left,edge_color],[tip,edge_color],[mid,vein_color],
				[mid,vein_color],[tip,edge_color],[right,edge_color]]:
			tool.set_color(vertex[1])
			tool.add_vertex(vertex[0])
	tool.generate_normals()
	var mesh := tool.commit()
	var mat := material(Color.WHITE,0.94)
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mesh.surface_set_material(0,mat)
	return mesh

static func flower_mesh(petal_color: Color) -> ArrayMesh:
	var result := ArrayMesh.new()
	var stem := SurfaceTool.new()
	stem.begin(Mesh.PRIMITIVE_TRIANGLES)
	_segment(stem,Vector3(0,-0.02,0),Vector3(0,0.27,0),0.012)
	stem.commit(result)
	result.surface_set_material(0,material(Color("#55733b"),0.95))
	var petals := SurfaceTool.new()
	petals.begin(Mesh.PRIMITIVE_TRIANGLES)
	var petal := SphereMesh.new()
	petal.radius = 1.0
	petal.height = 2.0
	petal.radial_segments = 6
	petal.rings = 3
	for i in range(5):
		var angle := i*TAU/5.0
		var pos := Vector3(cos(angle)*0.057,0.27,sin(angle)*0.057)
		petals.append_from(petal,0,Transform3D(Basis.IDENTITY.scaled(Vector3(0.047,0.023,0.047)),pos))
	petals.commit(result)
	result.surface_set_material(1,material(petal_color,0.85))
	var center := SurfaceTool.new()
	center.begin(Mesh.PRIMITIVE_TRIANGLES)
	center.append_from(petal,0,Transform3D(Basis.IDENTITY.scaled(Vector3(0.038,0.028,0.038)),Vector3(0,0.28,0)))
	center.commit(result)
	result.surface_set_material(2,material(Color("#d89331"),0.8))
	return result

static func orchard_tree_mesh(palette: Dictionary) -> ArrayMesh:
	var result := ArrayMesh.new()
	var random := RandomNumberGenerator.new()
	random.seed = 8471
	var trunk := SurfaceTool.new()
	trunk.begin(Mesh.PRIMITIVE_TRIANGLES)
	_segment(trunk,Vector3(0,-0.1,0),Vector3(0.04,0.94,0),0.14)
	_segment(trunk,Vector3(0.04,0.94,0),Vector3(0,1.83,0),0.085)
	for i in range(5):
		var angle := i*TAU/5.0
		var outward := Vector3(cos(angle),0,sin(angle))
		_segment(trunk,Vector3.UP*0.13,outward*0.27-Vector3.UP*0.08,0.05)
		var fork := outward*0.42+Vector3.UP*(1.23+float(i%2)*0.12)
		_segment(trunk,Vector3(0.03,0.72+float(i%3)*0.10,0),fork,0.061)
		_segment(trunk,fork,outward*0.74+Vector3.UP*1.65,0.035)
	trunk.commit(result)
	result.surface_set_material(0,surface(material(Color(str(palette.get("bark","#694b34"))),0.96),"bark-albedo.png","bark-normal.png",float(palette.get("bark_relief",80))/100.0))
	# Small overlapping masses support the leaves without a solid ball silhouette.
	var crowns: Array[Vector3] = []
	for i in range(15):
		var angle := float(i)*2.39996
		var radius := 0.70 if i < 8 else (0.43 if i < 13 else 0.16)
		var height := (1.40 if i < 8 else (1.78 if i < 13 else 1.98)) + random.randf_range(-0.10,0.10)
		crowns.append(Vector3(cos(angle)*radius,height,sin(angle)*radius))
	var canopy := SurfaceTool.new()
	canopy.begin(Mesh.PRIMITIVE_TRIANGLES)
	var crown := SphereMesh.new()
	crown.radius = 1.0
	crown.height = 2.0
	crown.radial_segments = 6
	crown.rings = 3
	for pos in crowns:
		var size := Vector3(random.randf_range(0.25,0.34),random.randf_range(0.20,0.28),random.randf_range(0.25,0.34))
		canopy.append_from(crown,0,Transform3D(Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(size),pos))
	canopy.commit(result)
	result.surface_set_material(1,material(Color(str(palette.get("canopy","#465d31"))),float(palette.get("canopy_roughness",96))/100.0))
	# Folded leaf pairs break up the surface and catch light at the edges.
	for tone in range(2):
		var leaves := SurfaceTool.new()
		leaves.begin(Mesh.PRIMITIVE_TRIANGLES)
		for pos in crowns:
			for sprig in range(9):
				var angle := random.randf_range(0,TAU)
				var direction := Vector3(cos(angle),random.randf_range(-0.35,0.65),sin(angle)).normalized()
				var side := Vector3(-sin(angle),0,cos(angle))
				var base := pos+direction*random.randf_range(0.17,0.26)
				var tip := base+direction*random.randf_range(0.12,0.20)
				var mid := base.lerp(tip,0.48)+Vector3.UP*0.025
				var left := mid-side*0.045-Vector3.UP*0.025
				var right := mid+side*0.045-Vector3.UP*0.025
				_triangle(leaves,base,left,mid)
				_triangle(leaves,left,tip,mid)
				_triangle(leaves,base,mid,right)
				_triangle(leaves,mid,tip,right)
		leaves.generate_normals()
		leaves.commit(result)
		var leaf_color := str(palette.get("leaf_dark","#617b3b")) if tone == 0 else str(palette.get("leaf_light","#81964b"))
		var leaf_material := material(Color(leaf_color),float(palette.get("leaf_roughness",91))/100.0)
		leaf_material.cull_mode = BaseMaterial3D.CULL_DISABLED
		result.surface_set_material(2+tone,leaf_material)
	var fruit := SurfaceTool.new()
	fruit.begin(Mesh.PRIMITIVE_TRIANGLES)
	var apple := SphereMesh.new()
	apple.radius = 0.085
	apple.height = 0.15
	apple.radial_segments = 6
	apple.rings = 2
	for i in range(13):
		var angle := i*2.39996
		var at := Vector3(cos(angle)*random.randf_range(0.79,0.96),random.randf_range(1.25,1.70),sin(angle)*random.randf_range(0.79,0.96))
		fruit.append_from(apple,0,Transform3D(Basis.IDENTITY,at))
	fruit.commit(result)
	result.surface_set_material(4,material(Color(str(palette.get("fruit","#c56937"))),float(palette.get("fruit_roughness",62))/100.0))
	return result
