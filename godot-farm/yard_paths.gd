extends RefCounted
## One metre paving cells in the unlocked building yard. Paths sit below
## foundations and do not reserve building slots.

const CELL_COST := 4
const BRICK := 0
const STONE := 1
const WIDTH := 11
const MAX_ROWS := 6
const ORIGIN := Vector2(-5.5,-4.75)

static func cell_at(point: Vector2, expanded: bool) -> Vector2i:
	var cell := Vector2i(floori(point.x-ORIGIN.x),floori(ORIGIN.y-point.y))
	if cell.x < 0 or cell.x >= WIDTH or cell.y < 0 or cell.y >= (MAX_ROWS if expanded else 3):
		return Vector2i(-1,-1)
	return cell

static func key(cell: Vector2i) -> String:
	return "%d,%d" % [cell.x,cell.y]

static func cell_rect(cell: Vector2i) -> Rect2:
	return Rect2(ORIGIN.x+cell.x,ORIGIN.y-cell.y-1.0,1,1)

static func overlaps(cells: Dictionary, area: Rect2) -> bool:
	for id in cells:
		if cell_rect(decode(str(id))).intersects(area):
			return true
	return false

static func decode(id: String) -> Vector2i:
	var parts := id.split(",")
	if parts.size() != 2 or not parts[0].is_valid_int() or not parts[1].is_valid_int():
		return Vector2i(-1,-1)
	return Vector2i(int(parts[0]),int(parts[1]))

static func clean(raw: Variant, expanded: bool) -> Dictionary:
	var result := {}
	if not raw is Dictionary:
		return result
	for id in raw:
		if not id is String:
			continue
		var cell := decode(id)
		var style := int(raw[id]) if raw[id] is float or raw[id] is int else -1
		if cell.x >= 0 and cell.x < WIDTH and cell.y >= 0 and cell.y < (MAX_ROWS if expanded else 3) and style in [BRICK,STONE]:
			result[key(cell)] = style
	return result

static func _quad(tool: SurfaceTool, x: float, z: float, width: float, depth: float, height: float, color: Color) -> void:
	var corners := [Vector3(x,height,z),Vector3(x+width,height,z),Vector3(x,height,z+depth),Vector3(x+width,height,z+depth)]
	for i in [0,2,1,1,2,3]:
		tool.set_normal(Vector3.UP)
		tool.set_color(color)
		tool.add_vertex(corners[i])

## Build one mesh for the entire yard. Small color variations are stable
## between sessions, and seams reveal the mortar underneath.
static func mesh_for(cells: Dictionary) -> ArrayMesh:
	if cells.is_empty():
		return null
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for id in cells:
		var cell := decode(str(id))
		var x := ORIGIN.x+cell.x
		var z := ORIGIN.y-cell.y-1.0
		var brick: bool = int(cells[id]) == BRICK
		_quad(tool,x,z,1,1,-0.043,Color("#665a49") if brick else Color("#625e50"))
		for row in range(2):
			# Alternate joints between rows. Split the end stones at cell edges.
			var edges := [0.0,0.5,1.0] if row == 0 else [0.0,0.25,0.75,1.0]
			for col in range(edges.size()-1):
				var seed_value := absi(hash("%s:%d:%d" % [id,row,col])) % 5
				var tint := Color("#aa6446") if brick else Color("#a6a18c")
				tint = tint.lightened(float(seed_value)*0.025)
				var left: float = edges[col]
				var width: float = edges[col+1]-left
				_quad(tool,x+left+0.015,z+row*0.5+0.015,width-0.03,0.47,-0.035,tint)
	return tool.commit()

static func material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.93
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	return mat
