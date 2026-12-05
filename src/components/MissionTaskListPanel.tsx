import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  ListChecks,
  MapPin,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import {
  ALL_CULTIVATED_FIELDS,
  CHARGING_STATION_BOUNDS,
  FLOWER_GARDENS,
} from '../game/worldLayout';
import {
  ClusterMissionTask,
  ROBOT_CLUSTERS,
  RobotClusterId,
  TaskWaypointAction,
  getRobotClusterDescriptor,
} from '../game/fleetNetworkSimulator';

interface MissionTaskListPanelProps {
  tasks: ClusterMissionTask[];
  selectedTaskId: string | null;
  plotOnMapActive: boolean;
  estopActive: boolean;
  getClusterBotIds: (clusterId: RobotClusterId) => string[];
  onSelectTask: (taskId: string) => void;
  onTogglePlotOnMap: () => void;
  onCreateTask: (input: {
    title: string;
    clusterId: RobotClusterId;
    loop: boolean;
  }) => void;
  onUpdateTask: (
    taskId: string,
    patch: Partial<Pick<ClusterMissionTask, 'title' | 'clusterId' | 'loop'>>
  ) => void;
  onMoveTask: (taskId: string, delta: -1 | 1) => void;
  onDeleteTask: (taskId: string) => void;
  onStartTask: (taskId: string) => void;
  onPauseTask: (taskId: string) => void;
  onStopTask: (taskId: string) => void;
  onAddWaypoint: (
    taskId: string,
    wp: { xM: number; zM: number; label: string; action: TaskWaypointAction }
  ) => void;
  onUpdateWaypoint: (
    taskId: string,
    wpId: string,
    patch: { xM?: number; zM?: number; label?: string; action?: TaskWaypointAction }
  ) => void;
  onRemoveWaypoint: (taskId: string, wpId: string) => void;
  onMoveWaypoint: (taskId: string, wpId: string, delta: -1 | 1) => void;
  onReplaceWaypoints: (
    taskId: string,
    wps: Array<{ xM: number; zM: number; label: string; action: TaskWaypointAction }>
  ) => void;
}

interface EstateLandmarkOption {
  id: string;
  label: string;
  xM: number;
  zM: number;
  defaultAction: TaskWaypointAction;
}

const ESTATE_LANDMARKS: EstateLandmarkOption[] = [
  ...ALL_CULTIVATED_FIELDS.map((f) => ({
    id: `field-${f.id}`,
    label: `${f.shortLabel} · ${f.label}`,
    xM: f.centerX,
    zM: f.centerZ,
    defaultAction: 'weed_sweep' as TaskWaypointAction,
  })),
  ...FLOWER_GARDENS.map((g) => ({
    id: `garden-${g.id}`,
    label: `Floral · ${g.label}`,
    xM: g.centerX,
    zM: g.centerZ,
    defaultAction: 'inspect' as TaskWaypointAction,
  })),
  {
    id: 'charging-station',
    label: 'Solar Charging Station Apron',
    xM: CHARGING_STATION_BOUNDS.centerX - 2.6,
    zM: CHARGING_STATION_BOUNDS.centerZ,
    defaultAction: 'inspect',
  },
  {
    id: 'hub-north-gate',
    label: 'Control Hub · North Gate',
    xM: 0,
    zM: -4.8,
    defaultAction: 'transit',
  },
  {
    id: 'hub-south-gate',
    label: 'Control Hub · South Gate',
    xM: 0,
    zM: 4.8,
    defaultAction: 'transit',
  },
];

function buildClusterPresetWaypoints(
  clusterId: RobotClusterId,
  preset: 'zone_sweep' | 'estate_perimeter' | 'floral_corridor'
): Array<{ xM: number; zM: number; label: string; action: TaskWaypointAction }> {
  if (preset === 'estate_perimeter') {
    return [
      { xM: -24.5, zM: -17.5, label: 'Outer NW Terrace', action: 'inspect' },
      { xM: 24.5, zM: -17.5, label: 'Outer NE Terrace', action: 'inspect' },
      { xM: 24.5, zM: 17.5, label: 'Outer SE Beds', action: 'inspect' },
      { xM: -24.5, zM: 17.5, label: 'Outer SW Reserve', action: 'inspect' },
    ];
  }
  if (preset === 'floral_corridor') {
    return [
      { xM: -12.8, zM: -6.2, label: 'West Floral Sanctuary', action: 'inspect' },
      { xM: -12.6, zM: -22.5, label: 'NW Floral Bed', action: 'inspect' },
      { xM: 12.6, zM: -22.5, label: 'NE Floral Bed', action: 'inspect' },
      { xM: 15.2, zM: 6.2, label: 'East Floral Sanctuary', action: 'inspect' },
      { xM: 12.6, zM: 22.5, label: 'SE Floral Bed', action: 'inspect' },
    ];
  }
  if (clusterId === 'zone_a') {
    return [
      { xM: -12.0, zM: 0, label: 'West Wheat Strip', action: 'weed_sweep' },
      { xM: 0, zM: -10.5, label: 'North Tomato Hub', action: 'weed_sweep' },
      { xM: 0, zM: -22.5, label: 'Far North Corn', action: 'inspect' },
      { xM: -12.6, zM: -22.5, label: 'NW Grain Corner', action: 'transit' },
    ];
  }
  if (clusterId === 'zone_b') {
    return [
      { xM: 12.0, zM: 0, label: 'East Chili Plot', action: 'weed_sweep' },
      { xM: 12.0, zM: 12.5, label: 'SE Cabbage Bed', action: 'weed_sweep' },
      { xM: 0, zM: 12.5, label: 'South Lettuce', action: 'weed_sweep' },
      { xM: -12.0, zM: -12.5, label: 'NW Lettuce', action: 'inspect' },
      { xM: -25.5, zM: 0, label: 'Far West Chili', action: 'weed_sweep' },
    ];
  }
  if (clusterId === 'zone_c') {
    return [
      { xM: 13.5, zM: -12.5, label: 'NE Marigold', action: 'inspect' },
      { xM: 15.2, zM: 6.2, label: 'East Floral Bed', action: 'inspect' },
      { xM: 0, zM: 22.5, label: 'Far South Floral', action: 'weed_sweep' },
      { xM: -12.0, zM: 12.5, label: 'SW Meadow', action: 'weed_sweep' },
    ];
  }
  return [
    { xM: 0, zM: -22.5, label: 'Far North Ridge', action: 'inspect' },
    { xM: 25.5, zM: 0, label: 'Far East Terrace', action: 'inspect' },
    { xM: 0, zM: 22.5, label: 'Far South Marigold', action: 'inspect' },
    { xM: -25.5, zM: 0, label: 'Far West Terrace', action: 'inspect' },
  ];
}

export const MissionTaskListPanel: React.FC<MissionTaskListPanelProps> = ({
  tasks,
  selectedTaskId,
  plotOnMapActive,
  estopActive,
  getClusterBotIds,
  onSelectTask,
  onTogglePlotOnMap,
  onCreateTask,
  onUpdateTask,
  onMoveTask,
  onDeleteTask,
  onStartTask,
  onPauseTask,
  onStopTask,
  onAddWaypoint,
  onUpdateWaypoint,
  onRemoveWaypoint,
  onMoveWaypoint,
  onReplaceWaypoints,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newClusterId, setNewClusterId] = useState<RobotClusterId>('zone_a');
  const [newLoop, setNewLoop] = useState(true);

  const [selectedLandmarkId, setSelectedLandmarkId] = useState(ESTATE_LANDMARKS[0].id);
  const [manualXM, setManualXM] = useState('0');
  const [manualZM, setManualZM] = useState('-10.5');
  const [manualLabel, setManualLabel] = useState('');
  const [manualAction, setManualAction] = useState<TaskWaypointAction>('weed_sweep');

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null,
    [tasks, selectedTaskId]
  );

  const activeCount = useMemo(
    () => tasks.filter((t) => t.status === 'active').length,
    [tasks]
  );

  const selectedCluster = selectedTask
    ? getRobotClusterDescriptor(selectedTask.clusterId)
    : null;
  const selectedClusterBots = selectedTask
    ? getClusterBotIds(selectedTask.clusterId)
    : [];

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const desc = getRobotClusterDescriptor(newClusterId);
    onCreateTask({
      title: newTitle.trim() || `${desc.shortCode} Patrol Route`,
      clusterId: newClusterId,
      loop: newLoop,
    });
    setNewTitle('');
    setComposerOpen(false);
  };

  const handleAddLandmark = () => {
    if (!selectedTask) return;
    const lm = ESTATE_LANDMARKS.find((l) => l.id === selectedLandmarkId);
    if (!lm) return;
    onAddWaypoint(selectedTask.id, {
      xM: lm.xM,
      zM: lm.zM,
      label: lm.label,
      action: lm.defaultAction,
    });
  };

  const handleAddManualWaypoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    const xVal = Number.parseFloat(manualXM);
    const zVal = Number.parseFloat(manualZM);
    if (!Number.isFinite(xVal) || !Number.isFinite(zVal)) return;
    onAddWaypoint(selectedTask.id, {
      xM: xVal,
      zM: zVal,
      label: manualLabel.trim() || `WP ${selectedTask.waypoints.length + 1}`,
      action: manualAction,
    });
    setManualLabel('');
  };

  return (
    <section
      aria-label="Mission Task List for Robot Clusters"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">Mission Task List</h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {tasks.length} tasks · {activeCount} active patrol · Cluster waypoint sequencing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePlotOnMap}
            disabled={!selectedTask}
            title="Click anywhere on the 2D D3 map above to append waypoints to the selected task"
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 ${
              plotOnMapActive
                ? 'bg-[#174D36] border-[#174D36] text-white font-semibold'
                : 'bg-[#F7F8F2] border-[#174D36]/15 text-slate-700 hover:border-emerald-500'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{plotOnMapActive ? 'Plotting on D3 Map' : 'Plot Waypoints on Map'}</span>
          </button>

          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* Inline New Task Creator */}
      {composerOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-5 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Task Name
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. North Ridge Weed Sweep"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#174D36]/15 rounded-md text-slate-900 focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="sm:col-span-4 space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Robot Cluster
            </label>
            <select
              value={newClusterId}
              onChange={(e) => setNewClusterId(e.target.value as RobotClusterId)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#174D36]/15 rounded-md text-slate-900 focus:outline-none focus:border-emerald-600"
            >
              {ROBOT_CLUSTERS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} ({getClusterBotIds(c.id).length} bots)
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newLoop}
                onChange={(e) => setNewLoop(e.target.checked)}
                className="accent-emerald-700 cursor-pointer"
              />
              <span>Loop route</span>
            </label>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#174D36] hover:bg-emerald-900 text-white cursor-pointer whitespace-nowrap"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {/* Main Two-Column Master/Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Task Queue List */}
        <div className="lg:col-span-5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Cluster Patrol Queue
          </div>

          {tasks.length === 0 ? (
            <div className="bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-4 text-xs text-slate-500">
              No mission tasks defined yet. Click New Task to create a cluster patrol path.
            </div>
          ) : (
            <div className="border border-[#174D36]/12 rounded-md divide-y divide-[#174D36]/10 overflow-hidden bg-white">
              {tasks.map((task, idx) => {
                const desc = getRobotClusterDescriptor(task.clusterId);
                const isSelected = selectedTask?.id === task.id;
                const botCount = getClusterBotIds(task.clusterId).length;
                const statusLabel =
                  task.status === 'active'
                    ? 'Active'
                    : task.status === 'paused'
                    ? 'Paused'
                    : task.status === 'completed'
                    ? 'Completed'
                    : 'Standby';
                const statusColor =
                  task.status === 'active'
                    ? 'text-emerald-700 font-semibold'
                    : task.status === 'paused'
                    ? 'text-amber-700 font-semibold'
                    : task.status === 'completed'
                    ? 'text-slate-700 font-medium'
                    : 'text-slate-500';

                return (
                  <div
                    key={task.id}
                    onClick={() => onSelectTask(task.id)}
                    className={`p-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F3F8F5]' : 'hover:bg-[#FAFDFB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: desc.colorHex }}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {task.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1 flex flex-wrap items-center gap-x-1.5">
                          <span className="text-slate-700 font-medium">{desc.shortCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{botCount} bots</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {task.waypoints.length > 0
                              ? `WP ${Math.min(task.activeWaypointIdx + 1, task.waypoints.length)}/${task.waypoints.length}`
                              : '0 WPs'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{task.loop ? `Loop (${task.completedLoops})` : 'Once'}</span>
                          <span aria-hidden="true">·</span>
                          <span className={statusColor}>{statusLabel}</span>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {task.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => onPauseTask(task.id)}
                            title="Pause cluster patrol"
                            className="p-1.5 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer"
                          >
                            <Pause className="w-3 h-3" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStartTask(task.id)}
                            disabled={estopActive || task.waypoints.length === 0}
                            title={
                              task.waypoints.length === 0
                                ? 'Add at least 1 waypoint before dispatching'
                                : 'Start patrol along sequenced waypoints'
                            }
                            className="p-1.5 rounded border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:border-slate-200 disabled:text-slate-400 text-white cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                        )}

                        {task.status !== 'idle' && (
                          <button
                            type="button"
                            onClick={() => onStopTask(task.id)}
                            title="Stop task and return bots to autonomous roam"
                            className="p-1.5 rounded border border-[#174D36]/15 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Square className="w-3 h-3" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onMoveTask(task.id, -1)}
                          disabled={idx === 0}
                          title="Move task up"
                          className="p-1 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveTask(task.id, 1)}
                          disabled={idx === tasks.length - 1}
                          title="Move task down"
                          className="p-1 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          title="Delete task"
                          className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Task Waypoint Sequencer */}
        <div className="lg:col-span-7 space-y-3">
          {selectedTask && selectedCluster ? (
            <>
              {/* Task Controls Header */}
              <div className="bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                  <div className="sm:col-span-6">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Task Title
                    </label>
                    <input
                      type="text"
                      value={selectedTask.title}
                      onChange={(e) =>
                        onUpdateTask(selectedTask.id, { title: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-[#174D36]/15 rounded text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Assigned Robot Cluster
                    </label>
                    <select
                      value={selectedTask.clusterId}
                      onChange={(e) =>
                        onUpdateTask(selectedTask.id, {
                          clusterId: e.target.value as RobotClusterId,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#174D36]/15 rounded text-slate-900 focus:outline-none focus:border-emerald-600"
                    >
                      {ROBOT_CLUSTERS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#174D36]/10 text-[11px]">
                  <div className="font-mono text-slate-600 truncate">
                    <span className="font-semibold text-slate-800">
                      {selectedClusterBots.length} Units:
                    </span>{' '}
                    {selectedClusterBots.length > 0
                      ? selectedClusterBots
                          .map((id) =>
                            id
                              .replace('rover-', 'R')
                              .replace('scout-', 'S')
                              .replace('pest-', 'P')
                              .replace('aqua-', 'AQ')
                              .replace('cargo-', 'CG')
                          )
                          .join(' · ')
                      : 'None online'}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTask(selectedTask.id, { loop: !selectedTask.loop })
                      }
                      className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                        selectedTask.loop
                          ? 'bg-white border-emerald-500 text-emerald-800 font-semibold'
                          : 'bg-white border-[#174D36]/15 text-slate-600'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      <span>{selectedTask.loop ? 'Loop Patrol' : 'Single Pass'}</span>
                    </button>

                    {selectedTask.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => onPauseTask(selectedTask.id)}
                        className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                        <span>Pause Patrol</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onStartTask(selectedTask.id)}
                        disabled={estopActive || selectedTask.waypoints.length === 0}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Start Patrol</span>
                      </button>
                    )}

                    {selectedTask.status !== 'idle' && (
                      <button
                        type="button"
                        onClick={() => onStopTask(selectedTask.id)}
                        className="px-2 py-1 rounded border border-[#174D36]/15 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Return Auto</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Preset Route Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-500">Quick Patrol Presets:</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onReplaceWaypoints(
                        selectedTask.id,
                        buildClusterPresetWaypoints(selectedTask.clusterId, 'zone_sweep')
                      )
                    }
                    className="px-2 py-1 rounded border border-[#174D36]/15 bg-[#F7F8F2] hover:border-emerald-500 text-slate-700 cursor-pointer"
                  >
                    Zone Sweep
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onReplaceWaypoints(
                        selectedTask.id,
                        buildClusterPresetWaypoints(
                          selectedTask.clusterId,
                          'estate_perimeter'
                        )
                      )
                    }
                    className="px-2 py-1 rounded border border-[#174D36]/15 bg-[#F7F8F2] hover:border-emerald-500 text-slate-700 cursor-pointer"
                  >
                    Outer Perimeter
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onReplaceWaypoints(
                        selectedTask.id,
                        buildClusterPresetWaypoints(selectedTask.clusterId, 'floral_corridor')
                      )
                    }
                    className="px-2 py-1 rounded border border-[#174D36]/15 bg-[#F7F8F2] hover:border-emerald-500 text-slate-700 cursor-pointer"
                  >
                    Floral Corridor
                  </button>
                  {selectedTask.waypoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onReplaceWaypoints(selectedTask.id, [])}
                      className="px-2 py-1 rounded border border-[#174D36]/15 bg-white hover:border-rose-300 hover:text-rose-700 text-slate-500 cursor-pointer"
                    >
                      Clear WPs
                    </button>
                  )}
                </div>
              </div>

              {/* Sequenced Waypoint Table */}
              <div className="border border-[#174D36]/12 rounded-md overflow-hidden">
                {selectedTask.waypoints.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 bg-[#FAFDFB] text-center">
                    No waypoints in sequence. Add a field landmark, enter coordinates below, or enable Plot Waypoints on Map and click the D3 estate grid.
                  </div>
                ) : (
                  <div className="divide-y divide-[#174D36]/10 max-h-64 overflow-y-auto bg-white">
                    {selectedTask.waypoints.map((wp, wpIdx) => {
                      const isCurrentTarget =
                        selectedTask.status === 'active' &&
                        wpIdx === selectedTask.activeWaypointIdx;
                      return (
                        <div
                          key={wp.id}
                          className={`px-3 py-2 grid grid-cols-12 gap-2 items-center text-xs ${
                            isCurrentTarget ? 'bg-emerald-50/75' : ''
                          }`}
                        >
                          <div className="col-span-1 font-mono tabular-nums font-semibold text-slate-600 flex items-center gap-1">
                            <span
                              className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] text-white shrink-0"
                              style={{
                                backgroundColor: isCurrentTarget
                                  ? '#059669'
                                  : selectedCluster.colorHex,
                              }}
                            >
                              {wpIdx + 1}
                            </span>
                          </div>

                          <div className="col-span-4 min-w-0">
                            <input
                              type="text"
                              value={wp.label}
                              onChange={(e) =>
                                onUpdateWaypoint(selectedTask.id, wp.id, {
                                  label: e.target.value,
                                })
                              }
                              className="w-full px-1.5 py-1 text-xs bg-transparent hover:bg-[#F7F8F2] focus:bg-white border border-transparent focus:border-[#174D36]/20 rounded text-slate-900 truncate focus:outline-none"
                            />
                          </div>

                          <div className="col-span-3 flex items-center gap-1 font-mono tabular-nums">
                            <input
                              type="number"
                              step="0.5"
                              min={-32.5}
                              max={32.5}
                              value={wp.xM}
                              aria-label={`Waypoint ${wpIdx + 1} X meters`}
                              onChange={(e) => {
                                const v = Number.parseFloat(e.target.value);
                                if (Number.isFinite(v)) {
                                  onUpdateWaypoint(selectedTask.id, wp.id, { xM: v });
                                }
                              }}
                              className="w-14 px-1 py-0.5 text-[11px] bg-[#F7F8F2] border border-[#174D36]/12 rounded text-slate-800"
                            />
                            <input
                              type="number"
                              step="0.5"
                              min={-27.5}
                              max={27.5}
                              value={wp.zM}
                              aria-label={`Waypoint ${wpIdx + 1} Z meters`}
                              onChange={(e) => {
                                const v = Number.parseFloat(e.target.value);
                                if (Number.isFinite(v)) {
                                  onUpdateWaypoint(selectedTask.id, wp.id, { zM: v });
                                }
                              }}
                              className="w-14 px-1 py-0.5 text-[11px] bg-[#F7F8F2] border border-[#174D36]/12 rounded text-slate-800"
                            />
                          </div>

                          <div className="col-span-2">
                            <select
                              value={wp.action}
                              onChange={(e) =>
                                onUpdateWaypoint(selectedTask.id, wp.id, {
                                  action: e.target.value as TaskWaypointAction,
                                })
                              }
                              className="w-full px-1 py-0.5 text-[11px] bg-[#F7F8F2] border border-[#174D36]/12 rounded text-slate-700"
                            >
                              <option value="transit">Transit</option>
                              <option value="inspect">Inspect</option>
                              <option value="weed_sweep">Weed</option>
                            </select>
                          </div>

                          <div className="col-span-2 flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => onMoveWaypoint(selectedTask.id, wp.id, -1)}
                              disabled={wpIdx === 0}
                              title="Move waypoint earlier"
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveWaypoint(selectedTask.id, wp.id, 1)}
                              disabled={wpIdx === selectedTask.waypoints.length - 1}
                              title="Move waypoint later"
                              className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveWaypoint(selectedTask.id, wp.id)}
                              title="Remove waypoint"
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add Waypoint Controls (Landmark or Manual Coordinate) */}
              <div className="bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#174D36] shrink-0" />
                  <select
                    value={selectedLandmarkId}
                    onChange={(e) => setSelectedLandmarkId(e.target.value)}
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-[#174D36]/15 rounded text-slate-800"
                  >
                    {ESTATE_LANDMARKS.map((lm) => (
                      <option key={lm.id} value={lm.id}>
                        {lm.label} ({lm.xM.toFixed(1)}, {lm.zM.toFixed(1)} m)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddLandmark}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-[#174D36]/20 bg-white hover:bg-emerald-50 text-[#174D36] cursor-pointer whitespace-nowrap"
                  >
                    Append Landmark
                  </button>
                </div>

                <form
                  onSubmit={handleAddManualWaypoint}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-2 border-t border-[#174D36]/10"
                >
                  <input
                    type="text"
                    value={manualLabel}
                    onChange={(e) => setManualLabel(e.target.value)}
                    placeholder="Custom label (optional)"
                    className="sm:col-span-4 px-2 py-1 text-xs bg-white border border-[#174D36]/15 rounded text-slate-800"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={-32.5}
                    max={32.5}
                    value={manualXM}
                    onChange={(e) => setManualXM(e.target.value)}
                    placeholder="X (m)"
                    className="sm:col-span-2 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#174D36]/15 rounded text-slate-800"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min={-27.5}
                    max={27.5}
                    value={manualZM}
                    onChange={(e) => setManualZM(e.target.value)}
                    placeholder="Z (m)"
                    className="sm:col-span-2 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-[#174D36]/15 rounded text-slate-800"
                  />
                  <select
                    value={manualAction}
                    onChange={(e) =>
                      setManualAction(e.target.value as TaskWaypointAction)
                    }
                    className="sm:col-span-2 px-2 py-1 text-xs bg-white border border-[#174D36]/15 rounded text-slate-800"
                  >
                    <option value="transit">Transit</option>
                    <option value="inspect">Inspect</option>
                    <option value="weed_sweep">Weed</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 px-2.5 py-1 text-xs font-semibold rounded bg-[#174D36] hover:bg-emerald-900 text-white cursor-pointer whitespace-nowrap"
                  >
                    Add WP
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-6 text-xs text-slate-500 text-center">
              Select or create a Mission Task to sequence waypoints for its robot cluster.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
