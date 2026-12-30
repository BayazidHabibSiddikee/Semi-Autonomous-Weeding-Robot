extends Control

## A lightweight top-down plan of the actual yard. Coordinates are world X/Z.
signal slot_selected(slot: int)

const YARD := Rect2(-5.6,-10.85,11.2,6.15)
const ICONS := {
	"workshop":preload("res://assets/build-workshop.png"),
	"irrigation":preload("res://assets/build-irrigation.png"),
	"harvest":preload("res://assets/build-harvest.png"),
	"silo":preload("res://assets/build-silo.png")
}

var buildings: Array = []
var selected: Array = []
var expanded := false
var hit_rects: Dictionary = {}

func configure(items: Array, selection: Array, has_expansion: bool) -> void:
	buildings = items.duplicate(true)
	selected = selection.duplicate()
	expanded = has_expansion
	mouse_filter = Control.MOUSE_FILTER_STOP
	queue_redraw()

func _map_rect() -> Rect2:
	var scale_factor := minf((size.x-12.0)/YARD.size.x,(size.y-12.0)/YARD.size.y)
	var extent := YARD.size*maxf(0.01,scale_factor)
	return Rect2((size-extent)*0.5,extent)

func _point(world: Vector2, area: Rect2) -> Vector2:
	return area.position + (world-YARD.position)/YARD.size*area.size

func _draw() -> void:
	var area := _map_rect()
	var scale_factor := area.size.x/YARD.size.x
	hit_rects.clear()
	draw_rect(Rect2(Vector2.ZERO,size),Color("#dce5c8"))
	draw_rect(area,Color("#a9bb8d"))
	if not expanded:
		var split := _point(Vector2(YARD.end.x,-7.8),area)
		draw_rect(Rect2(area.position,Vector2(area.size.x,split.y-area.position.y)),Color("#bdc9aa"))
	for x in range(1,22):
		var a := _point(Vector2(YARD.position.x+float(x)*0.5,YARD.position.y),area)
		draw_line(a,Vector2(a.x,area.end.y),Color(0.25,0.36,0.22,0.19),1.0)
	for z in range(1,13):
		var a := _point(Vector2(YARD.position.x,YARD.position.y+float(z)*0.5),area)
		draw_line(a,Vector2(area.end.x,a.y),Color(0.25,0.36,0.22,0.19),1.0)
	draw_rect(area,Color("#627451"),false,1.5)
	for item in buildings:
		var slot := int(item.slot)
		var center := _point(item.position,area)
		var half := Vector2(0.85,0.98) if int(item.rotation)%2 == 1 else Vector2(0.98,0.85)
		var box := Rect2(center-half*scale_factor,half*2.0*scale_factor)
		var order := selected.find(slot)
		var ready := bool(item.ready)
		draw_rect(box,Color("#edc45e") if order >= 0 else (Color("#e6e8d1") if ready else Color("#a1ad98")))
		draw_rect(box,Color("#86662c") if order >= 0 else Color("#586a50"),false,2.0 if order >= 0 else 1.0)
		var icon: Texture2D = ICONS.get(str(item.kind))
		if icon:
			draw_texture_rect(icon,box.grow(-2),false,Color.WHITE if ready else Color(1,1,1,0.5))
		if order >= 0:
			draw_circle(box.position+Vector2(6,6),8,Color("#405937"))
			draw_string(ThemeDB.fallback_font,box.position+Vector2(0,11),str(order+1),HORIZONTAL_ALIGNMENT_CENTER,12,11,Color.WHITE)
		if ready:
			hit_rects[slot] = box

func _gui_input(event: InputEvent) -> void:
	var point := Vector2.ZERO
	if event is InputEventScreenTouch and event.pressed:
		point = event.position
	elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		point = event.position
	else:
		return
	for slot in hit_rects:
		if (hit_rects[slot] as Rect2).has_point(point):
			accept_event()
			slot_selected.emit(int(slot))
			return
