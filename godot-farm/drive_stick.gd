extends Control
## A single pointer stick for the manual rover. Values are in screen space.

var value := Vector2.ZERO
var touch_index := -1
var mouse_active := false

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP
	mouse_default_cursor_shape = Control.CURSOR_MOVE

func _set_point(point: Vector2) -> void:
	var radius := minf(size.x,size.y) * 0.36
	value = ((point-size*0.5)/radius).limit_length(1.0)
	if value.length() < 0.12:
		value = Vector2.ZERO
	queue_redraw()

func _gui_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed and touch_index == -1:
			touch_index = event.index
			_set_point(event.position)
		elif not event.pressed and event.index == touch_index:
			touch_index = -1
			value = Vector2.ZERO
			queue_redraw()
		accept_event()
	elif event is InputEventScreenDrag and event.index == touch_index:
		_set_point(event.position)
		accept_event()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and touch_index == -1:
		mouse_active = event.pressed
		if mouse_active:
			_set_point(event.position)
		else:
			value = Vector2.ZERO
			queue_redraw()
		accept_event()
	elif event is InputEventMouseMotion and mouse_active and touch_index == -1:
		_set_point(event.position)
		accept_event()

func _draw() -> void:
	var center := size*0.5
	var radius := minf(size.x,size.y)*0.43
	draw_circle(center,radius,Color(0.10,0.18,0.13,0.76),true,-1,true)
	draw_arc(center,radius,0,TAU,48,Color("#d6dfb9"),2.0,true)
	draw_line(center-Vector2(radius*0.8,0),center+Vector2(radius*0.8,0),Color(0.8,0.9,0.7,0.35),1.0,true)
	draw_line(center-Vector2(0,radius*0.8),center+Vector2(0,radius*0.8),Color(0.8,0.9,0.7,0.35),1.0,true)
	draw_circle(center+value*radius*0.70,radius*0.28,Color("#edc45e"),true,-1,true)
