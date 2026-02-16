import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BaseEdge,
  ConnectionLineType,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
} from "reactflow";
import { AtSign, Command, Copy, Download, Globe, LayoutGrid, Link2, LocateFixed, Moon, Phone, Plus, Redo2, Search, Server, Sun, Trash2, Undo2, Upload, UserRound, Wand2, X } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import "reactflow/dist/style.css";

const APP_NAME = "OBSIDIAN LINK";
const STORAGE_KEY = "obsidian-link-state-v2";
const THEME_STORAGE_KEY = "ob_link_theme";
const HISTORY_LIMIT = 100;
const MOBILE_BREAKPOINT = 768;
const DESKTOP_BREAKPOINT = 1200;
const DESKTOP_TOOLSET_WIDTH = 300;
const TABLET_TOOLSET_WIDTH = 74;
const DESKTOP_INSPECTOR_WIDTH = 356;

const ENTITY_META = {
  person: {
    title: "Person",
    icon: UserRound,
    defaultLabel: "New Person",
    defaultTags: ["subject"],
    tone: "entity-tone-1",
  },
  ip: {
    title: "IP",
    icon: Server,
    defaultLabel: "0.0.0.0",
    defaultTags: ["network"],
    tone: "entity-tone-2",
  },
  email: {
    title: "Email",
    icon: AtSign,
    defaultLabel: "new@email.com",
    defaultTags: ["contact"],
    tone: "entity-tone-3",
  },
  domain: {
    title: "Domain",
    icon: Globe,
    defaultLabel: "domain.com",
    defaultTags: ["dns"],
    tone: "entity-tone-4",
  },
  phone: {
    title: "Phone",
    icon: Phone,
    defaultLabel: "+1 (000) 000-0000",
    defaultTags: ["contact"],
    tone: "entity-tone-5",
  },
};

const ENTITY_ORDER = ["person", "email", "domain", "phone", "ip"];

const STARTER_NODES = [
  {
    id: "group-seed",
    type: "groupNode",
    position: { x: 72, y: 70 },
    zIndex: 1,
    data: {
      label: "Primary Investigation",
      collapsed: false,
      width: 820,
      height: 430,
    },
  },
  {
    id: "person-seed",
    type: "entity",
    position: { x: 144, y: 168 },
    zIndex: 10,
    data: {
      kind: "person",
      label: "Alex Mercer",
      strength: 84,
      tags: ["priority", "subject"],
      groupId: "group-seed",
    },
  },
  {
    id: "email-seed",
    type: "entity",
    position: { x: 454, y: 252 },
    zIndex: 10,
    data: {
      kind: "email",
      label: "alex.mercer@protonmail.com",
      strength: 74,
      tags: ["leak", "contact"],
      groupId: "group-seed",
    },
  },
  {
    id: "domain-seed",
    type: "entity",
    position: { x: 762, y: 156 },
    zIndex: 10,
    data: {
      kind: "domain",
      label: "zero-point-intel.net",
      strength: 62,
      tags: ["infrastructure"],
      groupId: "group-seed",
    },
  },
  {
    id: "ip-seed",
    type: "entity",
    position: { x: 760, y: 334 },
    zIndex: 10,
    data: {
      kind: "ip",
      label: "185.203.119.14",
      strength: 58,
      tags: ["hosting"],
      groupId: "group-seed",
    },
  },
];

const STARTER_EDGES = [
  {
    id: "edge-seed-1",
    source: "person-seed",
    target: "email-seed",
    type: "relation",
    data: {
      label: "owns",
      strength: 82,
    },
  },
  {
    id: "edge-seed-2",
    source: "email-seed",
    target: "domain-seed",
    type: "relation",
    data: {
      label: "registered at",
      strength: 66,
    },
  },
  {
    id: "edge-seed-3",
    source: "domain-seed",
    target: "ip-seed",
    type: "relation",
    data: {
      label: "resolves to",
      strength: 73,
    },
  },
];

const cn = (...inputs) => twMerge(clsx(inputs));

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const cloneGraph = (nodes, edges) => JSON.parse(JSON.stringify({ nodes, edges }));

const isKind = (value) => Object.prototype.hasOwnProperty.call(ENTITY_META, value);

const markerEnd = (theme = "obsidian") => ({
  type: MarkerType.ArrowClosed,
  color: theme === "ivory" ? "rgba(15, 23, 42, 0.42)" : "rgba(229, 231, 235, 0.38)",
});

const normalizeNode = (node) => {
  if (!node || typeof node.id !== "string") {
    return null;
  }

  const fallbackPosition = { x: 160, y: 140 };
  const position = {
    x: Number.isFinite(node?.position?.x) ? node.position.x : fallbackPosition.x,
    y: Number.isFinite(node?.position?.y) ? node.position.y : fallbackPosition.y,
  };

  if (node.type === "groupNode" || node?.data?.kind === "group") {
    return {
      id: node.id,
      type: "groupNode",
      position,
      zIndex: 1,
      data: {
        label: typeof node?.data?.label === "string" && node.data.label.trim().length ? node.data.label : "New Group",
        collapsed: Boolean(node?.data?.collapsed),
        width: clamp(Number(node?.data?.width || 520), 280, 2000),
        height: clamp(Number(node?.data?.height || 260), 72, 1400),
      },
    };
  }

  const kind = isKind(node?.data?.kind) ? node.data.kind : "person";
  const meta = ENTITY_META[kind];

  return {
    id: node.id,
    type: "entity",
    position,
    zIndex: 10,
    data: {
      kind,
      label: typeof node?.data?.label === "string" && node.data.label.trim().length ? node.data.label : meta.defaultLabel,
      strength: clamp(Number(node?.data?.strength || 55), 0, 100),
      tags: Array.isArray(node?.data?.tags) ? node.data.tags.map((tag) => String(tag)).filter(Boolean) : [...meta.defaultTags],
      groupId: typeof node?.data?.groupId === "string" ? node.data.groupId : "",
    },
  };
};

const normalizeEdge = (edge) => {
  if (!edge || typeof edge.id !== "string" || typeof edge.source !== "string" || typeof edge.target !== "string") {
    return null;
  }

  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: "relation",
    animated: false,
    markerEnd: markerEnd(),
    style: {
      stroke: "var(--edge-stroke)",
      strokeWidth: 1.65,
    },
    data: {
      label: typeof edge?.data?.label === "string" ? edge.data.label : "",
      strength: clamp(Number(edge?.data?.strength || 60), 0, 100),
    },
  };
};

const normalizeGraph = (nodes, edges) => {
  const nextNodes = Array.isArray(nodes) ? nodes.map(normalizeNode).filter(Boolean) : [];
  const nodeIdSet = new Set(nextNodes.map((node) => node.id));
  const nextEdges = Array.isArray(edges) ? edges.map(normalizeEdge).filter((edge) => edge && nodeIdSet.has(edge.source) && nodeIdSet.has(edge.target)) : [];

  return {
    nodes: nextNodes,
    edges: nextEdges,
  };
};

const estimateNodeSize = (node) => {
  if (node.type === "groupNode") {
    return {
      w: Number(node?.data?.width || 520),
      h: Number(node?.data?.height || 260),
    };
  }

  return { w: 260, h: 178 };
};

function runForceLayout(nodes, edges) {
  const entityNodes = nodes.filter((node) => node.type !== "groupNode");
  if (!entityNodes.length) {
    return nodes;
  }

  const entityMap = new Map(entityNodes.map((node) => [node.id, node]));
  const links = edges.filter((edge) => entityMap.has(edge.source) && entityMap.has(edge.target));

  const positions = new Map();
  entityNodes.forEach((node, index) => {
    positions.set(node.id, {
      x: node.position.x + (index % 4) * 10,
      y: node.position.y + Math.floor(index / 4) * 6,
    });
  });

  const groupCenters = new Map(
    nodes
      .filter((node) => node.type === "groupNode")
      .map((group) => [
        group.id,
        {
          x: group.position.x + Number(group?.data?.width || 520) / 2,
          y: group.position.y + Number(group?.data?.height || 260) / 2,
        },
      ]),
  );

  const laneIndex = new Map(ENTITY_ORDER.map((kind, index) => [kind, index - (ENTITY_ORDER.length - 1) / 2]));

  const area = Math.max(1, entityNodes.length) * 210000;
  const k = Math.sqrt(area / Math.max(entityNodes.length, 1));
  let temperature = 128;

  for (let iteration = 0; iteration < 260; iteration += 1) {
    const displacement = new Map(entityNodes.map((node) => [node.id, { x: 0, y: 0 }]));

    for (let i = 0; i < entityNodes.length; i += 1) {
      const nodeA = entityNodes[i];
      const posA = positions.get(nodeA.id);

      for (let j = i + 1; j < entityNodes.length; j += 1) {
        const nodeB = entityNodes[j];
        const posB = positions.get(nodeB.id);

        let deltaX = posA.x - posB.x;
        let deltaY = posA.y - posB.y;
        let distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

        if (!distance) {
          distance = 0.001;
          deltaX = 0.3;
          deltaY = 0.3;
        }

        const repulsion = (k * k * 1.28) / distance;
        const fx = (deltaX / distance) * repulsion;
        const fy = (deltaY / distance) * repulsion;

        displacement.get(nodeA.id).x += fx;
        displacement.get(nodeA.id).y += fy;
        displacement.get(nodeB.id).x -= fx;
        displacement.get(nodeB.id).y -= fy;
      }
    }

    for (const edge of links) {
      const sourcePos = positions.get(edge.source);
      const targetPos = positions.get(edge.target);

      let deltaX = sourcePos.x - targetPos.x;
      let deltaY = sourcePos.y - targetPos.y;
      const distance = Math.max(0.001, Math.sqrt(deltaX * deltaX + deltaY * deltaY));
      const attraction = (distance * distance) / (k * 2.2);
      const fx = (deltaX / distance) * attraction;
      const fy = (deltaY / distance) * attraction;

      displacement.get(edge.source).x -= fx;
      displacement.get(edge.source).y -= fy;
      displacement.get(edge.target).x += fx;
      displacement.get(edge.target).y += fy;
    }

    for (const node of entityNodes) {
      const disp = displacement.get(node.id);
      const pos = positions.get(node.id);
      const lane = (laneIndex.get(node?.data?.kind) || 0) * 290;

      disp.x += (lane - pos.x) * 0.015;
      disp.y += (80 - pos.y) * 0.008;

      const groupId = node?.data?.groupId;
      if (groupId && groupCenters.has(groupId)) {
        const center = groupCenters.get(groupId);
        disp.x += (center.x - pos.x) * 0.031;
        disp.y += (center.y - pos.y) * 0.031;
      }

      const magnitude = Math.max(1, Math.sqrt(disp.x * disp.x + disp.y * disp.y));
      pos.x += (disp.x / magnitude) * Math.min(magnitude, temperature);
      pos.y += (disp.y / magnitude) * Math.min(magnitude, temperature);
    }

    temperature *= 0.976;
  }

  let laidOutNodes = nodes.map((node) => {
    if (node.type === "groupNode") {
      return node;
    }

    const position = positions.get(node.id);
    if (!position) {
      return node;
    }

    return {
      ...node,
      position: {
        x: Math.round(position.x),
        y: Math.round(position.y),
      },
    };
  });

  const groupNodes = laidOutNodes.filter((node) => node.type === "groupNode");
  if (groupNodes.length) {
    const groupUpdates = new Map();

    groupNodes.forEach((groupNode) => {
      const members = laidOutNodes.filter((node) => node.type !== "groupNode" && node?.data?.groupId === groupNode.id);

      if (!members.length) {
        groupUpdates.set(groupNode.id, {
          position: groupNode.position,
          data: {
            ...groupNode.data,
            width: clamp(Number(groupNode?.data?.width || 520), 320, 2200),
            height: clamp(Number(groupNode?.data?.height || 260), 72, 1500),
          },
        });
        return;
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      members.forEach((member) => {
        const size = estimateNodeSize(member);
        minX = Math.min(minX, member.position.x);
        minY = Math.min(minY, member.position.y);
        maxX = Math.max(maxX, member.position.x + size.w);
        maxY = Math.max(maxY, member.position.y + size.h);
      });

      const isCollapsed = Boolean(groupNode?.data?.collapsed);
      const padding = isCollapsed ? 26 : 78;
      const width = Math.max(360, maxX - minX + padding * 2);
      const height = isCollapsed ? 80 : Math.max(220, maxY - minY + padding * 2);

      groupUpdates.set(groupNode.id, {
        position: {
          x: Math.round(minX - padding),
          y: Math.round(minY - padding),
        },
        data: {
          ...groupNode.data,
          width: Math.round(width),
          height: Math.round(height),
        },
      });
    });

    laidOutNodes = laidOutNodes.map((node) => {
      if (node.type !== "groupNode" || !groupUpdates.has(node.id)) {
        return node;
      }

      const patch = groupUpdates.get(node.id);
      return {
        ...node,
        position: patch.position,
        data: patch.data,
      };
    });
  }

  const minX = Math.min(...laidOutNodes.map((node) => node.position.x));
  const minY = Math.min(...laidOutNodes.map((node) => node.position.y));
  const shiftX = minX < 60 ? 60 - minX : 0;
  const shiftY = minY < 60 ? 60 - minY : 0;

  if (shiftX || shiftY) {
    laidOutNodes = laidOutNodes.map((node) => ({
      ...node,
      position: {
        x: Math.round(node.position.x + shiftX),
        y: Math.round(node.position.y + shiftY),
      },
    }));
  }

  return laidOutNodes;
}

const nodeMatchesQuery = (node, query) => {
  if (!query) {
    return false;
  }

  const haystack = [node.id, node?.data?.label, Array.isArray(node?.data?.tags) ? node.data.tags.join(" ") : "", node?.data?.kind].map((entry) => String(entry || "").toLowerCase()).join(" ");

  return haystack.includes(query);
};

const isTextInputLike = (target) => {
  const element = target;
  if (!element || typeof element !== "object") {
    return false;
  }

  const tagName = element.tagName?.toLowerCase();
  return tagName === "input" || tagName === "textarea" || element.isContentEditable;
};

const EntityNode = memo(function EntityNode({ data, selected }) {
  const config = ENTITY_META[data.kind] ?? ENTITY_META.person;
  const Icon = config.icon;
  const tags = Array.isArray(data.tags) ? data.tags : [];

  return (
    <div
      className={cn(
        "obsidian-node min-w-[244px] rounded-xl border p-4 shadow-[0_22px_48px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-colors duration-200",
        selected && "obsidian-node-selected",
        data.searchMatched && !selected && "obsidian-node-match",
      )}
    >
      <Handle type="target" position={Position.Left} className="obsidian-handle !h-2.5 !w-2.5 !border" />
      <Handle type="source" position={Position.Right} className="obsidian-handle !h-2.5 !w-2.5 !border" />

      <div className="flex items-center gap-3">
        <div className={cn("obsidian-entity-chip flex h-10 w-10 items-center justify-center rounded-lg border", config.tone)}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.16em] text-zinc-400">{config.title}</p>
          <p className={cn("truncate text-[13px] text-zinc-100", data.kind === "person" ? "font-medium" : "font-mono")}>{data.label || config.defaultLabel}</p>
        </div>
      </div>

      <div className="obsidian-field mt-3 flex items-center justify-between rounded-lg border px-3 py-2">
        <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Strength</span>
        <span className="font-mono text-xs text-zinc-200">{Math.round(Number(data.strength || 0))}%</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {tags.length ? (
          tags.slice(0, 4).map((tag) => (
            <span key={`${data.kind}-${tag}`} className="obsidian-tag rounded-md border px-2 py-0.5 text-[10px] uppercase tracking-wide">
              {tag}
            </span>
          ))
        ) : (
          <span className="text-[11px] text-zinc-500">No tags</span>
        )}
      </div>
    </div>
  );
});

const GroupNode = memo(function GroupNode({ id, data, selected }) {
  const collapsed = Boolean(data.collapsed);
  const width = Number(data.width || 520);
  const height = collapsed ? 80 : Number(data.height || 260);

  return (
    <div style={{ width, height }} className={cn("group-node rounded-2xl border px-4 py-3 shadow-[0_30px_70px_rgba(0,0,0,0.38)] backdrop-blur-xl transition-colors", selected && "obsidian-node-selected")}>
      <Handle type="target" position={Position.Left} className="obsidian-handle !h-2.5 !w-2.5 !border" />
      <Handle type="source" position={Position.Right} className="obsidian-handle !h-2.5 !w-2.5 !border" />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-400">Cluster</p>
          <p className="truncate text-sm font-semibold text-zinc-100">{data.label || "New Group"}</p>
          <p className="mt-1 font-mono text-[11px] text-zinc-400">{data.memberCount || 0} entities</p>
        </div>
        <button
          type="button"
          className="obsidian-chip-btn nodrag nopan rounded-md border px-2.5 py-1 text-[11px] uppercase tracking-[0.1em] transition"
          onClick={(event) => {
            event.stopPropagation();
            data.onToggleCollapse?.(id);
          }}
        >
          {collapsed ? "Expand" : "Collapse"}
        </button>
      </div>
    </div>
  );
});

const RelationEdge = memo(function RelationEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd: edgeMarkerEnd, data, selected }) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 16,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={edgeMarkerEnd}
        style={{
          stroke: selected ? "var(--edge-stroke-selected)" : "var(--edge-stroke)",
          strokeWidth: selected ? 1.9 : 1.65,
        }}
      />

      {data?.label ? (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            className={cn("obsidian-edge-label pointer-events-none absolute rounded-md border px-2 py-1 text-[10px] uppercase tracking-[0.12em] backdrop-blur-md", selected && "obsidian-edge-label-selected")}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
});

const NODE_TYPES = {
  entity: EntityNode,
  groupNode: GroupNode,
};

const EDGE_TYPES = {
  relation: RelationEdge,
};

function ObsidianGraph() {
  const wrapperRef = useRef(null);
  const idCounter = useRef(0);
  const nodesRef = useRef([]);
  const edgesRef = useRef([]);
  const historyRef = useRef({ past: [], future: [] });
  const nodeEditSessionRef = useRef(false);
  const edgeEditSessionRef = useRef(false);
  const paletteInputRef = useRef(null);
  const importInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const topbarRef = useRef(null);
  const layoutModeRef = useRef("desktop");

  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);

  const [viewportWidth, setViewportWidth] = useState(() => (typeof window !== "undefined" ? window.innerWidth : DESKTOP_BREAKPOINT));
  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") {
      return "obsidian";
    }
    try {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      return storedTheme === "ivory" ? "ivory" : "obsidian";
    } catch {
      return "obsidian";
    }
  });
  const [toolsetDrawerOpen, setToolsetDrawerOpen] = useState(false);
  const [inspectorDrawerOpen, setInspectorDrawerOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchPanelOpen, setSearchPanelOpen] = useState(false);
  const [topbarHeight, setTopbarHeight] = useState(76);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteIndex, setPaletteIndex] = useState(0);

  const [contextMenu, setContextMenu] = useState(null);

  const [historyState, setHistoryState] = useState({
    canUndo: false,
    canRedo: false,
  });

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  const isMobile = viewportWidth < MOBILE_BREAKPOINT;
  const isDesktop = viewportWidth >= DESKTOP_BREAKPOINT;
  const isTablet = !isMobile && !isDesktop;
  const layoutMode = isMobile ? "mobile" : isTablet ? "tablet" : "desktop";

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const topbarElement = topbarRef.current;
    if (!topbarElement) {
      return undefined;
    }

    const updateTopbarHeight = () => {
      const nextHeight = Math.ceil(topbarElement.getBoundingClientRect().height);
      if (nextHeight > 0) {
        setTopbarHeight(nextHeight);
      }
    };

    updateTopbarHeight();

    let resizeObserver;
    if (typeof window.ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(updateTopbarHeight);
      resizeObserver.observe(topbarElement);
    }

    window.addEventListener("resize", updateTopbarHeight);
    return () => {
      window.removeEventListener("resize", updateTopbarHeight);
      resizeObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme === "ivory" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // localStorage can be unavailable in private or restricted contexts.
    }
  }, [theme]);

  const syncHistoryState = useCallback(() => {
    const history = historyRef.current;
    setHistoryState({
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
    });
  }, []);

  const resetHistory = useCallback(() => {
    historyRef.current = {
      past: [],
      future: [],
    };
    syncHistoryState();
  }, [syncHistoryState]);

  const snapshotCurrentGraph = useCallback(() => cloneGraph(nodesRef.current, edgesRef.current), []);

  const recordHistory = useCallback(() => {
    const snapshot = snapshotCurrentGraph();
    historyRef.current.past.push(snapshot);

    if (historyRef.current.past.length > HISTORY_LIMIT) {
      historyRef.current.past.shift();
    }

    historyRef.current.future = [];
    syncHistoryState();
  }, [snapshotCurrentGraph, syncHistoryState]);

  const undo = useCallback(() => {
    if (!historyRef.current.past.length) {
      return;
    }

    const current = snapshotCurrentGraph();
    const previous = historyRef.current.past.pop();

    historyRef.current.future.push(current);
    setNodes(previous.nodes);
    setEdges(previous.edges);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    syncHistoryState();
  }, [snapshotCurrentGraph, syncHistoryState]);

  const redo = useCallback(() => {
    if (!historyRef.current.future.length) {
      return;
    }

    const current = snapshotCurrentGraph();
    const next = historyRef.current.future.pop();

    historyRef.current.past.push(current);
    setNodes(next.nodes);
    setEdges(next.edges);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    syncHistoryState();
  }, [snapshotCurrentGraph, syncHistoryState]);

  const makeId = useCallback((prefix) => {
    idCounter.current += 1;
    return `${prefix}-${Date.now()}-${idCounter.current}`;
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fallback = normalizeGraph(STARTER_NODES, STARTER_EDGES);
        setNodes(fallback.nodes);
        setEdges(fallback.edges);
      } else {
        const parsed = JSON.parse(raw);
        const restored = normalizeGraph(parsed?.nodes, parsed?.edges);

        if (restored.nodes.length || restored.edges.length) {
          setNodes(restored.nodes);
          setEdges(restored.edges);
        } else {
          const fallback = normalizeGraph(STARTER_NODES, STARTER_EDGES);
          setNodes(fallback.nodes);
          setEdges(fallback.edges);
        }
      }
    } catch {
      const fallback = normalizeGraph(STARTER_NODES, STARTER_EDGES);
      setNodes(fallback.nodes);
      setEdges(fallback.edges);
    } finally {
      setHydrated(true);
      resetHistory();
    }
  }, [resetHistory]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    const payload = {
      app: APP_NAME,
      updatedAt: new Date().toISOString(),
      nodes,
      edges,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [edges, hydrated, nodes]);

  useEffect(() => {
    if (isDesktop) {
      setToolsetDrawerOpen(false);
      setInspectorDrawerOpen(false);
    } else if (isTablet) {
      setToolsetDrawerOpen(false);
    }
  }, [isDesktop, isTablet]);

  useEffect(() => {
    if (layoutModeRef.current === layoutMode) {
      return;
    }

    layoutModeRef.current = layoutMode;
    setContextMenu(null);
    setSearchPanelOpen(false);
  }, [layoutMode]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const key = event.key.toLowerCase();

      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (isTextInputLike(event.target)) {
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "z" && event.shiftKey) {
        event.preventDefault();
        redo();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "y") {
        event.preventDefault();
        redo();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "z") {
        event.preventDefault();
        undo();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, undo]);

  useEffect(() => {
    if (!paletteOpen) {
      return;
    }

    setPaletteQuery("");
    setPaletteIndex(0);

    const frame = window.requestAnimationFrame(() => {
      paletteInputRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [paletteOpen]);

  useEffect(() => {
    if (!paletteOpen) {
      return;
    }
    setToolsetDrawerOpen(false);
    setInspectorDrawerOpen(false);
  }, [paletteOpen]);

  useEffect(() => {
    const dismissContextMenu = () => setContextMenu(null);
    window.addEventListener("resize", dismissContextMenu);
    window.addEventListener("blur", dismissContextMenu);
    return () => {
      window.removeEventListener("resize", dismissContextMenu);
      window.removeEventListener("blur", dismissContextMenu);
    };
  }, []);

  const collapsedGroupIds = useMemo(() => new Set(nodes.filter((node) => node.type === "groupNode" && node?.data?.collapsed).map((groupNode) => groupNode.id)), [nodes]);

  const hiddenEntityIds = useMemo(() => {
    const hidden = new Set();

    nodes.forEach((node) => {
      if (node.type === "groupNode") {
        return;
      }

      if (node?.data?.groupId && collapsedGroupIds.has(node.data.groupId)) {
        hidden.add(node.id);
      }
    });

    return hidden;
  }, [collapsedGroupIds, nodes]);

  useEffect(() => {
    if (selectedNodeId && hiddenEntityIds.has(selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [hiddenEntityIds, selectedNodeId]);

  const groups = useMemo(() => nodes.filter((node) => node.type === "groupNode"), [nodes]);

  const selectedNode = useMemo(() => nodes.find((node) => node.id === selectedNodeId) ?? null, [nodes, selectedNodeId]);

  const selectedEdge = useMemo(() => edges.find((edge) => edge.id === selectedEdgeId) ?? null, [edges, selectedEdgeId]);

  useEffect(() => {
    if (!isDesktop && (selectedNodeId || selectedEdgeId)) {
      setInspectorDrawerOpen(true);
    }
  }, [isDesktop, selectedEdgeId, selectedNodeId]);

  const searchTerm = searchQuery.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!searchTerm) {
      return [];
    }

    return nodes.filter((node) => nodeMatchesQuery(node, searchTerm)).slice(0, 14);
  }, [nodes, searchTerm]);

  const searchMatchedIds = useMemo(() => {
    if (!searchTerm) {
      return new Set();
    }

    return new Set(searchResults.map((node) => node.id));
  }, [searchResults, searchTerm]);

  const groupMemberCount = useMemo(() => {
    const countMap = new Map();

    nodes.forEach((node) => {
      if (node.type === "groupNode") {
        return;
      }

      const groupId = node?.data?.groupId;
      if (!groupId) {
        return;
      }

      countMap.set(groupId, (countMap.get(groupId) || 0) + 1);
    });

    return countMap;
  }, [nodes]);

  const toggleGroupCollapse = useCallback(
    (groupId) => {
      recordHistory();
      setNodes((current) =>
        current.map((node) =>
          node.id === groupId && node.type === "groupNode"
            ? {
                ...node,
                data: {
                  ...node.data,
                  collapsed: !node?.data?.collapsed,
                },
              }
            : node,
        ),
      );
    },
    [recordHistory],
  );

  const displayNodes = useMemo(
    () =>
      nodes.map((node) => {
        if (node.type === "groupNode") {
          return {
            ...node,
            data: {
              ...node.data,
              memberCount: groupMemberCount.get(node.id) || 0,
              onToggleCollapse: toggleGroupCollapse,
            },
          };
        }

        const isHidden = hiddenEntityIds.has(node.id);
        const searchMatched = searchMatchedIds.has(node.id);

        return {
          ...node,
          hidden: isHidden,
          selectable: !isHidden,
          data: {
            ...node.data,
            searchMatched,
          },
        };
      }),
    [groupMemberCount, hiddenEntityIds, nodes, searchMatchedIds, toggleGroupCollapse],
  );

  const displayEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        type: "relation",
        markerEnd: markerEnd(theme),
        animated: false,
        style: {
          stroke: "var(--edge-stroke)",
          strokeWidth: 1.65,
        },
        hidden: hiddenEntityIds.has(edge.source) || hiddenEntityIds.has(edge.target),
      })),
    [edges, hiddenEntityIds, theme],
  );

  const projectClientPosition = useCallback(
    (clientX, clientY) => {
      if (!reactFlowInstance || !wrapperRef.current) {
        return { x: 240, y: 220 };
      }

      const bounds = wrapperRef.current.getBoundingClientRect();
      return reactFlowInstance.project({
        x: clientX - bounds.left,
        y: clientY - bounds.top,
      });
    },
    [reactFlowInstance],
  );

  const centerViewPosition = useCallback(() => {
    if (!reactFlowInstance || !wrapperRef.current) {
      return { x: 220, y: 220 };
    }

    const bounds = wrapperRef.current.getBoundingClientRect();
    return reactFlowInstance.project({
      x: bounds.width / 2,
      y: bounds.height / 2,
    });
  }, [reactFlowInstance]);

  const createEntityNode = useCallback(
    (kind, position, overrides = {}) => {
      const config = ENTITY_META[kind] ?? ENTITY_META.person;
      return normalizeNode({
        id: makeId(kind),
        type: "entity",
        position,
        zIndex: 10,
        data: {
          kind,
          label: overrides.label || config.defaultLabel,
          strength: clamp(Number(overrides.strength ?? 55), 0, 100),
          tags: Array.isArray(overrides.tags) ? overrides.tags : [...config.defaultTags],
          groupId: typeof overrides.groupId === "string" ? overrides.groupId : "",
        },
      });
    },
    [makeId],
  );

  const createGroupNode = useCallback(
    (position, overrides = {}) =>
      normalizeNode({
        id: makeId("group"),
        type: "groupNode",
        position,
        zIndex: 1,
        data: {
          label: overrides.label || "New Group",
          collapsed: Boolean(overrides.collapsed),
          width: clamp(Number(overrides.width || 520), 320, 2000),
          height: clamp(Number(overrides.height || 260), 72, 1600),
        },
      }),
    [makeId],
  );

  const createRelationEdge = useCallback(
    (source, target, overrides = {}) =>
      normalizeEdge({
        id: makeId("edge"),
        source,
        target,
        type: "relation",
        markerEnd: markerEnd(theme),
        data: {
          label: typeof overrides.label === "string" ? overrides.label : "",
          strength: clamp(Number(overrides.strength || 60), 0, 100),
        },
      }),
    [makeId, theme],
  );

  const focusNode = useCallback(
    (nodeId) => {
      const targetNode = nodesRef.current.find((node) => node.id === nodeId);
      if (!targetNode || !reactFlowInstance) {
        return;
      }

      if (targetNode?.data?.groupId && collapsedGroupIds.has(targetNode.data.groupId)) {
        setNodes((current) =>
          current.map((node) =>
            node.id === targetNode.data.groupId && node.type === "groupNode"
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    collapsed: false,
                  },
                }
              : node,
          ),
        );
      }

      const size = estimateNodeSize(targetNode);
      const centerX = targetNode.position.x + size.w / 2;
      const centerY = targetNode.position.y + size.h / 2;

      reactFlowInstance.setCenter(centerX, centerY, {
        zoom: 1.05,
        duration: 420,
      });

      setSelectedNodeId(nodeId);
      setSelectedEdgeId(null);
    },
    [collapsedGroupIds, reactFlowInstance],
  );

  const addEntityAt = useCallback(
    (kind, position, options = {}) => {
      const sourceNode = typeof options.sourceNodeId === "string" ? nodesRef.current.find((node) => node.id === options.sourceNodeId) : null;

      const groupId = typeof options.groupId === "string" ? options.groupId : sourceNode?.type === "groupNode" ? sourceNode.id : sourceNode?.data?.groupId || "";

      const node = createEntityNode(kind, position, {
        groupId,
      });

      if (!node) {
        return;
      }

      recordHistory();
      setNodes((current) => [...current, node]);

      if (sourceNode && sourceNode.type !== "groupNode") {
        const edge = createRelationEdge(sourceNode.id, node.id, { label: "related" });
        if (edge) {
          setEdges((current) => [...current, edge]);
        }
      }

      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
    },
    [createEntityNode, createRelationEdge, recordHistory],
  );

  const addGroupAt = useCallback(
    (position) => {
      const groupNode = createGroupNode(position);
      if (!groupNode) {
        return;
      }

      recordHistory();
      setNodes((current) => [...current, groupNode]);
      setSelectedNodeId(groupNode.id);
      setSelectedEdgeId(null);
    },
    [createGroupNode, recordHistory],
  );

  const addNodeInCenter = useCallback(
    (kind) => {
      const center = centerViewPosition();
      if (kind === "group") {
        addGroupAt(center);
        return;
      }

      addEntityAt(kind, center);
    },
    [addEntityAt, addGroupAt, centerViewPosition],
  );

  const deleteNodeById = useCallback(
    (nodeId) => {
      const target = nodesRef.current.find((node) => node.id === nodeId);
      if (!target) {
        return;
      }

      recordHistory();

      setNodes((current) => {
        if (target.type === "groupNode") {
          return current
            .filter((node) => node.id !== nodeId)
            .map((node) =>
              node.type !== "groupNode" && node?.data?.groupId === nodeId
                ? {
                    ...node,
                    data: {
                      ...node.data,
                      groupId: "",
                    },
                  }
                : node,
            );
        }

        return current.filter((node) => node.id !== nodeId);
      });

      setEdges((current) => current.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));

      setSelectedNodeId(null);
      setSelectedEdgeId(null);
    },
    [recordHistory],
  );

  const duplicateNodeById = useCallback(
    (nodeId) => {
      const target = nodesRef.current.find((node) => node.id === nodeId);
      if (!target) {
        return;
      }

      const offsetPosition = {
        x: target.position.x + 52,
        y: target.position.y + 42,
      };

      let duplicate = null;

      if (target.type === "groupNode") {
        duplicate = createGroupNode(offsetPosition, {
          label: `${target.data.label} Copy`,
          width: target.data.width,
          height: target.data.height,
          collapsed: false,
        });
      } else {
        duplicate = createEntityNode(target.data.kind, offsetPosition, {
          label: `${target.data.label} Copy`,
          strength: target.data.strength,
          tags: Array.isArray(target.data.tags) ? [...target.data.tags] : [],
          groupId: target.data.groupId || "",
        });
      }

      if (!duplicate) {
        return;
      }

      recordHistory();
      setNodes((current) => [...current, duplicate]);
      setSelectedNodeId(duplicate.id);
      setSelectedEdgeId(null);
    },
    [createEntityNode, createGroupNode, recordHistory],
  );

  const addConnectedNode = useCallback(
    (sourceNodeId, kind) => {
      const sourceNode = nodesRef.current.find((node) => node.id === sourceNodeId);
      if (!sourceNode) {
        return;
      }

      const targetPosition = {
        x: sourceNode.position.x + 280,
        y: sourceNode.position.y + 22,
      };

      addEntityAt(kind, targetPosition, { sourceNodeId });
    },
    [addEntityAt],
  );

  const updateSelectedNodeData = useCallback(
    (patch) => {
      if (!selectedNodeId) {
        return;
      }

      setNodes((current) =>
        current.map((node) =>
          node.id === selectedNodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  ...patch,
                },
              }
            : node,
        ),
      );
    },
    [selectedNodeId],
  );

  const updateSelectedEdgeData = useCallback(
    (patch) => {
      if (!selectedEdgeId) {
        return;
      }

      setEdges((current) =>
        current.map((edge) =>
          edge.id === selectedEdgeId
            ? {
                ...edge,
                data: {
                  ...edge.data,
                  ...patch,
                },
              }
            : edge,
        ),
      );
    },
    [selectedEdgeId],
  );

  const clearCanvas = useCallback(() => {
    if (!nodesRef.current.length && !edgesRef.current.length) {
      return;
    }

    recordHistory();
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  }, [recordHistory]);

  const exportJson = useCallback(() => {
    const payload = {
      app: APP_NAME,
      exportedAt: new Date().toISOString(),
      nodes: nodesRef.current,
      edges: edgesRef.current,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");

    anchor.href = url;
    anchor.download = `obsidian-link-export-${stamp}.json`;
    anchor.click();

    URL.revokeObjectURL(url);
  }, []);

  const triggerImport = useCallback(() => {
    importInputRef.current?.click();
  }, []);

  const onImportChange = useCallback(
    async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";

      if (!file) {
        return;
      }

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const normalized = normalizeGraph(parsed?.nodes, parsed?.edges);

        if (!normalized.nodes.length && !normalized.edges.length) {
          window.alert("Import failed: JSON does not contain valid nodes or edges.");
          return;
        }

        recordHistory();
        setNodes(normalized.nodes);
        setEdges(normalized.edges);
        setSelectedNodeId(null);
        setSelectedEdgeId(null);

        window.requestAnimationFrame(() => {
          reactFlowInstance?.fitView({
            padding: 0.22,
            duration: 450,
          });
        });
      } catch {
        window.alert("Import failed: invalid JSON file.");
      }
    },
    [reactFlowInstance, recordHistory],
  );

  const autoLayout = useCallback(() => {
    if (!nodesRef.current.length) {
      return;
    }

    recordHistory();

    setNodes((current) => runForceLayout(current, edgesRef.current));

    window.requestAnimationFrame(() => {
      reactFlowInstance?.fitView({
        padding: 0.24,
        duration: 520,
      });
    });
  }, [reactFlowInstance, recordHistory]);

  const onConnect = useCallback(
    (connection) => {
      if (!connection.source || !connection.target) {
        return;
      }

      recordHistory();

      const edge = createRelationEdge(connection.source, connection.target, {
        label: "",
        strength: 60,
      });

      if (!edge) {
        return;
      }

      setEdges((current) => addEdge(edge, current));
      setSelectedEdgeId(edge.id);
      setSelectedNodeId(null);
    },
    [createRelationEdge, recordHistory],
  );

  const onNodesChange = useCallback(
    (changes) => {
      if (changes.some((change) => change.type === "remove")) {
        recordHistory();
      }

      setNodes((current) => applyNodeChanges(changes, current));
    },
    [recordHistory],
  );

  const onEdgesChange = useCallback(
    (changes) => {
      if (changes.some((change) => change.type === "remove")) {
        recordHistory();
      }

      setEdges((current) => applyEdgeChanges(changes, current));
    },
    [recordHistory],
  );

  const onToolboxDragStart = useCallback((event, kind) => {
    event.dataTransfer.setData("application/obsidian-link-node", kind);
    event.dataTransfer.effectAllowed = "move";
  }, []);

  const onCanvasDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const onCanvasDrop = useCallback(
    (event) => {
      event.preventDefault();
      const kind = event.dataTransfer.getData("application/obsidian-link-node");
      if (!kind) {
        return;
      }

      const position = projectClientPosition(event.clientX, event.clientY);

      if (kind === "group") {
        addGroupAt(position);
      } else {
        addEntityAt(kind, position);
      }
    },
    [addEntityAt, addGroupAt, projectClientPosition],
  );

  const onPaneContextMenu = useCallback(
    (event) => {
      event.preventDefault();
      setContextMenu({
        type: "pane",
        x: event.clientX,
        y: event.clientY,
        flowPosition: projectClientPosition(event.clientX, event.clientY),
      });
    },
    [projectClientPosition],
  );

  const onNodeContextMenu = useCallback(
    (event, node) => {
      event.preventDefault();
      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
      if (!isDesktop) {
        setInspectorDrawerOpen(true);
      }
      setContextMenu({
        type: "node",
        x: event.clientX,
        y: event.clientY,
        nodeId: node.id,
      });
    },
    [isDesktop],
  );

  const onPaneClick = useCallback(() => {
    setContextMenu(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    if (!isDesktop) {
      setInspectorDrawerOpen(false);
      setToolsetDrawerOpen(false);
    }
  }, [isDesktop]);

  const onNodeClick = useCallback(
    (event, node) => {
      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
      if (!isDesktop) {
        setInspectorDrawerOpen(true);
      }
    },
    [isDesktop],
  );

  const onEdgeClick = useCallback(
    (event, edge) => {
      setSelectedEdgeId(edge.id);
      setSelectedNodeId(null);
      if (!isDesktop) {
        setInspectorDrawerOpen(true);
      }
    },
    [isDesktop],
  );

  const openPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    setPaletteQuery("");
    setPaletteIndex(0);
  }, []);

  const commandItems = useMemo(() => {
    const items = [
      {
        id: "add-person",
        label: "Add Person Node",
        description: "Create a new person entity at viewport center",
        keywords: "add person node",
        run: () => addNodeInCenter("person"),
      },
      {
        id: "add-ip",
        label: "Add IP Node",
        description: "Create a new IP entity",
        keywords: "add ip network",
        run: () => addNodeInCenter("ip"),
      },
      {
        id: "add-email",
        label: "Add Email Node",
        description: "Create a new email entity",
        keywords: "add email contact",
        run: () => addNodeInCenter("email"),
      },
      {
        id: "add-domain",
        label: "Add Domain Node",
        description: "Create a new domain entity",
        keywords: "add domain dns",
        run: () => addNodeInCenter("domain"),
      },
      {
        id: "add-phone",
        label: "Add Phone Node",
        description: "Create a new phone entity",
        keywords: "add phone contact",
        run: () => addNodeInCenter("phone"),
      },
      {
        id: "add-group",
        label: "Add Group Cluster",
        description: "Create a collapsible cluster container",
        keywords: "add group cluster container",
        run: () => addNodeInCenter("group"),
      },
      {
        id: "search-focus",
        label: "Search Nodes",
        description: "Focus search input in top bar",
        keywords: "search node id label tags",
        run: () => {
          searchInputRef.current?.focus();
        },
      },
      {
        id: "auto-layout",
        label: "Run Force Auto Layout",
        description: "Apply physics-based layout to current graph",
        keywords: "auto layout force physics",
        run: () => autoLayout(),
      },
      {
        id: "export-json",
        label: "Export Graph JSON",
        description: "Download current graph as JSON",
        keywords: "export download json",
        run: () => exportJson(),
      },
      {
        id: "import-json",
        label: "Import Graph JSON",
        description: "Load graph from a local JSON file",
        keywords: "import upload json",
        run: () => triggerImport(),
      },
      {
        id: "clear-canvas",
        label: "Clear Canvas",
        description: "Remove all nodes and edges",
        keywords: "clear reset canvas",
        run: () => clearCanvas(),
      },
    ];

    const query = paletteQuery.trim().toLowerCase();

    const dynamicSearch =
      query.length > 0
        ? nodes
            .filter((node) => nodeMatchesQuery(node, query))
            .slice(0, 10)
            .map((node) => ({
              id: `focus-${node.id}`,
              label: `Focus: ${node?.data?.label || node.id}`,
              description: `${node.id}`,
              keywords: `focus node ${node.id}`,
              run: () => focusNode(node.id),
            }))
        : [];

    const combined = [...items, ...dynamicSearch];

    if (!query) {
      return combined;
    }

    return combined.filter((item) => {
      const haystack = `${item.label} ${item.description} ${item.keywords}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [addNodeInCenter, autoLayout, clearCanvas, exportJson, focusNode, nodes, paletteQuery, triggerImport]);

  useEffect(() => {
    if (paletteIndex >= commandItems.length) {
      setPaletteIndex(Math.max(0, commandItems.length - 1));
    }
  }, [commandItems.length, paletteIndex]);

  const executeCommandItem = useCallback(
    (item) => {
      item?.run?.();
      closePalette();
    },
    [closePalette],
  );

  const beginNodeEditSession = useCallback(() => {
    if (!nodeEditSessionRef.current) {
      recordHistory();
      nodeEditSessionRef.current = true;
    }
  }, [recordHistory]);

  const endNodeEditSession = useCallback(() => {
    nodeEditSessionRef.current = false;
  }, []);

  const beginEdgeEditSession = useCallback(() => {
    if (!edgeEditSessionRef.current) {
      recordHistory();
      edgeEditSessionRef.current = true;
    }
  }, [recordHistory]);

  const endEdgeEditSession = useCallback(() => {
    edgeEditSessionRef.current = false;
  }, []);

  const contextMenuNode = useMemo(() => {
    if (contextMenu?.type !== "node") {
      return null;
    }

    return nodes.find((node) => node.id === contextMenu.nodeId) ?? null;
  }, [contextMenu, nodes]);

  const contextMenuStyle = useMemo(() => {
    if (!contextMenu) {
      return {};
    }

    return {
      left: clamp(contextMenu.x, 8, window.innerWidth - 280),
      top: clamp(contextMenu.y, 8, window.innerHeight - 260),
    };
  }, [contextMenu]);

  const showDesktopToolset = isDesktop;
  const showTabletToolsetRail = isTablet;
  const showMobileToolsetDrawer = isMobile && toolsetDrawerOpen;
  const showInspectorPanel = isDesktop || inspectorDrawerOpen;
  const showInspectorDrawer = !isDesktop && inspectorDrawerOpen;
  const mobileToolsetOpen = isMobile && toolsetDrawerOpen;
  const nonDesktopInspectorOpen = !isDesktop && inspectorDrawerOpen;
  const themeLabel = theme === "obsidian" ? "Obsidian" : "Ivory";
  const ThemeIcon = theme === "obsidian" ? Moon : Sun;
  const shellGap = isMobile ? 8 : 12;
  const topBarOffset = topbarHeight + (isMobile ? 14 : 16);
  const flowControlsLeft = isDesktop ? DESKTOP_TOOLSET_WIDTH + 52 : isTablet ? TABLET_TOOLSET_WIDTH + 22 : mobileToolsetOpen ? 224 : 12;
  const flowMinimapRight = isDesktop ? DESKTOP_INSPECTOR_WIDTH + 38 : nonDesktopInspectorOpen ? 224 : 12;
  const floatingTop = `calc(var(--safe-top) + var(--shell-gap) + ${topBarOffset}px)`;
  const desktopPanelBottom = "calc(var(--safe-bottom) + 16px)";
  const drawerBottom = "calc(var(--safe-bottom) + 8px)";

  const flowBackgroundColor = theme === "ivory" ? "rgba(15, 23, 42, 0.085)" : "rgba(255, 255, 255, 0.075)";
  const minimapMaskColor = theme === "ivory" ? "rgba(248, 250, 252, 0.74)" : "rgba(8, 8, 10, 0.5)";
  const minimapNodeColor = useCallback(
    (node) => {
      if (theme === "ivory") {
        return node.type === "groupNode" ? "#9ca3af" : "#64748b";
      }
      return node.type === "groupNode" ? "#3f3f46" : "#71717a";
    },
    [theme],
  );

  const toggleTheme = useCallback(() => {
    setTheme((currentTheme) => (currentTheme === "obsidian" ? "ivory" : "obsidian"));
  }, []);

  const renderToolsetCards = (compactText = false) => (
    <div className="space-y-2.5 overflow-y-auto pr-1">
      {Object.entries(ENTITY_META).map(([kind, meta]) => {
        const Icon = meta.icon;

        return (
          <div key={kind} draggable onDragStart={(event) => onToolboxDragStart(event, kind)} className="obsidian-toolset-card group flex min-h-14 items-center justify-between rounded-xl border px-3.5 py-3 transition">
            <div className="flex items-center gap-2.5">
              <span className="obsidian-toolset-icon inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--text-primary)]">
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs uppercase tracking-[0.12em] text-zinc-200">{meta.title}</p>
                <p className={cn("text-[10px] uppercase tracking-wider text-zinc-500", compactText && "hidden sm:block")}>Drag or add</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => addNodeInCenter(kind)}
              className="obsidian-toolset-add inline-flex h-8 w-8 items-center justify-center rounded-lg border text-zinc-300 transition"
              aria-label={`Add ${meta.title}`}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        );
      })}

      <div draggable onDragStart={(event) => onToolboxDragStart(event, "group")} className="obsidian-toolset-card group flex min-h-14 items-center justify-between rounded-xl border px-3.5 py-3 transition">
        <div className="flex items-center gap-2.5">
          <span className="obsidian-toolset-icon inline-flex h-9 w-9 items-center justify-center rounded-lg border text-[var(--text-primary)]">
            <LayoutGrid className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-zinc-200">Group</p>
            <p className={cn("text-[10px] uppercase tracking-wider text-zinc-500", compactText && "hidden sm:block")}>Cluster container</p>
          </div>
        </div>
        <button type="button" onClick={() => addNodeInCenter("group")} className="obsidian-toolset-add inline-flex h-8 w-8 items-center justify-center rounded-lg border text-zinc-300 transition" aria-label="Add Group">
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-theme={theme}
      className="obsidian-shell fixed inset-0 overflow-hidden font-sans text-zinc-100"
      style={{
        "--topbar-offset": `${topBarOffset}px`,
        "--flow-controls-left": `${flowControlsLeft}px`,
        "--flow-minimap-right": `${flowMinimapRight}px`,
        "--shell-gap": `${shellGap}px`,
      }}
    >
      <div className="obsidian-background pointer-events-none absolute inset-0" />

      <div ref={wrapperRef} className="absolute inset-0" onDrop={onCanvasDrop} onDragOver={onCanvasDragOver}>
        <ReactFlow
          nodes={displayNodes}
          edges={displayEdges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onInit={setReactFlowInstance}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onPaneContextMenu={onPaneContextMenu}
          onNodeContextMenu={onNodeContextMenu}
          onPaneClick={onPaneClick}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onNodeDragStart={recordHistory}
          onSelectionChange={({ nodes: selectedNodes, edges: selectedEdges }) => {
            if (selectedNodes.length) {
              setSelectedNodeId(selectedNodes[0].id);
              setSelectedEdgeId(null);
              return;
            }

            if (selectedEdges.length) {
              setSelectedEdgeId(selectedEdges[0].id);
              setSelectedNodeId(null);
              return;
            }

            setSelectedNodeId(null);
            setSelectedEdgeId(null);
          }}
          fitView
          fitViewOptions={{ padding: 0.22 }}
          minZoom={0.24}
          maxZoom={2}
          defaultEdgeOptions={{
            type: "relation",
            animated: false,
            markerEnd: markerEnd(theme),
            style: {
              stroke: "var(--edge-stroke)",
              strokeWidth: 1.65,
            },
          }}
          multiSelectionKeyCode="Shift"
          selectionOnDrag
          panOnDrag
          connectionLineType={ConnectionLineType.SmoothStep}
          className="obsidian-flow"
          proOptions={{ hideAttribution: true }}
        >
          <Background color={flowBackgroundColor} gap={30} size={1} />
          <MiniMap zoomable pannable className="obsidian-floating-ui !rounded-xl !border !backdrop-blur-md" maskColor={minimapMaskColor} nodeStrokeWidth={2} nodeColor={minimapNodeColor} />
          <Controls className="obsidian-floating-ui obsidian-react-controls !rounded-xl !border !backdrop-blur-md" showInteractive={false} />
        </ReactFlow>
      </div>

      <header className="pointer-events-none absolute z-30" style={{ top: "calc(var(--safe-top) + var(--shell-gap))", left: "calc(var(--safe-left) + var(--shell-gap))", right: "calc(var(--safe-right) + var(--shell-gap))" }}>
        <div ref={topbarRef} className="obsidian-panel obsidian-topbar pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-3 sm:px-4">
          <div className="min-w-0 flex-1 pr-1 sm:flex-none">
            <p className="text-xs uppercase tracking-[0.24em] text-zinc-300">{APP_NAME}</p>
            <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-500">Investigative Link Analysis</p>
          </div>

          <div className="order-3 w-full min-w-0 sm:order-none sm:min-w-[220px] sm:flex-1 lg:max-w-[360px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchPanelOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setSearchPanelOpen(false), 110);
                }}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setSearchPanelOpen(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setSearchPanelOpen(false);
                    event.currentTarget.blur();
                  }
                }}
                placeholder="Search by label, tag, or ID"
                className="obsidian-input w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none transition"
              />

              {searchPanelOpen && searchTerm ? (
                <div className="obsidian-popup absolute left-0 right-0 top-[calc(100%+8px)] max-h-[min(320px,45vh)] overflow-y-auto rounded-xl border p-1.5 backdrop-blur-xl">
                  {searchResults.length ? (
                    searchResults.map((node) => (
                      <button
                        type="button"
                        key={`search-${node.id}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => focusNode(node.id)}
                        className="obsidian-list-item mb-1 block w-full rounded-lg border border-transparent px-3 py-2.5 text-left transition"
                      >
                        <p className="truncate text-sm font-medium text-zinc-100">{node?.data?.label || node.id}</p>
                        <p className="truncate font-mono text-[11px] text-zinc-500">{node.id}</p>
                      </button>
                    ))
                  ) : (
                    <p className="px-3 py-2 text-sm text-zinc-500">No matching entities</p>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <button type="button" onClick={openPalette} className="obsidian-action-btn">
            <Command className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Command</span>
            <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">Ctrl+K</span>
          </button>

          <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            {isMobile ? (
              <button type="button" onClick={() => setToolsetDrawerOpen((value) => !value)} className="obsidian-action-btn">
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Toolset</span>
              </button>
            ) : null}

            {!isDesktop ? (
              <button type="button" onClick={() => setInspectorDrawerOpen((value) => !value)} className="obsidian-action-btn">
                <Link2 className="h-3.5 w-3.5" />
                <span>Inspector</span>
              </button>
            ) : null}

            <button type="button" onClick={toggleTheme} className="obsidian-action-btn">
              <ThemeIcon className="h-3.5 w-3.5" />
              <span>{themeLabel}</span>
            </button>

            <button type="button" onClick={undo} disabled={!historyState.canUndo} className="obsidian-action-btn">
              <Undo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button type="button" onClick={redo} disabled={!historyState.canRedo} className="obsidian-action-btn">
              <Redo2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>
            <button type="button" onClick={autoLayout} className="obsidian-action-btn">
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Auto Layout</span>
            </button>
            <button type="button" onClick={triggerImport} className="obsidian-action-btn">
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Import</span>
            </button>
            <button type="button" onClick={exportJson} className="obsidian-action-btn">
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Export</span>
            </button>
            <button type="button" onClick={clearCanvas} className="obsidian-action-btn obsidian-action-danger">
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Clear</span>
            </button>
          </div>
        </div>
      </header>

      {showDesktopToolset ? (
        <aside className="obsidian-panel obsidian-toolset pointer-events-auto absolute z-30 rounded-2xl border p-3" style={{ left: "calc(var(--safe-left) + 16px)", top: floatingTop, bottom: desktopPanelBottom, width: `${DESKTOP_TOOLSET_WIDTH}px` }}>
          <div className="mb-3 rounded-lg border px-3 py-2">
            <span className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Node Toolset</span>
          </div>
          {renderToolsetCards()}
        </aside>
      ) : null}

      {showTabletToolsetRail ? (
        <aside className="obsidian-panel obsidian-toolset pointer-events-auto absolute z-30 rounded-2xl border p-2" style={{ left: "calc(var(--safe-left) + 12px)", top: floatingTop, bottom: desktopPanelBottom, width: `${TABLET_TOOLSET_WIDTH}px` }}>
          <div className="flex h-full flex-col gap-2 overflow-y-auto">
            {Object.entries(ENTITY_META).map(([kind, meta]) => {
              const Icon = meta.icon;
              return (
                <button
                  key={`rail-${kind}`}
                  type="button"
                  className="obsidian-toolset-add inline-flex h-10 w-10 items-center justify-center rounded-lg border transition"
                  aria-label={`Add ${meta.title}`}
                  onClick={() => addNodeInCenter(kind)}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
            <button type="button" className="obsidian-toolset-add inline-flex h-10 w-10 items-center justify-center rounded-lg border transition" aria-label="Add Group" onClick={() => addNodeInCenter("group")}>
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </aside>
      ) : null}

      {isMobile ? (
        <div
          className={cn("fixed inset-0 z-40 transition-opacity duration-300", showMobileToolsetDrawer ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0")}
          onClick={() => setToolsetDrawerOpen(false)}
        >
          <div className="obsidian-overlay absolute inset-0" />
          <aside
            className={cn(
              "obsidian-panel obsidian-toolset obsidian-drawer-panel pointer-events-auto absolute left-2 w-[min(332px,calc(100vw-16px))] rounded-2xl border p-3 duration-300 ease-out",
              showMobileToolsetDrawer ? "translate-x-0" : "-translate-x-[108%]",
            )}
            style={{ left: "calc(var(--safe-left) + 8px)", top: `calc(var(--safe-top) + var(--shell-gap) + ${topBarOffset + 4}px)`, bottom: drawerBottom }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between rounded-lg border px-3 py-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">Node Toolset</span>
              <button type="button" className="obsidian-close-btn inline-flex h-7 w-7 items-center justify-center rounded-md border" onClick={() => setToolsetDrawerOpen(false)} aria-label="Close toolset">
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderToolsetCards(true)}
          </aside>
        </div>
      ) : null}

      {!isDesktop ? (
        <button
          type="button"
          className={cn("obsidian-overlay fixed inset-0 z-40 transition-opacity duration-300", showInspectorDrawer ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0")}
          onClick={() => setInspectorDrawerOpen(false)}
          aria-label="Close inspector drawer"
        />
      ) : null}

      <aside
        className={cn(
          "obsidian-panel obsidian-inspector absolute rounded-2xl border p-4 transition-transform duration-300",
          isDesktop ? "z-30 translate-x-0" : "z-50 w-[min(372px,calc(100vw-16px))]",
          !isDesktop && (showInspectorPanel ? "translate-x-0" : "translate-x-[110%]"),
        )}
        style={isDesktop ? { right: "calc(var(--safe-right) + 16px)", top: floatingTop, bottom: desktopPanelBottom, width: `${DESKTOP_INSPECTOR_WIDTH}px` } : { right: "calc(var(--safe-right) + 8px)", top: `calc(var(--safe-top) + var(--shell-gap) + ${topBarOffset + 4}px)`, bottom: drawerBottom }}
      >
        <div className="mb-4 border-b border-white/10 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-400">Inspector</p>
              <h2 className="mt-2 text-base font-semibold text-zinc-100 sm:text-lg">{selectedNode ? selectedNode.data?.label || selectedNode.id : selectedEdge ? "Relationship" : "No Selection"}</h2>
              <p className="mt-1 font-mono text-[11px] text-zinc-500">{selectedNode?.id || selectedEdge?.id || "Select a node or edge"}</p>
            </div>
            {!isDesktop ? (
              <button type="button" className="obsidian-close-btn inline-flex h-7 w-7 items-center justify-center rounded-md border" onClick={() => setInspectorDrawerOpen(false)} aria-label="Close inspector">
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        {selectedNode ? (
          <div className="h-[calc(100%-6.5rem)] space-y-5 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Type</p>
              <div className="obsidian-field rounded-lg border px-3 py-2 text-sm text-zinc-200">{selectedNode.type === "groupNode" ? "Group Cluster" : ENTITY_META[selectedNode.data?.kind]?.title || "Entity"}</div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Label</span>
              <input
                type="text"
                value={selectedNode?.data?.label || ""}
                onFocus={beginNodeEditSession}
                onBlur={endNodeEditSession}
                onChange={(event) => updateSelectedNodeData({ label: event.target.value })}
                className="obsidian-input w-full rounded-lg border px-3 py-2 text-sm outline-none transition"
                placeholder="Label"
              />
            </label>

            {selectedNode.type !== "groupNode" ? (
              <>
                <label className="block space-y-1.5">
                  <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Strength</span>
                  <div className="obsidian-field rounded-lg border px-3 py-3">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={Number(selectedNode?.data?.strength || 0)}
                      onPointerDown={beginNodeEditSession}
                      onPointerUp={endNodeEditSession}
                      onBlur={endNodeEditSession}
                      onChange={(event) => updateSelectedNodeData({ strength: Number(event.target.value) })}
                      className="w-full accent-zinc-400"
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">Confidence</span>
                      <span className="font-mono text-xs text-zinc-200">{Math.round(Number(selectedNode?.data?.strength || 0))}%</span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-white/8">
                      <div className="h-full rounded-full bg-zinc-300/50" style={{ width: `${Math.round(Number(selectedNode?.data?.strength || 0))}%` }} />
                    </div>
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Tags</span>
                  <textarea
                    rows={4}
                    value={(selectedNode?.data?.tags || []).join(", ")}
                    onFocus={beginNodeEditSession}
                    onBlur={endNodeEditSession}
                    onChange={(event) => {
                      const tags = event.target.value
                        .split(",")
                        .map((tag) => tag.trim())
                        .filter(Boolean);
                      updateSelectedNodeData({ tags });
                    }}
                    className="obsidian-input w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none transition"
                    placeholder="subject, external, source"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Group</span>
                  <select
                    value={selectedNode?.data?.groupId || ""}
                    onFocus={beginNodeEditSession}
                    onBlur={endNodeEditSession}
                    onChange={(event) => updateSelectedNodeData({ groupId: event.target.value })}
                    className="obsidian-input w-full rounded-lg border px-3 py-2 text-sm outline-none transition"
                  >
                    <option value="">No Group</option>
                    {groups.map((group) => (
                      <option key={`group-option-${group.id}`} value={group.id}>
                        {group.data?.label || group.id}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <label className="block space-y-1.5">
                <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Visibility</span>
                <button type="button" onClick={() => toggleGroupCollapse(selectedNode.id)} className="obsidian-field w-full rounded-lg border px-3 py-2 text-left text-sm text-zinc-200 transition hover:bg-white/[0.06]">
                  {selectedNode?.data?.collapsed ? "Expand Group Members" : "Collapse Group Members"}
                </button>
              </label>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => deleteNodeById(selectedNode.id)}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-300/20 bg-rose-500/10 px-3 py-2 text-xs uppercase tracking-[0.12em] text-rose-200 transition hover:border-rose-200/35"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Node
              </button>
            </div>
          </div>
        ) : null}

        {selectedEdge ? (
          <div className="h-[calc(100%-6.5rem)] space-y-5 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Endpoints</p>
              <div className="obsidian-field rounded-lg border px-3 py-2 font-mono text-xs text-zinc-300">
                {selectedEdge.source} → {selectedEdge.target}
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Relationship Label</span>
              <input
                type="text"
                value={selectedEdge?.data?.label || ""}
                onFocus={beginEdgeEditSession}
                onBlur={endEdgeEditSession}
                onChange={(event) => updateSelectedEdgeData({ label: event.target.value })}
                className="obsidian-input w-full rounded-lg border px-3 py-2 text-sm outline-none transition"
                placeholder="owns, observed with, resolves to"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] uppercase tracking-[0.15em] text-zinc-500">Relationship Strength</span>
              <div className="obsidian-field rounded-lg border px-3 py-3">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Number(selectedEdge?.data?.strength || 0)}
                  onPointerDown={beginEdgeEditSession}
                  onPointerUp={endEdgeEditSession}
                  onBlur={endEdgeEditSession}
                  onChange={(event) => updateSelectedEdgeData({ strength: Number(event.target.value) })}
                  className="w-full accent-zinc-400"
                />
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Confidence</span>
                  <span className="font-mono text-zinc-200">{Math.round(Number(selectedEdge?.data?.strength || 0))}%</span>
                </div>
              </div>
            </label>

            <button
              type="button"
              onClick={() => {
                recordHistory();
                setEdges((current) => current.filter((edge) => edge.id !== selectedEdge.id));
                setSelectedEdgeId(null);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-300/20 bg-rose-500/10 px-3 py-2 text-xs uppercase tracking-[0.12em] text-rose-200 transition hover:border-rose-200/35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Relationship
            </button>
          </div>
        ) : null}

        {!selectedNode && !selectedEdge ? (
          <div className="obsidian-empty-state flex h-[calc(100%-6.5rem)] items-center justify-center rounded-xl border border-dashed border-white/10 px-4 text-center text-sm text-zinc-500">
            Select a node or edge to inspect metadata and relationship details.
          </div>
        ) : null}
      </aside>

      <input ref={importInputRef} type="file" accept="application/json" className="hidden" onChange={onImportChange} />

      {paletteOpen ? (
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm" onClick={closePalette}>
          <div
            className="obsidian-panel obsidian-modal mx-2 rounded-2xl border p-3 shadow-[0_34px_110px_rgba(0,0,0,0.65)] backdrop-blur-2xl sm:mx-auto sm:w-[680px]"
            style={{ marginTop: `calc(var(--safe-top) + var(--shell-gap) + ${isMobile ? 52 : 72}px)` }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                ref={paletteInputRef}
                type="text"
                value={paletteQuery}
                onChange={(event) => setPaletteQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setPaletteIndex((current) => (commandItems.length ? (current + 1) % commandItems.length : 0));
                    return;
                  }

                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setPaletteIndex((current) => (commandItems.length ? (current - 1 + commandItems.length) % commandItems.length : 0));
                    return;
                  }

                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (!commandItems.length) {
                      return;
                    }

                    executeCommandItem(commandItems[paletteIndex]);
                    return;
                  }

                  if (event.key === "Escape") {
                    event.preventDefault();
                    closePalette();
                  }
                }}
                placeholder="Type a command or search entities..."
                className="obsidian-input w-full rounded-xl border py-3 pl-10 pr-10 text-sm outline-none transition"
              />
              <button type="button" onClick={closePalette} className="obsidian-close-btn absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md border">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 max-h-[420px] overflow-y-auto pr-1">
              {commandItems.length ? (
                commandItems.map((item, index) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => executeCommandItem(item)}
                    className={cn("obsidian-list-item mb-1 block w-full rounded-lg border px-3 py-2.5 text-left transition", index === paletteIndex ? "border-white/20 bg-white/[0.08]" : "border-transparent")}
                  >
                    <p className="text-sm font-medium text-zinc-100">{item.label}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{item.description}</p>
                  </button>
                ))
              ) : (
                <p className="px-3 py-3 text-sm text-zinc-500">No matching commands</p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {contextMenu ? (
        <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} onContextMenu={(event) => event.preventDefault()}>
          <div
            style={contextMenuStyle}
            className="obsidian-panel obsidian-context absolute w-[272px] rounded-xl border p-1.5 shadow-[0_28px_80px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            {contextMenu.type === "pane" ? (
              <>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    addEntityAt("person", contextMenu.flowPosition);
                    setContextMenu(null);
                  }}
                >
                  <UserRound className="h-3.5 w-3.5" />
                  Add Person Node
                </button>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    addEntityAt("email", contextMenu.flowPosition);
                    setContextMenu(null);
                  }}
                >
                  <AtSign className="h-3.5 w-3.5" />
                  Add Email Node
                </button>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    addEntityAt("domain", contextMenu.flowPosition);
                    setContextMenu(null);
                  }}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Add Domain Node
                </button>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    addEntityAt("ip", contextMenu.flowPosition);
                    setContextMenu(null);
                  }}
                >
                  <Server className="h-3.5 w-3.5" />
                  Add IP Node
                </button>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    addEntityAt("phone", contextMenu.flowPosition);
                    setContextMenu(null);
                  }}
                >
                  <Phone className="h-3.5 w-3.5" />
                  Add Phone Node
                </button>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    addGroupAt(contextMenu.flowPosition);
                    setContextMenu(null);
                  }}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Add Group Cluster
                </button>
              </>
            ) : null}

            {contextMenu.type === "node" && contextMenuNode ? (
              <>
                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    duplicateNodeById(contextMenuNode.id);
                    setContextMenu(null);
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate Node
                </button>

                <button
                  type="button"
                  className="obsidian-menu-item"
                  onClick={() => {
                    focusNode(contextMenuNode.id);
                    setContextMenu(null);
                  }}
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  Center View
                </button>

                {contextMenuNode.type !== "groupNode" ? (
                  <>
                    {Object.entries(ENTITY_META).map(([kind, meta]) => {
                      const Icon = meta.icon;
                      return (
                        <button
                          type="button"
                          key={`connect-${kind}`}
                          className="obsidian-menu-item"
                          onClick={() => {
                            addConnectedNode(contextMenuNode.id, kind);
                            setContextMenu(null);
                          }}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          Add Connected {meta.title}
                        </button>
                      );
                    })}
                  </>
                ) : null}

                <button
                  type="button"
                  className="obsidian-menu-item obsidian-menu-danger"
                  onClick={() => {
                    deleteNodeById(contextMenuNode.id);
                    setContextMenu(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Node
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <footer className="pointer-events-none absolute left-1/2 z-20 hidden -translate-x-1/2 lg:block" style={{ bottom: "calc(var(--safe-bottom) + 12px)" }}>
        <div className="obsidian-panel pointer-events-auto inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] text-zinc-500 backdrop-blur-md">
          <Link2 className="h-3.5 w-3.5" />
          Right-click canvas or nodes for context actions
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <ObsidianGraph />
    </ReactFlowProvider>
  );
}
