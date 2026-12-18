import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  Send,
  Radio,
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  FileCode2,
  Terminal,
  Zap,
  Globe,
  Server,
  ListTree,
  Wifi,
  WifiOff,
} from 'lucide-react';

export interface RosNodeInfo {
  name: string;
  namespace: string;
  status: 'Active' | 'Degraded' | 'Idle';
  hz: number;
  subscribers: number;
  publishers: number;
}

export interface RosTopicMessage {
  id: string;
  timestamp: string;
  topic: string;
  msgType: string;
  payload: string;
}

const INITIAL_ROS_NODES: RosNodeInfo[] = [
  { name: '/weeding_controller', namespace: '/', status: 'Active', hz: 50.0, subscribers: 3, publishers: 4 },
  { name: '/downward_camera_node', namespace: '/sensor', status: 'Active', hz: 30.0, subscribers: 1, publishers: 2 },
  { name: '/laser_meristem_node', namespace: '/actuator', status: 'Active', hz: 100.0, subscribers: 2, publishers: 1 },
  { name: '/nav2_costmap_node', namespace: '/navigation', status: 'Active', hz: 20.0, subscribers: 4, publishers: 2 },
  { name: '/fleet_bridge_node', namespace: '/bridge', status: 'Active', hz: 10.0, subscribers: 2, publishers: 3 },
];

const INITIAL_TOPICS = [
  { name: '/cmd_vel', type: 'geometry_msgs/msg/Twist' },
  { name: '/weed_detections', type: 'vision_msgs/msg/Detection2DArray' },
  { name: '/laser/fire_trigger', type: 'std_msgs/msg/Bool' },
  { name: '/diagnostics', type: 'diagnostic_msgs/msg/DiagnosticArray' },
  { name: '/odom', type: 'nav_msgs/msg/Odometry' },
];

interface Props {
  onLogEvent?: (msg: string) => void;
}

export const RosBridgeConnectorPanel: React.FC<Props> = ({ onLogEvent }) => {
  const [bridgeConnected, setBridgeConnected] = useState<boolean>(true);
  const [bridgeUrl, setBridgeUrl] = useState<string>('ws://localhost:9090 (rosbridge_websocket)');
  const [nodes, setNodes] = useState<RosNodeInfo[]>(INITIAL_ROS_NODES);
  const [selectedTopic, setSelectedTopic] = useState<string>('/cmd_vel');
  const [publishPayload, setPublishPayload] = useState<string>(
    JSON.stringify({ linear: { x: 0.45, y: 0.0, z: 0.0 }, angular: { x: 0.0, y: 0.0, z: 0.1 } }, null, 2)
  );
  const [messages, setMessages] = useState<RosTopicMessage[]>([
    {
      id: 'msg_01',
      timestamp: new Date().toLocaleTimeString(),
      topic: '/cmd_vel',
      msgType: 'geometry_msgs/msg/Twist',
      payload: 'linear: x=0.35 m/s, angular: z=0.0 rad/s',
    },
    {
      id: 'msg_02',
      timestamp: new Date().toLocaleTimeString(),
      topic: '/weed_detections',
      msgType: 'vision_msgs/msg/Detection2DArray',
      payload: 'clusters=4, confidence=0.94, species=Amaranthus',
    },
  ]);
  const [pubCount, setPubCount] = useState<number>(2);

  // Live simulation ticker for ROS node frequency updates
  useEffect(() => {
    if (!bridgeConnected) return;
    const interval = window.setInterval(() => {
      setNodes((prev) =>
        prev.map((n) => ({
          ...n,
          hz: Number((n.hz * (0.98 + Math.random() * 0.04)).toFixed(1)),
        }))
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [bridgeConnected]);

  const handlePublish = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!bridgeConnected) return;

    let parsed = publishPayload;
    try {
      const obj = JSON.parse(publishPayload);
      parsed = JSON.stringify(obj);
    } catch {}

    const newMsg: RosTopicMessage = {
      id: `msg_${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      topic: selectedTopic,
      msgType: INITIAL_TOPICS.find((t) => t.name === selectedTopic)?.type || 'std_msgs/msg/String',
      payload: parsed,
    };

    setMessages((prev) => [newMsg, ...prev.slice(0, 19)]);
    setPubCount((c) => c + 1);
    if (onLogEvent) {
      onLogEvent(`[ROS 2 Bridge] Published message to topic "${selectedTopic}" via rosbridge JSON socket.`);
    }
  }, [bridgeConnected, publishPayload, selectedTopic, onLogEvent]);

  const handleToggleBridge = useCallback(() => {
    setBridgeConnected((prev) => {
      const next = !prev;
      if (onLogEvent) {
        onLogEvent(next ? '[ROS 2 Bridge] Connected to rosbridge_websocket.' : '[ROS 2 Bridge] Disconnected from rosbridge WebSocket server.');
      }
      return next;
    });
  }, [onLogEvent]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-[#174D36] to-emerald-950 rounded-xl p-6 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 font-mono text-xs font-semibold text-emerald-300">
              ROS 2 Humble / Iron Bridge
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-mono text-xs font-semibold flex items-center gap-1 ${
                bridgeConnected ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35' : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
              }`}
            >
              {bridgeConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {bridgeConnected ? 'Bridge Connected' : 'Bridge Offline'}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            Simulated ROS Bridge &amp; Node-to-Node Telemetry Test Bench
          </h2>
          <p className="text-xs text-emerald-100/80 max-w-2xl">
            Test rosbridge_websocket JSON protocol connections, inspect live ROS 2 node publishing frequencies, and publish custom Twist or Vision messages directly to active robot actuators.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleToggleBridge}
            className={`px-4 py-2 font-mono text-xs font-semibold rounded-lg shadow transition flex items-center gap-2 ${
              bridgeConnected ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-emerald-500 hover:bg-emerald-600 text-white'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            {bridgeConnected ? 'Disconnect Bridge' : 'Connect Bridge'}
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Active ROS 2 Nodes Graph */}
        <div className="lg:col-span-5 bg-white border border-emerald-900/10 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-emerald-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Active ROS 2 Nodes ({nodes.length})
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {bridgeConnected ? 'Streaming at 10Hz' : 'Paused'}
            </span>
          </div>

          <div className="space-y-2.5">
            {nodes.map((node) => (
              <div
                key={node.name}
                className="p-3.5 rounded-xl border border-emerald-900/10 bg-[#F8FBF9] flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-mono font-bold text-slate-900">{node.name}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    namespace: {node.namespace} · pubs: {node.publishers} · subs: {node.subscribers}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums">
                  <span className="text-xs font-bold text-emerald-700">{node.hz.toFixed(1)} Hz</span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-xl p-3.5 font-mono text-xs space-y-1">
            <div className="text-slate-500">ROSBRIDGE WEBSOCKET URL</div>
            <div className="text-slate-900 font-semibold truncate">{bridgeUrl}</div>
          </div>
        </div>

        {/* Right: Topic Publisher & Message Inspector */}
        <div className="lg:col-span-7 space-y-4">
          {/* Publisher Form */}
          <div className="bg-white border border-emerald-900/10 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-emerald-900/10 pb-3">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  ROS 2 Topic Publisher (/advertise &amp; /publish)
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {pubCount} messages published
              </span>
            </div>

            <form onSubmit={handlePublish} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label htmlFor="ros-topic-select" className="block font-mono text-slate-600">
                    Target Topic
                  </label>
                  <select
                    id="ros-topic-select"
                    value={selectedTopic}
                    onChange={(e) => {
                      setSelectedTopic(e.target.value);
                      if (e.target.value === '/cmd_vel') {
                        setPublishPayload(JSON.stringify({ linear: { x: 0.45, y: 0.0, z: 0.0 }, angular: { x: 0.0, y: 0.0, z: 0.1 } }, null, 2));
                      } else if (e.target.value === '/laser/fire_trigger') {
                        setPublishPayload(JSON.stringify({ data: true, diode_power_w: 120, pulse_ms: 12 }, null, 2));
                      } else {
                        setPublishPayload(JSON.stringify({ header: { stamp: Date.now(), frame_id: 'base_footprint' }, values: [1.0, 2.0] }, null, 2));
                      }
                    }}
                    className="w-full px-2.5 py-2 font-mono text-xs rounded-lg bg-white border border-emerald-900/20 text-slate-900 focus:outline-none focus:border-emerald-500"
                  >
                    {INITIAL_TOPICS.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-mono text-slate-600">Message Type</label>
                  <input
                    type="text"
                    readOnly
                    value={INITIAL_TOPICS.find((t) => t.name === selectedTopic)?.type || ''}
                    className="w-full px-2.5 py-2 font-mono text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <label htmlFor="ros-json-textarea" className="block font-mono text-slate-600">JSON Payload (ROS 2 Message Definition)</label>
                <textarea
                  id="ros-json-textarea"
                  rows={4}
                  value={publishPayload}
                  onChange={(e) => setPublishPayload(e.target.value)}
                  className="w-full px-3 py-2 font-mono text-xs rounded-lg bg-slate-900 text-emerald-400 border border-emerald-900/30 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!bridgeConnected}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-mono text-xs font-semibold rounded-lg shadow transition flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publish Message
                </button>
              </div>
            </form>
          </div>

          {/* Live Message Stream Terminal */}
          <div className="bg-white border border-emerald-900/10 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-600" />
                Live ROS 2 Topic Message Stream
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {messages.length} buffered
              </span>
            </div>

            <div className="bg-slate-900 text-slate-100 rounded-xl p-4 font-mono text-xs h-48 overflow-y-auto space-y-2">
              {messages.map((m) => (
                <div key={m.id} className="border-b border-slate-800 pb-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="text-emerald-400 font-semibold">{m.topic}</span>
                    <span>{m.timestamp}</span>
                  </div>
                  <div className="text-slate-300 text-[11px] break-all">{m.payload}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
