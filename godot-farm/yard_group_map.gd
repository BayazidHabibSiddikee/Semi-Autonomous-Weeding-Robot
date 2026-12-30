extends Control
## Lightweight plan view for arranging a building group before placement.

signal member_selected(index: int)
signal member_moved(index: int, offset: Vector2)

var items: Array = []
var selected := 0
var dragging := -1
var drag_offset := Vector2.ZERO
var drag_start := Vector2.ZERO
var drag_bounds := Rect2()
var pointer := -1
var icons: Dictionary = {}

func configure(values: Array, active: int) -> void:
	items = values.duplicate(true)
	selected = active
	for item in items:
		var kind := str(item.kind)
		if not icons.has(kind):
			icons[kind] = load("res://assets/build-%s.png" % kind) as Texture2D
	queue_redraw()

func _bounds() -> Rect2:
	# Leave room around the anchor for dragging into empty space.
	var bounds := Rect2(-4,-3,8,6)
	for item in items:
		var p: Vector2 = item.offset
		var half: Vector2 = item.half
		bounds = bounds.merge(Rect2(p-half-Vector2.ONE*0.5,(half+Vector2.ONE*0.5)*2))
	return bounds

func _scale_for(bounds: Rect2) -> float:
	return maxf(1.0,minf((size.x-16)/bounds.size.x,(size.y-16)/bounds.size.y))

func _screen(point: Vector2, bounds: Rect2) -> Vector2:
	return (point-bounds.get_center())*_scale_for(bounds)+size*0.5

func _world(point: Vector2, bounds: Rect2) -> Vector2:
	return (point-size*0.5)/_scale_for(bounds)+bounds.get_center()

func _overlaps(index: int, point: Vector2) -> bool:
	if point.length() > 10:
		return true
	var half: Vector2 = items[index].half
	for i in range(items.size()):
		if i == index:
			continue
		var other_position: Vector2 = items[i].offset
		var delta := point-other_position
		var other: Vector2 = items[i].half
		if absf(delta.x) < half.x+other.x+0.12 and absf(delta.y) < half.y+other.y+0.12:
			return true
	return false

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,size),Color("#dce4cf"))
	var bounds := drag_bounds if dragging >= 0 else _bounds()
	var pixels_per_unit := _scale_for(bounds)
	var top_left := _world(Vector2.ZERO,bounds)
	var bottom_right := _world(size,bounds)
	for x in range(floori(top_left.x*2),ceili(bottom_right.x*2)+1):
		var px := _screen(Vector2(float(x)*0.5,0),bounds).x
		draw_line(Vector2(px,0),Vector2(px,size.y),Color("#c1cdb5"))
	for y in range(floori(top_left.y*2),ceili(bottom_right.y*2)+1):
		var py := _screen(Vector2(0,float(y)*0.5),bounds).y
		draw_line(Vector2(0,py),Vector2(size.x,py),Color("#c1cdb5"))
	for i in range(items.size()):
		var p: Vector2 = drag_offset if dragging == i else items[i].offset
		var half: Vector2 = items[i].half
		var rect := Rect2(_screen(p-half,bounds),half*2*pixels_per_unit)
		var invalid := dragging == i and _overlaps(i,p)
		draw_rect(rect,Color("#c47759") if invalid else Color("#f4efd9"))
		var icon: Texture2D = icons.get(str(items[i].kind))
		if icon != null:
			draw_texture_rect(icon,rect.grow(-3),false)
		draw_rect(rect,Color("#b64d32") if invalid else (Color("#b88221") if i == selected else Color("#657c5c")),false,3)
		var facing := Vector2(0,-half.y*0.72).rotated(-float(items[i].rotation)*PI/2.0)
		draw_line(_screen(p,bounds),_screen(p+facing,bounds),Color("#365b42"),3)
		draw_string(ThemeDB.fallback_font,rect.position+Vector2(4,16),str(i+1),HORIZONTAL_ALIGNMENT_LEFT,-1,14,Color("#203829"))

func _gui_input(event: InputEvent) -> void:
	var pressed := false
	var released := false
	var moved := false
	var id := -1
	var pos := Vector2.ZERO
	if event is InputEventScreenTouch:
		id = event.index
		pos = event.position
		pressed = event.pressed
		released = not event.pressed
	elif event is InputEventScreenDrag:
		id = event.index
		pos = event.position
		moved = true
	elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT:
		id = -2
		pos = event.position
		pressed = event.pressed
		released = not event.pressed
	elif event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION:
		id = -2
		pos = event.position
		moved = true
	else:
		return
	if pressed and pointer == -1:
		var bounds := _bounds()
		for i in range(items.size()-1,-1,-1):
			var p: Vector2 = items[i].offset
			var half: Vector2 = items[i].half
			if Rect2(_screen(p-half,bounds),half*2*_scale_for(bounds)).has_point(pos):
				pointer = id
				drag_bounds = bounds
				drag_start = _world(pos,bounds)-p
				if i > 0:
					dragging = i
					drag_offset = p
				else:
					member_selected.emit(i)
				accept_event()
				return
		return
	elif id == pointer and pointer != -1:
		if dragging >= 0 and (moved or released):
			var raw := _world(pos,drag_bounds)-drag_start
			drag_offset = (raw*2).round()*0.5
			drag_offset = drag_offset.clamp(Vector2(-9,-5),Vector2(9,5))
			queue_redraw()
		if released:
			var index := dragging
			var result := drag_offset
			var valid := index > 0 and not _overlaps(index,result)
			pointer = -1
			dragging = -1
			queue_redraw()
			if valid:
				member_moved.emit(index,result)
			elif index > 0:
				member_selected.emit(index)
		accept_event()
