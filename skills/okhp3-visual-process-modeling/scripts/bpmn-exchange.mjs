#!/usr/bin/env node
/**
 * bpmn-exchange.mjs
 *
 *   node bpmn-exchange.mjs <model.bpmn> [out.mmd|out.md]      BPMN 2.0 XML to process-map text
 *   node bpmn-exchange.mjs <diagram.mmd|notes.md> [out.bpmn]  process-map text to BPMN 2.0 XML
 *
 * One file, no dependency and no network. It reads and writes only the paths it is given.
 *
 * Generated from app/src/lib/exchange in https://github.com/OKHP3/mermaid-diagram-bpmn. Do not edit this copy.
 * sources: 458b2906bac355438cd640c7b719220d060dfb01f1ea48ebd1f8390a50377555
 * code:    8f51b1947e7a5ce28e924908f52f4476dedc9244d831c7319aa9262b370e06ac
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
// app/src/lib/bpmn-db.ts
/** A task, a sub-process or a call: what repeats, and what a boundary event sits on. */
var isActivity = ({ kind }) => kind === "task" || kind === "subprocess" || kind === "call";
/** An event, an activity or a gateway: what a flow runs through, and what can have a link. */
var isStep = ({ kind }) => kind !== "note" && kind !== "data" && kind !== "store";
/** The marker in the corner of an activity: its task type, or that of the global task it calls (10.3.6). */
var cornerMarker = ({ kind, subtype }) => kind === "task" || kind === "call" && subtype !== "task" ? subtype : void 0;
function edgeMarkers(node) {
	if (!isActivity(node)) return [];
	const collapsed = !node.expanded && (node.kind === "subprocess" || node.kind === "call" && !node.subtype);
	return [
		...node.repeat ? [node.repeat] : [],
		...node.compensation ? ["compensation"] : [],
		...collapsed ? ["collapsed"] : []
	];
}
/**
* Typed diagram store for process-map diagrams.
*
* Shared by the React workbench and the Mermaid 13 adapter. The adapter
* serializes this data into a plain model for the host pipeline.
*/
var BpmnDb = class {
	_nodes = [];
	_flows = [];
	_pools = [];
	_lanes = [];
	_groups = [];
	_views = /* @__PURE__ */ new Map();
	_accTitle;
	_accDescription;
	_diagramTitle;
	_diagramId;
	addNode(node) {
		this._nodes.push(node);
	}
	addFlow(flow) {
		this._flows.push(flow);
	}
	addPool(pool) {
		this._pools.push(pool);
	}
	addLane(lane) {
		this._lanes.push(lane);
	}
	addGroup(group) {
		this._groups.push(group);
	}
	/** The last word on an id counts, as in Mermaid's flowcharts. */
	setView(id, view) {
		this._views.set(id, view);
	}
	getNodes() {
		return this._nodes;
	}
	getFlows() {
		return this._flows;
	}
	getPools() {
		return this._pools;
	}
	getLanes() {
		return this._lanes;
	}
	getGroups() {
		return this._groups;
	}
	getViews() {
		return this._views;
	}
	/** Accessibility title — emitted as <title> in SVG. */
	setAccTitle(title) {
		this._accTitle = title;
	}
	getAccTitle() {
		return this._accTitle;
	}
	/** Accessibility description — emitted as <desc> in SVG. */
	setAccDescription(desc) {
		this._accDescription = desc;
	}
	getAccDescription() {
		return this._accDescription;
	}
	/** Human-readable diagram title (separate from accessibility title). */
	setDiagramTitle(title) {
		this._diagramTitle = title;
	}
	getDiagramTitle() {
		return this._diagramTitle ?? "";
	}
	/** Called by Mermaid to inject the SVG element id so the db can store it. */
	setDiagramId(id) {
		this._diagramId = id;
	}
	getDiagramId() {
		return this._diagramId;
	}
	/**
	* Called by Mermaid after rendering to bind interactive event handlers.
	* No-op for process-map (read-only SVG; no interactive bindings in v1).
	*/
	bindFunctions(_element) {}
	/**
	* Returns the diagram config subset.
	* process-map has no per-diagram config overrides in v1.
	*/
	getConfig() {}
	/** Reset all state. Called by the parser before each new parse. */
	clear() {
		this._nodes = [];
		this._flows = [];
		this._pools = [];
		this._lanes = [];
		this._groups = [];
		this._views = /* @__PURE__ */ new Map();
		this._accTitle = void 0;
		this._accDescription = void 0;
		this._diagramTitle = void 0;
		this._diagramId = void 0;
	}
};
// app/src/lib/bpmn-fold.ts
/**
* bpmn-fold.ts
*
* One process text, drawn at the level of detail a reader asks for.
*
* The text holds every level and is always checked as a whole. 'fold' makes the
* smaller store that the layout and the drawing use: what is inside a folded
* sub-process or call is left out, and a connector that reached into it ends on
* its border. The full store does not change, so opening it again loses nothing.
*/
/** Whether 'id' is a sub-process or call with contents, which can be folded or drawn on its own. */
var canFold = (db, id) => db.getNodes().some((node) => node.id === id && node.expanded);
function fold(db, { depth, focus, views: heeded = true, reader } = {}) {
	const views = new Map([...heeded ? db.getViews() : [], ...reader ?? []]);
	const levels = Number.isInteger(depth) && depth >= 0 ? depth : 1e400;
	const root = focus !== void 0 && canFold(db, focus) ? focus : void 0;
	if (root === void 0 && levels === 1e400 && ![...views.values()].includes("collapsed")) return db;
	const byId = new Map(db.getNodes().map((node) => [node.id, node]));
	/** The sub-processes around a node, from the outside in. Undefined when the node is not on this page. */
	const around = (node) => {
		const path = [];
		for (let at = node.parentId; at !== root; at = byId.get(at)?.parentId) {
			if (at === void 0) return void 0;
			path.unshift(at);
		}
		return path;
	};
	const isOpen = (id, level) => {
		const view = views.get(id);
		return view === void 0 ? level < levels : view === "expanded";
	};
	/** What stands for an end of a connector: the element, or the folded sub-process that holds it. */
	const standIn = (id) => {
		const node = byId.get(id);
		if (!node) return root === void 0 ? id : void 0;
		const path = around(node);
		if (!path) return void 0;
		const shut = path.findIndex((outer, level) => !isOpen(outer, level));
		return shut < 0 ? id : path[shut];
	};
	const out = new BpmnDb();
	const page = root === void 0 ? void 0 : byId.get(root);
	const name = page && (page.label || page.id);
	out.setDiagramTitle(name ?? db.getDiagramTitle());
	const accTitle = name ?? db.getAccTitle();
	if (accTitle !== void 0) out.setAccTitle(accTitle);
	const accDescr = page ? void 0 : db.getAccDescription();
	if (accDescr !== void 0) out.setAccDescription(accDescr);
	views.forEach((view, id) => out.setView(id, view));
	const lanes = db.getLanes();
	const own = lanes.filter((lane) => lane.parentId === root);
	const pool = page && own.length ? {
		id: page.id,
		label: name,
		laneIds: own.map((lane) => lane.id),
		sourceLine: page.sourceLine
	} : void 0;
	if (pool) out.addPool(pool);
	else if (!page) db.getPools().forEach((entry) => out.addPool(entry));
	const drawn = /* @__PURE__ */ new Set();
	/** Groups that stand on this page. An element also carries the group around the sub-process it is in. */
	const groups = new Set(db.getGroups().filter(({ parentId }) => {
		const parent = parentId === void 0 ? void 0 : byId.get(parentId);
		return parentId === root || (parentId === void 0 ? root === void 0 : !!parent && !!around(parent));
	}).map((group) => group.id));
	for (const node of db.getNodes()) {
		if (standIn(node.id) !== node.id) continue;
		drawn.add(node.id);
		const copy = { ...node };
		if (node.expanded) copy.expanded = isOpen(node.id, around(node).length);
		if (page) {
			copy.poolId = pool?.id;
			if (copy.groupId !== void 0 && !groups.has(copy.groupId)) copy.groupId = void 0;
			if (node.parentId === root) copy.parentId = void 0;
			if (node.laneParentId === root) copy.laneParentId = void 0;
			else if (node.laneParentId === void 0 || !drawn.has(node.laneParentId)) {
				copy.laneId = void 0;
				copy.laneParentId = void 0;
			}
		}
		out.addNode(copy);
	}
	for (const lane of lanes) if (page && lane.parentId === root) out.addLane({
		...lane,
		parentId: void 0,
		poolId: pool.id
	});
	else if (lane.parentId === void 0 ? !page : drawn.has(lane.parentId) && out.getNodes().some((node) => node.id === lane.parentId && node.expanded)) out.addLane(lane);
	for (const group of db.getGroups()) if (groups.has(group.id) && out.getNodes().some((node) => node.groupId === group.id)) out.addGroup(group.parentId === root ? {
		...group,
		parentId: void 0
	} : group);
	const seen = /* @__PURE__ */ new Set();
	for (const flow of db.getFlows()) {
		const [source, target] = [standIn(flow.source), standIn(flow.target)];
		if (source === void 0 || target === void 0) continue;
		if (source === flow.source && target === flow.target) {
			out.addFlow(flow);
			continue;
		}
		if (source === target) continue;
		const key = [
			flow.kind,
			source,
			target,
			flow.label ?? "",
			flow.directed ? 1 : 0
		].join("\0");
		if (seen.has(key)) continue;
		seen.add(key);
		out.addFlow({
			...flow,
			source,
			target
		});
	}
	return out;
}
// app/src/lib/bpmn-router.ts
var DIRECTIONS = [
	"E",
	"W",
	"N",
	"S"
];
var DX = [
	1,
	-1,
	0,
	0
];
var DY = [
	0,
	0,
	-1,
	1
];
var OPPOSITE = [
	1,
	0,
	3,
	2
];
var BEND = 3;
var CROSSING = 1.4;
var SHARED_LINE = 12;
var SHARED_END = 1.5;
var SHARED_CHANNEL = .3;
var FACING_CORNER = 1.5;
/** Just enough to choose the partner's way among equals. */
var BESIDE = .04;
/** The arms of a corner entered in direction 'd' and left in direction 'next': 0 to 3. */
var cornerKind = (d, next) => d < 2 ? OPPOSITE[d] * 2 + next - 2 : next * 2 + OPPOSITE[d] - 2;
var directionOf = (a, b) => b.x > a.x ? 0 : b.x < a.x ? 1 : b.y < a.y ? 2 : 3;
var Heap = class {
	keys = [];
	values = [];
	get size() {
		return this.keys.length;
	}
	push(key, value) {
		const { keys, values } = this;
		let i = keys.length;
		while (i > 0) {
			const parent = i - 1 >> 1;
			if (keys[parent] <= key) break;
			keys[i] = keys[parent];
			values[i] = values[parent];
			i = parent;
		}
		keys[i] = key;
		values[i] = value;
	}
	pop() {
		const { keys, values } = this;
		const top = values[0];
		const key = keys.pop();
		const value = values.pop();
		const n = keys.length;
		if (n > 0) {
			let i = 0;
			for (;;) {
				let child = 2 * i + 1;
				if (child >= n) break;
				if (child + 1 < n && keys[child + 1] < keys[child]) child++;
				if (keys[child] >= key) break;
				keys[i] = keys[child];
				values[i] = values[child];
				i = child;
			}
			keys[i] = key;
			values[i] = value;
		}
		return top;
	}
};
/** The connectors on one unit of line, counted by their ends, so a busy line is as quick to price as an empty one. */
var Traffic = class {
	total = 0;
	counts = /* @__PURE__ */ new Map();
	of(key) {
		return this.counts.get(key) ?? 0;
	}
	add(request) {
		this.total++;
		const { fromKey, toKey, pair } = request;
		const keys = [
			fromKey,
			toKey,
			fromKey + toKey
		];
		if (pair !== void 0) keys.push(pair, ...keys.map((key) => "".concat(pair, "\n", key)));
		for (const key of keys) this.counts.set(key, this.of(key) + 1);
	}
};
var Router = class {
	width;
	height;
	blocked;
	centerX;
	centerY;
	openY;
	stepY;
	budget;
	outer;
	cost;
	stamp;
	came;
	round = 0;
	/** Steps taken so far, over all connectors. */
	work = 0;
	/** Connectors on each unit of line, by the unit's first point. */
	across = /* @__PURE__ */ new Map();
	down = /* @__PURE__ */ new Map();
	/** Corners at each point, counted by the two sides they join: 'horizontal * 2 + vertical'. */
	turns;
	/** Connectors that pass straight through a point. */
	passAcross;
	passDown;
	/** The least it costs to get from row line 0 to each other one. */
	depth;
	constructor(width, height,
	/** Cells that hold a shape, as 'y * width + x'. */
	blocked,
	/** Whether a line runs through cells rather than between them. */
	centerX, centerY,
	/** Whether a line runs in the open between two pools, the best place for a message. */
	openY,
	/** Relative length of the step from row line 'y' to 'y + 1'. */
	stepY,
	/** Steps the search may take, over all connectors. After that they get plain paths. */
	budget = 1e400,
	/** The line to the right of all pools, for connectors that go around one. */
	outer = -1) {
		this.width = width;
		this.height = height;
		this.blocked = blocked;
		this.centerX = centerX;
		this.centerY = centerY;
		this.openY = openY;
		this.stepY = stepY;
		this.budget = budget;
		this.outer = outer;
		const states = width * height * 4;
		this.cost = new Float64Array(states);
		this.stamp = new Int32Array(states);
		this.came = new Int32Array(states);
		this.turns = new Int32Array(states);
		this.passAcross = new Int32Array(width * height);
		this.passDown = new Int32Array(width * height);
		this.depth = new Float64Array(height);
		for (let y = 1; y < height; y++) this.depth[y] = this.depth[y - 1] + stepY(y - 1) - BESIDE;
	}
	shareCost(users, request, both, center) {
		if (!users) return 0;
		const twins = users.of(both);
		const joined = users.of(request.fromKey) + users.of(request.toKey) - 2 * twins;
		let strangers = users.total - joined - twins;
		let cost = 0;
		if (request.pair !== void 0 && users.of(request.pair)) {
			const near = (key) => users.of("".concat(request.pair, "\n", key));
			strangers -= users.of(request.pair) - near(request.fromKey) - near(request.toKey) + near(both);
			cost -= BESIDE;
		} else cost += twins * SHARED_LINE;
		return cost + (center ? strangers * SHARED_LINE + (joined ? SHARED_END : 0) : (strangers + joined) * SHARED_CHANNEL);
	}
	/**
	* A corner and an earlier one that share one arm and point the other way with the
	* second would overlap unless their tracks happen to be in the right order.
	*/
	cornerCost(point, d, next) {
		const kind = cornerKind(d, next);
		return FACING_CORNER * (this.turns[point * 4 + (kind ^ 1)] + this.turns[point * 4 + (kind ^ 2)]);
	}
	/** Finds the cheapest path and records it, so later connectors avoid it. */
	route(request) {
		const { from, to } = request;
		return "x" in to && to.x === from.x && to.y === from.y || this.work < this.budget ? this.search(request) : this.plain(request);
	}
	/**
	* A path without a search, for diagrams too large to try every way: an elbow where
	* it is free, or else through the channels, which hold no shapes.
	*/
	plain(request) {
		const { from, to } = request;
		const down = ("line" in to ? to.line : to.y) > from.y;
		const pick = (sides, away) => {
			const open = DIRECTIONS.filter((side) => sides[side] !== void 0);
			const fit = open.filter((side) => side !== away);
			return (fit.length ? fit : open).reduce((a, b) => sides[b] < sides[a] ? b : a);
		};
		const beside = (end, side) => ({
			x: end.x + DX[DIRECTIONS.indexOf(side)],
			y: end.y + DY[DIRECTIONS.indexOf(side)]
		});
		const upright = (side) => side === "N" || side === "S";
		const start = {
			x: from.x,
			y: from.y
		};
		const exit = pick(from.sides, down ? "N" : "S");
		let entry;
		let ways;
		if (request.barred) {
			const around = (end, side, way) => {
				const next = beside(end, side);
				const x = upright(side) ? end.x + 1 : next.x;
				let y = end.y;
				while (!this.openY(y)) y += way;
				return [
					next,
					{
						x,
						y: next.y
					},
					{
						x,
						y
					},
					{
						x: this.outer,
						y
					}
				];
			};
			const way = [start, ...around(start, exit, down ? 1 : -1)];
			if ("line" in to) {
				entry = to.side;
				ways = [[
					...way,
					{
						x: this.outer,
						y: to.line
					},
					{
						x: to.near,
						y: to.line
					}
				]];
			} else {
				const end = {
					x: to.x,
					y: to.y
				};
				entry = pick(to.sides, down ? "S" : "N");
				ways = [[
					...way,
					...around(end, entry, down ? -1 : 1).reverse(),
					end
				]];
			}
		} else if ("line" in to) {
			entry = to.side;
			const out = beside(from, exit);
			const past = upright(exit) ? [{
				x: from.x + 1,
				y: out.y
			}, {
				x: from.x + 1,
				y: to.line
			}] : [{
				x: out.x,
				y: to.line
			}];
			ways = [...exit === (down ? "S" : "N") ? [[start, {
				x: from.x,
				y: to.line
			}]] : [], [
				start,
				out,
				...past
			]];
		} else {
			const end = {
				x: to.x,
				y: to.y
			};
			entry = pick(to.sides, down ? "S" : "N");
			const p = beside(from, exit);
			const q = beside(to, entry);
			const turn = upright(exit) ? {
				x: from.x,
				y: to.y
			} : {
				x: to.x,
				y: from.y
			};
			const faces = upright(exit) !== upright(entry) && [[
				start,
				turn,
				exit
			], [
				end,
				turn,
				entry
			]].every(([a, b, side]) => {
				const next = beside(a, side);
				return Math.sign(b.x - a.x) === next.x - a.x && Math.sign(b.y - a.y) === next.y - a.y;
			});
			const row = to.y + (down ? -1 : 1);
			const channels = !upright(exit) && !upright(entry) ? p.x === q.x ? [] : [{
				x: p.x,
				y: row
			}, {
				x: q.x,
				y: row
			}] : !upright(exit) ? [{
				x: p.x,
				y: q.y
			}] : !upright(entry) ? [{
				x: q.x,
				y: p.y
			}] : p.y === q.y ? [] : [{
				x: to.x - 1,
				y: p.y
			}, {
				x: to.x - 1,
				y: q.y
			}];
			ways = [...faces ? [[
				start,
				turn,
				end
			]] : [], [
				start,
				p,
				...channels,
				q,
				end
			]];
		}
		const steps = (way) => way.flatMap((point, i) => {
			const next = way[i + 1];
			if (!next) return [point];
			const length = Math.abs(next.x - point.x) + Math.abs(next.y - point.y);
			return Array.from({ length }, (_, n) => ({
				x: point.x + Math.sign(next.x - point.x) * n,
				y: point.y + Math.sign(next.y - point.y) * n
			}));
		});
		const paths = ways.map(steps);
		const free = (path) => path.slice(1, "line" in to ? void 0 : -1).every(({ x, y }) => !this.blocked.has(y * this.width + x));
		const points = paths.find(free) ?? paths[paths.length - 1];
		this.record(points, request);
		return {
			points: corners(points),
			exit,
			entry
		};
	}
	search(request) {
		const { width, height, cost, stamp, came } = this;
		const { from, to, minY, maxY, barred } = request;
		const round = ++this.round;
		const heap = new Heap();
		const line = "line" in to ? to : void 0;
		const cell = "line" in to ? void 0 : to;
		const both = request.fromKey + request.toKey;
		const { depth } = this;
		const estimate = (x, y, d) => cell ? Math.abs(x - cell.x) * .96 + Math.abs(depth[y] - depth[cell.y]) + ((d < 2 ? y !== cell.y : x !== cell.x) ? BEND : 0) : Math.abs(depth[y] - depth[line.line]) + (d < 2 ? BEND : 0);
		const relax = (state, value, previous, x, y) => {
			if (stamp[state] === round && cost[state] <= value) return;
			stamp[state] = round;
			cost[state] = value;
			came[state] = previous;
			heap.push(value + estimate(x, y, state & 3), state);
		};
		for (let d = 0; d < 4; d++) {
			const price = from.sides[DIRECTIONS[d]];
			const x = from.x + DX[d];
			const y = from.y + DY[d];
			if (price === void 0 || x < 0 || x >= width || y < minY || y > maxY) continue;
			relax((y * width + x) * 4 + d, price, -1, x, y);
		}
		let best = 1e400;
		let final = -1;
		let entry = 0;
		while (heap.size) {
			const state = heap.pop();
			this.work++;
			const d = state & 3;
			const point = state >> 2;
			const x = point % width;
			const y = (point - x) / width;
			const here = cost[state];
			if (here + estimate(x, y, d) >= best) break;
			if (cell) for (let into = 0; into < 4; into++) {
				if (x + DX[into] !== cell.x || y + DY[into] !== cell.y || into === OPPOSITE[d]) continue;
				const price = cell.sides[DIRECTIONS[OPPOSITE[into]]];
				if (price === void 0) continue;
				const total = here + price + (into === d ? 0 : BEND);
				if (total < best) {
					best = total;
					final = state;
					entry = into;
				}
			}
			else if (y === line.line && x !== this.outer) {
				const into = line.side === "S" ? 3 : 2;
				if (into !== OPPOSITE[d]) {
					const total = here + (into === d ? 0 : BEND) + Math.abs(x - line.near) * .2;
					if (total < best) {
						best = total;
						final = state;
						entry = into;
					}
				}
			}
			for (let next = 0; next < 4; next++) {
				if (next === OPPOSITE[d]) continue;
				const nx = x + DX[next];
				const ny = y + DY[next];
				if (nx < 0 || nx >= width || ny < minY || ny > maxY || this.blocked.has(ny * width + nx)) continue;
				const horizontal = next < 2;
				if (nx === this.outer ? !barred || horizontal && !this.openY(y) : barred?.(ny) || x === this.outer && !this.openY(y)) continue;
				const unit = Math.min(y, ny) * width + Math.min(x, nx);
				const center = horizontal ? this.centerY(y) : this.centerX(x);
				let value = here + (horizontal ? 1 : this.stepY(Math.min(y, ny))) + this.shareCost((horizontal ? this.across : this.down).get(unit), request, both, center) + (center ? 0 : horizontal && this.openY(y) ? .1 : .15);
				if (next !== d) value += BEND + this.cornerCost(point, d, next);
				else value += CROSSING * (horizontal ? this.passDown : this.passAcross)[point];
				relax((ny * width + nx) * 4 + next, value, state, nx, ny);
			}
		}
		if (final < 0) return void 0;
		const points = [];
		let exit = 0;
		for (let state = final; state >= 0; state = came[state]) {
			const x = (state >> 2) % width;
			points.push({
				x,
				y: ((state >> 2) - x) / width
			});
			exit = state & 3;
		}
		points.push({
			x: from.x,
			y: from.y
		});
		points.reverse();
		if (cell) points.push({
			x: cell.x,
			y: cell.y
		});
		this.record(points, request);
		return {
			points: corners(points),
			exit: DIRECTIONS[exit],
			entry: DIRECTIONS[cell ? OPPOSITE[entry] : entry]
		};
	}
	/** How untidy the drawing is so far: bends, crossings, length, and lines on top of each other. */
	score() {
		let total = this.bends * BEND + this.steps * .5 + this.shared;
		this.passAcross.forEach((count, point) => {
			total += CROSSING * 2 * count * this.passDown[point];
		});
		return total;
	}
	bends = 0;
	steps = 0;
	shared = 0;
	record(points, request) {
		const { width } = this;
		this.steps += points.length - 1;
		this.bends += corners(points).length - 2;
		for (let i = 1; i < points.length; i++) {
			const a = points[i - 1];
			const b = points[i];
			const horizontal = a.y === b.y;
			const unit = Math.min(a.y, b.y) * width + Math.min(a.x, b.x);
			const lines = horizontal ? this.across : this.down;
			let users = lines.get(unit);
			if (!users) lines.set(unit, users = new Traffic());
			if (horizontal ? this.centerY(a.y) : this.centerX(a.x)) this.shared += this.shareCost(users, request, request.fromKey + request.toKey, true);
			users.add(request);
			const c = points[i + 1];
			if (c && c.y === b.y === horizontal) (horizontal ? this.passAcross : this.passDown)[b.y * width + b.x]++;
			else if (c) this.turns[(b.y * width + b.x) * 4 + cornerKind(directionOf(a, b), directionOf(b, c))]++;
		}
	}
};
/** Drops the points between corners. */
function corners(points) {
	return points.filter((point, i) => {
		const a = points[i - 1];
		const b = points[i + 1];
		return !a || !b || !(a.x === point.x && b.x === point.x || a.y === point.y && b.y === point.y);
	});
}
var overlaps = (p, q) => p.a <= q.b && q.a <= p.b;
/** Whether the end of one run lies strictly inside another. On the same line, their ports decide. */
var within = (value, exact, run) => (value > run.a || value === run.a && exact !== void 0 && run.exactA !== void 0 && exact > run.exactA + 1) && (value < run.b || value === run.b && exact !== void 0 && run.exactB !== void 0 && exact < run.exactB - 1);
/** Crossings when 'p' is on a lower track than 'q'. */
var crossings = (p, q) => Number(p.turnA > 0 && within(p.a, p.exactA, q)) + Number(p.turnB > 0 && within(p.b, p.exactB, q)) + Number(q.turnA < 0 && within(q.a, q.exactA, p)) + Number(q.turnB < 0 && within(q.b, q.exactB, p)) + 4 * collisions(p, q);
/**
* Corners at the same spot that turn into each other when 'p' is on a lower track
* than 'q', so the two would lie on top of each other.
*/
function collisions(p, q) {
	let count = 0;
	for (const [at, turn, exact] of [[
		p.a,
		p.turnA,
		p.exactA
	], [
		p.b,
		p.turnB,
		p.exactB
	]]) {
		if (turn <= 0 || exact === void 0) continue;
		if (q.a === at && q.turnA < 0 && q.exactA !== void 0 && Math.abs(q.exactA - exact) < 2) count++;
		if (q.b === at && q.turnB < 0 && q.exactB !== void 0 && Math.abs(q.exactB - exact) < 2) count++;
	}
	return count;
}
/**
* Gives overlapping runs separate tracks, in the order that crosses least.
* Returns the number of tracks used.
*/
function assignTracks(runs) {
	const order = [];
	for (const run of [...runs].sort((p, q) => q.b - q.a - (p.b - p.a))) {
		let best = 0;
		let cost = 0;
		let total = 0;
		order.forEach((other, i) => {
			if (overlaps(run, other)) total += crossings(other, run) - crossings(run, other);
			if (total < cost) {
				cost = total;
				best = i + 1;
			}
		});
		order.splice(best, 0, run);
	}
	let count = 0;
	order.forEach((run, i) => {
		run.track = 0;
		for (let j = 0; j < i; j++) if (overlaps(order[j], run)) run.track = Math.max(run.track, order[j].track + 1);
		count = Math.max(count, run.track + 1);
	});
	return count;
}
var TASK_WIDTHS = [
	132,
	158,
	186
];
/** Line height as a multiple of the font size. */
var LINE_HEIGHT = 1.25;
// app/src/lib/bpmn-text.ts
/** Advance widths for ASCII 32 to 126, in thousandths of an em. */
var ADVANCE = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
/** Slack for fonts a little wider than the table, such as the workbench's DM Sans. */
var SLACK = 1.06;
var approximateWidth = (text, size, bold) => {
	let units = 0;
	for (const char of text) {
		const code = char.codePointAt(0);
		units += ADVANCE[code - 32] ?? (code >= 4352 ? 1e3 : 600);
	}
	return units / 1e3 * size * SLACK * (bold ? 1.07 : 1);
};
/** Splits at written breaks: a newline, '\n', or '<br>'. */
var hardLines = (text) => text.split(/\\n|<br\s*\/?>|\n/i);
/** Breaks a word that is too long for a line: after a hyphen or a slash if that helps, else anywhere. */
function breakWord(word, limit, width) {
	const parts = [];
	let part = "";
	const add = (text) => {
		if (part && width(part + text) > limit) {
			parts.push(part);
			part = "";
		}
		part += text;
	};
	for (const piece of word.match(/[^-/]*[-/]+|[^-/]+/g) ?? []) if (width(piece) <= limit) add(piece);
	else for (const char of piece) add(char);
	if (part) parts.push(part);
	return parts;
}
function greedy(text, limit, width) {
	const lines = [];
	for (const hard of hardLines(text)) {
		let line = "";
		for (const word of hard.trim().split(/\s+/)) {
			const joined = line ? "".concat(line, " ", word) : word;
			if (width(joined) <= limit) {
				line = joined;
				continue;
			}
			if (line) lines.push(line);
			const parts = width(word) > limit ? breakWord(word, limit, width) : [word];
			line = parts.pop() ?? "";
			lines.push(...parts);
		}
		lines.push(line);
	}
	return lines;
}
/** Width of the widest word: the least room a label needs to stay whole. */
function longestWord(text, size, measure, bold = false) {
	return Math.max(0, ...hardLines(text).flatMap((line) => line.trim().split(/\s+/)).map((word) => measure(word, size, bold)));
}
/**
* Wraps 'text' at 'limit' pixels, then narrows the limit while the line count
* stays the same, so centered labels come out balanced. Nothing is truncated.
*/
function wrapText(text, limit, size, measure, bold = false) {
	const width = (s) => measure(s, size, bold);
	const widest = (lines) => Math.max(0, ...lines.map(width));
	if (!text.trim()) return {
		lines: [],
		width: 0
	};
	let best = greedy(text, limit, width);
	if (best.length > 1) {
		const word = longestWord(text, size, measure, bold);
		let low = Math.min(limit, Math.max(limit / 2, word));
		let high = limit;
		const tight = greedy(text, low, width);
		if (tight.length === best.length) {
			best = tight;
			high = low;
		}
		for (let step = 0; step < 6; step++) {
			const middle = (low + high) / 2;
			const lines = greedy(text, middle, width);
			if (lines.length === best.length && widest(lines) <= middle) {
				best = lines;
				high = middle;
			} else low = middle;
		}
	}
	return {
		lines: best,
		width: widest(best)
	};
}
// app/src/lib/bpmn-layout.ts
/**
* bpmn-layout.ts
*
* Places a 'BpmnDb' on a grid and routes its connectors.
*
* 1. Columns. Every element gets a column from the flow, across all lanes and
*    pools at once, so time reads left to right in the whole diagram and a
*    message arrives no earlier than it was sent. Rework loops do not count.
* 2. Rows. Inside its lane, an element stays on the row of the step before it.
*    Branches take the rows below. Artifacts sit beside what they belong to.
* 3. Routes. 'bpmn-router.ts' finds orthogonal paths that never enter a cell
*    with a shape in it.
* 4. Pixels. Column widths, row heights and channels grow to fit their labels
*    and connectors. No label is ever cut off.
*
* Every element and every connector with two known ends is in the result. The
* layout is a pure function of its input: the same source gives the same bytes.
*/
var isBox = (end) => "shape" in end;
/** Shapes that connectors meet in one point on each side. */
var isRound = (box) => box.shape === "event" || box.shape === "gateway";
var isArtifact = (node) => node.kind === "note" || node.kind === "data" || node.kind === "store";
var TRACK = 10;
/** What it costs a message that goes around a pool to start or end on the side that faces away. */
var DETOUR = 8;
/** Distance between connectors that end side by side on one shape. */
var PORT = 14;
/** The most room that a setting can put between columns or rows. */
var MAX_GAP = 1e3;
/** Sides a self loop leaves and enters by: the first loop on a shape, the second, and so on. */
var LOOPS = [
	["E", "N"],
	["W", "S"],
	["E", "S"],
	["W", "N"]
];
var cellKey = (col, row) => col * 8192 + row + 4096;
function layoutGraph(db, options = {}) {
	const size = options.fontSize ?? 13;
	const k = size / 13;
	const gap = (value) => Math.min(MAX_GAP, value) * k;
	const style = {
		measure: options.measure ?? approximateWidth,
		measureFlowLabel: options.measureFlowLabel ?? options.measure ?? approximateWidth,
		size,
		small: size * .92,
		k,
		columnGap: gap(options.rankSpacing ?? 36),
		rowGap: gap(options.nodeSpacing ?? 22),
		work: { left: options.maxWork ?? 15e5 }
	};
	return arrange(db, scopesOf(db), void 0, style, 0);
}
/**
* Splits the diagram by sub-process. A flow belongs to the innermost scope that
* holds both ends; an end nested deeper is stood in for by its sub-process.
*/
function scopesOf(db) {
	const byId = new Map(db.getNodes().map((node) => [node.id, node]));
	const pools = new Map(db.getPools().map((pool, place) => [pool.id, place]));
	const scopes = /* @__PURE__ */ new Map();
	const scope = (id) => {
		let found = scopes.get(id);
		if (!found) scopes.set(id, found = {
			nodes: [],
			flows: [],
			toPools: [],
			exits: []
		});
		return found;
	};
	const scopeId = (node) => node.parentId !== void 0 && byId.has(node.parentId) ? node.parentId : void 0;
	scope(void 0);
	for (const node of db.getNodes()) scope(scopeId(node)).nodes.push(node);
	for (const { parentId } of db.getLanes()) if (parentId !== void 0 && byId.has(parentId)) scope(parentId);
	const chain = (id) => {
		const nodes = [];
		for (let node = byId.get(id); node; node = scopeId(node) === void 0 ? void 0 : byId.get(scopeId(node))) nodes.push(node);
		return nodes;
	};
	/** Where an end stands from top to bottom: its pool, or below all of them. */
	const placeOf = (id) => pools.get(byId.has(id) ? byId.get(id).poolId ?? "" : id) ?? pools.size;
	db.getFlows().forEach((flow, index) => {
		const [sources, targets] = [chain(flow.source), chain(flow.target)];
		const from = sources.find((source) => targets.some((target) => scopeId(target) === scopeId(source))) ?? sources.at(-1);
		const to = targets.find((target) => from && scopeId(target) === scopeId(from)) ?? targets.at(-1);
		const entry = {
			flow,
			index,
			from: from?.id ?? flow.source,
			to: to?.id ?? flow.target
		};
		if (from && to) scope(scopeId(from)).flows.push(entry);
		else if (flow.kind === "message") scope(void 0).toPools.push(entry);
		const exit = (inside, outer, side) => {
			for (const node of inside.slice(0, inside.indexOf(outer))) scope(scopeId(node)).exits.push({
				flow,
				index,
				id: node.id,
				side
			});
		};
		if (flow.kind === "message") {
			const way = placeOf(flow.target) - placeOf(flow.source);
			if (way) {
				exit(sources, from, way > 0 ? "S" : "N");
				exit(targets, to, way > 0 ? "N" : "S");
			}
		} else if (flow.kind === "association") {
			exit(sources, from, to?.kind === "note" ? "N" : "S");
			exit(targets, to, from?.kind === "note" ? "N" : "S");
		}
	});
	return scopes;
}
function makeBox(node, order, style, inner) {
	const { k, size, small, measure } = style;
	const box = {
		node,
		order,
		shape: "task",
		w: 0,
		h: 0,
		lines: [],
		textWidth: 0,
		nudge: 0,
		band: 0,
		col: 0,
		row: 0,
		placed: false,
		artifact: isArtifact(node),
		riders: [],
		shift: 0,
		up: 0,
		down: 0,
		left: 0,
		right: 0,
		used: /* @__PURE__ */ new Map(),
		labelAt: "below",
		inner,
		foot: 0,
		marks: 0,
		doors: /* @__PURE__ */ new Map()
	};
	for (const [index, { side, path }] of inner?.exits ?? []) box.doors.set(index, {
		side,
		path,
		offset: path[path.length - 1].x - inner.width / 2
	});
	const markers = edgeMarkers(node).length;
	if (markers) {
		box.foot = 20 * k;
		box.marks = (markers * 17 - 3) * k / 2;
	}
	const text = node.label ?? "";
	const wrap = (limit, fontSize) => {
		const wrapped = wrapText(text, limit, fontSize, measure);
		box.lines = wrapped.lines;
		box.textWidth = wrapped.width;
	};
	if (inner) {
		box.shape = "frame";
		const limit = Math.max(inner.width, 120 * k);
		wrap(limit, size);
		const cuts = [...box.doors.values()].filter(({ side }) => side === "N").map(({ offset }) => offset).sort((a, b) => a - b);
		const stretches = [-Math.max(inner.width, box.textWidth) / 2, ...cuts.map((cut) => cut + 6 * k)].map((from, i) => ({
			from,
			room: (cuts[i] - 6 * k || limit / 2) - from
		}));
		const stretch = stretches.find(({ room }) => room >= box.textWidth) ?? stretches.reduce((a, b) => b.room > a.room ? b : a);
		if (cuts.length && stretch.room < box.textWidth) wrap(Math.max(60 * k, stretch.room), size);
		if (stretch !== stretches[0]) box.titleAt = stretch.from;
		const title = box.lines.length * size * LINE_HEIGHT;
		box.w = Math.max(inner.width, box.textWidth) + 24 * k;
		box.h = inner.height + title + 26 * k + box.foot;
		box.labelAt = "inside";
	} else if (node.kind === "event") {
		box.shape = "event";
		box.w = box.h = 36 * k;
		wrap(108 * k, small);
	} else if (node.kind === "gateway") {
		box.shape = "gateway";
		box.w = box.h = 50 * k;
		wrap(116 * k, small);
	} else if (node.kind === "data" || node.kind === "store") {
		box.shape = "data";
		box.w = (node.kind === "data" ? 34 : 46) * k;
		box.h = (node.kind === "data" ? 44 : 40) * k;
		wrap(108 * k, small);
	} else if (node.kind === "note") {
		box.shape = "note";
		wrap(150 * k, small);
		box.w = Math.max(40 * k, box.textWidth + 18 * k);
		box.h = Math.max(30 * k, box.lines.length * small * LINE_HEIGHT + 12 * k);
		box.labelAt = "inside";
	} else {
		box.labelAt = "inside";
		for (const width of TASK_WIDTHS) {
			box.w = width * k;
			wrap(box.w - 20 * k, size);
			if (box.lines.length <= 3) break;
		}
		const textHeight = box.lines.length * size * LINE_HEIGHT;
		const corner = cornerMarker(node) && box.w / 2 - box.textWidth / 2 < 28 * k ? 25 * k : 0;
		box.h = Math.max(64 * k, textHeight + (corner || 11 * k) + (box.foot || 10 * k));
		const room = box.h - box.foot;
		box.nudge = Math.max((room - textHeight) / 2, corner) + textHeight / 2 - box.h / 2;
	}
	return box;
}
/** Sets events on the bottom border, from the right corner inward, with room for their names and clear of what is there. */
function placeRiders(box, style) {
	const { k, small, size, measure } = style;
	if (!box.riders.length) return;
	for (const rider of box.riders) {
		const name = wrapText(rider.node.label ?? "", 84 * k, small, measure);
		rider.lines = name.lines;
		rider.textWidth = name.width;
	}
	const room = (rider) => rider.w + (rider.textWidth ? rider.textWidth + 12 * k : 14 * k);
	const inner = box.riders.slice(0, -1).reduce((sum, rider) => sum + room(rider), 0);
	box.w = Math.max(box.w, inner + 54 * k);
	/** What stands on the lower border already: the markers, and connectors from inside. From right to left. */
	const taken = [...box.marks ? [[-box.marks, box.marks]] : [], ...[...box.doors.values()].filter(({ side }) => side === "S").map(({ offset }) => [offset, offset])].sort(([a], [b]) => b - a);
	/** Returns how far the first one stands too close to the left corner. */
	const place = () => {
		let x = box.w / 2 - 12 * k - box.riders[box.riders.length - 1].w / 2;
		for (let i = box.riders.length - 1; i >= 0; i--) {
			const rider = box.riders[i];
			const reach = 3 * k + rider.w / 2;
			for (const [from, to] of taken) if (x > from - reach && x < to + reach) x = from - reach;
			rider.shift = x;
			if (i) x -= room(box.riders[i - 1]);
		}
		return box.riders[0].w / 2 + 6 * k - (box.riders[0].shift + box.w / 2);
	};
	const short = place();
	if (short > 0) {
		box.w += 2 * short;
		place();
	}
	if (box.shape === "task") {
		const below = box.h / 2 - box.nudge - box.lines.length * size * LINE_HEIGHT / 2;
		const grow = Math.max(0, 18 * k + 4 * k - below);
		box.h += grow;
		box.nudge -= grow / 2;
	}
}
/** Fixes where each label goes, once the used sides are known, and the space it needs. */
function measureExtents(box, style) {
	const { k, small } = style;
	const height = box.lines.length * small * LINE_HEIGHT;
	box.up = box.down = box.h / 2;
	box.left = box.right = box.w / 2;
	if (box.labelAt !== "inside" && box.lines.length) {
		const top = box.used.has("N");
		const bottom = box.used.has("S");
		box.labelAt = box.shape === "gateway" ? !top ? "above" : !bottom ? "below" : "aside" : !bottom ? "below" : !top ? "above" : "aside";
		const gap = (box.shape === "gateway" ? 3 : 5) * k;
		if (box.labelAt === "above") box.up += gap + height;
		if (box.labelAt === "below") box.down += gap + height;
		if (box.labelAt === "aside") {
			box.up += gap + height;
			box.right = Math.max(box.right, box.textWidth + 8 * k);
		} else {
			box.left = Math.max(box.left, box.textWidth / 2);
			box.right = Math.max(box.right, box.textWidth / 2);
		}
	}
	for (const rider of box.riders) {
		const text = rider.lines.length * small * LINE_HEIGHT;
		box.down = Math.max(box.down, box.h / 2 + rider.h / 2 + (rider.lines.length ? 3 * k + text : 0));
		box.right = Math.max(box.right, rider.shift + rider.w / 2 + 3 * k + rider.textWidth);
	}
}
/**
* The flows that BPMN draws with a small diamond: labeled, and out of an activity that
* has another way out (8.4.13). A label on the only way out is just its name.
*/
function conditionsOf(db) {
	const activities = new Set(db.getNodes().filter(isActivity).map(({ id }) => id));
	const sequence = db.getFlows().filter(({ kind, source }) => kind !== "message" && kind !== "association" && activities.has(source));
	return new Set([...groupBy(sequence, (flow) => flow.source).values()].flatMap((flows) => flows.length > 1 ? flows.filter((flow) => flow.kind === "conditional") : []).map((flow) => flow.id));
}
function groupBy(items, key) {
	const groups = /* @__PURE__ */ new Map();
	for (const item of items) {
		const group = groups.get(key(item));
		if (group) group.push(item);
		else groups.set(key(item), [item]);
	}
	return groups;
}
function assignColumns(boxes, links) {
	const flows = links.filter((link) => link.step && link.from !== link.to && !link.from.artifact && !link.to.artifact);
	for (const link of links) if (link.from === link.to) link.back = true;
	const leaving = groupBy(flows, (link) => link.from);
	const entered = new Set(flows.map((link) => link.to));
	const state = /* @__PURE__ */ new Map();
	for (const root of [...boxes.filter((box) => !entered.has(box)), ...boxes]) {
		if (state.has(root)) continue;
		const stack = [{
			box: root,
			next: 0
		}];
		state.set(root, "open");
		while (stack.length) {
			const top = stack[stack.length - 1];
			const link = leaving.get(top.box)?.[top.next++];
			if (!link) {
				state.set(top.box, "done");
				stack.pop();
			} else if (state.get(link.to) === "open") link.back = true;
			else if (!state.has(link.to)) {
				state.set(link.to, "open");
				stack.push({
					box: link.to,
					next: 0
				});
			}
		}
	}
	const next = groupBy(flows.filter((link) => !link.back), (link) => link.from);
	const reaches = (from, target) => {
		const seen = /* @__PURE__ */ new Set([from]);
		const queue = [from];
		for (let box = queue.pop(); box; box = queue.pop()) {
			if (box === target) return true;
			for (const { to } of next.get(box) ?? []) if (!seen.has(to)) {
				seen.add(to);
				queue.push(to);
			}
		}
		return false;
	};
	for (const link of links) {
		if (link.family !== "message" || link.from === link.to || link.from.artifact || link.to.artifact) continue;
		if (reaches(link.to, link.from)) {
			link.back = true;
			continue;
		}
		link.min = 0;
		const group = next.get(link.from);
		if (group) group.push(link);
		else next.set(link.from, [link]);
	}
	const waiting = /* @__PURE__ */ new Map();
	for (const group of next.values()) for (const { to } of group) waiting.set(to, (waiting.get(to) ?? 0) + 1);
	const queue = boxes.filter((box) => !waiting.has(box));
	for (const box of queue) for (const { to, min } of next.get(box) ?? []) {
		to.col = Math.max(to.col, box.col + min);
		const left = waiting.get(to) - 1;
		waiting.set(to, left);
		if (!left) queue.push(to);
	}
	const incoming = new Set([...next.values()].flat().map((link) => link.to));
	for (const box of boxes) {
		const group = next.get(box);
		if (group && !incoming.has(box)) box.col = Math.max(box.col, Math.min(...group.map(({ to, min }) => to.col - min)));
	}
}
function assignRows(bands, links) {
	const cells = bands.map(() => /* @__PURE__ */ new Map());
	const held = bands.map(() => /* @__PURE__ */ new Map());
	const entering = groupBy(links.filter((link) => !link.back && link.step), (link) => link.to);
	const leaving = groupBy(links.filter((link) => !link.back && link.step), (link) => link.from);
	const connected = new Set(links.filter((link) => link.step || link.family === "message").flatMap((link) => [link.from, link.to]));
	/** The lowest row in use in each band. */
	const last = bands.map(() => -1);
	const put = (box, row) => {
		box.row = row;
		box.placed = true;
		cells[box.band].set(cellKey(box.col, row), box);
		last[box.band] = Math.max(last[box.band], row);
	};
	const columns = [...groupBy(bands.flatMap((band) => band.members).filter((box) => !box.artifact && connected.has(box)), (box) => box.col).entries()].sort(([a], [b]) => a - b);
	for (const [col, column] of columns) {
		const ranked = column.map((box) => {
			const near = (entering.get(box) ?? []).filter((link) => link.from.placed && link.from.band === box.band);
			near.sort((a, b) => a.from.row - b.from.row || a.index - b.index);
			return {
				box,
				near,
				lead: near[0]
			};
		});
		ranked.sort((a, b) => a.box.band - b.box.band || (a.lead?.from.row ?? 1e6) - (b.lead?.from.row ?? 1e6) || (a.lead?.index ?? 1e6) - (b.lead?.index ?? 1e6) || a.box.order - b.box.order);
		for (const { box, near, lead } of ranked) {
			const want = lead?.from.row ?? 0;
			let best = 0;
			let least = 1e400;
			for (let row = 0; row <= last[box.band] + 1 && 10 * (row - want) < least; row++) {
				if (cells[box.band].has(cellKey(col, row))) continue;
				let cost = 10 * Math.abs(row - want) + (row < want ? 1 : 0) + 15 * (held[box.band].get(cellKey(col, row)) ?? 0);
				for (const link of near) {
					if (link.from.row !== row) continue;
					for (let c = link.from.col + 1; c < col; c++) if (cells[box.band].has(cellKey(c, row))) cost += 25;
				}
				if (cost < least) {
					least = cost;
					best = row;
				}
			}
			put(box, best);
			const far = (leaving.get(box) ?? []).find((link) => link.to.band === box.band);
			if (far) for (let c = col + 1; c < far.to.col; c++) {
				const key = cellKey(c, box.row);
				held[box.band].set(key, (held[box.band].get(key) ?? 0) + 1);
			}
		}
	}
	bands.forEach((band, index) => {
		const loose = band.members.filter((box) => !box.artifact && !connected.has(box));
		const row = last[index] + 1;
		loose.forEach((box, i) => {
			box.col = i % 8;
			put(box, row + Math.floor(i / 8));
		});
	});
	const partners = groupBy(links.filter((link) => link.family === "association").flatMap((link) => [{
		box: link.from,
		other: link.to
	}, {
		box: link.to,
		other: link.from
	}]), (pair) => pair.box);
	const lastColumn = Math.max(0, ...bands.flatMap((band) => band.members).filter((box) => box.placed).map((box) => box.col));
	bands.forEach((band, index) => {
		for (const box of band.members.filter((member) => member.artifact)) {
			const other = (partners.get(box) ?? []).map((pair) => pair.other).find((candidate) => candidate.placed);
			const above = box.node.kind === "note" ? -1 : 1;
			const row = !other ? last[index] + 1 : other.band === index ? other.row : other.band < index ? 0 : Math.max(0, last[index]);
			const col = other?.col ?? 0;
			const near = [
				[0, above],
				[0, -above],
				[1, above],
				[-1, above],
				[1, -above],
				[-1, -above],
				[0, 2 * above],
				[0, -2 * above],
				[2, above],
				[-2, above]
			];
			if (!other || other.band !== index) near.unshift([0, 0]);
			const low = Math.min(0, ...band.members.filter((member) => member.placed).map((member) => member.row));
			const high = Math.max(0, last[index]);
			let spot = [0, high + 1 - row];
			let least = 1e400;
			near.forEach(([dx, dy], i) => {
				const [c, r] = [col + dx, row + dy];
				if (c < 0 || c > lastColumn || cells[index].has(cellKey(c, r))) return;
				const branch = [r - 1, r + 1].some((beside) => cells[index].get(cellKey(c, beside))?.shape === "gateway");
				const cost = i + (r < low || r > high ? 3 : 0) + (branch ? 5 : 0) + 3 * (held[index].get(cellKey(c, r)) ?? 0);
				if (cost < least) {
					least = cost;
					spot = [dx, dy];
				}
			});
			box.col = col + spot[0];
			put(box, row + spot[1]);
		}
		for (const [id, members] of groupBy(band.members.filter((box) => box.node.groupId !== void 0), (box) => box.node.groupId)) {
			if (bands.some((other) => other !== band && other.members.some((box) => box.node.groupId === id))) continue;
			const cols = members.map((box) => box.col);
			const rows = members.map((box) => box.row);
			const bottom = Math.max(...rows);
			const strangers = band.members.filter((box) => box.node.groupId !== id && box.col >= Math.min(...cols) && box.col <= Math.max(...cols) && box.row >= Math.min(...rows) && box.row <= bottom);
			if (!strangers.length) continue;
			const moved = [...new Set(strangers.map((box) => box.row))].sort((a, b) => a - b);
			for (const box of band.members) if (box.row > bottom) box.row += moved.length;
			for (const box of strangers) box.row = bottom + 1 + moved.indexOf(box.row);
		}
		const rows = [...new Set(band.members.map((box) => box.row))].sort((a, b) => a - b);
		for (const box of band.members) box.row = rows.indexOf(box.row);
		band.rows = Math.max(1, rows.length);
	});
}
/** The part of a side that connectors can end on: its longest stretch without boundary events. */
function freeSide(box, side, k) {
	const half = (side === "E" || side === "W" ? box.h : box.w) / 2 - 10 * k;
	let [low, high] = [-half, half];
	let from = -half;
	for (const rider of side === "S" ? [...box.riders].sort((a, b) => a.shift - b.shift) : []) {
		const until = rider.shift - rider.w / 2 - 5 * k;
		if (from === -half || until - from > high - low) [low, high] = [from, Math.max(from, until)];
		from = rider.shift + rider.w / 2 + 5 * k;
	}
	return from > -half && half - from > high - low ? [from, half] : [low, high];
}
/** Groups the sides that straight connectors join. Such a connector has one place for both of its ends. */
function joinedSides(ports) {
	const on = groupBy([...ports.values()].flatMap((list) => list.map((entry) => ({
		list,
		entry
	}))), ({ entry }) => entry.segment);
	const seen = /* @__PURE__ */ new Set();
	return [...ports.values()].flatMap((start) => {
		if (seen.has(start)) return [];
		seen.add(start);
		const group = [start];
		for (const list of group) for (const entry of list) for (const { list: other } of on.get(entry.segment)) if (!seen.has(other)) {
			seen.add(other);
			group.push(other);
		}
		return [group];
	});
}
/** Places the ends of all connectors on sides that belong together. Their offsets count from the middle of the shape. */
function placePorts(lists, flowLabels, k) {
	const placed = /* @__PURE__ */ new Set();
	const place = ({ segment }, offset) => {
		segment.offset = offset;
		placed.add(segment);
	};
	for (const list of lists) for (const entry of list) if (entry.door) place(entry, entry.door.offset);
	const reach = ({ segment }) => segment.b - segment.a;
	const order = (p, q) => p.turn - q.turn || p.turn * (reach(q) - reach(p)) || p.segment.link - q.segment.link;
	for (const list of lists) list.sort(order);
	for (const list of lists) {
		const { box } = list[0];
		if (!isRound(box)) continue;
		const base = box.host ? box.shift : 0;
		const kinds = [...groupBy(list, (entry) => entry.kind).values()];
		const step = Math.min(10 * k, (box.w - 6 * k) / kinds.length);
		const spots = kinds.map((entries) => entries.find((entry) => placed.has(entry.segment))?.segment.offset);
		const fresh = spots.every((spot) => spot === void 0);
		const free = kinds.flatMap((_, i) => i ? [base + i * step, base - i * step] : [base]).filter((offset) => !spots.some((spot) => spot !== void 0 && Math.abs(spot - offset) < step / 2));
		kinds.forEach((entries, i) => {
			const spot = fresh ? base + (i - (kinds.length - 1) / 2) * step : spots[i] ?? free.shift() ?? base;
			for (const entry of entries) place(entry, spot);
		});
	}
	const sides = lists.filter(([{ box }]) => !isRound(box)).map((list) => {
		const [from, to] = freeSide(list[0].box, list[0].side, k);
		return {
			list,
			from,
			to,
			before: list.filter((entry) => entry.turn < 0).reverse(),
			after: list.filter((entry) => entry.turn > 0),
			own: list.filter((entry) => !entry.turn)
		};
	});
	if (!sides.length) return;
	const level = lists[0][0].side === "E" || lists[0][0].side === "W";
	const low = Math.max(...sides.map(({ from, before }) => from + (before.length ? PORT * k : 0)));
	const high = Math.min(...sides.map(({ to, after }) => to - (after.length ? PORT * k : 0)));
	const straight = [...new Map(sides.flatMap(({ own }) => own).map((entry) => [entry.segment, entry])).values()].sort(order);
	const open = straight.filter((entry) => !placed.has(entry.segment));
	const held = [...new Set(straight.filter((entry) => placed.has(entry.segment)).map((entry) => entry.segment.offset))].filter((offset) => offset > low && offset < high).sort((a, b) => a - b);
	const wide = Math.max(0, ...straight.map((entry) => flowLabels.get(entry.segment.link)?.width ?? 0));
	const apart = straight.length > 2 && wide && !level ? wide / 2 + 10 * k : PORT * k;
	if (open.length && !held.length) {
		const step = Math.min(apart, Math.max(0, high - low) / Math.max(1, open.length - 1));
		const half = (open.length - 1) / 2 * step;
		const middle = Math.min(Math.max(0, low + half), high - half);
		open.forEach((entry, i) => place(entry, middle - half + i * step));
	} else if (open.length) {
		const { at, from, to } = [...held, high].map((to, at) => ({
			at,
			from: at ? held[at - 1] : low,
			to
		})).reduceRight((a, b) => b.to - b.from > a.to - a.from ? b : a);
		const step = Math.min(apart, (to - from) / (open.length + (at && at < held.length ? 1 : 0)));
		open.forEach((entry, i) => place(entry, at ? from + (i + 1) * step : to - (open.length - i) * step));
	}
	for (const { list, from, to, before, after, own } of sides) {
		const tallest = level ? Math.max(0, ...list.map((entry) => flowLabels.get(entry.segment.link)?.height ?? 0)) : 0;
		const port = Math.max(PORT * k, tallest / 2 + 6 * k);
		if (!own.length) {
			const step = Math.min(port, (to - from) / Math.max(1, list.length - 1));
			const half = (list.length - 1) / 2 * step;
			const middle = Math.min(Math.max(0, from + half), to - half);
			list.forEach((entry, i) => place(entry, middle - half + i * step));
			continue;
		}
		const offsets = own.map((entry) => entry.segment.offset);
		const [first, last] = [Math.min(...offsets, to + port), Math.max(...offsets, from - port)];
		before.forEach((entry, i) => place(entry, first - (i + 1) * Math.min(port, Math.max(0, first - from) / before.length)));
		after.forEach((entry, i) => place(entry, last + (i + 1) * Math.min(port, Math.max(0, to - last) / after.length)));
	}
}
/**
* Moves the connectors of a shape along its side where they would lie on those of a shape that
* faces it. 'open' has the runs that end at a pool, with the line of that end: such a run crosses
* the whole gap in front of the pool.
*/
function partPorts(groups, open, k) {
	const from = (run) => run.a - (open.get(run) === run.a ? .3 : 0);
	const to = (run) => run.b + (open.get(run) === run.b ? .3 : 0);
	const pass = (p, q) => from(p) < to(q) && from(q) < to(p);
	const lines = /* @__PURE__ */ new Map();
	for (const group of groups) {
		const segments = [...new Set(group.flat().map((entry) => entry.segment))];
		const met = segments.flatMap((segment) => (lines.get("".concat(segment.vertical, " ", segment.line)) ?? []).filter((other) => pass(segment, other)).map((other) => ({
			segment,
			offset: other.offset
		})));
		const clear = (shift) => met.every(({ segment, offset }) => Math.abs(segment.offset + shift - offset) >= 9 * k);
		if (!clear(0)) {
			const rooms = group.map((list) => {
				const { box, side } = list[0];
				if (list.some((entry) => entry.door)) return [0, 0];
				const base = box.host ? box.shift : 0;
				const [from, to] = isRound(box) ? [base + 3 * k - box.w / 2, base + box.w / 2 - 3 * k] : freeSide(box, side, k);
				const offsets = list.map((entry) => entry.segment.offset);
				return [from - Math.min(...offsets), to - Math.max(...offsets)];
			});
			const [least, most] = [Math.max(...rooms.map(([from]) => from)), Math.min(...rooms.map(([, to]) => to))];
			for (let shift = k; shift <= Math.max(-least, most); shift += k) {
				const way = shift <= most && clear(shift) ? 1 : -shift >= least && clear(-shift) ? -1 : 0;
				if (!way) continue;
				for (const segment of segments) segment.offset += way * shift;
				break;
			}
		}
		for (const segment of segments) {
			const key = "".concat(segment.vertical, " ", segment.line);
			const line = lines.get(key);
			if (line) line.push(segment);
			else lines.set(key, [segment]);
		}
	}
}
/** What leaving (or entering) each side of a shape costs a connector. */
function sidesFor(box, link, role, branches, k) {
	if (role === "out" ? link.rider : link.into) return { S: 0 };
	const gateway = box.shape === "gateway";
	const cost = link.family === "message" ? {
		N: 0,
		S: 0,
		E: 7,
		W: 7
	} : link.family === "association" ? {
		N: 0,
		S: 0,
		E: 1,
		W: 1
	} : link.back ? {
		N: .5,
		S: .8,
		E: role === "out" ? 3 : 5,
		W: role === "out" ? 6 : 2
	} : role === "out" ? gateway && branches > 1 ? {
		E: 0,
		N: 1,
		S: 1,
		W: 14
	} : {
		E: 0,
		N: 5,
		S: 5,
		W: 14
	} : gateway && branches > 1 ? {
		W: 0,
		N: 1,
		S: 1,
		E: 14
	} : {
		W: 0,
		N: 4,
		S: 4,
		E: 14
	};
	const round = isRound(box);
	for (const side of [
		"E",
		"W",
		"N",
		"S"
	]) {
		let trunk = false;
		for (const use of box.used.get(side) ?? []) {
			if (link.pair !== void 0 && use.pair === link.pair) continue;
			if (use.role === role && use.family === link.family) {
				if (gateway && (side === "N" || side === "S")) trunk = true;
				else cost[side] += gateway ? 9 : 1.2;
			} else cost[side] += round ? 12 : use.family === "message" && link.family === "message" ? 1.2 : 5;
		}
		if (trunk) cost[side] += 1.5;
	}
	if (box.shape === "event" || box.shape === "data") cost.S += 2.5;
	if (box.riders.length) {
		const [low, high] = freeSide(box, "S", k);
		cost.S += high - low >= 28 * k ? 2 : 8;
	}
	return cost;
}
function arrange(db, scopes, id, style, depth) {
	const { k, size, small, measure } = style;
	const { nodes, flows, toPools, exits } = scopes.get(id);
	const pools = id === void 0 ? db.getPools() : [];
	const ownLanes = id === void 0 ? [] : db.getLanes().filter((lane) => lane.parentId === id);
	const parts = ownLanes.length ? [{
		id,
		label: "",
		laneIds: ownLanes.map((lane) => lane.id),
		implicit: true
	}] : pools;
	const partOf = (node) => id === void 0 ? node.poolId : ownLanes.length ? id : void 0;
	const laneOf = (node) => node.laneParentId === id ? node.laneId : void 0;
	const result = {
		nodes: [],
		edges: [],
		pools: [],
		lanes: [],
		groups: [],
		width: 0,
		height: 0,
		hasPools: pools.length > 0,
		exits: /* @__PURE__ */ new Map()
	};
	if (!nodes.length && !parts.length) return result;
	const boxes = /* @__PURE__ */ new Map();
	nodes.forEach((node, order) => {
		const inner = scopes.has(node.id) ? arrange(db, scopes, node.id, style, depth + 1) : void 0;
		boxes.set(node.id, makeBox(node, order, style, inner));
	});
	const cells = [];
	for (const box of boxes.values()) {
		const host = box.node.attachedTo === void 0 ? void 0 : boxes.get(box.node.attachedTo);
		if (host && host !== box) {
			box.host = host;
			host.riders.push(box);
		} else cells.push(box);
	}
	for (const box of cells) placeRiders(box, style);
	const bands = [];
	const band = (pool, lane, members) => bands.push({
		pool,
		lane,
		members,
		first: 0,
		rows: 1
	});
	const known = new Set(parts.map((pool) => pool.id));
	const homes = /* @__PURE__ */ new Map();
	for (const { from, to } of parts.length ? flows : []) {
		const [source, target] = [boxes.get(from), boxes.get(to)];
		for (const [box, { artifact, node }] of [[source, target], [target, source]]) {
			if (!box.artifact || artifact || homes.has(box) || laneOf(box.node) !== void 0 || box.node.groupId !== void 0) continue;
			if (partOf(box.node) === partOf(node) || box.node.kind === "note" && box.node.poolId === void 0) homes.set(box, node);
		}
	}
	const home = (box) => homes.get(box) ?? box.node;
	for (const pool of parts) {
		const members = cells.filter((box) => partOf(home(box)) === pool.id);
		const lanes = id === void 0 ? db.getLanes().filter((lane) => lane.parentId === void 0 && lane.poolId === pool.id) : ownLanes;
		for (const lane of lanes) band(pool, lane, members.filter((box) => laneOf(home(box)) === lane.id));
		const rest = members.filter((box) => !lanes.some((lane) => lane.id === laneOf(home(box))));
		if (rest.length || !lanes.length) band(pool, void 0, rest);
	}
	const outside = cells.filter((box) => !known.has(partOf(home(box)) ?? ""));
	if (outside.length || !bands.length) band(void 0, void 0, outside);
	bands.forEach((entry, index) => entry.members.forEach((box) => {
		box.band = index;
	}));
	const links = [];
	for (const { flow, index, from, to } of flows) {
		const source = boxes.get(from);
		const target = boxes.get(to);
		links.push({
			flow,
			index,
			from: source.host ?? source,
			to: target.host ?? target,
			rider: source.host ? source : void 0,
			into: target.host ? target : void 0,
			family: flow.kind === "message" ? "message" : flow.kind === "association" ? "association" : "sequence",
			step: flow.kind === "association" ? !!source.host && isActivity(target.node) : flow.kind !== "message",
			back: false,
			min: 1,
			pair: flow.kind === "message" && !source.host && !target.host ? [from, to].sort().join("\0") : void 0
		});
	}
	assignColumns(cells, links);
	assignRows(bands, links);
	let rowCount = 0;
	for (const entry of bands) {
		entry.first = rowCount;
		rowCount += entry.rows;
		for (const box of entry.members) box.row += entry.first;
	}
	const columnCount = Math.max(0, ...cells.map((box) => box.col)) + 1;
	const rowLines = [];
	const rowLine = [];
	const bandLines = [];
	bands.forEach((entry, b) => {
		if (result.hasPools && (b === 0 || bands[b - 1].pool !== entry.pool)) rowLines.push({
			type: "gap",
			band: b
		});
		const from = rowLines.length;
		for (let r = 0; r < entry.rows; r++) {
			rowLines.push({
				type: "channel",
				band: b
			});
			rowLine.push(rowLines.length);
			rowLines.push({
				type: "row",
				band: b
			});
		}
		rowLines.push({
			type: "channel",
			band: b
		});
		bandLines.push({
			from,
			to: rowLines.length - 1
		});
	});
	if (result.hasPools) rowLines.push({
		type: "gap",
		band: bands.length - 1
	});
	const poolSpan = (pool) => {
		const own = bands.flatMap((entry, b) => entry.pool === pool ? [bandLines[b]] : []);
		return {
			from: own[0].from,
			to: own[own.length - 1].to
		};
	};
	const gridWidth = 2 * columnCount + 1;
	const columnLine = (col) => 2 * col + 1;
	/** One more line than the columns need, beside all pools. */
	const lineCount = gridWidth + (result.hasPools ? 1 : 0);
	const blocked = new Set(cells.map((box) => rowLine[box.row] * lineCount + columnLine(box.col)));
	const between = (one, two) => {
		const [a, b] = [one, two].map((pool) => bands.findIndex((entry) => entry.pool === pool)).sort((p, q) => p - q);
		return new Set(bands.flatMap((entry, at) => at > a && at < b && entry.pool && entry.pool !== one && entry.pool !== two ? [at] : []));
	};
	const barredBy = (one, two) => {
		if (!result.hasPools || !between(one, two).size) return void 0;
		return (y) => rowLines[y].type !== "gap" && bands[rowLines[y].band].pool !== one && bands[rowLines[y].band].pool !== two;
	};
	const outer = gridWidth;
	const freshRouter = () => new Router(lineCount, rowLines.length, blocked, (x) => x % 2 === 1 && x !== outer, (y) => rowLines[y].type === "row", (y) => rowLines[y].type === "gap", (y) => rowLines[y].type === "row" || rowLines[y + 1]?.type === "row" ? .8 : .35, style.work.left, result.hasPools ? outer : -1);
	const outCount = groupBy(links.filter((link) => link.family === "sequence" && link.from !== link.to), (link) => link.rider ?? link.from);
	const inCount = groupBy(links.filter((link) => link.family === "sequence" && link.from !== link.to), (link) => link.to);
	const terminal = (box, link, role) => {
		const door = box.doors.get(link.index);
		return {
			x: columnLine(box.col),
			y: rowLine[box.row],
			sides: door ? { [door.side]: 0 } : sidesFor(box, link, role, (role === "out" ? outCount : inCount).get(box)?.length ?? 0, k)
		};
	};
	const use = (box, side, role, family, pair) => {
		const uses = box.used.get(side);
		if (uses) uses.push({
			family,
			role,
			pair
		});
		else box.used.set(side, [{
			family,
			role,
			pair
		}]);
	};
	const poolLinks = [];
	const poolById = new Map(pools.map((pool) => [pool.id, pool]));
	for (const entry of toPools) {
		const from = boxes.get(entry.from) ?? poolById.get(entry.from);
		const to = boxes.get(entry.to) ?? poolById.get(entry.to);
		if (from && to) poolLinks.push({
			flow: entry.flow,
			index: entry.index,
			from,
			to,
			pair: [entry.flow.source, entry.flow.target].sort().join("\0")
		});
	}
	for (const { flow, index, id: inside, side } of exits) poolLinks.push({
		flow,
		index,
		from: boxes.get(inside),
		to: { border: side }
	});
	/** Routes everything in one order. Earlier connectors get the better paths. */
	function routeAll(order) {
		const router = freshRouter();
		const paths = /* @__PURE__ */ new Map();
		const loops = /* @__PURE__ */ new Map();
		const pairs = /* @__PURE__ */ new Map();
		for (const box of cells) box.used = /* @__PURE__ */ new Map();
		for (const link of order) {
			const { from, to } = link;
			const samePool = bands[from.band].pool === bands[to.band].pool;
			const limits = link.family === "message" || !samePool ? {
				from: 0,
				to: rowLines.length - 1
			} : poolSpan(bands[from.band].pool);
			const loop = from === to;
			const turn = LOOPS[(loops.get(from) ?? 0) % LOOPS.length];
			if (loop && !link.rider) loops.set(from, (loops.get(from) ?? 0) + 1);
			const request = {
				from: loop && !link.rider ? {
					x: columnLine(from.col),
					y: rowLine[from.row],
					sides: { [turn[0]]: 0 }
				} : terminal(from, link, "out"),
				to: loop ? {
					x: columnLine(to.col),
					y: rowLine[to.row],
					sides: link.into ? { S: 0 } : link.rider ? {
						W: 0,
						N: 2
					} : { [turn[1]]: 0 }
				} : terminal(to, link, "in"),
				minY: limits.from,
				maxY: limits.to,
				fromKey: "".concat((link.rider ?? from).node.id, ">"),
				toKey: ">".concat((link.into ?? to).node.id),
				pair: link.pair,
				barred: link.family === "message" ? barredBy(bands[from.band].pool, bands[to.band].pool) : void 0
			};
			if (request.barred) for (const [end, other] of [[request.from, request.to], [request.to, request.from]]) {
				const away = other.y > end.y ? "N" : "S";
				if (end.sides[away] !== void 0) end.sides[away] += DETOUR;
			}
			const pair = request.fromKey + request.toKey;
			const twins = pairs.get(pair) ?? [];
			if (!loop && link.pair === void 0) {
				for (const twin of twins) for (const [sides, side] of [[request.from.sides, twin.exit], [request.to.sides, twin.entry]]) if (sides[side] !== void 0) sides[side] += 14;
			}
			const route = router.route(request);
			if (!route) continue;
			pairs.set(pair, [...twins, route]);
			use(from, route.exit, "out", link.family, link.pair);
			use(to, route.entry, "in", link.family, link.pair);
			paths.set(link.index, {
				route,
				segments: segmentsOf(route.points, link.index, false),
				reversed: false
			});
		}
		for (const { flow, index, from, to, pair } of poolLinks) {
			if (isBox(from) === isBox(to)) continue;
			const box = isBox(from) ? from : to;
			const pool = isBox(from) ? to : from;
			const cell = box.host ?? box;
			if (bands[cell.band].pool === pool) continue;
			const span = "border" in pool ? void 0 : poolSpan(pool);
			const below = "border" in pool ? pool.border === "S" : span.from > rowLine[cell.row];
			const line = span ? below ? span.from - 1 : span.to + 1 : below ? rowLines.length - 1 : 0;
			const family = flow.kind === "association" ? "association" : "message";
			const barred = "border" in pool ? void 0 : barredBy(bands[cell.band].pool, pool);
			const start = terminal(cell, {
				index,
				family,
				back: false,
				rider: box.host ? box : void 0,
				pair
			}, "out");
			const away = below ? "N" : "S";
			if (barred && start.sides[away] !== void 0) start.sides[away] += DETOUR;
			const route = router.route({
				from: start,
				to: {
					line,
					side: below ? "S" : "N",
					near: columnLine(cell.col)
				},
				minY: 0,
				maxY: rowLines.length - 1,
				fromKey: "".concat(box.node.id, ">"),
				toKey: ">".concat("id" in pool ? pool.id : pool.border, ":", index),
				pair,
				barred
			});
			if (!route) continue;
			use(cell, route.exit, isBox(from) ? "out" : "in", family, pair);
			paths.set(index, {
				route,
				segments: segmentsOf(route.points, index, true),
				reversed: !isBox(from)
			});
		}
		style.work.left -= router.work;
		return {
			paths,
			score: router.score() + 1e3 * (links.length + poolLinks.length - paths.size),
			used: cells.map((box) => box.used)
		};
	}
	const rows = (link) => Math.abs(link.from.row - link.to.row);
	const tier = (link) => link.family === "sequence" ? link.back ? 2 : rows(link) ? 1 : 0 : link.family === "association" ? 3 : 4;
	const span = (link) => Math.abs(link.from.col - link.to.col) + rows(link) * 1.5;
	const attempt = (way) => routeAll([...links].sort((a, b) => tier(a) - tier(b) || way * (rows(a) - rows(b)) || way * (span(a) - span(b)) || a.index - b.index));
	const before = style.work.left;
	let chosen = attempt(1);
	if (before - style.work.left < style.work.left / 2) {
		const other = attempt(-1);
		if (other.score < chosen.score) chosen = other;
	}
	const { paths } = chosen;
	cells.forEach((box, i) => {
		box.used = chosen.used[i];
	});
	for (const link of links) {
		const path = paths.get(link.index);
		if (path?.segments.length !== 1 || !path.segments[0].vertical) continue;
		const down = path.route.points[0].y < path.route.points[1].y;
		const [above, below] = down ? [link.from, link.to] : [link.to, link.from];
		const rider = down ? link.rider : link.into;
		const room = (box, side) => {
			const door = box.doors.get(link.index);
			return door ? [door.offset, door.offset] : isRound(box) ? [-6 * k, 6 * k] : freeSide(box, side, k);
		};
		const [left, right] = rider ? [rider.shift, rider.shift] : room(above, "S");
		const [low, high] = room(below, "N");
		if (!rider && isRound(below) && (below.used.get("N")?.length ?? 0) > 1 ? left <= -10 * k && right >= 10 * k : left <= high && right >= low) continue;
		const { line, a, b } = path.segments[0];
		const [bend, way] = [b - 1, left > high ? 1 : -1];
		const piece = {
			link: link.index,
			track: 0,
			offset: 0,
			port: false
		};
		const upper = {
			...piece,
			vertical: true,
			line,
			a,
			b: bend,
			turnA: 0,
			turnB: -way
		};
		const level = {
			...piece,
			vertical: false,
			line: bend,
			a: line,
			b: line,
			turnA: way,
			turnB: -way
		};
		const lower = {
			...piece,
			vertical: true,
			line,
			a: bend,
			b,
			turnA: way,
			turnB: 0
		};
		path.segments = down ? [
			upper,
			level,
			lower
		] : [
			lower,
			level,
			upper
		];
		const [first, last] = path.route.points;
		path.route = {
			...path.route,
			points: [
				first,
				{
					x: line,
					y: bend
				},
				{
					x: line,
					y: bend
				},
				last
			]
		};
	}
	const flowLabels = /* @__PURE__ */ new Map();
	const conditions = conditionsOf(db);
	for (const link of [...links, ...poolLinks]) {
		if (!link.flow.label || "border" in link.to) continue;
		const wrapped = wrapText(link.flow.label, 104 * k, small, style.measureFlowLabel);
		const lead = (conditions.has(link.flow.id) ? 18 : link.flow.kind === "default" ? 16 : link.flow.kind === "message" ? 10 : 0) * k;
		flowLabels.set(link.index, {
			...wrapped,
			height: wrapped.lines.length * small * LINE_HEIGHT,
			lead
		});
	}
	const linkByIndex = new Map(links.map((link) => [link.index, link]));
	const ports = /* @__PURE__ */ new Map();
	const attach = (box, side, segment, turn, kind) => {
		segment.port = true;
		const key = "".concat(box.node.id, "\u0000", side);
		const door = box.doors.get(segment.link);
		const port = {
			segment,
			turn: door ? 0 : turn,
			box,
			side,
			kind,
			door
		};
		const list = ports.get(key);
		if (list) list.push(port);
		else ports.set(key, [port]);
	};
	for (const [index, { route, segments }] of paths) {
		const first = segments[0];
		const last = segments[segments.length - 1];
		const link = linkByIndex.get(index);
		const turnOf = (segment, start) => {
			if (segments.length === 1) return 0;
			const forward = start ? route.points[1] : route.points[route.points.length - 2];
			return (segment.vertical ? forward.y === segment.b : forward.x === segment.b) ? segment.turnB : segment.turnA;
		};
		const family = link?.family ?? "message";
		const kind = family === "message" ? "message ".concat(index) : family;
		attach(link?.rider ?? link?.from ?? boxAt(index), route.exit, first, turnOf(first, true), "out ".concat(kind));
		if (link) attach(link.into ?? link.to, route.entry, last, turnOf(last, false), "in ".concat(kind));
	}
	function boxAt(index) {
		const link = poolLinks.find((candidate) => candidate.index === index);
		return isBox(link.from) ? link.from : link.to;
	}
	const facing = joinedSides(ports);
	const staggered = /* @__PURE__ */ new Map();
	for (const lists of facing) {
		if (lists[0][0].side === "E" || lists[0][0].side === "W") continue;
		const straight = [...new Set(lists.flat().filter((entry) => entry.turn === 0).map((entry) => entry.segment.link))];
		const wide = Math.max(0, ...straight.map((index) => flowLabels.get(index)?.width ?? 0));
		if (straight.length < 3 || !wide) continue;
		const need = Math.min(480 * k, (straight.length - 1) * (wide / 2 + 10 * k) + 20 * k);
		for (const [{ box }] of lists) if (!isRound(box)) box.w = Math.max(box.w, need);
		const [{ side }] = lists.reduce((most, list) => list.length > most.length ? list : most);
		if (straight.length > 3) for (const index of straight) staggered.set(index, side);
	}
	for (const box of cells) measureExtents(box, style);
	for (const lists of facing) placePorts(lists, flowLabels, k);
	partPorts(facing, new Map(poolLinks.flatMap(({ index }) => {
		const path = paths.get(index);
		const last = path?.segments[path.segments.length - 1];
		return last?.vertical ? [[last, path.route.points[path.route.points.length - 1].y]] : [];
	})), k);
	for (const { segments } of paths.values()) segments.forEach((segment, i) => {
		for (const next of [segments[i - 1], segments[i + 1]]) {
			const center = next && (next.vertical ? next.line % 2 === 1 : rowLines[next.line].type === "row");
			if (!next?.port && !center) continue;
			if (next.line === segment.a) segment.exactA = next.offset;
			else segment.exactB = next.offset;
		}
	});
	const inner = [...paths.values()].flatMap((path) => path.segments).filter((segment) => !segment.port);
	const portRuns = [...paths.values()].flatMap((path) => path.segments).filter((segment) => segment.port);
	const portsOf = groupBy([...ports.values()].flatMap((list) => list.map((entry) => ({
		list,
		entry
	}))), ({ entry }) => entry.segment);
	/** Where the end of a connector can stand on the shapes it touches. */
	const rangeOf = (segment) => portsOf.get(segment).reduce(([least, most], { entry: { box, side } }) => {
		const base = box.host ? box.shift : 0;
		const [from, to] = isRound(box) ? [base + 3 * k - box.w / 2, base + box.w / 2 - 3 * k] : freeSide(box, side, k);
		return [Math.max(least, from), Math.min(most, to)];
	}, [-1e400, 1e400]);
	/** Moves the end of a connector along its shape, by at least 8 to one side, to a place where nothing else runs. */
	const nudge = (segment, way) => {
		if (portsOf.get(segment).some(({ list, entry: { box, kind, door } }) => door || isRound(box) && list.filter((entry) => entry.kind === kind).length > 1)) return false;
		const [least, most] = rangeOf(segment);
		const rivals = portRuns.filter((run) => run !== segment && run.vertical === segment.vertical && run.line === segment.line && run.a <= segment.b && segment.a <= run.b);
		for (let step = 8 * k; step <= 24 * k; step += 2 * k) {
			const offset = segment.offset + way * step;
			if (offset < least || offset > most || rivals.some((run) => Math.abs(run.offset - offset) < 6 * k)) continue;
			segment.offset = offset;
			return true;
		}
		return false;
	};
	const tracksOn = (vertical) => {
		const widths = /* @__PURE__ */ new Map();
		for (const [line, runs] of groupBy(inner.filter((segment) => segment.vertical === vertical), (segment) => segment.line)) {
			const count = assignTracks(runs);
			const tall = new Array(count).fill(0);
			if (!vertical) for (const run of runs) tall[run.track] = Math.max(tall[run.track], (flowLabels.get(run.link)?.height ?? 0) / k);
			const at = [0];
			for (let track = 1; track < count; track++) {
				const [p, q] = [tall[track], tall[track - 1]];
				at[track] = at[track - 1] + (p || q ? Math.max(20, (p + q) / 2 + (p && q ? 5 : 8)) : TRACK);
			}
			const beside = (run, end) => {
				const path = paths.get(run.link).segments;
				const i = path.indexOf(run);
				return [path[i - 1], path[i + 1]].find((next) => next?.port && next.line === end);
			};
			for (const p of runs) for (const q of runs) {
				if (p.track >= q.track || !collisions(p, q)) continue;
				for (const [end, turn, exact] of [[
					p.a,
					p.turnA,
					p.exactA
				], [
					p.b,
					p.turnB,
					p.exactB
				]]) {
					const meets = (other, bend, place) => other === end && turn > 0 && bend < 0 && Math.abs(place - exact) < 2;
					if (!meets(q.a, q.turnA, q.exactA) && !meets(q.b, q.turnB, q.exactB)) continue;
					const [mine, other] = [beside(p, end), beside(q, end)];
					const moved = [mine, other].find((next) => next && (nudge(next, 1) || nudge(next, -1))) ?? mine ?? other;
					if (!moved) continue;
					if (moved.offset === exact) moved.offset += (moved.offset + 8 * k > rangeOf(moved)[1] ? -8 : 8) * k;
					const run = moved === mine ? p : q;
					if (run.a === end) run.exactA = moved.offset;
					else run.exactB = moved.offset;
				}
			}
			const width = at[count - 1];
			const ahead = (p, q) => p.a < q.b || p.a === q.b && (p.exactA ?? 0) < (q.exactB ?? 0);
			const met = portRuns.filter((port) => port.vertical === vertical && port.line === line && runs.some((run) => ahead(run, port) && ahead(port, run))).map((port) => port.offset / k);
			const [under, over] = [Math.max(...met) + 10 + width / 2, Math.min(...met) - 10 - width / 2];
			const shift = !met.length || under - width / 2 >= 22 && over + width / 2 <= -22 ? 0 : under <= -over ? Math.max(12, under) : Math.min(-12, over);
			for (const run of runs) run.offset = (at[run.track] - width / 2 + shift) * k;
			widths.set(line, width + 2 * Math.max(0, Math.abs(shift) - 12));
		}
		return widths;
	};
	const columnTracks = tracksOn(true);
	const rowTracks = tracksOn(false);
	const corners = [...paths.values()].flatMap(({ segments }) => segments.length < 2 ? [] : segments.flatMap((run, i) => {
		if (!run.port) return [];
		const { line, offset } = segments[i ? i - 1 : 1];
		return [{
			run,
			line,
			offset,
			first: line === run.b,
			turn: portsOf.get(run)[0].entry.turn
		}];
	}));
	for (const meeting of groupBy(corners, ({ run, line }) => "".concat(run.vertical, " ", run.line, " ", line)).values()) for (const p of meeting) for (const q of meeting) if (p.first && !q.first && Math.abs(p.run.offset - q.run.offset) < 4 * k && p.offset > q.offset + .5) nudge(q.run, q.turn) || nudge(p.run, p.turn);
	const selfLoops = new Set(links.filter((link) => link.from === link.to).flatMap((link) => [2 * link.from.col, 2 * (link.from.col + 1)]));
	const extent = (count, pick, slot) => {
		const sizes = new Array(count).fill(0);
		for (const box of cells) sizes[slot(box)] = Math.max(sizes[slot(box)], pick(box));
		return sizes;
	};
	const colLeft = extent(columnCount, (box) => box.left, (box) => box.col);
	const colRight = extent(columnCount, (box) => box.right, (box) => box.col);
	const rowUp = extent(rowCount, (box) => box.up, (box) => box.row);
	const rowDown = extent(rowCount, (box) => box.down, (box) => box.row);
	for (const { vertical, line, offset } of inner) {
		const [before, after, at] = vertical ? [
			colLeft,
			colRight,
			(line - 1) / 2
		] : [
			rowUp,
			rowDown,
			rowLine.indexOf(line)
		];
		if (before[at] === void 0) continue;
		before[at] = Math.max(before[at], 10 * k - offset);
		after[at] = Math.max(after[at], 10 * k + offset);
	}
	const channel = Array.from({ length: columnCount + 1 }, (_, c) => {
		const tracks = columnTracks.get(2 * c);
		return Math.max(c === 0 || c === columnCount ? 14 * k : style.columnGap, tracks === void 0 ? 0 : (tracks + (selfLoops.has(2 * c) ? 52 : 34)) * k);
	});
	const groups = db.getGroups().filter((group) => group.parentId === id).map((group) => ({
		group,
		members: cells.filter((box) => box.node.groupId === group.id)
	})).filter(({ members }) => members.length);
	const rowPad = /* @__PURE__ */ new Map();
	for (const { group, members } of groups) {
		const cols = members.map((box) => box.col);
		const rows = members.map((box) => rowLine[box.row]);
		for (const c of [Math.min(...cols), Math.max(...cols) + 1]) channel[c] += 14 * k;
		rowPad.set(Math.min(...rows) - 1, (group.label ? 32 : 18) * k);
		rowPad.set(Math.max(...rows) + 1, Math.max(rowPad.get(Math.max(...rows) + 1) ?? 0, 16 * k));
	}
	const ways = new Map([...paths].map(([index, path]) => {
		const link = linkByIndex.get(index);
		return [index, legsOf(path, (link?.from ?? boxAt(index)).w / 2, (link?.to.w ?? 0) / 2)];
	}));
	const [uprights, levels] = [true, false].map((vertical) => groupBy([...ways].flatMap(([index, legs]) => legs.filter((leg) => leg.vertical === vertical).map((leg) => ({
		index,
		...leg
	}))), (leg) => leg.at.line));
	const ownParts = findOwnParts(links, paths, ways);
	/** From one column line to the next: half a channel, and one side of a column. */
	const gridStep = (line) => line === gridWidth - 1 ? channel[columnCount] / 2 : line % 2 ? Math.max(14 * k, colRight[(line - 1) / 2]) + channel[(line + 1) / 2] / 2 : channel[line / 2] / 2 + Math.max(14 * k, colLeft[line / 2]);
	const distance = (u, v) => {
		let sum = v.off - u.off;
		for (let line = u.line; line < v.line; line++) sum += gridStep(line);
		return sum;
	};
	for (const { index } of [...links, ...poolLinks]) {
		const label = flowLabels.get(index);
		const legs = ways.get(index);
		if (!label || !legs) continue;
		const half = label.height / 2 + 3 * k;
		let least = 1e400;
		let widen = -1;
		for (const strict of [
			2,
			1,
			0
		]) {
			const { start, end } = strict ? ownParts.get(index) : wholePath(legs);
			legs.forEach((leg, i) => {
				if (leg.vertical || i < start.leg || i > end.leg) return;
				const first = i === start.leg ? start.at : leg.from;
				const last = i === end.leg ? end.at : leg.to;
				const [low, high] = isBefore(first, last) ? [first, last] : [last, first];
				const [above, below] = [{
					...leg.at,
					off: leg.at.off - half
				}, {
					...leg.at,
					off: leg.at.off + half
				}];
				const blocks = [];
				if (strict > 1) for (const other of levels.get(leg.at.line) ?? []) {
					const [from, to] = isBefore(other.from, other.to) ? [other.from, other.to] : [other.to, other.from];
					if (other.index !== index && Math.abs(other.at.off - leg.at.off) < half && isBefore(low, to) && isBefore(from, high)) blocks.push([from, to]);
				}
				if (strict) for (let line = low.line; line <= high.line; line++) for (const { index: other, at, from, to } of uprights.get(line) ?? []) {
					if (other === index || !isBefore(low, at) || !isBefore(at, high)) continue;
					const [top, bottom] = isBefore(from, to) ? [from, to] : [to, from];
					if (isBefore(top, below) && isBefore(above, bottom)) blocks.push([at, at]);
				}
				blocks.sort(([p], [q]) => p.line - q.line || p.off - q.off);
				const alone = !blocks.length && first === leg.from && last === leg.to;
				const tip = i === legs.length - 1 && end.at === leg.to ? leg.to : void 0;
				const consider = (u, v) => {
					if (least <= 0 || u.line === v.line) return;
					const missing = label.width + ((alone || u === tip || v === tip ? 26 : 14) + (alone && !i ? 0 : 4)) * k + (i === start.leg && (u === first || v === first) ? label.lead : 0) - distance(u, v);
					const whole = Math.ceil(v.line / 2) - 1;
					const [at, growth] = 2 * whole > u.line ? [whole, missing] : [v.line % 2 ? u.line / 2 : v.line / 2, 2 * missing];
					if (growth < least) {
						least = growth;
						widen = at;
					}
				};
				let free = low;
				for (const [from, to] of blocks) {
					if (isBefore(free, from)) consider(free, from);
					if (isBefore(free, to)) free = to;
				}
				if (isBefore(free, high)) consider(free, high);
			});
			if (widen >= 0) break;
		}
		if (widen >= 0 && least > 0) channel[widen] += least;
	}
	const named = new Array(rowLines.length).fill(0);
	for (const [index, { segments: [run, ...more] }] of paths) {
		const label = flowLabels.get(index);
		if (!label || more.length || !run.vertical) continue;
		const gaps = [];
		for (let i = run.a; i <= run.b; i++) if (rowLines[i].type === "gap") gaps.push(i);
		const busy = staggered.get(index);
		const both = busy === void 0 ? void 0 : busy === "S" ? gaps[0] : gaps[gaps.length - 1];
		for (const i of gaps) named[i] = Math.max(named[i], (i === both ? 2 * label.height + 16 * k : label.height) + 24 * k);
	}
	const allPairs = poolLinks.filter((link) => !isBox(link.from) && !isBox(link.to) && link.from !== link.to);
	const isFar = ({ from, to }) => between(from, to).size > 0;
	const poolPairs = allPairs.filter((link) => !isFar(link));
	const rank = (pool) => bands.findIndex((entry) => entry.pool === pool);
	const reach = ({ from, to }) => Math.abs(rank(from) - rank(to));
	const farPairs = allPairs.filter(isFar).sort((a, b) => reach(a) - reach(b));
	/** Their ends on one pool, from top to bottom, so that lines between the same two pools never cross. */
	const farEnds = new Map(parts.map((pool) => {
		const ends = farPairs.filter((link) => link.from === pool || link.to === pool);
		const isUp = (link) => rank(link.from === pool ? link.to : link.from) < rank(pool);
		return [pool, [...ends.filter(isUp), ...ends.filter((link) => !isUp(link)).reverse()]];
	}));
	for (const link of poolPairs) {
		const label = flowLabels.get(link.index);
		const [upper, lower] = [link.from, link.to].map((pool) => poolSpan(pool)).sort((a, b) => a.from - b.from);
		if (label && rowLines[upper.to + 1] === rowLines[lower.from - 1]) named[upper.to + 1] = Math.max(named[upper.to + 1], label.height + 36 * k);
	}
	const lineY = new Array(rowLines.length).fill(0);
	let y = 0;
	const bandBox = bands.map(() => ({
		y: 0,
		height: 0
	}));
	rowLines.forEach((line, i) => {
		const tracks = rowTracks.get(i);
		const tallest = Math.max(0, ...inner.filter((segment) => !segment.vertical && segment.line === i).map((segment) => flowLabels.get(segment.link)?.height ?? 0));
		const { from, to } = bandLines[line.band];
		if (line.type === "gap") {
			const ends = i === 0 || i === rowLines.length - 1;
			const passed = named[i] && tracks !== void 0 && columnTracks.has(outer) ? tracks * k + 2 * named[i] : 0;
			const height = Math.max(ends ? 0 : 40 * k, named[i], passed, tracks === void 0 ? 0 : tracks * k + Math.max(36 * k, tallest + 14 * k));
			lineY[i] = y + height / 2;
			y += height;
		} else if (line.type === "channel") {
			if (i === from) bandBox[line.band].y = y;
			const border = i === from || i === to;
			const base = result.hasPools || id !== void 0 ? 14 * k : 6 * k;
			const height = Math.max(border ? base : style.rowGap, tracks === void 0 ? 0 : tracks * k + Math.max(32 * k, tallest && tallest + 14 * k)) + (rowPad.get(i) ?? 0);
			lineY[i] = y + height / 2;
			y += height;
			if (i === to) {
				const { pool, lane } = bands[line.band];
				const name = Math.max(pool && !pool.implicit ? longestWord(pool.label, size, measure, true) : 0, lane ? longestWord(lane.label, small, measure) : 0);
				const beside = ((farEnds.get(pool)?.length ?? 0) + 1) * PORT * k / bands.filter((entry) => entry.pool === pool).length;
				const short = (parts.length ? Math.max(76 * k, Math.min(220 * k, name + 14 * k), beside) : 0) - (y - bandBox[line.band].y);
				if (short > 0) {
					for (let j = from; j <= to; j++) lineY[j] += short / 2;
					y += short;
				}
				bandBox[line.band].height = y - bandBox[line.band].y;
			}
		} else {
			const row = rowLine.indexOf(i);
			const least = 18 * k;
			lineY[i] = y + Math.max(least, rowUp[row]);
			y += Math.max(least, rowUp[row]) + Math.max(least, rowDown[row]);
		}
	});
	const height = y;
	const headerFont = size;
	const vertical = (text, room, bold) => {
		const wrapped = wrapText(text, Math.max(40 * k, room - 12 * k), bold ? headerFont : small, measure, bold);
		return {
			...wrapped,
			thickness: wrapped.lines.length * (bold ? headerFont : small) * LINE_HEIGHT
		};
	};
	const poolRows = parts.map((pool) => {
		const own = bands.flatMap((entry, b) => entry.pool === pool ? [b] : []);
		const top = bandBox[own[0]].y;
		const bottom = bandBox[own[own.length - 1]];
		const box = {
			y: top,
			height: bottom.y + bottom.height - top
		};
		const empty = own.every((b) => !bands[b].members.length && !bands[b].lane);
		return {
			pool,
			own,
			...box,
			empty,
			title: vertical(pool.label, box.height, true)
		};
	});
	const laneTitles = bands.map((entry, b) => entry.lane ? vertical(entry.lane.label, bandBox[b].height, false) : void 0);
	const poolHeader = Math.max(0, ...poolRows.filter((row) => !row.pool.implicit && !row.empty).map((row) => row.title.thickness + 14 * k));
	const laneHeader = Math.max(0, ...laneTitles.map((title) => title ? title.thickness + 14 * k : 0));
	const signs = [...groupBy([...paths].flatMap(([index, { segments: [run, ...more] }]) => run.vertical && !more.length ? [{
		index,
		run
	}] : []), ({ run }) => run.line)].flatMap(([line, all]) => all.flatMap(({ index, run }) => {
		const label = flowLabels.get(index);
		if (!label) return [];
		const beside = all.filter((other) => other.index !== index && other.run.a < run.b && run.a < other.run.b).map((other) => other.run.offset);
		const [half, full] = [label.width / 2 + 6 * k, label.width + 12 * k];
		if (beside.length) label.side = beside.every((offset) => offset > run.offset) ? -1 : beside.every((offset) => offset < run.offset) ? 1 : 0;
		const [left, right] = label.side ? label.side < 0 ? [full, 0] : [0, full] : [half, half];
		return [{
			line,
			a: run.a,
			b: run.b,
			left: left - run.offset,
			right: right + run.offset
		}];
	}));
	let x = poolHeader + laneHeader;
	let far = 0;
	const lineX = new Array(lineCount).fill(0);
	for (let c = 0; c <= columnCount; c++) {
		lineX[2 * c] = x + channel[c] / 2;
		x += channel[c];
		if (c < columnCount) {
			const least = 14 * k;
			const line = columnLine(c);
			const at = x + Math.max(least, colLeft[c]);
			lineX[line] = at;
			for (const sign of signs) {
				if (sign.line !== line) continue;
				lineX[line] = Math.max(lineX[line], sign.left);
				for (const other of signs) if (other.line < line && other.a < sign.b && sign.a < other.b) lineX[line] = Math.max(lineX[line], lineX[other.line] + other.right + sign.left);
			}
			x += lineX[line] - at + Math.max(least, colLeft[c]) + Math.max(least, colRight[c]);
			far = Math.max(far, ...signs.map((sign) => sign.line === line ? lineX[line] + sign.right : 0));
		}
	}
	x = Math.max(x, far);
	const pairRoom = poolPairs.map((link) => Math.max(44 * k, (flowLabels.get(link.index)?.width ?? 0) + 24 * k));
	const beside = pairRoom.reduce((sum, room) => sum + room, 0);
	let width = Math.max(cells.length ? x + beside : x, ...poolRows.map((row) => row.empty ? measure(row.pool.label, size, true) + 48 * k + 2 * beside : 0));
	const comers = groupBy(poolLinks.flatMap(({ index }) => {
		const segments = paths.get(index)?.segments ?? [];
		const last = segments[segments.length - 1];
		return last && !last.vertical && segments.some((segment) => segment.vertical && segment.line === outer) ? [{
			index,
			line: last.line
		}] : [];
	}), ({ line }) => line);
	const arrivals = /* @__PURE__ */ new Map();
	for (const [line, all] of comers) {
		const others = [...paths.values()].flatMap(({ segments }) => segments).filter((segment) => segment.vertical && segment.line !== outer && segment.a <= line && segment.b >= line).map((segment) => lineX[segment.line] + segment.offset);
		for (let least = -1e400; least < 14 * k;) {
			let px = width - beside - 14 * k;
			for (const { index } of all) {
				while (others.some((other) => Math.abs(other - px) < 8 * k)) px -= PORT * k;
				arrivals.set(index, width - px);
				least = px;
				px -= PORT * k;
			}
			if (least < 14 * k) width += 14 * k - least;
		}
	}
	const outerTracks = columnTracks.get(outer);
	const besidePools = width + (outerTracks === void 0 ? 0 : (outerTracks + 28) * k);
	if (outerTracks !== void 0) lineX[outer] = (width + besidePools) / 2;
	const farRoom = farPairs.map((link) => Math.max(28 * k, (flowLabels.get(link.index)?.width ?? 0) + 24 * k));
	for (const { pool, own, y: top, height: tall, empty, title } of poolRows) {
		const headerWidth = pool.implicit || empty ? 0 : poolHeader;
		const text = !title.lines.length || pool.implicit ? void 0 : empty ? {
			lines: [pool.label],
			x: width / 2,
			y: top + tall / 2,
			width: measure(pool.label, size, true),
			height: size * LINE_HEIGHT,
			size,
			anchor: "middle"
		} : {
			lines: title.lines,
			x: poolHeader / 2,
			y: top + tall / 2,
			width: title.width,
			height: title.thickness,
			size: headerFont,
			anchor: "middle",
			vertical: true
		};
		if (id === void 0) result.pools.push({
			id: pool.id,
			label: pool.label,
			x: 0,
			y: top,
			width,
			height: tall,
			headerWidth,
			text
		});
		for (const b of own) {
			const lane = bands[b].lane;
			if (!lane) continue;
			const lines = laneTitles[b];
			result.lanes.push({
				id: lane.id,
				label: lane.label,
				poolId: lane.poolId,
				parentId: lane.parentId,
				depth,
				x: headerWidth,
				y: bandBox[b].y,
				width: width - headerWidth,
				height: bandBox[b].height,
				headerWidth: laneHeader,
				text: lines.lines.length ? {
					lines: lines.lines,
					x: poolHeader + laneHeader / 2,
					y: bandBox[b].y + bandBox[b].height / 2,
					width: lines.width,
					height: lines.thickness,
					size: small,
					anchor: "middle",
					vertical: true
				} : void 0
			});
		}
	}
	const centers = /* @__PURE__ */ new Map();
	for (const box of cells) centers.set(box, {
		x: lineX[columnLine(box.col)],
		y: lineY[rowLine[box.row]]
	});
	const emit = (box, center) => {
		const textHeight = box.lines.length * (box.labelAt === "inside" && box.shape !== "note" ? size : small) * LINE_HEIGHT;
		let label;
		const base = {
			lines: box.lines,
			width: box.textWidth,
			height: textHeight,
			size: small
		};
		if (box.lines.length) {
			if (box.shape === "frame") label = {
				...base,
				size,
				x: box.titleAt === void 0 ? center.x - box.w / 2 + 12 * k : center.x + box.titleAt,
				y: center.y - box.h / 2 + 9 * k + textHeight / 2,
				anchor: "start"
			};
			else if (box.shape === "note") label = {
				...base,
				x: center.x - box.w / 2 + 10 * k,
				y: center.y,
				anchor: "start"
			};
			else if (box.labelAt === "inside") label = {
				...base,
				size,
				x: center.x,
				y: center.y + box.nudge,
				anchor: "middle"
			};
			else if (box.host) label = {
				...base,
				x: center.x + box.w / 2 + 3 * k,
				y: center.y + 7 * k + textHeight / 2,
				anchor: "start"
			};
			else {
				const gap = (box.shape === "gateway" ? 3 : 5) * k;
				const above = box.labelAt !== "below";
				label = {
					...base,
					y: center.y + (above ? -1 : 1) * (box.h / 2 + gap + textHeight / 2),
					x: box.labelAt === "aside" ? center.x + 8 * k : center.x,
					anchor: box.labelAt === "aside" ? "start" : "middle"
				};
			}
		}
		result.nodes.push({
			id: box.node.id,
			x: center.x,
			y: center.y,
			width: box.w,
			height: box.h,
			label,
			depth
		});
		if (box.inner) {
			const dx = center.x - box.inner.width / 2;
			const dy = center.y + box.h / 2 - 10 * k - box.foot - box.inner.height;
			merge(result, box.inner, dx, dy);
			for (const door of box.doors.values()) door.path = [...door.path.map((point) => ({
				x: point.x + dx,
				y: point.y + dy
			})), {
				x: center.x + door.offset,
				y: center.y + (door.side === "S" ? 1 : -1) * box.h / 2
			}];
		}
		for (const rider of box.riders) emit(rider, {
			x: center.x + rider.shift,
			y: center.y + box.h / 2
		});
	};
	for (const box of cells) emit(box, centers.get(box));
	const border = (box, side, offset, rider) => {
		const center = centers.get(box);
		const reach = (shape, along, half) => shape.shape === "event" ? Math.sqrt(Math.max(0, half * half - along * along)) : shape.shape === "gateway" ? half - Math.abs(along) : half;
		if (rider) return {
			x: center.x + offset,
			y: center.y + box.h / 2 + reach(rider, offset - rider.shift, rider.h / 2)
		};
		if (side === "E" || side === "W") return {
			x: center.x + (side === "E" ? 1 : -1) * reach(box, offset, box.w / 2),
			y: center.y + offset
		};
		return {
			x: center.x + offset,
			y: center.y + (side === "S" ? 1 : -1) * reach(box, offset, box.h / 2)
		};
	};
	const poolBorder = (pool, side) => {
		if ("border" in pool) return pool.border === "S" ? height : 0;
		const row = poolRows.find((candidate) => candidate.pool === pool);
		return side === "top" ? row.y : row.y + row.height;
	};
	const lengthOf = (points) => points.reduce((sum, q, i) => i ? sum + Math.abs(q.x - points[i - 1].x) + Math.abs(q.y - points[i - 1].y) : 0, 0);
	const connect = (link) => {
		const path = paths.get(link.index);
		if (!path) return;
		const { segments, route, reversed } = path;
		const at = (segment) => (segment.vertical ? lineX : lineY)[segment.line] + segment.offset;
		const points = [];
		const full = linkByIndex.get(link.index);
		const start = full?.from ?? boxAt(link.index);
		points.push(border(start.host ?? start, route.exit, segments[0].offset, full?.rider ?? (start.host ? start : void 0)));
		for (let i = 1; i < segments.length; i++) {
			const [p, q] = [segments[i - 1], segments[i]];
			points.push(p.vertical ? {
				x: at(p),
				y: at(q)
			} : {
				x: at(q),
				y: at(p)
			});
		}
		if (full) points.push(border(full.to, route.entry, segments[segments.length - 1].offset, full.into));
		else {
			const pool = "shape" in link.from ? link.to : link.from;
			const last = segments[segments.length - 1];
			const arrival = arrivals.get(link.index);
			const px = last.vertical ? at(last) : arrival === void 0 ? lineX[route.points[route.points.length - 1].x] : width - arrival;
			if (!last.vertical) points.push({
				x: px,
				y: at(last)
			});
			points.push({
				x: px,
				y: poolBorder(pool, route.entry === "S" ? "top" : "bottom")
			});
		}
		const inside = (box) => box?.doors.get(link.index)?.path ?? [];
		const whole = [
			...inside(start),
			...points,
			...[...inside(full?.to)].reverse()
		];
		if ("border" in link.to) {
			result.exits.set(link.index, {
				side: link.to.border,
				path: tidy(whole)
			});
			return;
		}
		if (reversed) whole.reverse();
		const edge = {
			id: link.flow.id,
			from: link.flow.source,
			to: link.flow.target,
			points: tidy(whole),
			depth
		};
		const part = full && ownParts.get(link.index);
		if (part) {
			const legs = ways.get(link.index);
			const upTo = ({ leg, at }) => lengthOf([...points.slice(0, leg + 1), legs[leg].vertical ? {
				x: points[leg].x,
				y: lineY[at.line] + at.off
			} : {
				x: lineX[at.line] + at.off,
				y: points[leg].y
			}]);
			if (part.start.at !== legs[0].from) edge.sharedStart = upTo(part.start);
			if (part.end.at !== legs[legs.length - 1].to) edge.sharedEnd = lengthOf(points) - upTo(part.end);
		}
		result.edges.push(edge);
	};
	for (const link of links) connect(link);
	for (const link of poolLinks) if (isBox(link.from) !== isBox(link.to)) connect(link);
	let pairX = width;
	poolPairs.forEach((link, i) => {
		const [from, to] = [link.from, link.to];
		const down = poolBorder(from, "top") < poolBorder(to, "top");
		const px = pairX - pairRoom[i] / 2;
		pairX -= pairRoom[i];
		result.edges.push({
			id: link.flow.id,
			from: link.flow.source,
			to: link.flow.target,
			depth,
			points: [{
				x: px,
				y: poolBorder(from, down ? "bottom" : "top")
			}, {
				x: px,
				y: poolBorder(to, down ? "top" : "bottom")
			}]
		});
	});
	let farX = besidePools;
	farPairs.forEach((link, i) => {
		const px = farX + farRoom[i] / 2;
		farX += farRoom[i];
		const at = (pool) => {
			const [top, ends] = [poolBorder(pool, "top"), farEnds.get(pool)];
			return top + (poolBorder(pool, "bottom") - top) * (ends.indexOf(link) + 1) / (ends.length + 1);
		};
		const [start, end] = [at(link.from), at(link.to)];
		result.edges.push({
			id: link.flow.id,
			from: link.flow.source,
			to: link.flow.target,
			depth,
			points: [
				{
					x: width,
					y: start
				},
				{
					x: px,
					y: start
				},
				{
					x: px,
					y: end
				},
				{
					x: width,
					y: end
				}
			]
		});
	});
	for (const { group, members } of groups) {
		const pad = 12 * k;
		const lefts = members.map((box) => centers.get(box).x - box.left);
		const rights = members.map((box) => centers.get(box).x + box.right);
		const tops = members.map((box) => centers.get(box).y - box.up);
		const bottoms = members.map((box) => centers.get(box).y + box.down);
		const title = wrapText(group.label, 220 * k, small, measure);
		const titleHeight = title.lines.length * small * LINE_HEIGHT;
		const gx = Math.min(...lefts) - pad;
		const gy = Math.min(...tops) - pad - (titleHeight ? titleHeight : 0);
		result.groups.push({
			id: group.id,
			label: group.label,
			x: gx,
			y: gy,
			depth,
			width: Math.max(...rights) + pad - gx,
			height: Math.max(...bottoms) + pad - gy,
			text: titleHeight ? {
				lines: title.lines,
				x: gx + 10 * k,
				y: gy + 5 * k + titleHeight / 2,
				width: title.width,
				height: titleHeight,
				size: small,
				anchor: "start"
			} : void 0
		});
	}
	result.width = farX;
	result.height = height;
	placeFlowLabels(result, depth, flowLabels, [...links, ...poolLinks], style);
	const order = new Map(db.getNodes().map((node, i) => [node.id, i]));
	result.nodes.sort((a, b) => order.get(a.id) - order.get(b.id));
	const flowOrder = new Map(db.getFlows().map((flow, i) => [flow.id, i]));
	result.edges.sort((a, b) => flowOrder.get(a.id) - flowOrder.get(b.id));
	return result;
}
var isBefore = (a, b) => a.line < b.line || a.line === b.line && a.off < b.off - .5;
function legsOf({ segments, route }, exitHalf, entryHalf) {
	const end = (segment, point, side, half) => ({
		line: segment.vertical ? point.y : point.x,
		off: side === "E" ? half : side === "W" ? -half : 0
	});
	return segments.map((segment, i) => {
		const [before, after] = [segments[i - 1], segments[i + 1]];
		return {
			vertical: segment.vertical,
			at: {
				line: segment.line,
				off: segment.offset
			},
			from: before ? {
				line: before.line,
				off: before.offset
			} : end(segment, route.points[0], route.exit, exitHalf),
			to: after ? {
				line: after.line,
				off: after.offset
			} : end(segment, route.points[route.points.length - 1], route.entry, entryHalf)
		};
	});
}
/** Puts paths from one point in an order in which each stands next to the one it shares the most with. */
function comparePaths(a, b) {
	for (let i = 0; i < a.length && i < b.length; i++) {
		const [p, q] = [a[i], b[i]];
		const forward = isBefore(p.from, p.to);
		const order = Number(p.vertical) - Number(q.vertical) || p.at.line - q.at.line || p.at.off - q.at.off || Number(forward) - Number(isBefore(q.from, q.to)) || (forward ? 1 : -1) * (p.to.line - q.to.line || p.to.off - q.to.off);
		if (order) return order;
	}
	return a.length - b.length;
}
/** Where path 'a' stops being one line with 'b', which starts at the same point. */
function parting(a, b) {
	const last = a.length - 1;
	for (let i = 0; i <= last; i++) {
		const [p, q] = [a[i], b[i]];
		const forward = isBefore(p.from, p.to);
		if (!q || p.vertical !== q.vertical || isBefore(p.at, q.at) || isBefore(q.at, p.at) || forward !== isBefore(q.from, q.to)) return {
			leg: i,
			at: p.from
		};
		if (forward ? isBefore(q.to, p.to) : isBefore(p.to, q.to)) return {
			leg: i,
			at: q.to
		};
		if (isBefore(p.to, q.to) || isBefore(q.to, p.to)) return i < last ? {
			leg: i + 1,
			at: a[i + 1].from
		} : {
			leg: i,
			at: p.to
		};
	}
	return {
		leg: last,
		at: a[last].to
	};
}
var wholePath = (legs) => ({
	start: {
		leg: 0,
		at: legs[0].from
	},
	end: {
		leg: legs.length - 1,
		at: legs[legs.length - 1].to
	}
});
/**
* The part of each connector that is only its own: after it leaves the others that start
* at the same point, as below a gateway, and before it joins others that end at the same point.
*/
function findOwnParts(links, paths, ways) {
	const parts = new Map([...ways].map(([index, legs]) => [index, wholePath(legs)]));
	const drawn = links.filter((link) => paths.has(link.index));
	const beyond = (legs, a, b) => a.leg > b.leg || a.leg === b.leg && (isBefore(legs[a.leg].from, legs[a.leg].to) ? isBefore(b.at, a.at) : isBefore(a.at, b.at));
	for (const back of [false, true]) {
		const point = ({ index, from, rider, to, into }) => {
			const { segments, route } = paths.get(index);
			return back ? "".concat((into ?? to).node.id, " ", route.entry, " ", segments[segments.length - 1].offset.toFixed(1)) : "".concat((rider ?? from).node.id, " ", route.exit, " ", segments[0].offset.toFixed(1));
		};
		for (const group of groupBy(drawn, point).values()) {
			if (group.length < 2) continue;
			const all = group.map(({ index }) => {
				const legs = ways.get(index);
				return {
					index,
					legs: back ? legs.map((leg) => ({
						...leg,
						from: leg.to,
						to: leg.from
					})).reverse() : legs
				};
			}).sort((a, b) => comparePaths(a.legs, b.legs));
			all.forEach(({ index, legs }, i) => {
				const marks = [all[i - 1], all[i + 1]].flatMap((other) => other ? [parting(legs, other.legs)] : []);
				const mark = marks.length > 1 && beyond(legs, marks[1], marks[0]) ? marks[1] : marks[0];
				if (back) parts.get(index).end = {
					leg: legs.length - 1 - mark.leg,
					at: mark.at
				};
				else parts.get(index).start = mark;
			});
		}
	}
	for (const [index, { start, end }] of parts) if (!beyond(ways.get(index), end, start)) parts.set(index, wholePath(ways.get(index)));
	return parts;
}
function segmentsOf(points, link, open) {
	const segments = [];
	for (let i = 1; i < points.length; i++) {
		const p = points[i - 1];
		const q = points[i];
		const vertical = p.x === q.x;
		const [from, to] = vertical ? [p.y, q.y] : [p.x, q.x];
		const turn = (corner, far) => far ? Math.sign(vertical ? far.x - corner.x : far.y - corner.y) : 0;
		const atFrom = turn(p, points[i - 2]);
		const atTo = turn(q, points[i + 1]);
		segments.push({
			link,
			vertical,
			line: vertical ? p.x : p.y,
			a: Math.min(from, to),
			b: Math.max(from, to),
			turnA: from < to ? atFrom : atTo,
			turnB: from < to ? atTo : atFrom,
			track: 0,
			offset: 0,
			port: false
		});
	}
	if (!segments.length && open) segments.push({
		link,
		vertical: true,
		line: points[0].x,
		a: points[0].y,
		b: points[0].y,
		turnA: 0,
		turnB: 0,
		track: 0,
		offset: 0,
		port: true
	});
	return segments;
}
/** Removes repeated and in-line points, and snaps jogs too small to see. */
function tidy(points) {
	const out = [];
	for (const point of points) {
		const last = out[out.length - 1];
		if (last && Math.abs(last.x - point.x) < .01 && Math.abs(last.y - point.y) < .01) continue;
		out.push(point);
	}
	return out.filter((point, i) => {
		const a = out[i - 1];
		const b = out[i + 1];
		if (!a || !b) return true;
		return !(Math.abs(a.x - point.x) < .01 && Math.abs(b.x - point.x) < .01 || Math.abs(a.y - point.y) < .01 && Math.abs(b.y - point.y) < .01);
	});
}
function shiftLabel(label, dx, dy) {
	return label && {
		...label,
		x: label.x + dx,
		y: label.y + dy
	};
}
function merge(into, inner, dx, dy) {
	for (const node of inner.nodes) into.nodes.push({
		...node,
		x: node.x + dx,
		y: node.y + dy,
		label: shiftLabel(node.label, dx, dy)
	});
	for (const edge of inner.edges) into.edges.push({
		...edge,
		points: edge.points.map((p) => ({
			x: p.x + dx,
			y: p.y + dy
		})),
		label: shiftLabel(edge.label, dx, dy)
	});
	for (const lane of inner.lanes) into.lanes.push({
		...lane,
		x: lane.x + dx,
		y: lane.y + dy,
		text: shiftLabel(lane.text, dx, dy)
	});
	for (const group of inner.groups) into.groups.push({
		...group,
		x: group.x + dx,
		y: group.y + dy,
		text: shiftLabel(group.text, dx, dy)
	});
}
var meets = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
var area$1 = (a, b) => Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
function labelRect(label) {
	const [w, h] = label.vertical ? [label.height, label.width] : [label.width, label.height];
	const x1 = label.anchor === "start" ? label.x : label.anchor === "end" ? label.x - w : label.x - w / 2;
	return {
		x1,
		y1: label.y - h / 2,
		x2: x1 + w,
		y2: label.y + h / 2
	};
}
/** Finds what lies around a place without looking at everything. */
var Field = class {
	size;
	cells = /* @__PURE__ */ new Map();
	constructor(size) {
		this.size = size;
	}
	each(rect, visit) {
		const at = (value) => Math.floor(value / this.size);
		for (let x = at(rect.x1); x <= at(rect.x2); x++) for (let y = at(rect.y1); y <= at(rect.y2); y++) visit(x * 1048576 + y, x, y);
	}
	add(item) {
		this.each(item, (key) => {
			const cell = this.cells.get(key);
			if (cell) cell.push(item);
			else this.cells.set(key, [item]);
		});
	}
	near(rect) {
		const found = [];
		const first = (value, from) => Math.floor(Math.max(value, from) / this.size);
		this.each(rect, (key, x, y) => {
			for (const item of this.cells.get(key) ?? []) if (meets(rect, item) && x === first(item.x1, rect.x1) && y === first(item.y1, rect.y1)) found.push(item);
		});
		return found;
	}
};
/** Puts each flow label on its connector where it covers the least. */
function placeFlowLabels(layout, depth, labels, links, style) {
	const { k, small } = style;
	const taken = new Field(256 * k);
	for (const node of layout.nodes) {
		const pad = 3 * k;
		taken.add({
			x1: node.x - node.width / 2 - pad,
			y1: node.y - node.height / 2 - pad,
			x2: node.x + node.width / 2 + pad,
			y2: node.y + node.height / 2 + pad
		});
		if (node.label) taken.add(labelRect(node.label));
	}
	for (const frame of [...layout.pools, ...layout.lanes]) if (frame.text) taken.add(labelRect(frame.text));
	for (const { points, depth: level } of layout.edges) {
		if (level !== depth) continue;
		const [p, q] = points.slice(-2);
		const [dx, dy] = [Math.sign(q.x - p.x), Math.sign(q.y - p.y)];
		taken.add({
			x1: q.x - 11 * k * Math.max(dx, 0) - 5 * k * Math.abs(dy),
			x2: q.x + 11 * k * Math.max(-dx, 0) + 5 * k * Math.abs(dy),
			y1: q.y - 11 * k * Math.max(dy, 0) - 5 * k * Math.abs(dx),
			y2: q.y + 11 * k * Math.max(-dy, 0) + 5 * k * Math.abs(dx)
		});
	}
	const edgeOf = new Map(layout.edges.map((edge) => [edge.id, edge]));
	const runs = new Field(256 * k);
	for (const edge of layout.edges) for (let i = 1; i < edge.points.length; i++) {
		const [p, q] = [edge.points[i - 1], edge.points[i]];
		runs.add({
			edge,
			x1: Math.min(p.x, q.x) - 1,
			y1: Math.min(p.y, q.y) - 1,
			x2: Math.max(p.x, q.x) + 1,
			y2: Math.max(p.y, q.y) + 1
		});
	}
	const borders = [...layout.pools, ...layout.lanes].flatMap((frame) => [frame.y, frame.y + frame.height].map((at) => ({
		x1: frame.x,
		y1: at - 1,
		x2: frame.x + frame.width,
		y2: at + 1
	})));
	for (const { flow, index } of links) {
		const label = labels.get(index);
		const edge = edgeOf.get(flow.id);
		if (!label || !edge || edge.depth !== depth) continue;
		const w = label.width + 8 * k;
		const h = label.height + 4 * k;
		let best;
		let least = 1e400;
		let walked = 0;
		const total = edge.points.reduce((sum, q, i, all) => i ? sum + Math.abs(q.x - all[i - 1].x) + Math.abs(q.y - all[i - 1].y) : 0, 0);
		for (let i = 1; i < edge.points.length; i++) {
			const p = edge.points[i - 1];
			const q = edge.points[i];
			const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
			const horizontal = p.y === q.y;
			const along = horizontal ? w : h;
			const last = i === edge.points.length - 1;
			const start = (edge.sharedStart ?? 0) + label.lead - walked;
			const end = Math.min(length - (last ? 12 * k : 0), total - (edge.sharedEnd ?? 0) - walked);
			const around = {
				x1: Math.min(p.x, q.x) - w - 3 * k,
				y1: Math.min(p.y, q.y) - h,
				x2: Math.max(p.x, q.x) + w + 3 * k,
				y2: Math.max(p.y, q.y) + h
			};
			const near = taken.near(around);
			const others = runs.near(around).filter((run) => run.edge !== edge);
			const lead = i === 1 && !edge.sharedStart ? label.lead : 0;
			const usable = length - lead - (last ? 12 * k : 0);
			const spots = [
				.5,
				.42,
				.58,
				.34,
				.66,
				.26,
				.74,
				.18,
				.82
			].map((t) => lead + usable * t);
			if (horizontal) {
				const blocks = others.filter((run) => run.y1 < p.y + h / 2 && run.y2 > p.y - h / 2).map((run) => q.x > p.x ? [run.x1 - p.x, run.x2 - p.x] : [p.x - run.x2, p.x - run.x1]).sort(([a], [b]) => a - b);
				const own = Math.max(0, start);
				if (end - own > along) spots.push((own + end) / 2);
				const clear = [];
				let free = own;
				for (const [from, to] of [...blocks, [end, end]]) {
					if (Math.min(from, end) - free > along) clear.push((Math.min(from, end) + free) / 2);
					free = Math.max(free, to);
				}
				const middle = (own + end) / 2;
				spots.push(...clear.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle)).slice(0, 12));
			}
			for (const aside of horizontal ? [0] : [
				0,
				-1,
				1
			]) for (const d of spots) {
				const x = horizontal ? p.x + Math.sign(q.x - p.x) * d : p.x + aside * (w / 2 + 3 * k);
				const y = horizontal ? p.y : p.y + Math.sign(q.y - p.y) * d;
				const rect = {
					x1: x - w / 2,
					y1: y - h / 2,
					x2: x + w / 2,
					y2: y + h / 2
				};
				let cost = (walked + d) * .02 + Math.abs((d - lead) / (usable || 1) - .5) * 4 + (horizontal ? 0 : 6) + (label.side === void 0 ? aside ? 5 : 0 : aside === label.side ? 0 : 30);
				if (aside ? h > length : along + 5 * k > usable) cost += 40;
				else if (!aside && (d - lead < along / 2 + 2 * k || lead + usable - d < along / 2 + 2 * k)) cost += 20;
				for (const other of near) cost += area$1(rect, other) * .6;
				for (const run of others) if (meets(rect, run)) cost += 25;
				for (const line of borders) if (meets(rect, line)) cost += 8;
				if (!horizontal && layout.pools.some((pool) => y > pool.y && y < pool.y + pool.height)) cost += 4;
				if (edge.sharedStart && d - along / 2 < start || edge.sharedEnd && d + along / 2 > end + 1) cost += 34;
				if (rect.x1 < 0 || rect.y1 < 0 || rect.x2 > layout.width || rect.y2 > layout.height) cost += 200;
				if (cost < least) {
					least = cost;
					best = {
						x,
						y
					};
				}
			}
			walked += length;
		}
		if (!best) continue;
		edge.label = {
			lines: label.lines,
			x: best.x,
			y: best.y,
			width: label.width,
			height: label.height,
			size: small,
			anchor: "middle"
		};
		taken.add({
			x1: best.x - w / 2,
			y1: best.y - h / 2,
			x2: best.x + w / 2,
			y2: best.y + h / 2
		});
	}
}
// app/src/lib/bpmn-detector.ts
/** The diagram id that 'mermaid.detectType()' returns, and the first word of a diagram. */
var DETECTOR_KEY = "process-map";
/** The header statement: either word, a direction, a comment. Group 1 is the word, group 2 the direction. */
var HEADER = /^(process-map|bpmn-beta)(?:\s+(LR|RL|TB|TD|BT))?\s*(?:%%.*)?$/s;
/** A line that starts with either word, anywhere in a text. */
var HEADER_LINE = /^[ \t]*(?:process-map|bpmn-beta)(?![\w-])/m;
// app/src/lib/bpmn-links.ts
var LINK_TARGETS = [
	"_self",
	"_blank",
	"_parent",
	"_top"
];
var SCHEME = /^([a-z][a-z\d+.-]*):/i;
var LINK_SCHEMES = [
	"http",
	"https",
	"mailto"
];
/** Characters that no address needs and that can hide what it is: controls, invisible ones, '<' and '>'. */
var HIDING = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]/u;
/** The two joiners are letters' business in some scripts, and ids can hold them. */
var JOINERS = /[\u200c\u200d]/g;
/** '//host' and its spelling with backslashes, which leave the site without a scheme. */
var NETWORK = /^[\\/]{2}/;
var NAMED$1 = {
	colon: ":",
	tab: "	",
	newline: "\n",
	sol: "/",
	bsol: "\\",
	num: "#",
	percnt: "%",
	amp: "&",
	lt: "<",
	gt: ">"
};
/** One layer of percent escapes, HTML entities and Mermaid's own '#58;' taken off, without what does not show. */
function unwrapped(text) {
	const plain = text.replace(/&#(?:x([\da-f]{1,6})|(\d{1,7}));?|#(\d{1,7});/gi, (whole, hex, html, mermaid) => {
		const code = hex ? parseInt(hex, 16) : Number(html ?? mermaid);
		return code <= 1114111 ? String.fromCodePoint(code) : whole;
	}).replace(/[&#]([a-z]{2,8});/gi, (whole, name) => NAMED$1[name.toLowerCase()] ?? whole);
	let decoded = plain;
	try {
		decoded = decodeURIComponent(plain);
	} catch {}
	return decoded.replace(new RegExp(HIDING, "gu"), "").replace(/\\[nrt]/g, "").trim();
}
/** The scheme of an address, in lower case. Undefined for a relative one. */
var schemeOf = (href) => SCHEME.exec(href)?.[1].toLowerCase();
/**
* The address when it is safe to follow, as it was written. Undefined when it is not.
* 'schemes' narrows the list for a place that allows less.
*/
function safeHref(written, schemes = LINK_SCHEMES) {
	const href = written.trim();
	let form = href.replace(JOINERS, "");
	if (!form || HIDING.test(form)) return void 0;
	for (let layer = 0; layer < 8; layer++) {
		const scheme = schemeOf(form);
		if (NETWORK.test(form) || scheme !== void 0 && !(LINK_SCHEMES.includes(scheme) && schemes.includes(scheme))) return void 0;
		const next = unwrapped(form);
		if (next === form) return href;
		form = next;
	}
}
// app/src/lib/bpmn-parser.ts
/**
* bpmn-parser.ts
*
* Reads process-map text into a 'BpmnDb'.
*
* The rule that shapes this file: every line is either understood or reported.
* A process diagram that silently loses a step is worse than one that does not
* draw, so an unrecognized line is an error with a position and, where one is
* likely, the correction. Parsing continues after an error, so an author sees
* every problem at once.
*
* Two spellings of the same keyword are in use: this project's ('task:user t1',
* braces, '~~>') and the one proposed for Mermaid core in issue #8160
* ('user task t1', indentation, '-.->'). Both are read. See DEC-027.
*/
/** Which positions draw each trigger (BPMN 2.0.2, table 10.93). */
var EVENT_TRIGGERS = {
	message: [
		"start",
		"intermediate",
		"throw",
		"boundary",
		"end"
	],
	timer: [
		"start",
		"intermediate",
		"boundary"
	],
	conditional: [
		"start",
		"intermediate",
		"boundary"
	],
	signal: [
		"start",
		"intermediate",
		"throw",
		"boundary",
		"end"
	],
	error: ["boundary", "end"],
	escalation: [
		"throw",
		"boundary",
		"end"
	],
	link: ["intermediate", "throw"],
	terminate: ["end"],
	cancel: ["boundary", "end"],
	compensation: [
		"throw",
		"boundary",
		"end"
	],
	multiple: [
		"start",
		"intermediate",
		"throw",
		"boundary",
		"end"
	],
	"parallel-multiple": [
		"start",
		"intermediate",
		"boundary"
	]
};
/** Boundary events that always end, or never touch, their activity (BPMN 2.0.2, table 10.90). */
var ALWAYS_SOLID = /* @__PURE__ */ new Set([
	"error",
	"cancel",
	"compensation"
]);
var TASK_TYPES = [
	"user",
	"service",
	"script",
	"send",
	"receive",
	"manual",
	"rule"
];
/** What a call can run instead of a process (BPMN 2.0.2, 10.3.7). */
var GLOBAL_TASK_TYPES = [
	"task",
	"user",
	"manual",
	"script",
	"rule"
];
/** Words after the label of an activity, drawn at its lower edge. */
var ACTIVITY_MARKERS = [
	"loop",
	"parallel",
	"sequential",
	"compensation"
];
var DATA_ROLES = [
	"input",
	"output",
	"collection"
];
var TASK_ALIASES = {
	businessrule: "rule",
	"business-rule": "rule",
	business_rule: "rule"
};
/** Every word that can start a declaration. */
var KEYWORDS = {
	pool: { block: "pool" },
	lane: { block: "lane" },
	group: { block: "group" },
	start: {
		kind: "event",
		at: "start"
	},
	end: {
		kind: "event",
		at: "end"
	},
	intermediate: {
		kind: "event",
		at: "intermediate"
	},
	throw: {
		kind: "event",
		at: "throw"
	},
	boundary: {
		kind: "event",
		at: "boundary"
	},
	task: { kind: "task" },
	subprocess: { kind: "subprocess" },
	call: { kind: "call" },
	xor: {
		kind: "gateway",
		subtype: "xor"
	},
	and: {
		kind: "gateway",
		subtype: "and"
	},
	or: {
		kind: "gateway",
		subtype: "or"
	},
	"event-gateway": {
		kind: "gateway",
		subtype: "event"
	},
	complex: {
		kind: "gateway",
		subtype: "complex"
	},
	note: { kind: "note" },
	data: { kind: "data" },
	store: { kind: "store" },
	"data-input": {
		kind: "data",
		subtype: "input"
	},
	"data-output": {
		kind: "data",
		subtype: "output"
	},
	"data-collection": {
		kind: "data",
		subtype: "collection"
	},
	"data-store": { kind: "store" }
};
var lookup = (word) => Object.hasOwn(KEYWORDS, word) ? KEYWORDS[word] : void 0;
/** Words people reach for from other notations, and what to write instead. */
var HINTS = {
	gateway: "xor (exclusive), and (parallel) or or (inclusive)",
	exclusive: "xor",
	decision: "xor",
	parallel: "and",
	inclusive: "or",
	fork: "and",
	join: "and",
	activity: "task",
	process: "subprocess",
	step: "task",
	usertask: "task:user",
	servicetask: "task:service",
	event: "start, intermediate or end",
	catch: "intermediate",
	annotation: "note",
	participant: "pool",
	actor: "pool",
	swimlane: "lane",
	database: "store",
	document: "data",
	stop: "end",
	finish: "end",
	begin: "start",
	link: "click",
	href: "click",
	url: "click"
};
/** Letters of any script with their combining marks and joiners, digits and '_'. */
var PART = "[\\p{L}\\p{N}_][\\p{L}\\p{M}\\p{N}_\\u200c\\u200d]*";
/** Pattern of an id or keyword: such parts, with a hyphen only between them. */
var WORD_PATTERN = "".concat(PART, "(?:-", PART, ")*");
var WORD$1 = new RegExp(WORD_PATTERN, "uy");
/** An id, its '@{ ... }', and the rest of the line. */
var VIEW = new RegExp("^(".concat(WORD_PATTERN, ")(@\\{[^}]*\\}?)(.*)$"), "su");
var OPERATORS = [
	[/-\.+->/y, "message"],
	[/~~+>/y, "message"],
	[/==+>/y, "default"],
	[/--+>/y, "sequence"],
	[/\.\.+>/y, "directed"],
	[/---+(?![->])/y, "association"],
	[/\.\.\.+/y, "association"]
];
var LABELED_FLOW = /--\s+(\S.*?)\s+--+>/sy;
var FRONT_MATTER_END = /^---$/;
var DIRECTIVE_END = /\}%%/;
var QUOTES = {
	"\"": "\"",
	"'": "'",
	"“": "”",
	"”": "”",
	"‘": "’",
	"’": "’"
};
/** An arrow in a label that has no quotes is the next flow, not text. */
var ARROW = /--+>|==+>|~~+>|\.\.+>|-\.+->|---/;
function at(pattern, text, index) {
	pattern.lastIndex = index;
	return pattern.exec(text);
}
var unquote = (piece) => {
	const quoted = /^(["'\u2018\u201c])(.*)(["'\u2019\u201d])$/s.exec(piece.text);
	return quoted ? {
		...piece,
		text: quoted[2]
	} : piece;
};
/** Mermaid's '#quot;' style entities, so a label can hold a double quote. */
var decode = (text) => text.replace(/\\(["'])/g, "$1").replace(/[#&](quot|amp|lt|gt|apos|\d{1,6});/g, (whole, name) => {
	const named = {
		quot: "\"",
		amp: "&",
		lt: "<",
		gt: ">",
		apos: "'"
	};
	const code = Number(name);
	return named[name] ?? (code > 31 && code <= 1114111 ? String.fromCodePoint(code) : whole);
});
/** The quoted label that starts at 'i'. An apostrophe inside a word does not end it. */
function quotedLabel(text, i, base) {
	const closing = QUOTES[text[i]];
	let end = i + 1;
	while (end < text.length) {
		const char = text[end];
		if ((char === closing || closing === "”" && char === "\"") && !((closing === "'" || closing === "’") && /^[\p{L}\p{N}]/u.test(text.slice(end + 1)))) break;
		end += char === "\\" ? 2 : 1;
	}
	const closed = end < text.length;
	const stop = Math.min(text.length, closed ? end + 1 : end);
	return {
		type: "label",
		text: decode(text.slice(i + 1, closed ? end : text.length)),
		closed,
		start: base + i,
		end: base + stop
	};
}
function lexLine(text, base, tokens) {
	const out = [];
	const push = (lexeme) => out.push(lexeme);
	const lastArrow = text.lastIndexOf("-->");
	let i = 0;
	while (i < text.length) {
		const char = text[i];
		if (/\s/.test(char)) {
			i++;
			continue;
		}
		if (text.startsWith("%%", i)) {
			tokens.push({
				kind: "comment",
				start: base + i,
				end: base + text.length
			});
			break;
		}
		if (QUOTES[char]) {
			push(quotedLabel(text, i, base));
			i = out[out.length - 1].end - base;
			continue;
		}
		const word = at(WORD$1, text, i);
		if (word) {
			push({
				type: "word",
				text: word[0],
				start: base + i,
				end: base + i + word[0].length
			});
			i += word[0].length;
			continue;
		}
		if (char === "{" || char === "}") {
			push({
				type: char === "{" ? "open" : "close",
				text: char,
				start: base + i,
				end: base + i + 1
			});
			i++;
			continue;
		}
		if (char === ":") {
			push({
				type: "colon",
				text: char,
				start: base + i,
				end: base + i + 1
			});
			i++;
			if (out.some((lexeme) => lexeme.type === "flow")) {
				const start = i + /^\s*/.exec(text.slice(i))[0].length;
				if (QUOTES[text[start]]) {
					i = start;
					continue;
				}
				const comment = text.indexOf("%%", start);
				const words = (comment < 0 ? text.slice(start) : text.slice(start, comment)).trimEnd();
				if (words) push({
					type: "label",
					text: decode(words),
					closed: true,
					bare: true,
					start: base + start,
					end: base + start + words.length
				});
				if (comment >= 0) tokens.push({
					kind: "comment",
					start: base + comment,
					end: base + text.length
				});
				break;
			}
			continue;
		}
		const labeled = i < lastArrow ? at(LABELED_FLOW, text, i) : null;
		if (labeled) {
			const labelStart = i + labeled[0].indexOf(labeled[1], 2);
			const label = unquote({
				text: labeled[1],
				start: base + labelStart,
				end: base + labelStart + labeled[1].length
			});
			push({
				type: "flow",
				flow: "sequence",
				text: labeled[0],
				start: base + i,
				end: base + i + labeled[0].length,
				label: {
					...label,
					text: decode(label.text)
				}
			});
			i += labeled[0].length;
			continue;
		}
		const operator = OPERATORS.flatMap(([pattern, flow]) => {
			const match = at(pattern, text, i);
			return match ? [{
				text: match[0],
				flow
			}] : [];
		})[0];
		if (operator) {
			const start = i;
			i += operator.text.length;
			const pipe = at(/\s*\|([^|]*)\|/y, text, i);
			let label;
			if (pipe) {
				const from = base + i + pipe[0].indexOf("|") + 1;
				const raw = unquote({
					text: pipe[1].trim(),
					start: from,
					end: from + pipe[1].length
				});
				label = {
					...raw,
					text: decode(raw.text)
				};
				i += pipe[0].length;
			}
			push({
				type: "flow",
				flow: operator.flow,
				text: operator.text,
				start: base + start,
				end: base + i,
				label
			});
			continue;
		}
		const junk = at(/[^\s\w"'{}:]+|./suy, text, i);
		push({
			type: "junk",
			text: junk[0],
			start: base + i,
			end: base + i + junk[0].length
		});
		i += junk[0].length;
	}
	return out;
}
/** Edits between two words. Swapping two neighboring letters counts as one. */
function distance(a, b) {
	const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			row[j] = Math.min(rows[i - 1][j] + 1, row[j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], rows[i - 2][j - 2] + 1);
		}
		rows.push(row);
	}
	return rows[a.length][b.length];
}
/** The candidate closest to 'word', when it is close enough to be a typo. */
function closest(word, candidates) {
	const typed = word.toLowerCase();
	let best;
	let score = Math.max(1, Math.floor(typed.length / 3)) + 1;
	for (const candidate of candidates) {
		const d = distance(typed, candidate.toLowerCase());
		if (d < score) {
			best = candidate;
			score = d;
		}
	}
	return best;
}
var withArticle = (word) => "".concat(/^[aeiou]/.test(word) ? "an" : "a", " ", word);
var oneOf = (words) => words.length < 2 ? words.join("") : "".concat(words.slice(0, -1).join(", "), " or ", words[words.length - 1]);
/** The spaces in this and in generated ids keep them apart from anything an author can write. */
var IMPLICIT_POOL = "no pool";
var MAX_NESTING = 20;
/** Reads the whole text. Never throws: every problem is in 'issues'. */
function parseSource(source) {
	const db = new BpmnDb();
	const issues = [];
	const tokens = [];
	const symbols = [];
	const spans = [];
	const stack = [];
	/** Activities a following, deeper line may attach a boundary event to. */
	let hosts = [];
	/** The same, before the current line closed any of them. */
	let nearby = hosts;
	const declared = /* @__PURE__ */ new Map();
	const counters = /* @__PURE__ */ new Map();
	const boundaries = [];
	/** Groups to look into at the end, when it is clear what they hold. */
	let groupLines = [];
	/** 'id@{ view: ... }' lines, to look into at the end, when it is clear what has contents. */
	const viewLines = [];
	/** 'click id href "..."' lines, to look into at the end, when every id is known. */
	const linkLines = [];
	let flows = 0;
	let headerSeen = false;
	let headerMissing = false;
	let line = 0;
	/** 'indent' of the current line with a tab as eight columns. */
	let wide = 0;
	const unclear = /* @__PURE__ */ new Set();
	const report = (code, message, span, severity = "error", on = line) => issues.push({
		severity,
		code,
		message,
		line: on,
		start: span.start,
		end: span.end
	});
	const paint = (kind, span) => {
		if (span) tokens.push({
			kind,
			start: span.start,
			end: span.end
		});
	};
	const inside = (type) => stack.findLast((context) => context.type === type);
	const close = (context, end) => {
		context.span.end = Math.max(context.span.end, end);
	};
	/** Records an id, or reports the clash and returns false. */
	function claim(space, piece, kind) {
		const key = "".concat(space, "\u0000", piece.text);
		const first = declared.get(key);
		symbols.push({
			name: piece.text,
			kind,
			role: "def",
			start: piece.start,
			end: piece.end
		});
		paint("id", piece);
		if (first !== void 0) {
			report("DUPLICATE_ID", "The id \"".concat(piece.text, "\" is already used on line ", first, ". Ids must be unique."), piece);
			return false;
		}
		declared.set(key, line);
		return true;
	}
	function generatedId(keyword) {
		const n = (counters.get(keyword) ?? 0) + 1;
		counters.set(keyword, n);
		return "".concat(keyword, " ", n);
	}
	function flowStatement(items, span) {
		const colon = items.findIndex((item) => item.type === "colon");
		const chain = colon < 0 ? items : items.slice(0, colon);
		const suffix = colon < 0 ? void 0 : items[colon + 1];
		if (colon >= 0 && !suffix) report("INVALID_FLOW", "Write the label after the colon, for example: g1 --> t1: \"yes\".", items[colon]);
		if (suffix?.type === "label") paint("label", suffix);
		if (chain.length < 2 || chain[0].type === "flow") {
			report("INVALID_FLOW", flowAdvice(chain, chain[0]), chain[0] ?? items[0]);
			return;
		}
		if (suffix?.type === "label") {
			const rest = items.slice(colon + 2);
			if (!suffix.closed) report("UNTERMINATED_LABEL", "This label has no closing quote.", suffix);
			else if (suffix.bare && ARROW.test(suffix.text) || rest.some((item) => item.type === "flow")) report("INVALID_FLOW", "A label ends its flow. Write the next flow on a new line.".concat(suffix.bare ? " If the arrow is part of the label, put the label in double quotes." : ""), rest[0] ?? suffix);
			else if (rest.length) {
				const extra = {
					start: rest[0].start,
					end: rest[rest.length - 1].end
				};
				report("UNEXPECTED_TEXT", "Unexpected text after this label: ".concat(source.slice(extra.start, extra.end)), extra);
			}
		}
		const hops = [];
		for (let i = 1; i < chain.length; i += 2) {
			const [from, op, to] = [
				chain[i - 1],
				chain[i],
				chain[i + 1]
			];
			if (from?.type !== "word" || op.type !== "flow" || to?.type !== "word") {
				const wrong = op.type !== "flow" ? op : from?.type !== "word" ? from : to ?? op;
				report("INVALID_FLOW", flowAdvice(chain, wrong), wrong ?? span);
				return;
			}
			hops.push({
				from,
				op,
				to
			});
		}
		hops.forEach(({ from, op, to }, index) => {
			for (const end of index ? [to] : [from, to]) {
				paint("id", end);
				symbols.push({
					name: end.text,
					kind: "node",
					role: "ref",
					start: end.start,
					end: end.end
				});
			}
			paint("operator", op);
			const last = index === hops.length - 1;
			if (last && op.label?.text && suffix?.type === "label" && suffix.text) report("INVALID_FLOW", "This flow has two labels. Keep one.", suffix);
			const label = op.label?.text || (last && suffix?.type === "label" ? suffix.text : void 0);
			const kind = op.flow === "directed" ? "association" : op.flow === "sequence" && label ? "conditional" : op.flow;
			if (kind === "message" && stack.some((context) => context.braces)) {
				report("MESSAGE_FLOW_INSIDE_BLOCK", "Message flows (~~>) must be declared at the top level, not inside a pool or lane block.", op);
				return;
			}
			const flow = {
				id: "f".concat(++flows),
				source: from.text,
				target: to.text,
				kind,
				sourceLine: line
			};
			if (label) flow.label = label;
			if (op.flow === "directed") flow.directed = true;
			db.addFlow(flow);
			spans.push({
				id: flow.id,
				type: flow.kind,
				start: span.start,
				end: span.end
			});
		});
	}
	function flowAdvice(chain, wrong) {
		const before = wrong && chain[chain.indexOf(wrong) - 1];
		if (before?.type === "word" && /^[[({]/.test(wrong.text)) return "Declare ".concat(before.text, " on its own line, for example: task ", before.text, " \"Label\". Then connect the ids.");
		if (wrong?.type === "label") return "Flows connect ids, not labels. Declare the element first, then use its id here.";
		if (wrong?.type === "junk") return "\"".concat(wrong.text, "\" is not a flow operator. Use --> for sequence, ==> for default, ~~> for message or --- for association.");
		if (wrong?.type === "flow") return "This flow has no ".concat(chain[0] === wrong ? "source" : "target", ". Write: source --> target.");
		if (wrong?.type === "word") return "Write one flow per arrow: source --> target.";
		return "Write a flow as: source --> target, with an optional label: source --> target: \"label\".";
	}
	/** The words of a title or description line from 'start', without a comment at its end. */
	const nameOf = (body, start, span) => {
		const value = body.slice(start);
		const comment = value.search(/(?<!\S)%%/);
		const words = (comment < 0 ? value : value.slice(0, comment)).trimEnd();
		if (words) paint("text", {
			start: span.start + start,
			end: span.start + start + words.length
		});
		if (comment >= 0) paint("comment", {
			start: span.start + start + comment,
			end: span.end
		});
		return words;
	};
	/** A second title or description replaces the first, which the author should know. */
	function once(name, at) {
		const first = declared.get("line\u0000".concat(name));
		if (first !== void 0) report("REPEATED_LINE", "This replaces the ".concat(name, " on line ", first, "."), at, "warning");
		declared.set("line\u0000".concat(name), line);
	}
	/** Says so when tabs and spaces are mixed in a way that leaves open what a line belongs to. */
	function checkDepth(indent, outer, what, at) {
		if (!outer || outer.indent < indent === outer.wide < wide || unclear.has(outer.line)) return;
		unclear.add(outer.line);
		report("MIXED_INDENT", "Tabs and spaces are mixed, so it is not clear whether this belongs to the ".concat(what, " on line ", outer.line, ". Indent both lines the same way."), at);
	}
	function openBlock(type, id, indent, braces, span, open, word = type) {
		if (stack.length === MAX_NESTING) report("NESTED_TOO_DEEP", "Blocks are nested more than ".concat(MAX_NESTING, " deep. Give the inner process a diagram of its own."), open);
		stack.push({
			type,
			word,
			id,
			indent,
			wide,
			braces,
			line,
			open,
			span
		});
	}
	function declaration(items, indent, span) {
		let rest = items;
		let keyword = rest[0];
		let subtype;
		if (rest[1]?.type === "word" && rest[1].text === "task" && taskType(keyword.text)) {
			subtype = keyword;
			keyword = rest[1];
			rest = rest.slice(2);
		} else {
			rest = rest.slice(1);
			if (rest[0]?.type === "colon") {
				if (rest[1]?.type !== "word") {
					report("UNKNOWN_SUBTYPE", "Write a type after the colon, for example: ".concat(keyword.text === "task" ? "task:user" : "start:timer", "."), rest[0]);
					return;
				}
				subtype = rest[1];
				rest = rest.slice(2);
			}
		}
		const declares = lookup(keyword.text);
		paint("keyword", keyword);
		if (subtype) paint("type", subtype);
		if ("kind" in declares && declares.kind === "event" && !subtype && rest[0]?.type === "word") {
			const word = rest[0].text;
			if (Object.hasOwn(EVENT_TRIGGERS, word) || word === "none") {
				if (rest[1]?.type === "word" && rest[1].text !== "on") {
					paint("type", rest[0]);
					subtype = rest[0];
					rest = rest.slice(1);
				} else if (rest[1]?.type === "label") report("TRIGGER_READ_AS_ID", "\"".concat(word, "\" is read as this event's id. To give it a ", word, " trigger, write ", keyword.text, ":", word, " followed by an id."), rest[0], "warning");
			}
		}
		let id;
		if (rest[0]?.type === "word" && !(rest[0].text === "on" && rest[1]?.type === "word")) {
			id = rest[0];
			rest = rest.slice(1);
		}
		let label;
		if (rest[0]?.type === "label") {
			label = rest[0];
			paint("label", rest[0]);
			if (!rest[0].closed) report("UNTERMINATED_LABEL", "This label has no closing quote.", rest[0]);
			rest = rest.slice(1);
		}
		let host;
		const boundary = "kind" in declares && declares.kind === "event" && declares.at === "boundary";
		if (boundary && rest[0]?.type === "word" && rest[0].text === "on" && rest[1]?.type === "word") {
			paint("keyword", rest[0]);
			host = rest[1];
			rest = rest.slice(2);
			if (!label && rest[0]?.type === "label") {
				label = rest[0];
				paint("label", rest[0]);
				rest = rest.slice(1);
			}
		}
		const nonInterrupting = boundary && rest[0]?.type === "word" && rest[0].text === "non-interrupting";
		if (nonInterrupting) {
			paint("keyword", rest[0]);
			rest = rest.slice(1);
		}
		let markers = [];
		if ("kind" in declares && isActivity(declares)) {
			const words = rest.findIndex((item) => item.type !== "word");
			const run = words < 0 ? rest : rest.slice(0, words);
			if (run.every((item) => ACTIVITY_MARKERS.includes(item.text))) {
				markers = run;
				markers.forEach((item) => paint("keyword", item));
				rest = rest.slice(run.length);
				if (markers.length && !label && rest[0]?.type === "label") {
					label = rest[0];
					paint("label", rest[0]);
					rest = rest.slice(1);
				}
			}
		}
		const brace = rest[0]?.type === "open" ? rest[0] : void 0;
		if (brace) {
			paint("brace", brace);
			rest = rest.slice(1);
		}
		const closed = brace && rest[0]?.type === "close" ? rest[0] : void 0;
		if (closed) {
			paint("brace", closed);
			rest = rest.slice(1);
		}
		if (rest.length) {
			const extra = {
				start: rest[0].start,
				end: rest[rest.length - 1].end
			};
			const words = source.slice(extra.start, extra.end);
			paint("invalid", extra);
			const spaced = !label && id ? rest.findIndex((item) => item.type !== "word") : -1;
			report("UNEXPECTED_TEXT", boundary && /^non\W?interrupting$/i.test(words) ? "Write it as one word: non-interrupting." : spaced > 0 && rest[spaced].type === "label" ? "An id is one word: ".concat(keyword.text, " ", [id, ...rest.slice(0, spaced)].map((word) => word.text).join("_"), " ", source.slice(rest[spaced].start, extra.end)) : !label && rest[0].type === "word" ? "Put the label in double quotes: ".concat(keyword.text, id ? " ".concat(id.text) : "", " \"", words, "\".") : "Unexpected text after this statement: ".concat(words), extra);
		}
		if ("block" in declares) {
			if (subtype) report("UNKNOWN_SUBTYPE", "A ".concat(keyword.text, " has no types."), subtype);
			container(declares.block, id, label, indent, brace, closed, keyword, span);
			return;
		}
		element(declares, keyword, subtype, id, label, host, nonInterrupting, markers, indent, brace, closed, span);
	}
	function container(type, id, label, indent, brace, closed, keyword, span) {
		let pool = inside("pool");
		let implicit = false;
		const holder = type === "lane" ? stack.findLast((context) => context.type !== "group") : void 0;
		const parent = holder?.type === "subprocess" ? holder : void 0;
		if (parent) pool = void 0;
		else if (type === "pool" && stack.length) report("NESTED_POOL", "A pool cannot be nested inside another block. Pools must be at the top level.", keyword);
		else if (type === "lane") {
			if (inside("lane")) report("NESTED_LANE", "Nested lanes are not supported. Lanes are one level deep.", keyword);
			else if (!pool) {
				if (brace) report("LANE_OUTSIDE_POOL", "A lane must be inside a pool block or a sub-process: pool p1 \"Name\" { lane l1 \"Role\" { ... } }.", keyword);
				else implicit = true;
			}
		}
		const around = type === "lane" ? stack.at(-1) : void 0;
		if (around?.type === "group" && (parent || (pool || implicit) && !inside("lane")) && db.getGroups().some((group) => group.id === around.id)) report("LANE_IN_GROUP", "A group holds elements, not lanes. This lane is drawn outside the group, and the frame goes around what stands in the lane. To group elements of one lane, put the group inside the lane.", keyword, "warning");
		const name = id?.text ?? generatedId(type);
		const text = label?.text ?? id?.text ?? "";
		if (type === "group") {
			const outer = stack.findLast((context) => context.type === "group" || context.type === "subprocess");
			if (outer?.type === "group") {
				report("NESTED_GROUP", "A group cannot hold another group. Close the first one before this one.", keyword);
				groupLines = groupLines.filter((group) => group.id !== outer.id);
			} else groupLines.push({
				id: name,
				at: keyword,
				line
			});
		}
		if (id) claim(type === "lane" ? "lane:".concat(parent ? "inside ".concat(parent.id) : pool?.id ?? IMPLICIT_POOL) : type === "pool" ? "pool" : "node", id, type);
		const block = {
			id: name,
			type,
			start: span.start,
			end: closed?.end ?? span.end
		};
		spans.push(block);
		if (type === "pool") db.addPool({
			id: name,
			label: text,
			laneIds: [],
			sourceLine: line
		});
		else if (type === "group") db.addGroup({
			id: name,
			label: text,
			parentId: inside("subprocess")?.id,
			sourceLine: line
		});
		else if (parent) db.addLane({
			id: name,
			label: text,
			poolId: inside("pool")?.id ?? "",
			parentId: parent.id,
			sourceLine: line
		});
		else {
			if (implicit && !db.getPools().some((p) => p.implicit)) db.addPool({
				id: IMPLICIT_POOL,
				label: "",
				laneIds: [],
				implicit: true,
				sourceLine: line
			});
			const poolId = pool?.id ?? IMPLICIT_POOL;
			db.addLane({
				id: name,
				label: text,
				poolId,
				sourceLine: line
			});
			db.getPools().find((p) => p.id === poolId)?.laneIds.push(name);
		}
		if (!closed) openBlock(type, name, indent, !!brace, block, brace ?? keyword);
	}
	function element(declares, keyword, subtype, id, label, host, nonInterrupting, markers, indent, brace, closed, span) {
		const name = id?.text ?? generatedId(keyword.text);
		if (id && !claim("node", id, "node")) return;
		if (id && lookup(id.text)) report("KEYWORD_AS_ID", "\"".concat(id.text, "\" is a keyword, and here it is read as this element's id. Give the element an id of its own, for example ", id.text, "1."), id, "warning");
		if (!id) declared.set("node\u0000".concat(name), line);
		const pool = inside("pool");
		const lane = inside("lane");
		const laneParent = lane && stack.slice(0, stack.indexOf(lane)).findLast((context) => context.type !== "group");
		const laneParentId = laneParent?.type === "subprocess" ? laneParent.id : void 0;
		const poolLane = stack.slice(0, stack.findIndex((context) => context.type === "subprocess") >>> 0).some((context) => context.type === "lane");
		const node = {
			id: name,
			kind: declares.kind,
			subtype: void 0,
			position: void 0,
			label: label?.text ?? (declares.kind === "event" || declares.kind === "gateway" ? "" : id?.text ?? ""),
			laneId: lane?.id,
			poolId: pool?.id ?? (poolLane ? IMPLICIT_POOL : void 0),
			sourceLine: line
		};
		if (laneParentId !== void 0) node.laneParentId = laneParentId;
		const parent = inside("subprocess");
		const group = inside("group");
		if (parent) node.parentId = parent.id;
		if (group) node.groupId = group.id;
		if (declares.kind === "event") {
			node.position = declares.at === "throw" || declares.at === "boundary" ? "intermediate" : declares.at;
			if (declares.at === "throw") node.throwing = true;
			if (subtype && subtype.text !== "none") node.subtype = trigger(subtype, declares.at);
			if (declares.at === "boundary") {
				if (nonInterrupting) node.nonInterrupting = true;
				if (nonInterrupting && ALWAYS_SOLID.has(node.subtype ?? "")) report("TRIGGER_NOT_ALLOWED", "BPMN has no non-interrupting ".concat(node.subtype, " event. Remove non-interrupting."), subtype);
				boundaries.push({
					node,
					host,
					line,
					at: keyword
				});
				node.attachedTo = host?.text ?? hosts.findLast((candidate) => candidate.indent < indent)?.id;
				if (!host) nearby.forEach((candidate) => checkDepth(indent, candidate, "activity", keyword));
				if (host) {
					paint("id", host);
					symbols.push({
						name: host.text,
						kind: "node",
						role: "ref",
						start: host.start,
						end: host.end
					});
				}
			}
		} else if (declares.kind === "task") {
			if (subtype) {
				node.subtype = taskType(subtype.text);
				if (!node.subtype) {
					const guess = closest(subtype.text, TASK_TYPES);
					report("UNKNOWN_SUBTYPE", "There is no \"".concat(subtype.text, "\" task. ", guess ? "Did you mean task:".concat(guess, "?") : "Use ".concat(oneOf(TASK_TYPES), ".")), subtype);
				}
			}
		} else if (declares.kind === "call") {
			if (subtype) {
				const type = subtype.text === "task" ? "task" : taskType(subtype.text);
				if (GLOBAL_TASK_TYPES.includes(type ?? "")) node.subtype = type;
				else report("UNKNOWN_SUBTYPE", "A call runs a process, or one of these tasks: ".concat(oneOf(GLOBAL_TASK_TYPES), ". BPMN has no global \"", subtype.text, "\" task."), subtype);
			}
		} else {
			node.subtype = declares.subtype;
			if (subtype) {
				if (declares.kind === "data" && DATA_ROLES.includes(subtype.text)) node.subtype = subtype.text;
				else report("UNKNOWN_SUBTYPE", declares.kind === "data" ? "There is no \"".concat(subtype.text, "\" data object. Use ", oneOf(DATA_ROLES), ".") : "\"".concat(keyword.text, "\" has no \"", subtype.text, "\" type."), subtype);
			}
		}
		for (const marker of markers) if (marker.text === "compensation") node.compensation = true;
		else if (!node.repeat) node.repeat = marker.text;
		else report("UNEXPECTED_TEXT", "An activity repeats in one way. Keep ".concat(node.repeat, " or ", marker.text, "."), marker);
		db.addNode(node);
		const block = {
			id: name,
			type: node.kind,
			start: span.start,
			end: closed?.end ?? span.end
		};
		spans.push(block);
		if (isActivity(node)) hosts.push({
			id: name,
			line,
			indent,
			wide
		});
		if (node.kind === "subprocess" || node.kind === "call" && !node.subtype) {
			if (!closed) openBlock("subprocess", name, indent, !!brace, block, brace ?? keyword, keyword.text);
		} else if (brace) {
			report("UNEXPECTED_TEXT", node.kind === "call" ? "A task has no contents. Remove { after this call, or write call without :".concat(node.subtype, ".") : "Only pool, lane, group, subprocess and call can open a block. Remove { after this ".concat(keyword.text, "."), brace);
			if (!closed) openBlock("group", name, indent, true, block, brace);
		}
	}
	function trigger(word, position) {
		if (!Object.hasOwn(EVENT_TRIGGERS, word.text)) {
			const guess = closest(word.text, Object.keys(EVENT_TRIGGERS));
			report("UNKNOWN_SUBTYPE", "There is no \"".concat(word.text, "\" event. ", guess ? "Did you mean ".concat(guess, "?") : "Use ".concat(oneOf(Object.keys(EVENT_TRIGGERS).filter((name) => EVENT_TRIGGERS[name].includes(position))), ".")), word);
			return;
		}
		const allowed = EVENT_TRIGGERS[word.text];
		if (!allowed.includes(position)) {
			report("TRIGGER_NOT_ALLOWED", "BPMN does not draw ".concat(withArticle(word.text), " trigger on ", withArticle(position), " event. It belongs on: ", allowed.join(", "), "."), word);
			return;
		}
		return word.text;
	}
	/** 'id@{ view: collapsed }', the statement that folds a subgraph in Mermaid's flowcharts. True when the line was one. */
	function viewStatement(body, span) {
		const found = VIEW.exec(body);
		if (!found) return false;
		const [, id, data, rest] = found;
		const at = {
			text: id,
			start: span.start,
			end: span.start + id.length
		};
		const end = at.end + data.length;
		const comment = /^\s*%%/.exec(rest);
		if (comment) paint("comment", {
			start: end + comment[0].length - 2,
			end: span.end
		});
		const view = /^@\{\s*(["']?)view\1\s*:\s*(["']?)(collapsed|expanded)\2\s*\}$/.exec(data)?.[3];
		if (!view || rest.trim() && !comment) {
			paint("invalid", span);
			report("INVALID_VIEW", "Write one of these on a line of its own: ".concat(id, "@{ view: collapsed } or ", id, "@{ view: expanded }."), span);
			return true;
		}
		paint("id", at);
		paint("keyword", {
			start: at.end,
			end
		});
		symbols.push({
			name: id,
			kind: "node",
			role: "ref",
			start: at.start,
			end: at.end
		});
		spans.push({
			id: "".concat(id, "@", line),
			type: "view",
			start: span.start,
			end
		});
		viewLines.push({
			id,
			view,
			at,
			line
		});
		return true;
	}
	/** 'click id href "address" "what is there" _blank', as in Mermaid's flowcharts. 'click --> x' is a flow. */
	function clickStatement(body, span) {
		const lead = /^click(?:\s+|$)/.exec(body);
		if (!lead || OPERATORS.some(([pattern]) => at(pattern, body, lead[0].length)) || at(LABELED_FLOW, body, lead[0].length)) return false;
		const marks = [];
		let i = lead[0].length;
		/** Goes on behind 'length' characters and the spaces after them, and says where they were. */
		const take = (length, kind) => {
			const piece = {
				text: body.slice(i, i + length),
				start: span.start + i,
				end: span.start + i + length
			};
			if (kind) marks.push({
				kind,
				start: piece.start,
				end: piece.end
			});
			i += length;
			i += /^\s*/.exec(body.slice(i))[0].length;
			return piece;
		};
		const quoted = () => {
			if (!QUOTES[body[i]]) return void 0;
			const label = quotedLabel(body, i, span.start);
			take(label.end - label.start, "label");
			return label.closed ? label : void 0;
		};
		const word = at(WORD$1, body, i);
		const id = word ? take(word[0].length, "id") : void 0;
		if (id && /^href(?=[\s"'\u201c\u201d]|$)/.test(body.slice(i))) take(4, "keyword");
		const address = id && quoted();
		const said = address && QUOTES[body[i]];
		const tip = said ? quoted() : void 0;
		const target = address && LINK_TARGETS.find((name) => at(new RegExp("".concat(name, "(?=\\s|%%|$)"), "y"), body, i));
		if (target) take(target.length, "keyword");
		if (!address || said && !tip || i < body.length && !body.startsWith("%%", i)) {
			paint("invalid", span);
			report("INVALID_LINK", "Write the address and what is there in double quotes, on a line of its own: click ".concat(id?.text ?? "t1", " href \"stories.md#", id?.text ?? "t1", "\" \"Why this step\"."), span);
			return true;
		}
		tokens.push({
			kind: "keyword",
			start: span.start,
			end: span.start + 5
		}, ...marks);
		if (i < body.length) paint("comment", {
			start: span.start + i,
			end: span.end
		});
		symbols.push({
			name: id.text,
			kind: "node",
			role: "ref",
			start: id.start,
			end: id.end
		});
		spans.push({
			id: "".concat(id.text, "@", line),
			type: "click",
			start: span.start,
			end: marks[marks.length - 1].end
		});
		const href = safeHref(source.slice(address.start + 1, address.end - 1));
		if (href === void 0) report("LINK_REFUSED", "This address is left out. A link can be a web address (https, http), a mailto address or a relative one.", address, "warning");
		linkLines.push({
			id: id.text,
			at: id,
			line,
			...href === void 0 ? {} : { link: {
				href,
				...tip?.text.trim() ? { tip: tip.text.trim() } : {},
				...target ? { target } : {}
			} }
		});
		return true;
	}
	function unknown(items, span) {
		paint("invalid", {
			start: span.start,
			end: items[items.length - 1].end
		});
		const first = items[0];
		const second = items[1];
		if (first.type === "word" && /^[[({]/.test(second?.text ?? "")) {
			report("UNKNOWN_STATEMENT", "Declare the element with a keyword and a quoted label, for example: task ".concat(first.text, " \"Label\"."), span);
			return;
		}
		if (first.type === "word" && second?.type === "junk" && items[2]) {
			report("INVALID_FLOW", "\"".concat(second.text, "\" is not a flow operator. Use --> for sequence, ==> for default, ~~> for message or --- for association."), second);
			return;
		}
		const lower = first.text.toLowerCase();
		const guess = lookup(lower) ? lower : HINTS[lower] ?? closest(first.text, [...Object.keys(KEYWORDS), "click"]);
		report("UNKNOWN_STATEMENT", first.type === "word" ? "\"".concat(first.text, "\" is not a process-map keyword.", guess ? " Did you mean ".concat(guess, "?") : "") : "This line is not a process-map statement: ".concat(span.text), first.type === "word" ? first : span);
	}
	let skipTo;
	let frontTitle = "";
	let description;
	for (const { 0: whole, 1: raw, index: base } of source.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
		if (!whole && base === source.length && base > 0 && !/[\r\n]/.test(source[base - 1])) break;
		line++;
		let text = raw;
		/** Leaves out the start of the line, so what follows on it is still read. */
		const skip = (to) => {
			text = " ".repeat(to) + raw.slice(to);
		};
		if (skipTo === FRONT_MATTER_END) {
			if (/^title:\s/.test(raw)) {
				const value = raw.slice(6).trim();
				const quoted = /^"([^"]*)"|^'([^']*)'/.exec(value);
				frontTitle = quoted ? quoted[1] ?? quoted[2] : value.split(/\s#/, 1)[0].trimEnd();
			}
			if (FRONT_MATTER_END.test(raw.trim())) skipTo = void 0;
			continue;
		}
		if (skipTo) {
			const end = raw.indexOf("}%%");
			if (end < 0) continue;
			skipTo = void 0;
			skip(end + 3);
		}
		if (description) {
			const end = raw.indexOf("}");
			const from = raw.length - raw.trimStart().length;
			const to = end < 0 ? raw.trimEnd().length : end + 1;
			if (to > from) paint("text", {
				start: base + from,
				end: base + to
			});
			if (end < 0) {
				description.lines.push(raw.trim());
				continue;
			}
			description.lines.push(raw.slice(0, end).trim());
			db.setAccDescription(decode(description.lines.filter(Boolean).join("\n")));
			description = void 0;
			skip(end + 1);
		}
		for (let open = /^\s*%%\{/.exec(text); open; open = /^\s*%%\{/.exec(text)) {
			const start = open[0].length - 3;
			const end = raw.indexOf("}%%", start);
			paint("comment", {
				start: base + start,
				end: base + (end < 0 ? raw.trimEnd().length : end + 3)
			});
			if (end < 0) {
				const [close, next] = [source.indexOf("}%%", base + raw.length), source.indexOf("%%{", base + raw.length)];
				if (close >= 0 && (next < 0 || close < next)) skipTo = DIRECTIVE_END;
				else report("UNCLOSED_DIRECTIVE", "This %%{ is never closed with }%%. This line is skipped, and the lines after it are read as usual.", {
					start: base + start,
					end: base + raw.trimEnd().length
				}, "warning");
			}
			skip(end < 0 ? raw.length : end + 3);
		}
		const body = text.trim();
		const indent = text.length - text.trimStart().length;
		wide = 0;
		for (const char of text.slice(0, indent)) wide += char === "	" ? 8 - wide % 8 : 1;
		const span = {
			text: body,
			start: base + indent,
			end: base + indent + body.length
		};
		if (!body) continue;
		if (!headerSeen && body === "---") {
			skipTo = FRONT_MATTER_END;
			continue;
		}
		if (body.startsWith("%%")) {
			paint("comment", span);
			continue;
		}
		if (!headerSeen) {
			headerSeen = true;
			const header = HEADER.exec(body);
			if (header) {
				paint("keyword", {
					start: span.start,
					end: span.start + header[1].length
				});
				if (header[1] === "bpmn-beta") report("OLD_KEYWORD", "Start the diagram with process-map, which draws the same. The word bpmn-beta is proposed for Mermaid's own BPMN diagram.", {
					start: span.start,
					end: span.start + 9
				}, "warning");
				if (header[2] && header[2] !== "LR") report("DIRECTION_IGNORED", "Only left to right is drawn. ".concat(header[2], " is ignored."), span, "warning");
				continue;
			}
			headerMissing = true;
			report("MISSING_HEADER", "The first line must be process-map.", span);
			if (/^bpmn\b/i.test(body)) continue;
		} else if (HEADER.test(body)) {
			report("REPEATED_LINE", "The diagram has already started, so this line is ignored. Put a second diagram in a file of its own.", span, "warning");
			continue;
		}
		const directive = /^(accTitle|accDescr)\s*:\s*/.exec(body);
		if (directive) {
			const [prefix, name] = directive;
			paint("keyword", {
				start: span.start,
				end: span.start + name.length
			});
			once(name, span);
			const words = decode(nameOf(body, prefix.length, span));
			if (name === "accTitle") db.setAccTitle(words);
			else db.setAccDescription(words);
			continue;
		}
		const block = /^accDescr\s*\{\s*(.*)$/s.exec(body);
		if (block) {
			paint("keyword", {
				start: span.start,
				end: span.start + 8
			});
			once("accDescr", span);
			const end = block[1].indexOf("}");
			if (end < 0) {
				description = {
					lines: [block[1]],
					start: span.start,
					line
				};
				continue;
			}
			db.setAccDescription(decode(block[1].slice(0, end).trim()));
			const rest = block[1].slice(end + 1).trim();
			if (rest && !rest.startsWith("%%")) report("UNEXPECTED_TEXT", "Unexpected text after this statement: ".concat(rest), {
				start: span.end - rest.length,
				end: span.end
			});
			continue;
		}
		const title = /^title(?:\s*:\s*|\s+|$)/.exec(body);
		if (title && !OPERATORS.some(([pattern]) => at(pattern, body, title[0].length)) && !at(LABELED_FLOW, body, title[0].length)) {
			paint("keyword", {
				start: span.start,
				end: span.start + 5
			});
			once("title", span);
			db.setDiagramTitle(decode(unquote({
				...span,
				text: nameOf(body, title[0].length, span)
			}).text));
			continue;
		}
		if (viewStatement(body, span) || clickStatement(body, span)) continue;
		const items = lexLine(text, base, tokens);
		if (!items.length) continue;
		const first = items[0];
		if (first.type === "open" && items.length === 1) {
			const top = stack[stack.length - 1];
			paint("brace", first);
			if (top && !top.braces) {
				top.braces = true;
				top.open = first;
			} else report("UNEXPECTED_TEXT", "This { does not follow a pool, lane, group, subprocess or call.", first);
			continue;
		}
		for (const context of stack) if (!context.braces) checkDepth(indent, context, context.word, first);
		while (stack.length && !stack[stack.length - 1].braces && indent <= stack[stack.length - 1].indent) stack.pop();
		nearby = hosts;
		hosts = hosts.filter((host) => host.indent < indent);
		for (const context of stack) if (!context.braces) close(context, span.end);
		if (first.type === "close") {
			while (stack.length && !stack[stack.length - 1].braces) stack.pop();
			paint("brace", first);
			const context = stack.pop();
			if (context) close(context, first.end);
			else report("UNEXPECTED_CLOSE_BRACE", "unexpected } because no block is open.", first);
			if (items.length > 1) report("UNEXPECTED_TEXT", "Put } on a line of its own.", {
				start: items[1].start,
				end: items[items.length - 1].end
			});
			continue;
		}
		if (items.some((item) => item.type === "flow")) {
			if (first.type === "word" && lookup(first.text) && items[1]?.type !== "flow") {
				paint("invalid", {
					start: span.start,
					end: items[items.length - 1].end
				});
				report("INVALID_FLOW", "Declare elements on their own lines, then connect their ids.", span);
			} else flowStatement(items, span);
			continue;
		}
		if (first.type === "word" && (lookup(first.text) || taskType(first.text) && items[1]?.text === "task")) {
			declaration(items, indent, span);
			continue;
		}
		if (!headerMissing || line > 1) unknown(items, span);
	}
	if (frontTitle) db.setDiagramTitle(frontTitle);
	for (const context of stack) if (context.braces) report("UNCLOSED_BLOCK", "This ".concat(context.word, " is never closed. Add } on its own line after its last element."), context.open, "error", context.line);
	if (description) report("UNCLOSED_BLOCK", "accDescr { is never closed. Add } after the description.", {
		start: description.start,
		end: description.start + 8
	}, "error", description.line);
	if (!headerSeen && source.trim()) report("MISSING_HEADER", "The first line must be process-map.", {
		start: 0,
		end: 0
	}, "error", 1);
	const activities = new Map(db.getNodes().map((node) => [node.id, node]));
	for (const { node, host, line: on, at: where } of boundaries) {
		const target = node.attachedTo === void 0 ? void 0 : activities.get(node.attachedTo);
		if (target && isActivity(target)) {
			Object.assign(node, {
				laneId: target.laneId,
				poolId: target.poolId,
				parentId: target.parentId
			});
			if (node.laneParentId !== target.laneParentId) node.laneParentId = target.laneParentId;
			if (node.groupId !== target.groupId) node.groupId = target.groupId;
			continue;
		}
		report("BOUNDARY_WITHOUT_HOST", host ? "\"".concat(host.text, "\" is not a task, subprocess or call. A boundary event attaches to an activity.") : "A boundary event needs an activity to sit on: boundary:timer ".concat(node.id, " on t1 \"2 days\"."), host ?? where, "error", on);
		node.attachedTo = void 0;
	}
	for (const { id, at, line: on } of groupLines) if (!db.getNodes().some((node) => node.groupId === id)) report("EMPTY_GROUP", "This group has no elements, so nothing is drawn for it.", at, "warning", on);
	for (const { parentId } of [...db.getNodes(), ...db.getLanes()]) {
		const parent = parentId === void 0 ? void 0 : activities.get(parentId);
		if (parent) parent.expanded = true;
	}
	for (const { id, view, at, line: on } of viewLines) {
		const node = activities.get(id);
		if (node?.expanded) db.setView(id, view);
		else if (node && isActivity(node)) report("NOTHING_TO_FOLD", "\"".concat(id, "\" has no contents, so there is nothing to ", view === "collapsed" ? "fold" : "open", ". Only a subprocess or call with a { } block has."), at, "warning", on);
		else {
			const guess = closest(id, db.getNodes().filter((entry) => entry.expanded).map((entry) => entry.id));
			report("INVALID_VIEW", "\"".concat(id, "\" is not the id of a subprocess or call.", guess ? " Did you mean ".concat(guess, "?") : ""), at, "error", on);
		}
	}
	const linked = /* @__PURE__ */ new Map();
	for (const { id, link, at, line: on } of linkLines) {
		const node = activities.get(id);
		if (!node || !isStep(node)) {
			const guess = closest(id, db.getNodes().filter(isStep).map((entry) => entry.id));
			report("INVALID_LINK", "\"".concat(id, "\" is not the id of an event, an activity or a gateway, so it cannot have a link.", !node && guess ? " Did you mean ".concat(guess, "?") : ""), at, "error", on);
			continue;
		}
		const first = linked.get(id);
		if (first !== void 0) report("REPEATED_LINE", "This replaces the link of ".concat(id, " on line ", first, "."), at, "warning", on);
		linked.set(id, on);
		if (link) node.link = link;
		else delete node.link;
	}
	issues.sort((a, b) => a.start - b.start);
	tokens.sort((a, b) => a.start - b.start);
	return {
		db,
		issues,
		tokens,
		symbols,
		spans
	};
}
function taskType(word) {
	const name = TASK_ALIASES[word.toLowerCase()] ?? word;
	return TASK_TYPES.includes(name) ? name : void 0;
}
// app/src/lib/bpmn-validate.ts
/** Codes that are advice on style. The diagram is correct BPMN without following them. */
var STYLE_ADVICE = /* @__PURE__ */ new Set(["ORPHAN_NODE", "UNBALANCED_GATEWAY"]);
/** The flow kinds that form the primary process sequence. Message flows cross
*  pool boundaries by design and are excluded from connectivity and pool checks. */
var SEQUENCE_KINDS = /* @__PURE__ */ new Set([
	"sequence",
	"conditional",
	"default"
]);
/**
* UNDEFINED_NODE_REF
*
* A flow whose source or target ID does not correspond to any declared node.
* The renderer cannot draw an arrow to a ghost element, producing a broken
* diagram silently. The parser accepts these because flow lines are parsed
* independently of node declarations.
*/
var ruleUndefinedNodeRef = (db) => {
	const nodeIds = new Set(db.getNodes().map((n) => n.id));
	const poolIds = new Set(db.getPools().filter((pool) => !pool.implicit).map((pool) => pool.id));
	const errors = [];
	for (const flow of db.getFlows()) {
		const known = (id) => nodeIds.has(id) || flow.kind === "message" && poolIds.has(id);
		for (const [role, id] of [["source", flow.source], ["target", flow.target]]) {
			if (known(id)) continue;
			errors.push({
				code: "UNDEFINED_NODE_REF",
				message: "Flow references undefined ".concat(role, " node \"", id, "\". Check that every node ID in a flow line is declared before use."),
				flowId: flow.id,
				missingId: id,
				line: flow.sourceLine
			});
		}
	}
	return errors;
};
/**
* ORPHAN_NODE
*
* An element that no connector touches floats beside the process, and a reader
* cannot tell what it belongs to. Every kind of connector counts: a participant
* that is drawn as one task and its messages is a normal picture. A note may stand
* on its own (BPMN 2.0.2, 8.4.1).
*
* Note: a start event with no incoming flows is normal (start events have no
* predecessors). Likewise, an end event with no outgoing flows is normal. A
* node is flagged only when BOTH incoming and outgoing counts are zero.
*/
var ruleOrphanNode = (db) => {
	const connected = new Set(db.getFlows().flatMap((f) => [f.source, f.target]));
	return db.getNodes().filter((n) => n.kind !== "note" && n.attachedTo === void 0 && !connected.has(n.id)).map((n) => ({
		code: "ORPHAN_NODE",
		message: "Node \"".concat(n.label || n.id, "\" (", n.kind, ") has no incoming or outgoing flows and is disconnected from the process. Connect it to the flow or remove it."),
		nodeId: n.id,
		line: n.sourceLine
	}));
};
/**
* CROSS_POOL_SEQUENCE_FLOW
*
* A sequence, conditional, or default flow that connects nodes in different
* pools violates BPMN 2.0 semantics. Cross-pool communication must use message
* flows (~~>). Using a sequence flow across pool boundaries is a common
* authoring error that produces a structurally incorrect model.
*
* Nodes outside every pool belong to a process of their own, whose pool is not
* drawn, so a flow between them and a pool counts too.
*/
var ruleCrossPoolSequenceFlow = (db) => {
	const nodeById = new Map(db.getNodes().map((n) => [n.id, n]));
	const errors = [];
	for (const flow of db.getFlows()) {
		if (!SEQUENCE_KINDS.has(flow.kind)) continue;
		const src = nodeById.get(flow.source);
		const tgt = nodeById.get(flow.target);
		if (!src || !tgt || src.poolId === tgt.poolId) continue;
		const place = ({ poolId }) => poolId === void 0 ? "outside every pool" : "pool \"".concat(poolId, "\"");
		errors.push({
			code: "CROSS_POOL_SEQUENCE_FLOW",
			message: "Sequence flow from \"".concat(src.label || src.id, "\" (", place(src), ") to \"", tgt.label || tgt.id, "\" (", place(tgt), ") crosses pool boundaries. Use a message flow (~~>) for cross-pool communication."),
			flowId: flow.id,
			line: flow.sourceLine
		});
	}
	return errors;
};
/**
* UNBALANCED_GATEWAY
*
* A gateway with more than one incoming flow AND more than one outgoing flow is
* acting simultaneously as a join and a split — a "complex" or "mixed" gateway.
* This pattern is almost always an authoring error: the author intended a join
* gateway (N → 1) followed by a separate split gateway (1 → M), not a single
* node doing both.
*
* Only sequence/conditional/default flows are counted. Message flows entering
* a gateway (unusual but valid for event-based gateways) are excluded to avoid
* false positives on cross-pool patterns.
*/
var ruleUnbalancedGateway = (db) => {
	const processFlows = db.getFlows().filter((f) => SEQUENCE_KINDS.has(f.kind));
	const errors = [];
	for (const node of db.getNodes()) {
		if (node.kind !== "gateway") continue;
		const inCount = processFlows.filter((f) => f.target === node.id).length;
		const outCount = processFlows.filter((f) => f.source === node.id).length;
		if (inCount > 1 && outCount > 1) errors.push({
			code: "UNBALANCED_GATEWAY",
			message: "Gateway \"".concat(node.label || node.id, "\" has ", inCount, " incoming and ", outCount, " outgoing flows, acting as both a join and a split. Separate this into a join gateway followed by a distinct split gateway."),
			nodeId: node.id,
			line: node.sourceLine
		});
	}
	return errors;
};
var ARTIFACTS = /* @__PURE__ */ new Set([
	"data",
	"store",
	"note"
]);
/** Throwing events send, catching ones receive, and both need a trigger that says so. */
function carriesMessage({ position, throwing, subtype }, way) {
	return (position === "end" || position === "intermediate" && !!throwing) === (way === "out") && (subtype === "message" || subtype === "multiple" || subtype === "parallel-multiple");
}
/**
* Where BPMN allows connectors to start and end.
*
* Each of these draws, but a BPMN reader or tool would reject it, so the author
* should know. Section numbers refer to the OMG specification in 'standards/'.
*/
var ruleConnections = (db) => {
	const byId = new Map(db.getNodes().map((n) => [n.id, n]));
	const errors = [];
	const name = (id) => byId.get(id)?.label || id;
	for (const flow of db.getFlows()) {
		const src = byId.get(flow.source);
		const tgt = byId.get(flow.target);
		const add = (code, message) => errors.push({
			code,
			message,
			flowId: flow.id,
			line: flow.sourceLine
		});
		const artifact = [src, tgt].find((n) => n && ARTIFACTS.has(n.kind));
		if (artifact && flow.kind !== "association") {
			add("FLOW_ON_ARTIFACT", artifact.kind === "note" ? "Note \"".concat(name(artifact.id), "\" is not a step of the process. Connect it with ---.") : "Data \"".concat(name(artifact.id), "\" is not a step of the process. Connect it with ..> in the direction it moves."));
			continue;
		}
		if (flow.kind === "message") {
			const from = src ? src.poolId : flow.source;
			if (from === (tgt ? tgt.poolId : flow.target)) add("MESSAGE_FLOW_SAME_POOL", "Message flow from \"".concat(name(flow.source), "\" to \"", name(flow.target), "\" stays inside one ", from === void 0 ? "process. A message goes from one pool to another" : "pool", ". Use a sequence flow (-->) within a participant."));
			const gateway = [src, tgt].find((n) => n?.kind === "gateway");
			if (gateway) add("MESSAGE_FLOW_ON_GATEWAY", "Message flows cannot connect to gateway \"".concat(name(gateway.id), "\". Send or receive the message with a task or an event."));
			if (src?.kind === "event" && !carriesMessage(src, "out")) add("MESSAGE_FLOW_ON_EVENT", "Event \"".concat(name(flow.source), "\" cannot send a message. Only throw:message and end:message can."));
			if (tgt?.kind === "event" && !carriesMessage(tgt, "in")) add("MESSAGE_FLOW_ON_EVENT", "Event \"".concat(name(flow.target), "\" cannot receive a message. Only start:message, intermediate:message and boundary:message can."));
			continue;
		}
		if (!SEQUENCE_KINDS.has(flow.kind) || !src || !tgt) continue;
		if (src.parentId !== tgt.parentId) {
			const border = byId.get(src.parentId ?? tgt.parentId)?.kind === "call" ? "call" : "sub-process";
			add("FLOW_CROSSES_SUBPROCESS", "Sequence flow from \"".concat(name(flow.source), "\" to \"", name(flow.target), "\" crosses a ", border, " border. Connect the ", border, " itself."));
		}
		const handler = [src, tgt].find((n) => n.compensation);
		if (handler) add("COMPENSATION_IN_FLOW", "\"".concat(name(handler.id), "\" undoes another activity, so it stands outside the flow. Lead to it from a boundary:compensation event with ..>."));
		if (tgt.kind === "event" && (tgt.position === "start" || tgt.attachedTo !== void 0)) add("START_EVENT_INFLOW", "".concat(tgt.position === "start" ? "Start" : "Boundary", " event \"", name(flow.target), "\" has an incoming sequence flow. Nothing can flow into it."));
		if (src.kind === "event" && src.position === "end") add("END_EVENT_OUTFLOW", "End event \"".concat(name(flow.source), "\" has an outgoing sequence flow. Use an intermediate event if the process continues."));
	}
	return errors;
};
/** Two elements whose only purpose is what comes after them. */
var ruleWaiting = (db) => {
	const byId = new Map(db.getNodes().map((n) => [n.id, n]));
	const flows = db.getFlows();
	return db.getNodes().flatMap((node) => {
		const out = flows.filter((f) => f.source === node.id && f.kind !== "message");
		const name = node.label || node.id;
		if (node.attachedTo !== void 0) {
			const host = byId.get(node.attachedTo);
			const wrong = !node.subtype ? "needs a trigger, such as boundary:timer. Without one nothing sets it off." : node.subtype === "cancel" && host?.kind !== "subprocess" ? "can only sit on a sub-process." : node.subtype === "compensation" && out.some((f) => SEQUENCE_KINDS.has(f.kind)) ? "leads to its handler with ---, not with a sequence flow." : void 0;
			if (wrong) return [{
				code: "BOUNDARY_EVENT_MISUSED",
				message: "".concat(node.subtype ? "The ".concat(node.subtype, " boundary event") : "Boundary event", " \"", name, "\" ", wrong),
				nodeId: node.id,
				line: node.sourceLine
			}];
		}
		if (node.attachedTo !== void 0 && node.subtype !== "compensation" && out.length === 0) return [{
			code: "BOUNDARY_EVENT_NO_OUTFLOW",
			message: "Nothing follows boundary event \"".concat(name, "\". Add the flow for what happens then."),
			nodeId: node.id,
			line: node.sourceLine
		}];
		if (node.kind !== "gateway" || node.subtype !== "event") return [];
		return out.filter((f) => SEQUENCE_KINDS.has(f.kind)).flatMap((flow) => {
			const target = byId.get(flow.target);
			if (!target || target.kind === "event" && target.position === "intermediate" && !target.throwing || target.kind === "task" && target.subtype === "receive") return [];
			return [{
				code: "EVENT_GATEWAY_TARGET",
				message: "Event-based gateway \"".concat(name, "\" waits for an event, and \"", target.label || target.id, "\" is not one. Put an intermediate event or a task:receive between them."),
				flowId: flow.id,
				line: flow.sourceLine
			}];
		});
	});
};
/** A default flow is the path taken when no condition on the others holds. */
var ruleDefaultFlow = (db) => {
	const byId = new Map(db.getNodes().map((n) => [n.id, n]));
	const flows = db.getFlows().filter((f) => SEQUENCE_KINDS.has(f.kind));
	return flows.filter((f) => f.kind === "default").flatMap((flow) => {
		const source = byId.get(flow.source);
		if (!source) return [];
		const name = source.label || source.id;
		const at = {
			flowId: flow.id,
			line: flow.sourceLine
		};
		if (source.kind === "event" || source.kind === "gateway" && (source.subtype === "and" || source.subtype === "event")) return [{
			...at,
			code: "DEFAULT_FLOW_NOT_ALLOWED",
			message: "\"".concat(name, "\" cannot have a default flow, because it does not choose a path by condition. Use -->.")
		}];
		const first = flows.find((other) => other.kind === "default" && other.source === flow.source);
		if (first !== flow) return [{
			...at,
			code: "DEFAULT_FLOW_TWICE",
			message: "\"".concat(name, "\" already has a default flow, to \"", byId.get(first.target)?.label || first.target, "\". Keep ==> on one of them, and write the others as --> with a label.")
		}];
		if (flows.some((other) => other !== flow && other.source === flow.source)) return [];
		return [{
			...at,
			code: "DEFAULT_FLOW_ALONE",
			message: "The default flow is the only way out of \"".concat(name, "\", so there is nothing to choose. Use --> or add the other paths.")
		}];
	});
};
/**
* A choice takes one of its paths, so a gateway that waits for two of them never goes on.
*
* A path into the join depends on a way out of the choice when it can't be reached without that way
* out. Two paths that depend on two ways out of one choice never arrive together. Paths that can also
* be reached another way are left alone, and so is a choice that parallel work can come to more than once.
*/
var ruleJoinAfterChoice = (db) => {
	const nodes = db.getNodes();
	const flows = db.getFlows().filter((f) => SEQUENCE_KINDS.has(f.kind));
	const into = (id) => flows.filter((f) => f.target === id);
	const joins = nodes.filter((n) => n.kind === "gateway" && n.subtype === "and" && into(n.id).length > 1);
	if (!joins.length) return [];
	const next = new Map(nodes.map((n) => [n.id, []]));
	for (const flow of flows) next.get(flow.source)?.push({
		flow,
		to: flow.target
	});
	for (const n of nodes) if (n.attachedTo !== void 0) next.get(n.attachedTo)?.push({ to: n.id });
	const starts = nodes.filter((n) => n.attachedTo === void 0 && !into(n.id).length).map((n) => n.id);
	/** Every element the work can reach, with or without one flow. */
	const reach = (without) => {
		const seen = new Set(starts);
		for (const id of seen) for (const { flow, to } of next.get(id) ?? []) if (!flow || flow !== without) seen.add(to);
		return seen;
	};
	const all = reach();
	const choices = nodes.filter((n) => n.kind === "gateway" && (n.subtype === "xor" || n.subtype === "event")).map((node) => ({
		node,
		ways: flows.filter((f) => f.source === node.id).map((way) => ({
			way,
			left: reach(way)
		}))
	}));
	/** Every element the work can come to from one element, before a join brings parallel work together. */
	const onward = (id) => {
		const seen = /* @__PURE__ */ new Set([id]);
		for (const at of seen) if (!joins.some((j) => j.id === at)) for (const { to } of next.get(at) ?? []) seen.add(to);
		return seen;
	};
	const splits = nodes.filter((n) => all.has(n.id) && !choices.some(({ node }) => node === n)).map(({ id }) => ({
		id,
		ways: next.get(id).filter(({ flow, to }) => flow || nodes.some((n) => n.id === to && n.nonInterrupting))
	})).filter(({ ways }) => ways.length > 1);
	const repeats = (choice) => splits.some(({ id, ways }) => {
		const back = ways.filter(({ to }) => onward(to).has(choice)).length;
		return back > 1 || back === 1 && onward(choice).has(id);
	});
	return joins.flatMap((join) => {
		const paths = into(join.id).filter((f) => all.has(f.source));
		const choice = choices.find(({ node, ways }) => ways.filter(({ way, left }) => paths.some((path) => path === way || !left.has(path.source))).length > 1 && !repeats(node.id));
		if (!choice) return [];
		return [{
			code: "JOIN_NEVER_COMPLETES",
			message: "Gateway \"".concat(join.label || join.id, "\" waits for every path into it, but \"", choice.node.label || choice.node.id, "\" takes only one of them, so it waits forever. Join the paths with xor."),
			nodeId: join.id,
			line: join.sourceLine
		}];
	});
};
var RULES = [
	ruleUndefinedNodeRef,
	ruleOrphanNode,
	ruleCrossPoolSequenceFlow,
	ruleUnbalancedGateway,
	ruleConnections,
	ruleWaiting,
	ruleDefaultFlow,
	ruleJoinAfterChoice
];
/**
* Run all semantic validation rules against 'db' and return combined errors.
*
* Call after a successful 'parse()'. If the parse threw, skip this — parse
* errors already surface in the Playground error panel and the db is incomplete.
*
* @returns An array of 'ValidationError' objects. Empty array when the diagram
*   is structurally valid. Never throws — a misbehaving rule is caught and
*   skipped so one bad rule cannot crash the Playground.
*/
function validate(db) {
	const errors = [];
	for (const rule of RULES) try {
		errors.push(...rule(db));
	} catch {}
	return errors;
}
// app/src/lib/bpmn-analyze.ts
/**
* bpmn-analyze.ts
*
* One parse turned into what Mermaid and editors report: diagnostics, symbols
* and statement spans. The plugin and the language facet share it so that a
* document has the same problems while it is typed as when it is drawn. It
* imports no layout or renderer code, which a language facet must not load.
*/
function analyze(source, bodyStart) {
	const whole = {
		start: bodyStart,
		end: source.length
	};
	const { db, issues, tokens, symbols, spans } = parseSource(source.slice(0, bodyStart).replace(/[^\r\n]/g, " ") + source.slice(bodyStart));
	const diagnostics = issues.map(({ severity, code, message, start, end }) => ({
		severity,
		code,
		message,
		range: {
			start,
			end
		}
	}));
	const nodes = new Set(db.getNodes().map((node) => node.id));
	const pools = new Set(db.getPools().filter((pool) => !pool.implicit).map((pool) => pool.id));
	const spanOf = new Map(spans.map((span) => [span.id, span]));
	for (const symbol of symbols) if (symbol.role === "ref" && !nodes.has(symbol.name) && pools.has(symbol.name)) symbol.kind = "pool";
	/** What to do about a flow that names a pool, lane or group. */
	const blockNamed = (id) => pools.has(id) ? "\"".concat(id, "\" is a pool. Connect an element inside it, or send the pool a message with ~~>.") : db.getLanes().some((lane) => lane.id === id) ? "\"".concat(id, "\" is a lane. Connect an element inside it.") : db.getGroups().some((group) => group.id === id) ? "\"".concat(id, "\" is a group, which has no effect on the flow. Connect an element inside it.") : void 0;
	if (!diagnostics.some((entry) => entry.severity === "error")) for (const problem of validate(db)) {
		const span = spanOf.get(problem.flowId ?? problem.nodeId ?? "");
		if (STYLE_ADVICE.has(problem.code)) continue;
		const missing = problem.missingId;
		const reference = missing !== void 0 && span ? symbols.find((symbol) => symbol.role === "ref" && symbol.name === missing && symbol.start >= span.start && symbol.end <= span.end) : void 0;
		const block = missing === void 0 ? void 0 : blockNamed(missing);
		const guess = missing !== void 0 ? closest(missing, [...nodes, ...pools]) : void 0;
		diagnostics.push({
			severity: missing !== void 0 ? "error" : "warning",
			code: problem.code,
			message: block ?? (guess ? "".concat(problem.message, " Did you mean ", guess, "?") : problem.message),
			range: reference ? {
				start: reference.start,
				end: reference.end
			} : span ? {
				start: span.start,
				end: span.end
			} : whole
		});
	}
	const children = spans.map(({ id, type, start, end }) => ({
		id: "".concat(type, ":", id),
		type,
		range: {
			start,
			end
		}
	})).sort((a, b) => a.range.start - b.range.start);
	return {
		db,
		diagnostics,
		tokens,
		children,
		whole,
		symbols: symbols.map(({ name, kind, role, start, end }) => ({
			name,
			kind,
			role,
			range: {
				start,
				end
			}
		})),
		ast: {
			id: "bpmn",
			type: "bpmn",
			range: whole,
			children
		}
	};
}
// app/src/lib/exchange/xml.ts
var XmlError = class extends Error {
	line;
	constructor(message, line) {
		super("Line ".concat(line, ": ", message));
		this.line = line;
		this.name = "XmlError";
	}
};
var MAX_DEPTH = 200;
var MAX_ELEMENTS = 5e5;
var NAMED = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: "\"",
	apos: "'"
};
var NAME = /[\p{L}_:][\p{L}\p{M}\p{N}_:.\-\u00b7]*/uy;
var XML_NS = "http://www.w3.org/XML/1998/namespace";
var legal = (code) => code === 9 || code === 10 || code === 13 || code >= 32 && code <= 55295 || code >= 57344 && code <= 65533 || code >= 65536 && code <= 1114111;
/** Bytes to text, by the byte order mark or the encoding the file declares. */
function decodeXml(bytes) {
	if (bytes[0] === 80 && bytes[1] === 75) throw new XmlError("This is a zip archive, not BPMN XML. Export the model as \"BPMN 2.0 XML\" from the tool that made it.", 1);
	const mark = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : void 0;
	const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
	const declared = /^(?:\u00ef\u00bb\u00bf)?\s*<\?xml[^>]*?encoding\s*=\s*["']([\w.:-]+)["']/.exec(head)?.[1];
	const name = mark ?? (declared && !/^utf-?16/i.test(declared) ? declared : "utf-8");
	let decoder;
	try {
		decoder = new TextDecoder(name, { fatal: true });
	} catch {
		throw new XmlError("This file uses the encoding \"".concat(name, "\", which cannot be read here."), 1);
	}
	try {
		return decoder.decode(bytes);
	} catch {
		throw new XmlError("This file says it is ".concat(name, ", but some of its bytes are not."), 1);
	}
}
function parseXml(source) {
	const text = source.replace(/^\ufeff/, "");
	let at = 0;
	let count = 0;
	const lineAt = (index) => {
		let line = 1;
		for (let i = text.indexOf("\n"); i >= 0 && i < index; i = text.indexOf("\n", i + 1)) line++;
		return line;
	};
	const fail = (message, index = at) => {
		throw new XmlError(message, lineAt(index));
	};
	const until = (end, what) => {
		const stop = text.indexOf(end, at);
		if (stop < 0) fail("".concat(what, " is never closed."));
		const found = text.slice(at, stop);
		at = stop + end.length;
		return found;
	};
	const space = () => {
		while (at < text.length && /[ \t\r\n]/.test(text[at])) at++;
	};
	const name = () => {
		NAME.lastIndex = at;
		const found = NAME.exec(text);
		if (!found) return fail("A name is missing here.");
		at += found[0].length;
		return found[0];
	};
	const check = (raw, start) => {
		const bad = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.exec(raw);
		if (bad) fail("A control character is not allowed in XML.", start + bad.index);
	};
	const entities = (raw, start) => {
		check(raw, start);
		return raw.replace(/&([^;&\s]{0,32};?)/g, (whole, body, offset) => {
			const inner = body.endsWith(";") ? body.slice(0, -1) : void 0;
			if (inner !== void 0 && Object.hasOwn(NAMED, inner)) return NAMED[inner];
			const number = inner === void 0 ? null : /^#(?:x([0-9a-f]{1,6})|(\d{1,7}))$/i.exec(inner);
			const code = number ? parseInt(number[1] ?? number[2], number[1] ? 16 : 10) : -1;
			if (!legal(code)) fail("\"".concat(whole, "\" is not a character reference that XML allows."), start + offset);
			return String.fromCodePoint(code);
		});
	};
	const stack = [];
	let root;
	let lineIndex = 0;
	let line = 1;
	const advance = (index) => {
		for (let i = text.indexOf("\n", lineIndex); i >= 0 && i < index; i = text.indexOf("\n", i + 1)) line++;
		lineIndex = index;
		return line;
	};
	while (at < text.length) {
		if (text[at] !== "<") {
			const start = at;
			const next = text.indexOf("<", at);
			at = next < 0 ? text.length : next;
			const raw = text.slice(start, at);
			const top = stack[stack.length - 1];
			if (top) top.element.text += entities(raw, start).replace(/\r\n?/g, "\n");
			else if (raw.trim()) fail("There is text outside the outer element.", start);
			continue;
		}
		if (text.startsWith("<!--", at)) {
			at += 4;
			until("-->", "A comment");
			continue;
		}
		if (text.startsWith("<?", at)) {
			at += 2;
			until("?>", "An instruction");
			continue;
		}
		if (text.startsWith("<![CDATA[", at)) {
			if (!stack.length) fail("There is text outside the outer element.");
			const start = at += 9;
			const raw = until("]]>", "A CDATA section");
			check(raw, start);
			stack[stack.length - 1].element.text += raw.replace(/\r\n?/g, "\n");
			continue;
		}
		if (text.startsWith("<!", at)) fail("This file has a document type declaration. BPMN files do not need one, and it can hide an attack, so it is not read.");
		if (text.startsWith("</", at)) {
			const start = at;
			at += 2;
			const tag = name();
			space();
			if (text[at] !== ">") fail("</".concat(tag, " is not closed."));
			at++;
			const top = stack.pop();
			if (!top || top.tag !== tag) fail(top ? "</".concat(tag, "> closes <", top.tag, ">, which was opened on line ", top.element.line, ".") : "</".concat(tag, "> closes nothing."), start);
			continue;
		}
		const start = at++;
		if (root && !stack.length) fail("A document has one outer element.", start);
		const tag = name();
		const written = /* @__PURE__ */ new Map();
		let empty = false;
		for (;;) {
			const before = at;
			space();
			if (text.startsWith("/>", at)) {
				at += 2;
				empty = true;
				break;
			}
			if (text[at] === ">") {
				at++;
				break;
			}
			if (at >= text.length) fail("<".concat(tag, " is never closed."), start);
			if (before === at) fail("A space is missing in <".concat(tag, ">."));
			const key = name();
			space();
			if (text[at] !== "=") fail("The attribute ".concat(key, " has no value."));
			at++;
			space();
			const quote = text[at];
			if (quote !== "\"" && quote !== "'") fail("The value of ".concat(key, " has no quotes."));
			const from = ++at;
			const raw = until(quote, "The value of ".concat(key));
			if (raw.includes("<")) fail("The value of ".concat(key, " holds a <."), from);
			if (written.has(key)) fail("<".concat(tag, "> has two attributes ", key, "."), from);
			written.set(key, entities(raw.replace(/\r\n|[\t\r\n]/g, " "), from));
		}
		if (++count > MAX_ELEMENTS) fail("This file has more elements than any process needs.", start);
		if (stack.length >= MAX_DEPTH) fail("This file is nested too deep.", start);
		const outer = stack[stack.length - 1];
		let scope = outer?.scope ?? /* @__PURE__ */ new Map([["xml", XML_NS], ["", ""]]);
		for (const [key, value] of written) {
			const prefix = key === "xmlns" ? "" : key.startsWith("xmlns:") ? key.slice(6) : void 0;
			if (prefix === void 0) continue;
			if (scope === outer?.scope || !outer) scope = new Map(scope);
			scope.set(prefix, value);
		}
		const resolve = (full, attribute) => {
			const colon = full.indexOf(":");
			if (colon < 0) return [attribute ? "" : scope.get(""), full];
			const ns = scope.get(full.slice(0, colon));
			if (ns === void 0) return fail("The prefix of ".concat(full, " is never declared."), start);
			return [ns, full.slice(colon + 1)];
		};
		const [ns, local] = resolve(tag, false);
		const attrs = /* @__PURE__ */ new Map();
		for (const [key, value] of written) {
			if (key === "xmlns" || key.startsWith("xmlns:")) continue;
			const [space, own] = resolve(key, true);
			attrs.set(space ? "{".concat(space, "}", own) : own, value);
		}
		const element = {
			ns,
			name: local,
			attrs,
			children: [],
			text: "",
			offset: outer?.element.text.length ?? 0,
			line: advance(start)
		};
		if (outer) outer.element.children.push(element);
		else root = element;
		if (!empty) stack.push({
			element,
			tag,
			scope
		});
	}
	if (stack.length) fail("<".concat(stack[stack.length - 1].tag, "> is never closed."), text.length);
	return root ?? fail("This file is empty.");
}
/** Elements of formatted text that start on a line of their own. */
var BLOCK = /^(p|div|br|hr|li|ul|ol|dl|dt|dd|tr|table|h[1-6]|pre|blockquote)$/i;
/** All words inside an element in reading order, for text that carries markup such as HTML. */
function allText(element) {
	if (!element.children.length) return element.text.trim();
	const read = (el) => {
		let out = "";
		let from = 0;
		for (const child of el.children) {
			const inner = /^(style|script)$/i.test(child.name) ? "" : read(child);
			const separator = BLOCK.test(child.name) ? "\n" : /^(td|th)$/i.test(child.name) ? " " : "";
			out += el.text.slice(from, child.offset) + separator + inner + separator;
			from = child.offset;
		}
		return out + el.text.slice(from);
	};
	return read(element).split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
}
/** Text for an attribute or an element. Characters that XML has no place for are left out. */
function escapeXml(text) {
	let out = "";
	for (const char of text) {
		const code = char.codePointAt(0);
		if (!legal(code)) continue;
		out += char === "&" ? "&amp;" : char === "<" ? "&lt;" : char === ">" ? "&gt;" : char === "\"" ? "&quot;" : code === 10 ? "&#10;" : code === 13 ? "&#13;" : code === 9 ? "&#9;" : char;
	}
	return out;
}
// app/src/lib/exchange/import.ts
/**
* import.ts
*
* Reads a BPMN 2.0 XML file and writes the same process as process-map text.
*
* One rule shapes this file: nothing is dropped in silence. Every element of the BPMN namespace is
* either carried into the text or counted in the report, also those this code has never heard of.
*/
var BpmnFileError = class extends Error {};
var MODEL = /^http:\/\/(www\.omg\.org\/spec\/BPMN\/20100524\/MODEL|schema\.omg\.org\/spec\/BPMN\/2\.0)$/;
var DIAGRAM = /^http:\/\/(www\.omg\.org\/spec\/BPMN\/20100524\/DI|bpmndi\.org)$/;
var TASKS$1 = {
	task: "task",
	userTask: "task:user",
	serviceTask: "task:service",
	scriptTask: "task:script",
	sendTask: "task:send",
	receiveTask: "task:receive",
	manualTask: "task:manual",
	businessRuleTask: "task:rule"
};
var SUBPROCESSES = /* @__PURE__ */ new Set([
	"subProcess",
	"adHocSubProcess",
	"transaction"
]);
var GATEWAYS$1 = {
	exclusiveGateway: "xor",
	parallelGateway: "and",
	inclusiveGateway: "or",
	eventBasedGateway: "event-gateway",
	complexGateway: "complex"
};
var EVENTS = {
	startEvent: "start",
	intermediateCatchEvent: "intermediate",
	intermediateThrowEvent: "throw",
	boundaryEvent: "boundary",
	endEvent: "end"
};
var TRIGGERS = {
	messageEventDefinition: "message",
	timerEventDefinition: "timer",
	errorEventDefinition: "error",
	escalationEventDefinition: "escalation",
	cancelEventDefinition: "cancel",
	compensateEventDefinition: "compensation",
	conditionalEventDefinition: "conditional",
	linkEventDefinition: "link",
	signalEventDefinition: "signal",
	terminateEventDefinition: "terminate"
};
var GLOBAL_TASKS = {
	globalTask: "call:task",
	globalUserTask: "call:user",
	globalManualTask: "call:manual",
	globalScriptTask: "call:script",
	globalBusinessRuleTask: "call:rule"
};
var DATA = {
	dataObjectReference: "data",
	dataObject: "data",
	dataInput: "data:input",
	dataOutput: "data:output",
	dataStoreReference: "store"
};
/** Attributes that say nothing at these values, so leaving them out loses nothing. */
var DEFAULTS = {
	isForCompensation: ["false", "true"],
	startQuantity: ["1"],
	completionQuantity: ["1"],
	isClosed: ["false"],
	triggeredByEvent: ["false", "true"],
	parallelMultiple: ["false", "true"],
	instantiate: ["false"],
	eventGatewayType: ["Exclusive"],
	processType: ["None", ""],
	isExecutable: ["false"],
	implementation: [
		"##unspecified",
		"##WebService",
		""
	],
	isCollection: ["false", "true"],
	capacity: ["0"],
	isUnlimited: ["false", "true"],
	textFormat: ["text/plain", ""],
	testBefore: ["false"],
	behavior: ["All"],
	cancelRemainingInstances: ["true"],
	method: ["##Compensate"],
	ordering: ["Parallel"]
};
var hasPicture = (el) => el.children.some((child) => /^(img|svg|object)$/i.test(child.name) || hasPicture(child));
/** Read as part of something else, or saying what other parts already say. */
var QUIET = /* @__PURE__ */ new Set([
	"id",
	"name",
	"sourceRef",
	"targetRef",
	"default",
	"attachedToRef",
	"cancelActivity",
	"gatewayDirection",
	"isInterrupting",
	"isImmediate",
	"processRef",
	"calledElement",
	"dataObjectRef",
	"dataStoreRef",
	"categoryValueRef",
	"associationDirection",
	"isSequential",
	"itemSubjectRef",
	"messageRef",
	"operationRef",
	"definitionalCollaborationRef",
	"exporter",
	"exporterVersion",
	"targetNamespace",
	"expressionLanguage",
	"typeLanguage",
	"value",
	"text",
	"partitionElementRef"
]);
/** The report's words for elements the text has no place for. */
var LEFT_OUT = {
	documentation: "descriptions. The full texts are in the report",
	extensionElements: "blocks of settings that belong to one vendor's tool",
	ioSpecification: "lists of the data a step takes and gives, for execution",
	dataInputAssociation: "data mappings that the original does not draw",
	dataOutputAssociation: "data mappings that the original does not draw",
	conditionExpression: "condition formulas. The branch keeps its name",
	potentialOwner: "assignments of a person or role to a step",
	performer: "assignments of a person or role to a step",
	humanPerformer: "assignments of a person or role to a step",
	resourceRole: "assignments of a person or role to a step",
	timeDate: "timer settings",
	timeDuration: "timer settings",
	timeCycle: "timer settings",
	condition: "event conditions",
	timerEventDefinition: "timer settings",
	loopCondition: "loop settings",
	loopCardinality: "loop settings",
	completionCondition: "loop settings",
	inputDataItem: "loop settings",
	outputDataItem: "loop settings",
	dataInput: "lists of the data a step takes and gives, for execution",
	dataOutput: "lists of the data a step takes and gives, for execution",
	inputSet: "lists of the data a step takes and gives, for execution",
	outputSet: "lists of the data a step takes and gives, for execution",
	dataObject: "process variables",
	dataStore: "definitions of data stores that nothing uses",
	category: "categories",
	categoryValueRef: "categories",
	extension: "links to vendor formats",
	script: "scripts",
	itemDefinition: "data types",
	message: "message definitions",
	error: "error definitions",
	signal: "signal definitions",
	escalation: "escalation definitions",
	interface: "service interfaces",
	resource: "role definitions",
	import: "links to other files",
	endPoint: "service addresses",
	relationship: "relationships to other models",
	correlationSubscription: "message correlation settings",
	property: "process variables",
	monitoring: "monitoring settings",
	auditing: "auditing settings",
	participantMultiplicity: "marks for several participants of one kind"
};
var newBlock = () => ({
	nodes: [],
	lanes: [],
	flows: []
});
var center = ({ x, y, width, height }) => ({
	x: x + width / 2,
	y: y + height / 2
});
var holds = (outer, inner) => {
	const { x, y } = center(inner);
	return x >= outer.x && x <= outer.x + outer.width && y >= outer.y && y <= outer.y + outer.height;
};
/** Whether a shape belongs to a frame: more than half of it lies inside. Its center alone would put a large sub-process in a group that stands in it. */
var mostly = (outer, inner) => {
	const over = (a, size, b, other) => Math.max(0, Math.min(a + size, b + other) - Math.max(a, b));
	return 2 * over(outer.x, outer.width, inner.x, inner.width) * over(outer.y, outer.height, inner.y, inner.height) > area(inner);
};
var area = ({ width, height }) => width * height;
/** What 'export.ts' calls itself in the files it writes. */
var EXPORTER = "BPMN for Mermaid";
/** The namespace of those files. Camunda Modeler puts its own name in place of ours, and keeps this. */
var NAMESPACE = "https://overkillhill.com/bpmn-for-mermaid";
/** Elements that BPMN gives no category. */
var UNNAMED = /* @__PURE__ */ new Set([
	"textAnnotation",
	"dataInput",
	"dataOutput"
]);
/** A label as a quoted string of the language, on one line, that reads back as the same text. */
function quote(text) {
	return "\"".concat(text.replace(/\r\n?/g, "\n").trim().replace(/[\u0000-\u0009\u000b-\u001f\u2028\u2029]+/g, " ").replace(/[#&](?=(?:quot|amp|lt|gt|apos|\d{1,6});)/g, (char) => "#".concat(char.charCodeAt(0), ";")).replace(/"/g, "#quot;").replace(/%(?=[%{])|(?<=\})%/g, "#37;").replace(/\\(?=["']|$)/g, "#92;").replace(/[ \t]*\n[ \t]*/g, "\\n"), "\"");
}
/** Ids that a program made: a GUID, a time stamp, or the random ending that bpmn.io gives. */
var GENERATED_ID = /[0-9a-f]{8}-?[0-9a-f]{4}|\d{5,}|[0-9A-F]{8,}|_(?=[a-z]*\d)[0-9a-z]{7}$/i;
var WORD = new RegExp("^".concat(WORD_PATTERN, "$"), "u");
/** Words that would read as something else where an id stands. */
var RESERVED = /* @__PURE__ */ new Set([
	"on",
	"title",
	"accTitle",
	"accDescr",
	"none",
	"non-interrupting",
	"click",
	...Object.keys(EVENT_TRIGGERS),
	...Object.keys(KEYWORDS)
]);
function importBpmn(source, options = {}) {
	const root = parseXml(source);
	if (root.name !== "definitions" || !MODEL.test(root.ns)) throw new BpmnFileError(/XPDL/i.test(root.ns) ? "This is an XPDL file. Export the model as \"BPMN 2.0 XML\" instead." : "This is XML, but not a BPMN 2.0 file: its outer element is <".concat(root.name, ">."));
	const losses = /* @__PURE__ */ new Map();
	const lose = (code, effect, message, el, detail) => {
		let loss = losses.get(code);
		if (!loss) losses.set(code, loss = {
			code,
			effect,
			message,
			count: 0,
			items: []
		});
		loss.count++;
		loss.items.push({
			id: el?.attrs.get("id"),
			name: el && (nameOf(el) || void 0),
			line: el?.line ?? 1,
			...detail ? { detail } : {}
		});
	};
	const flat = (name) => name.replace(/\s+/g, " ").trim();
	const checkBreak = (name, el) => {
		if (/\\n|<br\s*\/?>/i.test(name)) lose("literal-break", "changed", "names hold the characters \\n or <br>, which the text reads as a line break", el);
	};
	const used = /* @__PURE__ */ new Set([root]);
	const use = (el) => {
		if (el) used.add(el);
		return el;
	};
	const byId = /* @__PURE__ */ new Map();
	const parentOf = /* @__PURE__ */ new Map();
	const orderOf = /* @__PURE__ */ new Map();
	const index = (el) => {
		orderOf.set(el, orderOf.size);
		const id = el.attrs.get("id");
		if (id && MODEL.test(el.ns)) {
			if (byId.has(id)) lose("duplicate-id", "changed", "ids are used twice in the file. References go to the first one", el);
			else byId.set(id, el);
		}
		for (const child of el.children) {
			parentOf.set(child, el);
			index(child);
		}
	};
	index(root);
	/** A reference may carry a namespace prefix. */
	const find = (ref) => ref === void 0 ? void 0 : byId.get(ref.trim()) ?? byId.get(ref.trim().replace(/^[^:]*:/, ""));
	const kids = (el, name) => el.children.filter((child) => child.name === name && MODEL.test(child.ns));
	const kid = (el, name) => kids(el, name)[0];
	const refs = (el, name) => kids(el, name).map((child) => use(child).text.trim()).filter(Boolean);
	const attr = (el, name) => el.attrs.get(name)?.trim() || void 0;
	const flag = (el, name) => {
		const value = el.attrs.get(name)?.trim();
		return value === void 0 ? void 0 : value === "true" || value === "1";
	};
	function nameOf(el) {
		return (el.attrs.get("name") ?? "").trim();
	}
	const shapes = /* @__PURE__ */ new Map();
	const edges = /* @__PURE__ */ new Set();
	/** Every drawing that an element is in. */
	const drawnIn = /* @__PURE__ */ new Map();
	let planes = 0;
	let colored = 0;
	const number = (el, name) => {
		const value = Number(el?.attrs.get(name));
		return Number.isFinite(value) ? value : 0;
	};
	for (const diagram of root.children.filter((child) => child.name === "BPMNDiagram" && DIAGRAM.test(child.ns))) for (const plane of diagram.children.filter((child) => child.name === "BPMNPlane")) {
		planes++;
		for (const item of plane.children) {
			if ([...item.attrs.keys()].some((key) => /(stroke|fill|color)$/i.test(key))) colored++;
			const target = find(item.attrs.get("bpmnElement"))?.attrs.get("id");
			if (target === void 0) continue;
			if (item.name === "BPMNEdge") edges.add(target);
			if (item.name !== "BPMNShape") continue;
			drawnIn.set(target, (drawnIn.get(target) ?? /* @__PURE__ */ new Set()).add(planes));
			if (shapes.has(target)) continue;
			const box = item.children.find((child) => child.name === "Bounds");
			shapes.set(target, {
				bounds: {
					x: number(box, "x"),
					y: number(box, "y"),
					width: number(box, "width"),
					height: number(box, "height")
				},
				plane: planes,
				expanded: flag(item, "isExpanded"),
				horizontal: flag(item, "isHorizontal")
			});
		}
	}
	const drawing = shapes.size > 0;
	/** Written by 'export.ts'. A tool that changed the file since may have left this name in it, so differences are reported. */
	const ours = attr(root, "exporter") === "BPMN for Mermaid" || attr(root, "targetNamespace") === "https://overkillhill.com/bpmn-for-mermaid";
	/**
	* Whether something without a place in the drawing was left out of it on purpose. 'export.ts' draws every element. Where
	* that is gone, a tool could not draw it and saved the file without its place, so it is kept and reported.
	*/
	const onPurpose = drawing && !ours;
	const keepUndrawn = (el, name) => {
		if (drawing && ours && !shapeOf(el)) lose("kept-undrawn", "changed", "notes and data have no place in the drawing. A tool could not draw them, or deleted the step they belonged to. The text shows them", el, name);
	};
	const shapeOf = (el) => shapes.get(el.attrs.get("id") ?? "");
	const hasEdge = (el) => edges.has(el.attrs.get("id") ?? "");
	/** No drawing can hold a link between elements that never stand in one together, so a missing line there hides nothing. */
	const apart = (from, to) => {
		const [a, b] = [from, to].map((ref) => drawnIn.get(find(ref)?.attrs.get("id") ?? ""));
		return !!a && !!b && ![...a].some((plane) => b.has(plane));
	};
	const nodes = /* @__PURE__ */ new Map();
	const allNodes = [];
	const remember = (node) => {
		const id = node.el.attrs.get("id");
		if (id && !nodes.has(id)) nodes.set(id, node);
		allNodes.push(node);
		node.home.nodes.push(node);
		return node;
	};
	const allGroups = [];
	const processes = kids(root, "process");
	const collaborations = [...kids(root, "collaboration")];
	const participants = collaborations.flatMap((entry) => kids(entry, "participant"));
	const owned = /* @__PURE__ */ new Map();
	for (const participant of participants) {
		const target = find(attr(participant, "processRef") ?? kid(participant, "processRef")?.text);
		if (target?.name === "process" && !owned.has(target)) owned.set(target, participant);
	}
	const callers = /* @__PURE__ */ new Map();
	const calledBy = (el) => find(attr(el, "calledElement") ?? kid(el, "calledElement")?.text);
	for (const el of orderOf.keys()) {
		if (el.name !== "callActivity" || !MODEL.test(el.ns)) continue;
		const target = calledBy(el);
		if (target?.name === "process") callers.set(target, (callers.get(target) ?? 0) + 1);
	}
	const written = /* @__PURE__ */ new Set();
	const namedProcesses = /* @__PURE__ */ new Set();
	const keepName = (process, label) => {
		if (label && label === nameOf(process)) namedProcesses.add(process);
	};
	function eventWord(el, place) {
		const definitions = [...el.children.filter((child) => MODEL.test(child.ns) && Object.hasOwn(TRIGGERS, child.name)), ...refs(el, "eventDefinitionRef").map((ref) => find(ref)).filter((found) => !!found && Object.hasOwn(TRIGGERS, found.name))];
		definitions.forEach(use);
		if (!definitions.length) return place;
		if (definitions.length > 1) {
			lose("several-triggers", "changed", "events have several triggers. The text says \"multiple\" and does not list them", el, definitions.map(({ name }) => TRIGGERS[name]).join(", "));
			const word = flag(el, "parallelMultiple") ? "parallel-multiple" : "multiple";
			return EVENT_TRIGGERS[word].includes(place) ? "".concat(place, ":", word) : "".concat(place, ":multiple");
		}
		const trigger = TRIGGERS[definitions[0].name];
		if (EVENT_TRIGGERS[trigger].includes(place)) return "".concat(place, ":", trigger);
		lose("trigger-not-in-language", "changed", "events have a trigger that the language does not allow there. They are written without it", el, "".concat(trigger, " on ", place));
		return place;
	}
	function markersOf(el) {
		const out = [];
		const loop = use(kid(el, "standardLoopCharacteristics"));
		const many = use(kid(el, "multiInstanceLoopCharacteristics"));
		if (many) out.push(flag(many, "isSequential") ? "sequential" : "parallel");
		else if (loop) out.push("loop");
		if (flag(el, "isForCompensation")) out.push("compensation");
		return out;
	}
	/** Adds the steps, data and notes of a process or sub-process to 'block'. */
	function readInto(block, el, parent, trail) {
		const before = block.nodes.length;
		const base = (item) => ({
			el: item,
			id: "",
			markers: [],
			artifact: false,
			shape: shapeOf(item),
			order: orderOf.get(item),
			parent,
			home: block
		});
		for (const item of el.children) {
			if (!MODEL.test(item.ns)) continue;
			const label = nameOf(item);
			if (Object.hasOwn(TASKS$1, item.name)) {
				use(item);
				remember({
					...base(item),
					word: TASKS$1[item.name],
					prefix: "t",
					label,
					markers: markersOf(item)
				});
				readDataLinks(block, item);
			} else if (Object.hasOwn(GATEWAYS$1, item.name)) {
				use(item);
				remember({
					...base(item),
					word: GATEWAYS$1[item.name],
					prefix: "g",
					label
				});
				if (flag(item, "instantiate")) lose("gateway-starts", "changed", "event gateways start the process. The text shows them as ordinary ones", item);
			} else if (Object.hasOwn(EVENTS, item.name)) {
				use(item);
				const place = EVENTS[item.name];
				const link = kid(item, "linkEventDefinition");
				const target = link ? nameOf(link) : "";
				if (label && target && flat(target) !== flat(label)) lose("link-name", "left-out", "link events have a name of their own and another one for the link", item, target);
				const node = remember({
					...base(item),
					word: eventWord(item, place),
					prefix: {
						start: "s",
						intermediate: "i",
						throw: "i",
						boundary: "b",
						end: "e"
					}[place],
					label: label || (target !== link?.attrs.get("id") ? target : "")
				});
				if (place === "boundary") {
					node.hostRef = attr(item, "attachedToRef") ?? "";
					node.loose = flag(item, "cancelActivity") === false;
				}
				if (place === "start" && flag(item, "isInterrupting") === false) lose("start-does-not-interrupt", "changed", "start events of an event sub-process let the rest go on. The text shows ordinary start events", item);
				readDataLinks(block, item);
			} else if (SUBPROCESSES.has(item.name)) {
				use(item);
				const node = remember({
					...base(item),
					word: "subprocess",
					prefix: "sp",
					label,
					markers: markersOf(item)
				});
				if (flag(item, "triggeredByEvent")) lose("event-subprocess", "changed", "event sub-processes are written as ordinary sub-processes that nothing leads to", item);
				else if (item.name === "transaction") lose("transaction", "changed", "transactions are written as ordinary sub-processes", item);
				else if (item.name === "adHocSubProcess") lose("ad-hoc", "changed", "ad-hoc sub-processes are written as ordinary ones", item);
				fill(node, item, trail);
				readDataLinks(block, item);
			} else if (item.name === "callActivity") {
				use(item);
				const target = calledBy(item);
				const global = target && Object.hasOwn(GLOBAL_TASKS, target.name) ? GLOBAL_TASKS[target.name] : void 0;
				const node = remember({
					...base(item),
					word: global ?? "call",
					prefix: "c",
					label,
					markers: markersOf(item)
				});
				if (global) use(target);
				else if (target?.name === "process") {
					if (callers.get(target) === 1 && !owned.has(target) && !trail.has(target) && !written.has(target)) {
						written.add(target);
						keepName(target, label);
						use(target);
						fill(node, target, /* @__PURE__ */ new Set([...trail, target]));
					} else lose("call-target", "changed", "calls run a process that stands elsewhere in the text. The text does not say which", item, nameOf(target) || target.attrs.get("id"));
				} else if (attr(item, "calledElement")) lose("call-target-outside", "left-out", "references to a process in another file", item, attr(item, "calledElement"));
				readDataLinks(block, item);
			} else if (Object.hasOwn(DATA, item.name) && item.name !== "dataInput" && item.name !== "dataOutput") readData(block, item, base(item));
			else if (item.name === "ioSpecification" && el.name === "process") {
				const drawn = [...kids(item, "dataInput"), ...kids(item, "dataOutput")].filter((entry) => ours || shapeOf(entry));
				if (drawn.length) use(item);
				for (const entry of drawn) readData(block, entry, base(entry));
				for (const set of drawn.length ? [...kids(item, "inputSet"), ...kids(item, "outputSet")] : []) {
					use(set);
					set.children.forEach(use);
				}
			} else if (item.name === "sequenceFlow") readSequenceFlow(block, item, el);
		}
		readArtifacts(block, el, parent);
		readLanes(block, el, block.nodes.slice(before));
	}
	/** Contents of a sub-process or a called process. */
	function fill(node, el, trail) {
		const block = newBlock();
		readInto(block, el, node, trail);
		if (!block.nodes.length && !block.lanes.length) return;
		node.block = block;
		if (!drawing) return;
		const inside = node.shape && block.nodes.some((inner) => inner.shape && inner.shape.plane === node.shape.plane && holds(node.shape.bounds, inner.shape.bounds));
		node.folded = !(node.shape?.expanded ?? inside);
		if (!node.folded && !inside && block.nodes.length && block.nodes.every((inner) => !inner.shape)) node.folded = true;
		if (node.folded && inside) node.folded = false;
	}
	function readData(block, item, base) {
		const object = item.name === "dataObjectReference" ? find(attr(item, "dataObjectRef")) : item.name === "dataStoreReference" ? find(attr(item, "dataStoreRef")) : item;
		if (onPurpose && !base.shape) {
			if (item.name === "dataObject") return;
			use(item);
			use(object);
			lose("data-not-drawn", "left-out", "data objects and stores that the original does not draw", item);
			return;
		}
		if (item.name === "dataObject" && !base.shape && [...byId.values()].some((other) => other.name === "dataObjectReference" && find(attr(other, "dataObjectRef")) === item)) return;
		use(item);
		use(object);
		const state = use(kid(item, "dataState") ?? (object && kid(object, "dataState")));
		const collection = object && flag(object, "isCollection");
		const word = DATA[item.name] === "data" && collection ? "data:collection" : DATA[item.name];
		if (collection && word !== "data:collection" && word !== "store") lose("collection-mark", "changed", "data inputs and outputs lose the mark for a collection", item);
		const name = nameOf(item) || (object ? nameOf(object) : "");
		if (object && nameOf(object) && flat(nameOf(object)) !== flat(name).replace(/ ?\[[^\]]*\]$/, "") && flat(nameOf(object)) !== flat(name)) lose("data-name", "left-out", "data objects have a name that differs from the one drawn", object, nameOf(object));
		keepUndrawn(item, name);
		const mark = state && nameOf(state) ? "[".concat(nameOf(state).replace(/^\[|\]$/g, ""), "]") : "";
		remember({
			...base,
			artifact: true,
			word,
			prefix: word === "store" ? "st" : "d",
			label: mark && !name.replace(/\s+/g, " ").endsWith(mark.replace(/\s+/g, " ")) ? "".concat(name, "\n", mark) : name
		});
	}
	function readSequenceFlow(block, item, el) {
		use(item);
		const [from, to] = [attr(item, "sourceRef") ?? "", attr(item, "targetRef") ?? ""];
		const isDefault = el.children.some((other) => {
			const ref = attr(other, "default");
			return ref !== void 0 && other.attrs.get("id") === from && find(ref) === item;
		});
		let label = nameOf(item);
		const condition = kid(item, "conditionExpression");
		const formula = condition?.text.replace(/\s+/g, " ").trim();
		if (condition && !formula) use(condition);
		else if (condition && !label && formula.length <= 60) {
			use(condition);
			label = formula;
			lose("formula-as-label", "changed", "branches have a formula and no name. The formula is written as the label", item);
		} else if (condition && formula === label.replace(/\s+/g, " ")) use(condition);
		block.flows.push({
			el: item,
			from,
			arrow: isDefault ? "==>" : "-->",
			to,
			label
		});
	}
	/** Drawn arrows between a step or event and data. */
	function readDataLinks(block, item) {
		const links = [...kids(item, "dataInputAssociation"), ...kids(item, "dataOutputAssociation")];
		let drawn = false;
		for (const link of links) {
			if (drawing ? onPurpose && !hasEdge(link) && ![...kids(link, "sourceRef"), ...kids(link, "targetRef")].some((ref) => apart(item.attrs.get("id"), ref.text)) : ![...kids(link, "sourceRef"), ...kids(link, "targetRef")].some((ref) => /^data(Object|Store)/.test(find(ref.text)?.name ?? ""))) continue;
			use(link);
			drawn = true;
			const own = item.attrs.get("id") ?? "";
			const inward = link.name === "dataInputAssociation";
			const ends = inward ? refs(link, "sourceRef") : refs(link, "targetRef");
			refs(link, inward ? "targetRef" : "sourceRef");
			if (!ends.length) lose("connector-without-end", "left-out", "connectors that do not say what they connect", link);
			for (const end of ends) block.flows.push({
				el: link,
				from: inward ? end : own,
				arrow: "..>",
				to: inward ? own : end,
				label: ""
			});
		}
		const spec = kid(item, "ioSpecification");
		const plain = (el) => !nameOf(el) && !attr(el, "itemSubjectRef") && el.children.every(plain);
		if (drawn && spec && plain(spec)) {
			const all = (el) => {
				use(el);
				el.children.forEach(all);
			};
			all(spec);
		}
		if (drawn) {
			for (const part of [
				"dataInput",
				"dataOutput",
				"inputSet",
				"outputSet"
			]) for (const el of kids(item, part)) if (plain(el)) {
				use(el);
				el.children.forEach(use);
			}
		}
	}
	/** Notes, their connectors, and groups. 'el' is a process, a sub-process or a collaboration. */
	function readArtifacts(block, el, parent) {
		for (const item of [...el.children, ...kids(el, "artifact").flatMap((entry) => entry.children)]) {
			if (!MODEL.test(item.ns)) continue;
			if (item.name === "textAnnotation") {
				use(item);
				const written = use(kid(item, "text"));
				const text = written ? allText(written) : item.attrs.get("text") ?? "";
				if (onPurpose && !shapeOf(item)) {
					lose("note-not-drawn", "left-out", "notes that the original does not draw", item, text.trim());
					continue;
				}
				keepUndrawn(item, text.trim());
				remember({
					el: item,
					id: "",
					word: "note",
					prefix: "n",
					label: text,
					markers: [],
					artifact: true,
					shape: shapeOf(item),
					order: orderOf.get(item),
					parent,
					home: block
				});
			} else if (item.name === "association") {
				use(item);
				if (onPurpose && !hasEdge(item) && !apart(attr(item, "sourceRef"), attr(item, "targetRef"))) {
					lose("link-not-drawn", "left-out", "links between elements that the original does not draw", item);
					continue;
				}
				const direction = attr(item, "associationDirection") ?? "None";
				if (direction === "Both") lose("two-way-link", "changed", "links point both ways. The text shows no direction", item);
				block.flows.push({
					el: item,
					from: attr(item, "sourceRef") ?? "",
					arrow: direction === "One" ? "..>" : "---",
					to: attr(item, "targetRef") ?? "",
					label: ""
				});
			} else if (item.name === "group") {
				use(item);
				allGroups.push({ el: item });
			}
		}
	}
	function readLanes(block, el, members) {
		const found = [];
		/** Lanes that hold other lanes, with the elements they name. */
		const outer = [];
		const walk = (set, path) => {
			use(set);
			for (const item of kids(set, "lane")) {
				use(item);
				const lane = {
					el: item,
					id: "",
					label: [...path, nameOf(item)].filter(Boolean).join(" / "),
					refs: new Set(refs(item, "flowNodeRef")),
					shape: shapeOf(item),
					order: orderOf.get(item)
				};
				const inner = kids(item, "childLaneSet").filter((child) => kids(child, "lane").length);
				if (inner.length) {
					outer.push(lane);
					lose("lanes-in-lanes", "changed", "lanes hold other lanes. The text has only the inner ones, with both names", item);
					inner.forEach((child) => walk(child, [...path, nameOf(item)]));
				} else {
					kids(item, "childLaneSet").forEach(use);
					if (drawing && !lane.shape && members.some((node) => node.shape)) {
						if (nameOf(item)) lose("lane-not-drawn", "left-out", "lanes that the original does not draw", item);
					} else found.push(lane);
				}
			}
		};
		kids(el, "laneSet").forEach((set) => walk(set, []));
		if (!found.length) return;
		const across = (shape) => shape ? shape.horizontal === false ? shape.bounds.x : shape.bounds.y : 0;
		found.sort((a, b) => across(a.shape) - across(b.shape) || a.order - b.order);
		block.lanes.push(...found);
		for (const node of members) {
			const id = node.el.attrs.get("id") ?? "";
			node.lane = found.find((lane) => lane.refs.has(id)) ?? found.find((lane) => lane.shape && node.shape && lane.shape.plane === node.shape.plane && holds(lane.shape.bounds, node.shape.bounds));
		}
	}
	/** The box around what a process draws, for a process that has no pool to say where it stands. */
	const around = (members) => {
		const drawn = members.flatMap(({ shape }) => shape ?? []);
		if (!drawn.length) return void 0;
		const { plane } = drawn[0];
		const boxes = drawn.filter((shape) => shape.plane === plane).map(({ bounds }) => bounds);
		const x = Math.min(...boxes.map((box) => box.x));
		const y = Math.min(...boxes.map((box) => box.y));
		return {
			plane,
			bounds: {
				x,
				y,
				width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
				height: Math.max(...boxes.map((box) => box.y + box.height)) - y
			}
		};
	};
	/** Some tools hang the shape of a pool on its process. */
	const poolShape = (participant, mine) => shapeOf(participant) ?? (mine && shapeOf(mine));
	/** Processes that stand in no pool. A participant says that the original has the pool and does not draw it. */
	const loose = [];
	const pools = [];
	const poolOf = /* @__PURE__ */ new Map();
	const hasShapes = (el) => el.children.some((child) => MODEL.test(child.ns) && child.name !== "laneSet" && !!shapeOf(child) || hasShapes(child));
	collaborations.forEach(use);
	for (const participant of participants) {
		use(participant);
		use(kid(participant, "processRef"));
		const target = find(attr(participant, "processRef") ?? kid(participant, "processRef")?.text);
		const mine = target && owned.get(target) === participant ? target : void 0;
		if (target && !mine) lose("process-of-two-pools", "changed", "pools show a process that another pool already holds. They are written without contents", participant);
		if (mine) {
			use(mine);
			written.add(mine);
		}
		if (drawing && !poolShape(participant, mine) && mine && hasShapes(mine)) {
			const block = newBlock();
			readInto(block, mine, void 0, /* @__PURE__ */ new Set([mine]));
			loose.push({
				el: mine,
				block,
				participant
			});
			continue;
		}
		if (drawing && !poolShape(participant, mine) && !(mine && mine.children.some((child) => MODEL.test(child.ns) && child.name !== "laneSet"))) {
			lose("participant-not-drawn", "left-out", "participants that the original does not draw", participant);
			continue;
		}
		const pool = {
			el: participant,
			id: "",
			label: nameOf(participant) || (mine ? nameOf(mine) : ""),
			shape: poolShape(participant, mine),
			order: orderOf.get(participant)
		};
		if (pool.shape?.horizontal === false) lose("vertical-pool", "changed", "pools run from top to bottom. The text always draws from left to right", participant);
		if (mine) {
			keepName(mine, pool.label);
			const block = newBlock();
			readInto(block, mine, void 0, /* @__PURE__ */ new Set([mine]));
			if (block.nodes.length || block.lanes.length) pool.block = block;
			if (drawing && pool.shape && block.nodes.length && !hasShapes(mine)) lose("hidden-pool-contents", "changed", "pools have contents that the original does not draw. The text shows them", participant);
		}
		pools.push(pool);
		poolOf.set(participant.attrs.get("id") ?? "", pool);
	}
	const firstDrawn = find((root.children.find((child) => child.name === "BPMNDiagram" && DIAGRAM.test(child.ns))?.children.find((child) => child.name === "BPMNPlane"))?.attrs.get("bpmnElement"));
	const readTop = (el) => {
		written.add(el);
		use(el);
		const block = newBlock();
		readInto(block, el, void 0, /* @__PURE__ */ new Set([el]));
		loose.push({
			el,
			block
		});
		if (drawing && !hasShapes(el) && el.children.some((child) => Object.hasOwn(TASKS$1, child.name) || Object.hasOwn(EVENTS, child.name))) lose("hidden-process", "changed", "processes are in the file and not in its drawing. The text shows them", el);
		else if (ours && drawing && !callers.get(el) && el !== firstDrawn) lose("call-gone", "changed", "processes belonged to a call that is no longer there. The text shows them. Take them out if the call was deleted on purpose", el);
	};
	processes.filter((el) => !written.has(el) && callers.get(el) !== 1).forEach((el) => {
		if (!written.has(el)) readTop(el);
	});
	processes.forEach((el) => {
		if (!written.has(el)) readTop(el);
	});
	const full = loose.filter(({ block }) => block.nodes.length || block.lanes.length);
	const top = full.length === 1 ? full[0].block : newBlock();
	for (const { el, block, participant } of loose) {
		if (full.length > 1 && (block.nodes.length || block.lanes.length)) {
			const label = participant && nameOf(participant) || nameOf(el) || "Process";
			const pool = {
				el: participant ?? {
					...el,
					attrs: /* @__PURE__ */ new Map()
				},
				id: "",
				label,
				shape: around(block.nodes),
				block,
				order: orderOf.get(el)
			};
			pools.push(pool);
			keepName(el, label);
			if (participant) poolOf.set(participant.attrs.get("id") ?? "", pool);
			lose("pool-added", "changed", "processes stand in no pool. The text puts a pool around each", el, label);
			continue;
		}
		if (participant && nameOf(participant)) lose("pool-not-drawn", "left-out", "pools that the original does not draw. What they hold stands outside every pool", participant);
		if (block !== top) top.flows.push(...block.flows);
	}
	pools.sort((a, b) => (a.shape?.plane ?? 0) - (b.shape?.plane ?? 0) || (a.shape?.bounds.y ?? 0) - (b.shape?.bounds.y ?? 0) || a.order - b.order);
	for (const entry of collaborations) readArtifacts(top, entry);
	for (const node of [...top.nodes]) {
		if (parentOf.get(node.el)?.name !== "collaboration" || !node.shape) continue;
		const pool = pools.find((entry) => entry.block && entry.shape && entry.shape.plane === node.shape.plane && holds(entry.shape.bounds, node.shape.bounds));
		if (!pool) continue;
		top.nodes.splice(top.nodes.indexOf(node), 1);
		pool.block.nodes.push(node);
		node.home = pool.block;
		node.lane = pool.block.lanes.find((lane) => lane.shape && holds(lane.shape.bounds, node.shape.bounds));
	}
	if (!allNodes.length && !pools.length) {
		const other = root.children.find((child) => /^(choreography|globalChoreography|conversation|globalConversation|decision)/i.test(child.name));
		throw new BpmnFileError(other ? "This file holds a ".concat(other.name, " and no process, and the language has no way to write one.") : "This file holds no steps, events or pools.");
	}
	for (const node of allNodes) {
		if (node.hostRef === void 0) continue;
		const host = nodes.get(find(node.hostRef)?.attrs.get("id") ?? "");
		if (host && /^(task|subprocess|call)/.test(host.word)) {
			if (host.home !== node.home) {
				lose("boundary-elsewhere", "changed", "boundary events are filed in another process than the activity they sit on. They are written with the activity", node.el);
				node.home.nodes.splice(node.home.nodes.indexOf(node), 1);
				host.home.nodes.push(node);
				node.home = host.home;
				node.parent = host.parent;
			}
			node.host = host;
			node.lane = host.lane;
			if (node.loose && /:(error|cancel|compensation)$/.test(node.word)) {
				if (!/compensation/.test(node.word)) lose("always-interrupts", "changed", "error or cancel events are marked as not interrupting, which BPMN does not have", node.el);
				node.loose = false;
			}
			continue;
		}
		node.loose = false;
		const trigger = node.word.split(":")[1];
		node.word = trigger && EVENT_TRIGGERS[trigger].includes("intermediate") ? "intermediate:".concat(trigger) : "intermediate";
		lose("boundary-without-host", "changed", "boundary events do not say which activity they sit on. They are written as events in the flow", node.el);
	}
	const boxed = allGroups.map(({ el }) => ({
		el,
		shape: shapeOf(el)
	})).sort((a, b) => (b.shape ? area(b.shape.bounds) : 0) - (a.shape ? area(a.shape.bounds) : 0));
	const placedGroups = [];
	/** The sub-processes and calls that an element is written in. They are never in a group of their own contents. */
	const holders = (el) => {
		const found = /* @__PURE__ */ new Set();
		for (let at = parentOf.get(el); at; at = parentOf.get(at)) for (const node of allNodes) if (node.el === at || at.name === "process" && node.block && calledBy(node.el) === at) for (let outer = node; outer; outer = outer.parent) found.add(outer);
		return found;
	};
	/** The process, sub-process or collaboration around an element. */
	const holder = (el) => {
		const parent = parentOf.get(el);
		return parent?.name === "ioSpecification" ? parentOf.get(parent) : parent;
	};
	for (const { el, shape } of boxed) {
		const value = find(attr(el, "categoryValueRef"));
		if (value) {
			use(value);
			use(parentOf.get(value));
		}
		const label = (value?.attrs.get("value") ?? "").trim() || nameOf(el);
		const id = value?.attrs.get("id");
		const around = holders(el);
		const names = (node) => id !== void 0 && kids(node.el, "categoryValueRef").some((ref) => find(ref.text)?.attrs.get("id") === id);
		const drawnIn = (node) => shape && node.shape && node.shape.plane === shape.plane && !around.has(node) && mostly(shape.bounds, node.shape.bounds);
		const top = allNodes.find((node) => names(node) && !(node.parent && names(node.parent)));
		const namesOther = (node) => kids(node.el, "categoryValueRef").some((ref) => boxed.some((other) => other.el !== el && find(attr(other.el, "categoryValueRef")) === find(ref.text)));
		const byName = ours && !!shape && (!!top || allNodes.filter(drawnIn).every((node) => UNNAMED.has(node.el.name) || namesOther(node)));
		const free = (node) => !!drawnIn(node) && !node.group;
		const first = top ?? allNodes.find((node) => free(node) && holder(node.el) === holder(el)) ?? allNodes.find((node) => free(node) && !node.parent);
		let members = allNodes.filter((node) => !shape ? names(node) : !byName ? drawnIn(node) : UNNAMED.has(node.el.name) ? free(node) && node.home === first?.home && node.lane === first.lane : names(node));
		const chosen = new Set(members);
		const within = (node) => {
			for (let at = node.parent; at; at = at.parent) if (chosen.has(at)) return true;
			return false;
		};
		members = members.filter((node) => !within(node) && !node.host);
		if (byName) {
			for (const node of allNodes) if (node.shape && !node.host && !UNNAMED.has(node.el.name) && !within(node) && !!drawnIn(node) !== chosen.has(node)) lose("group-frame", "changed", "elements stand in the frame of a group that they do not name, or name one from outside its frame. The text goes by the name", node.el, label);
		}
		if (!members.length) {
			lose("group-empty", "left-out", "groups with nothing in them", el, label);
			continue;
		}
		if (members.some((node) => node.group)) {
			lose("group-overlap", "left-out", "groups that share elements with another group", el, label);
			continue;
		}
		if (members.some((node) => node.home !== members[0].home || node.lane !== members[0].lane)) {
			lose("group-across", "left-out", "groups that reach across lanes, pools or sub-processes", el, label);
			continue;
		}
		const group = {
			el,
			id: "",
			label
		};
		placedGroups.push(group);
		for (const node of members) node.group = group;
		const held = (node) => node.group === group || !!node.host && held(node.host) || !!node.parent && held(node.parent);
		if (id !== void 0) {
			for (const node of allNodes.filter(held)) for (const entry of kids(node.el, "categoryValueRef")) if (find(entry.text)?.attrs.get("id") === id) use(entry);
		}
	}
	for (const node of allNodes) if (node.host) node.group = node.host.group;
	const style = options.ids ?? "auto";
	const ids = {};
	const counters = /* @__PURE__ */ new Map();
	function naming(space) {
		const taken = /* @__PURE__ */ new Set();
		return (el, prefix) => {
			const old = el.attrs.get("id") ?? "";
			let id = "";
			if (style !== "short" && WORD.test(old) && !RESERVED.has(old) && (style === "keep" || old.length <= 24 && !GENERATED_ID.test(old))) id = old;
			else if (style === "keep") id = old.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/-+(?!\p{L}|\p{N}|_)|^-+/gu, "");
			while (!id || taken.has(id) || RESERVED.has(id) || !WORD.test(id) || id !== old && byId.has(id)) {
				const next = (counters.get(prefix) ?? 0) + 1;
				counters.set(prefix, next);
				id = "".concat(prefix, next);
			}
			taken.add(id);
			if (old) ids["".concat(space, id)] = old;
			return id;
		};
	}
	const nameNode = naming("");
	const namePool = naming("pool ");
	const nameLane = naming("lane ");
	const upright = new Set(pools.filter((pool) => pool.shape?.horizontal === false).map((pool) => pool.block));
	const arrangeBlock = (block, down) => {
		const place = (node) => {
			if (!node.shape) return [1e400, 1e400];
			const { x, y } = center(node.shape.bounds);
			return down ? [y, x] : [x, y];
		};
		const compare = (a, b) => {
			const [p, q] = [place(a), place(b)];
			return Number(a.artifact) - Number(b.artifact) || (a.shape?.plane ?? 0) - (b.shape?.plane ?? 0) || (p[0] === q[0] ? 0 : p[0] - q[0]) || (p[1] === q[1] ? 0 : p[1] - q[1]) || a.order - b.order;
		};
		block.nodes.sort(compare);
		block.lanes.forEach((lane) => {
			lane.id = nameLane(lane.el, "l");
		});
		block.nodes = block.nodes.filter((node) => !node.host).flatMap((node) => [node, ...block.nodes.filter((other) => other.host === node)]);
		for (const node of block.nodes) {
			node.id = nameNode(node.el, node.prefix);
			if (node.block) arrangeBlock(node.block, down);
		}
	};
	for (const pool of pools) {
		pool.id = namePool(pool.el, "p");
		if (pool.block) arrangeBlock(pool.block, upright.has(pool.block));
	}
	arrangeBlock(top, false);
	/** Lanes need a pool in this spelling of the language. A file may have them without one. */
	const frame = top.lanes.length ? namePool({
		...root,
		attrs: /* @__PURE__ */ new Map()
	}, "p") : void 0;
	placedGroups.forEach((group) => {
		group.id = nameNode(group.el, "gr");
	});
	/** Connectors have no id in the text, so what they connect names them; '#2' is a second one between the same two. */
	const nameFlow = (el, words) => {
		const id = el.attrs.get("id");
		let key = "flow ".concat(words);
		for (let n = 2; Object.hasOwn(ids, key); n++) key = "flow ".concat(words, " #", n);
		if (id) ids[key] = id;
	};
	const carried = {};
	const tally = (what) => {
		carried[what] = (carried[what] ?? 0) + 1;
	};
	const position = /* @__PURE__ */ new Map();
	const list = (block) => {
		for (const node of block.nodes) {
			position.set(node, position.size);
			if (node.block) list(node.block);
		}
	};
	pools.forEach((pool) => pool.block && list(pool.block));
	list(top);
	function nodeAt(ref) {
		const el = find(ref);
		const id = el?.attrs.get("id") ?? "";
		const direct = nodes.get(id);
		if (direct || el?.name !== "dataObject") return direct;
		const references = allNodes.filter((node) => node.el.name === "dataObjectReference" && find(attr(node.el, "dataObjectRef")) === el);
		return references.length === 1 ? references[0] : void 0;
	}
	function flowLines(block) {
		const lines = [];
		for (const { el, from, arrow, to, label } of block.flows) {
			const [source, target] = [nodeAt(from), nodeAt(to)];
			if (!source || !target) {
				const end = find(source ? to : from);
				if (el.name === "sequenceFlow" || !end) lose("connector-without-end", "left-out", "connectors that do not say what they connect", el);
				else if (/Flow$|Association$|^association$/i.test(end.name)) lose("link-to-connector", "left-out", "links from a note to a connector. The note stays, without the link", el, nameOf(end));
				else if (/^data(Input|Output|Object)$|^property$/.test(end.name)) lose("data-link-inside", "left-out", "links to data that is not drawn", el);
				else lose("link-to-container", "left-out", "links to a pool, a lane or a group", el, "".concat(end.name, " ", nameOf(end)).trim());
				continue;
			}
			tally(arrow === "-->" ? "sequence flow" : arrow === "==>" ? "default flow" : "link");
			const words = "".concat(source.id, " ", arrow, " ", target.id);
			checkBreak(label, el);
			lines.push({
				el,
				from: source,
				to: target,
				words,
				text: "".concat(words, label ? ": ".concat(quote(label)) : "")
			});
		}
		const at = (node) => position.get(node);
		const high = (node) => node.shape ? center(node.shape.bounds).y : 0;
		lines.sort((a, b) => at(a.from) - at(b.from) || high(a.to) - high(b.to) || at(a.to) - at(b.to));
		lines.forEach(({ el, words }) => nameFlow(el, words));
		return lines.map(({ text }) => text);
	}
	const lines = [DETECTOR_KEY];
	const put = (depth, text) => lines.push(text ? "  ".repeat(depth) + text : "");
	function writeNode(node, depth) {
		tally(node.word);
		node.markers.forEach((marker) => tally(marker));
		const silent = /^(start|end|intermediate|throw|boundary)(:|$)/.test(node.word) || Object.values(GATEWAYS$1).includes(node.word);
		const label = node.label.trim() || !silent ? " ".concat(quote(node.label)) : "";
		checkBreak(node.label, node.el);
		const host = node.host ? " on ".concat(node.host.id, node.loose ? " non-interrupting" : "") : "";
		const head = "".concat(node.word, " ", node.id, label, host, node.markers.length ? " ".concat(node.markers.join(" ")) : "");
		if (!node.block) {
			put(depth, head);
			return;
		}
		put(depth, "".concat(head, " {"));
		writeBlock(node.block, depth + 1);
		put(depth, "}");
		if (node.folded) {
			put(depth, "".concat(node.id, "@{ view: collapsed }"));
			tally("folded");
		}
	}
	function writeNodes(members, depth) {
		const done = /* @__PURE__ */ new Set();
		for (const node of members) {
			if (!node.group) {
				writeNode(node, depth);
				continue;
			}
			if (done.has(node.group)) continue;
			done.add(node.group);
			tally("group");
			checkBreak(node.group.label, node.group.el);
			put(depth, "group ".concat(node.group.id, " ", quote(node.group.label), " {"));
			members.filter((other) => other.group === node.group).forEach((other) => writeNode(other, depth + 1));
			put(depth, "}");
		}
	}
	function writeBlock(block, depth) {
		for (const lane of block.lanes) {
			tally("lane");
			checkBreak(lane.label, lane.el);
			put(depth, "lane ".concat(lane.id, " ", quote(lane.label), " {"));
			writeNodes(block.nodes.filter((node) => node.lane === lane), depth + 1);
			put(depth, "}");
		}
		writeNodes(block.nodes.filter((node) => !node.lane), depth);
		flowLines(block).forEach((text) => put(depth, text));
	}
	/** The processes that no call opens. A called one is written inside its call. */
	const main = loose.map(({ el }) => el);
	const only = main.length === 1 && !participants.length ? nameOf(main[0]) : "";
	const title = collaborations.length === 1 && nameOf(collaborations[0]) || only || nameOf(root);
	if (only) keepName(main[0], title);
	if (title) checkBreak(title, main[0]);
	const diagram = root.children.find((child) => child.name === "BPMNDiagram" && DIAGRAM.test(child.ns));
	const shown = ours && !!diagram && nameOf(diagram) === title;
	const heading = quote(title).replace(/\\n/g, " ");
	if (title) lines.push(shown ? "title ".concat(heading) : "accTitle: ".concat(heading.slice(1, -1)));
	const whole = collaborations.length === 1 ? collaborations[0] : !collaborations.length && main.length === 1 ? main[0] : void 0;
	const about = whole && kids(whole, "documentation").length === 1 ? kids(whole, "documentation")[0] : void 0;
	const words = about ? allText(about) : "";
	if (about && !hasPicture(about) && !about.children.length && words.length <= 2e3 && !/<\/?[a-z][^>]*>|\\n/i.test(words)) {
		const said = words.split("\n").map((line) => quote(line).slice(1, -1).replace(/\}/g, "#125;")).filter(Boolean);
		if (said.length) use(about);
		if (said.length === 1) lines.push("accDescr: ".concat(said[0]));
		else if (said.length) lines.push("accDescr {", ...said.map((line) => "  ".concat(line)), "}");
	}
	for (const pool of pools) {
		tally("pool");
		put(0, "");
		checkBreak(pool.label, pool.el);
		put(0, "pool ".concat(pool.id, " ", quote(pool.label), pool.block ? " {" : ""));
		if (!pool.block) continue;
		writeBlock(pool.block, 1);
		put(0, "}");
	}
	if (top.nodes.length || top.lanes.length || top.flows.length) {
		if (lines.length > 1) put(0, "");
		if (frame === void 0) writeBlock(top, 0);
		else {
			let owner = parentOf.get(top.lanes[0].el);
			while (owner && owner.name !== "process") owner = parentOf.get(owner);
			const label = owner && nameOf(owner) || title || "Process";
			if (owner) keepName(owner, label);
			lose("lanes-without-pool", "changed", "lanes stand in no pool. The text puts a pool around them", owner, label);
			tally("pool");
			put(0, "pool ".concat(frame, " ", quote(label), " {"));
			writeBlock(top, 1);
			put(0, "}");
		}
	}
	const messages = [];
	for (const item of collaborations.flatMap((entry) => kids(entry, "messageFlow"))) {
		use(item);
		const end = (ref) => {
			const id = find(ref)?.attrs.get("id") ?? "";
			return nodes.get(id)?.id ?? poolOf.get(id)?.id;
		};
		const [from, to] = [end(attr(item, "sourceRef")), end(attr(item, "targetRef"))];
		if (from === void 0 || to === void 0) {
			lose("connector-without-end", "left-out", "connectors that do not say what they connect", item);
			continue;
		}
		const message = use(find(attr(item, "messageRef")));
		let label = nameOf(item);
		if (!label && message && nameOf(message)) {
			label = nameOf(message);
			lose("message-as-label", "changed", "message flows have no name. The name of the message is written on them", item);
		}
		tally("message flow");
		nameFlow(item, "".concat(from, " ~~> ", to));
		checkBreak(label, item);
		messages.push("".concat(from, " ~~> ", to, label ? ": ".concat(quote(label)) : ""));
	}
	if (messages.length) lines.push("", ...messages);
	const text = "".concat(lines.join("\n"), "\n");
	const documentation = [];
	const sweep = (el) => {
		for (const child of el.children) {
			if (DIAGRAM.test(child.ns)) continue;
			if (MODEL.test(child.ns) && (child.name === "incoming" || child.name === "outgoing")) continue;
			if (used.has(child)) {
				sweep(child);
				continue;
			}
			if (!MODEL.test(child.ns)) {
				lose("foreign", "left-out", "elements of another format", child, child.name);
				continue;
			}
			const holder = child.attrs.has("id") && child.name !== "documentation" ? child : el;
			const description = child.name === "documentation" ? allText(child) : void 0;
			if (description === "" && !hasPicture(child)) continue;
			if (description) documentation.push({
				id: el.attrs.get("id"),
				name: nameOf(el) || void 0,
				text: description
			});
			else if (!child.children.length && !child.attrs.size && !child.text.trim()) continue;
			const what = description === "" ? "pictures in descriptions" : Object.hasOwn(LEFT_OUT, child.name) ? LEFT_OUT[child.name] : "\"".concat(child.name, "\" elements");
			lose("left-out-".concat(what), "left-out", what, holder, description?.slice(0, 200) || (child.children.length ? void 0 : child.text.trim().slice(0, 200) || nameOf(child) || void 0));
		}
		if (!MODEL.test(el.ns)) return;
		for (const [key, value] of el.attrs) {
			if (QUIET.has(key) || DEFAULTS[key]?.includes(value)) continue;
			if (key.startsWith("{")) {
				lose("left-out-vendor-attributes", "left-out", "settings that belong to one vendor's tool", el, "".concat(key.replace(/^\{.*\}/, ""), "=", value).slice(0, 200));
				continue;
			}
			if (key === "isExecutable") lose("executable", "changed", "processes are marked as ready to run on an engine. The text is a drawing", el);
			else lose("attribute-".concat(key), "left-out", "\"".concat(key, "\" settings"), el, value.slice(0, 200));
		}
	};
	sweep(root);
	for (const el of processes) if (nameOf(el) && !namedProcesses.has(el)) lose("process-name", "left-out", "process names missing from their own pool, call or title", el);
	if (planes > 1) lose("several-diagrams", "changed", "the file has ".concat(planes, " drawings. The text holds everything in one"), root);
	if (drawing) lose("positions", "changed", "the drawing is laid out again by the plugin. Positions and sizes are not kept", root);
	if (colored) lose("colors", "left-out", "colors", root, "".concat(colored, " shapes and connectors"));
	const { diagnostics } = analyze(text, 0);
	return {
		text,
		report: {
			carried: Object.fromEntries(Object.entries(carried).sort(([a], [b]) => a.localeCompare(b))),
			losses: [...losses.values()].sort((a, b) => Number(a.effect === "left-out") - Number(b.effect === "left-out") || b.count - a.count),
			documentation,
			ids,
			diagnostics: diagnostics.map(({ severity, code, message }) => ({
				severity,
				code,
				message
			}))
		}
	};
}
// app/src/lib/exchange/export.ts
/**
* export.ts
*
* Writes process-map text as a BPMN 2.0 XML file, with the drawing that other tools need to show it.
*
* The plugin's own parser reads the text and its own layout places it, so a file opens in another
* tool with the picture that Mermaid draws. What the text cannot say is not made up: where the
* standard demands a value, the report names it.
*/
var BpmnTextError = class extends Error {
	problems;
	constructor(problems) {
		super(problems.map(({ line, message }) => "Line ".concat(line, ": ", message)).join("\n"));
		this.problems = problems;
	}
};
var TASKS = {
	user: "userTask",
	service: "serviceTask",
	script: "scriptTask",
	send: "sendTask",
	receive: "receiveTask",
	manual: "manualTask",
	rule: "businessRuleTask"
};
var GLOBALS = {
	task: "globalTask",
	user: "globalUserTask",
	manual: "globalManualTask",
	script: "globalScriptTask",
	rule: "globalBusinessRuleTask"
};
var GATEWAYS = {
	xor: "exclusiveGateway",
	and: "parallelGateway",
	or: "inclusiveGateway",
	event: "eventBasedGateway",
	complex: "complexGateway"
};
var DEFINITIONS = {
	message: "messageEventDefinition",
	timer: "timerEventDefinition",
	error: "errorEventDefinition",
	escalation: "escalationEventDefinition",
	cancel: "cancelEventDefinition",
	compensation: "compensateEventDefinition",
	conditional: "conditionalEventDefinition",
	link: "linkEventDefinition",
	signal: "signalEventDefinition",
	terminate: "terminateEventDefinition"
};
var eventTag = (node) => node.attachedTo ? "boundaryEvent" : node.position === "start" ? "startEvent" : node.position === "end" ? "endEvent" : node.throwing ? "intermediateThrowEvent" : "intermediateCatchEvent";
var isData = ({ kind }) => kind === "data" || kind === "store";
/** A sequence flow can start or end here. */
var isFlowNode = (node) => node.kind !== "note" && !isData(node);
var tag = (name, attrs = {}, children = [], text) => ({
	name,
	attrs,
	children: children.filter((child) => !!child),
	text
});
function print({ name, attrs, children, text }, depth) {
	const pad = "  ".repeat(depth);
	const head = "".concat(pad, "<", name, Object.entries(attrs).filter(([, value]) => value !== void 0).map(([key, value]) => " ".concat(key, "=\"", escapeXml(String(value)), "\"")).join(""));
	if (text !== void 0) return "".concat(head, ">", escapeXml(text).replace(/&#10;/g, "\n").replace(/&quot;/g, "\""), "</", name, ">\n");
	if (!children.length) return "".concat(head, " />\n");
	return "".concat(head, ">\n", children.map((child) => print(child, depth + 1)).join(""), pad, "</", name, ">\n");
}
var named = (label) => {
	return (label ?? "").replace(/\\n|<br\s*\/?>/gi, "\n").trim() || void 0;
};
var round = (value) => Math.round(value * 100) / 100;
function exportBpmn(source, options = {}) {
	const { db, issues, tokens } = parseSource(source);
	const errors = issues.filter((issue) => issue.severity === "error");
	if (errors.length) throw new BpmnTextError(errors.map(({ line, code, message }) => ({
		line,
		code,
		message
	})));
	const problems = validate(db);
	const missing = problems.filter((problem) => problem.missingId !== void 0);
	if (missing.length) throw new BpmnTextError(missing.map(({ line, code, message }) => ({
		line: line ?? 0,
		code,
		message
	})));
	if (!db.getNodes().length && !db.getPools().length) throw new BpmnTextError([{
		line: 1,
		code: "EMPTY",
		message: "The diagram has no elements, so there is nothing to write."
	}]);
	const notes = /* @__PURE__ */ new Map();
	const note = (code, message, id) => {
		const found = notes.get(code);
		if (found) found.ids.push(id);
		else notes.set(code, {
			code,
			message,
			ids: [id]
		});
	};
	const written = {};
	const count = (what) => {
		written[what] = (written[what] ?? 0) + 1;
	};
	const taken = /* @__PURE__ */ new Set();
	const unique = (wanted) => {
		const base = /^[\p{L}_]/u.test(wanted) ? wanted.replace(/[^\p{L}\p{M}\p{N}_.-]/gu, "_") : "_".concat(wanted.replace(/[^\p{L}\p{M}\p{N}_.-]/gu, "_"));
		let id = base;
		for (let n = 2; taken.has(id); n++) id = "".concat(base, "_", n);
		taken.add(id);
		return id;
	};
	const original = (key) => options.ids && Object.hasOwn(options.ids, key) ? options.ids[key] : void 0;
	const nodes = db.getNodes();
	const nodeById = new Map(nodes.map((node) => [node.id, node]));
	const idOf = /* @__PURE__ */ new Map();
	const giveIds = (space, entries) => {
		for (const known of [true, false]) for (const { key, id } of entries) {
			const old = original("".concat(space, id));
			if (old !== void 0 === known) idOf.set(key, unique(old ?? id));
		}
	};
	const laneKey = (lane) => "lane\u0000".concat(lane.parentId === void 0 ? "pool ".concat(lane.poolId) : "in ".concat(lane.parentId), "\u0000", lane.id);
	giveIds("", nodes.map(({ id }) => ({
		key: "node\u0000".concat(id),
		id
	})));
	giveIds("", db.getGroups().map(({ id }) => ({
		key: "group\u0000".concat(id),
		id
	})));
	giveIds("pool ", db.getPools().filter((pool) => !pool.implicit).map(({ id }) => ({
		key: "pool\u0000".concat(id),
		id
	})));
	giveIds("lane ", db.getLanes().map((lane) => ({
		key: laneKey(lane),
		id: lane.id
	})));
	const ref = (node) => idOf.get("node\u0000".concat(node.id));
	const groupRef = (id) => idOf.get("group\u0000".concat(id));
	const arrow = (flow) => flow.kind === "message" ? "~~>" : flow.kind === "default" ? "==>" : flow.kind === "association" ? flow.directed ? "..>" : "---" : "-->";
	const seen = /* @__PURE__ */ new Map();
	const flowIds = /* @__PURE__ */ new Map();
	const unnamed = [];
	for (const flow of db.getFlows()) {
		const words = "flow ".concat(flow.source, " ", arrow(flow), " ", flow.target);
		const n = (seen.get(words) ?? 0) + 1;
		seen.set(words, n);
		const old = original(n === 1 ? words : "".concat(words, " #", n));
		if (old === void 0) unnamed.push(flow);
		else flowIds.set(flow.id, unique(old));
	}
	unnamed.forEach((flow, place) => flowIds.set(flow.id, unique("Flow_".concat(place + 1))));
	/** A process or sub-process: 'in x' for a node with contents, 'pool x', or '' outside all pools. */
	const scopeOf = (node) => node.parentId !== void 0 ? "in ".concat(node.parentId) : node.poolId !== void 0 && !db.getPools().find((pool) => pool.id === node.poolId)?.implicit ? "pool ".concat(node.poolId) : "";
	const outerScope = (scope) => scope.startsWith("in ") ? scopeOf(nodeById.get(scope.slice(3))) : void 0;
	const trail = (scope) => scope === void 0 ? [] : [scope, ...trail(outerScope(scope))];
	const shared = (flow) => {
		const [from, to] = [nodeById.get(flow.source), nodeById.get(flow.target)];
		if (!from || !to) return void 0;
		const outer = trail(scopeOf(to));
		return trail(scopeOf(from)).find((scope) => outer.includes(scope));
	};
	const processOf = (scope) => scope.startsWith("in ") ? processOf(outerScope(scope)) : scope;
	/** Where a sequence flow is written. One between two processes is not BPMN, but it is not lost either. */
	const homeOf = (flow) => shared(flow) ?? processOf(scopeOf(nodeById.get(flow.source)));
	const flows = db.getFlows();
	const sequence = flows.filter(({ kind }) => kind === "sequence" || kind === "conditional" || kind === "default");
	const conditional = conditionsOf(db);
	const roots = [];
	/** Processes that a call holds, written next to the one that calls them. */
	const called = [];
	const inputs = /* @__PURE__ */ new Map();
	const outputs = /* @__PURE__ */ new Map();
	const associations = [];
	for (const flow of flows.filter(({ kind }) => kind === "association")) {
		const [from, to] = [nodeById.get(flow.source), nodeById.get(flow.target)];
		const add = (map, id) => map.set(id, [...map.get(id) ?? [], flow]);
		const throws = (node) => node.kind === "event" && (node.position === "end" || !!node.throwing);
		const catches = (node) => node.kind === "event" && !throws(node);
		if (flow.directed && isData(from) && (isActivity(to) || throws(to))) add(inputs, to.id);
		else if (flow.directed && isData(to) && (isActivity(from) || catches(from))) add(outputs, from.id);
		else associations.push(flow);
		if (flow.label) note("link-label", "BPMN has no name for an association, so these labels are left out.", flow.id);
	}
	function dataLinks(node) {
		const [ins, outs] = [inputs.get(node.id) ?? [], outputs.get(node.id) ?? []];
		if (!ins.length && !outs.length) return [];
		const id = ref(node);
		const input = ins.map(() => unique("".concat(id, "_input")));
		const output = outs.map(() => unique("".concat(id, "_output")));
		const dataInputs = input.map((item) => tag("dataInput", { id: item }));
		const dataOutputs = output.map((item) => tag("dataOutput", { id: item }));
		const inputSet = tag("inputSet", {}, input.map((item) => tag("dataInputRefs", {}, [], item)));
		const outputSet = tag("outputSet", {}, output.map((item) => tag("dataOutputRefs", {}, [], item)));
		const into = ins.map((flow, i) => tag("dataInputAssociation", { id: flowIds.get(flow.id) }, [tag("sourceRef", {}, [], ref(nodeById.get(flow.source))), tag("targetRef", {}, [], input[i])]));
		const outof = outs.map((flow, i) => tag("dataOutputAssociation", { id: flowIds.get(flow.id) }, [tag("sourceRef", {}, [], output[i]), tag("targetRef", {}, [], ref(nodeById.get(flow.target)))]));
		ins.concat(outs).forEach(() => count("data link"));
		if (isActivity(node)) return [
			tag("ioSpecification", {}, [
				...dataInputs,
				...dataOutputs,
				inputSet,
				outputSet
			]),
			...into,
			...outof
		];
		return ins.length ? [
			...dataInputs,
			...into,
			inputSet
		] : [
			...dataOutputs,
			...outof,
			outputSet
		];
	}
	const categories = new Map(db.getGroups().map((group) => [group.id, unique("".concat(groupRef(group.id), "_value"))]));
	function flowNode(node) {
		const id = ref(node);
		const name = named(node.label);
		const common = [
			...node.groupId !== void 0 && categories.has(node.groupId) ? [tag("categoryValueRef", {}, [], categories.get(node.groupId))] : [],
			...sequence.filter((flow) => flow.target === node.id).map((flow) => tag("incoming", {}, [], flowIds.get(flow.id))),
			...sequence.filter((flow) => flow.source === node.id).map((flow) => tag("outgoing", {}, [], flowIds.get(flow.id)))
		];
		const start = sequence.find((flow) => flow.source === node.id && flow.kind === "default");
		const chooses = isActivity(node) || node.kind === "gateway" && [
			"xor",
			"or",
			"complex"
		].includes(node.subtype ?? "");
		if (start && !chooses) {
			for (const flow of sequence) if (flow.source === node.id && flow.kind === "default") note("default-not-allowed", "BPMN allows a default path only out of a choice or an activity. These are written as ordinary paths.", flow.id);
		}
		if (start && chooses) {
			for (const flow of sequence) if (flow !== start && flow.source === node.id && flow.kind === "default") note("second-default", "BPMN allows one default path out of a step. The first one is kept, and these are written as ordinary paths.", flow.id);
		}
		const attrs = {
			id,
			name,
			default: start && chooses ? flowIds.get(start.id) : void 0
		};
		if (node.kind === "gateway") {
			count("gateway");
			return [tag(GATEWAYS[node.subtype ?? "xor"], attrs, common)];
		}
		if (node.kind === "event") {
			count("event");
			const several = node.subtype === "multiple" || node.subtype === "parallel-multiple";
			if (several) note("several-triggers", "The text does not say which triggers these events have, and BPMN needs at least two. A message and a signal stand in for them.", node.id);
			const definitions = (several ? ["message", "signal"] : node.subtype ? [node.subtype] : []).map((trigger) => {
				const own = unique("".concat(id, "_", trigger));
				return tag(DEFINITIONS[trigger], {
					id: own,
					name: trigger === "link" ? name ?? own : void 0
				}, trigger === "conditional" ? [tag("condition", {}, [], name ?? "")] : []);
			});
			return [tag(eventTag(node), {
				...attrs,
				default: void 0,
				parallelMultiple: node.subtype === "parallel-multiple" ? true : void 0,
				attachedToRef: node.attachedTo ? ref(nodeById.get(node.attachedTo)) : void 0,
				cancelActivity: node.nonInterrupting ? false : void 0
			}, [
				...common,
				...dataLinks(node),
				...definitions
			])];
		}
		const marks = node.repeat === "loop" ? [tag("standardLoopCharacteristics")] : node.repeat ? [tag("multiInstanceLoopCharacteristics", { isSequential: node.repeat === "sequential" })] : [];
		const activity = {
			...attrs,
			isForCompensation: node.compensation ? true : void 0
		};
		const body = [
			...common,
			...dataLinks(node),
			...marks
		];
		if (node.kind === "task") {
			count("task");
			return [tag(TASKS[node.subtype ?? ""] ?? "task", activity, body)];
		}
		if (node.kind === "subprocess") {
			count("sub-process");
			return [tag("subProcess", activity, [...body, ...node.expanded ? contents("in ".concat(node.id)) : []])];
		}
		count("call");
		let target;
		if (node.subtype) {
			target = unique("".concat(id, "_", node.subtype));
			roots.push(tag(GLOBALS[node.subtype], {
				id: target,
				name
			}));
		} else if (node.expanded) {
			target = calledIds.get(node.id);
			called.push(tag("process", {
				id: target,
				name,
				isExecutable: false
			}, contents("in ".concat(node.id), true)));
		}
		return [tag("callActivity", {
			...activity,
			calledElement: target
		}, body)];
	}
	function dataElement(node) {
		const id = ref(node);
		const [, plain, state] = /^([\s\S]*)\n\[([^\]\n]+)\]$/.exec(named(node.label) ?? "") ?? [
			void 0,
			named(node.label),
			void 0
		];
		const group = node.groupId !== void 0 && categories.has(node.groupId) && tag("categoryValueRef", {}, [], categories.get(node.groupId));
		const mark = state !== void 0 && tag("dataState", { name: state });
		count("data");
		if (node.kind === "store") {
			const store = unique("".concat(id, "_store"));
			roots.push(tag("dataStore", {
				id: store,
				name: plain
			}));
			return [tag("dataStoreReference", {
				id,
				name: plain,
				dataStoreRef: store
			}, [group, mark])];
		}
		const object = unique("".concat(id, "_object"));
		return [tag("dataObject", {
			id: object,
			name: plain,
			isCollection: node.subtype === "collection" ? true : void 0
		}), tag("dataObjectReference", {
			id,
			name: plain,
			dataObjectRef: object
		}, [group, mark])];
	}
	const isPort = (node) => node.kind === "data" && (node.subtype === "input" || node.subtype === "output");
	/** The process around a scope: BPMN gives inputs and outputs to a process, not to a sub-process in it. */
	const processScope = (scope) => scope.startsWith("in ") && nodeById.get(scope.slice(3)).kind !== "call" ? processScope(outerScope(scope)) : scope;
	function ports(scope) {
		const mine = nodes.filter((node) => isPort(node) && processScope(scopeOf(node)) === scope);
		if (!mine.length) return [];
		for (const node of mine) {
			count("data");
			if (scopeOf(node) !== scope) note("process-data", "BPMN gives inputs and outputs to a whole process. These stand in a sub-process and are written outside it, and outside a group in it.", node.id);
		}
		const list = (role) => mine.filter((node) => node.subtype === role);
		return [tag("ioSpecification", {}, [
			...list("input").map((node) => tag("dataInput", {
				id: ref(node),
				name: named(node.label)
			})),
			...list("output").map((node) => tag("dataOutput", {
				id: ref(node),
				name: named(node.label)
			})),
			tag("inputSet", {}, list("input").map((node) => tag("dataInputRefs", {}, [], ref(node)))),
			tag("outputSet", {}, list("output").map((node) => tag("dataOutputRefs", {}, [], ref(node))))
		])];
	}
	const textNote = (node) => {
		count("note");
		return tag("textAnnotation", { id: ref(node) }, [tag("text", {}, [], named(node.label) ?? "")]);
	};
	const link = (flow) => {
		count("link");
		return tag("association", {
			id: flowIds.get(flow.id),
			associationDirection: flow.directed ? "One" : "None",
			sourceRef: ref(nodeById.get(flow.source)),
			targetRef: ref(nodeById.get(flow.target))
		});
	};
	/** Where a group is written. An input or output that moves out of its sub-process leaves its group behind. */
	const groupScope = (id) => {
		const member = nodes.find((node) => node.groupId === id && !node.attachedTo && !(isPort(node) && processScope(scopeOf(node)) !== scopeOf(node)));
		return member && scopeOf(member);
	};
	const groupTag = (id) => {
		count("group");
		return tag("group", {
			id: groupRef(id),
			categoryValueRef: categories.get(id)
		});
	};
	function contents(scope, isProcess = false) {
		const members = nodes.filter((node) => scopeOf(node) === scope);
		const lanes = db.getLanes().filter((lane) => (lane.parentId !== void 0 ? "in ".concat(lane.parentId) : db.getPools().find((pool) => pool.id === lane.poolId)?.implicit ? "" : "pool ".concat(lane.poolId)) === scope);
		const parent = scope.startsWith("in ") ? scope.slice(3) : void 0;
		lanes.forEach(() => count("lane"));
		return [
			...isProcess ? ports(scope) : [],
			...lanes.length ? [tag("laneSet", { id: unique("LaneSet") }, lanes.map((lane) => tag("lane", {
				id: idOf.get(laneKey(lane)),
				name: named(lane.label)
			}, members.filter((node) => isFlowNode(node) && node.laneId === lane.id && node.laneParentId === parent).map((node) => tag("flowNodeRef", {}, [], ref(node))))))] : [],
			...members.filter(isFlowNode).flatMap(flowNode),
			...members.filter((node) => isData(node) && !isPort(node)).flatMap(dataElement),
			...sequence.filter((flow) => homeOf(flow) === scope).map((flow) => {
				count("sequence flow");
				return tag("sequenceFlow", {
					id: flowIds.get(flow.id),
					name: named(flow.label),
					sourceRef: ref(nodeById.get(flow.source)),
					targetRef: ref(nodeById.get(flow.target))
				}, conditional.has(flow.id) ? [tag("conditionExpression", {}, [], named(flow.label))] : []);
			}),
			...members.filter((node) => node.kind === "note" && !(scope === "" && collaborates)).map(textNote),
			...associations.filter((flow) => shared(flow) === scope && !(scope === "" && collaborates)).map(link),
			...db.getGroups().filter(({ id }) => groupScope(id) === scope && !(scope === "" && collaborates)).map(({ id }) => groupTag(id))
		];
	}
	const pools = db.getPools().filter((pool) => !pool.implicit);
	const messages = flows.filter(({ kind }) => kind === "message");
	const collaborates = pools.length > 0 || messages.length > 0;
	const collaborationId = collaborates ? unique("Collaboration_1") : void 0;
	const processIds = /* @__PURE__ */ new Map();
	const calledIds = new Map(nodes.filter((node) => node.kind === "call" && node.expanded).map((node) => [node.id, unique("".concat(ref(node), "_process"))]));
	const title = named(db.getDiagramTitle()) ?? named(db.getAccTitle());
	const description = named(db.getAccDescription());
	if (db.getDiagramTitle() && db.getAccTitle() && db.getDiagramTitle() !== db.getAccTitle()) note("second-title", "BPMN has one name for a diagram. The title is kept, and accTitle is left out.", "accTitle");
	const about = description ? [tag("documentation", {}, [], description)] : [];
	const processes = [];
	for (const pool of pools) {
		const scope = "pool ".concat(pool.id);
		if (!nodes.some((node) => scopeOf(node) === scope) && !db.getLanes().some((lane) => lane.poolId === pool.id)) continue;
		const id = unique("Process_".concat(idOf.get("pool\u0000".concat(pool.id))));
		processIds.set(pool.id, id);
		processes.push(tag("process", {
			id,
			name: named(pool.label),
			isExecutable: false
		}, contents(scope, true)));
	}
	const loose = nodes.filter((node) => scopeOf(node) === "");
	let looseId;
	if (loose.some((node) => node.kind !== "note") || db.getPools().some((pool) => pool.implicit) || !collaborates) {
		looseId = unique("Process_1");
		processes.push(tag("process", {
			id: looseId,
			name: collaborates ? void 0 : title,
			isExecutable: false
		}, [...collaborates ? [] : about, ...contents("", true)]));
	}
	const endRef = (id) => {
		const node = nodeById.get(id);
		return node ? ref(node) : idOf.get("pool\u0000".concat(id));
	};
	const collaboration = collaborates && tag("collaboration", {
		id: collaborationId,
		name: title
	}, [
		...about,
		...looseId === void 0 ? [] : [tag("participant", {
			id: unique("Participant_1"),
			processRef: looseId
		})],
		...pools.map((pool) => {
			count("pool");
			return tag("participant", {
				id: idOf.get("pool\u0000".concat(pool.id)),
				name: named(pool.label),
				processRef: processIds.get(pool.id)
			});
		}),
		...messages.map((flow) => {
			count("message flow");
			return tag("messageFlow", {
				id: flowIds.get(flow.id),
				name: named(flow.label),
				sourceRef: endRef(flow.source),
				targetRef: endRef(flow.target)
			});
		}),
		...loose.filter((node) => node.kind === "note").map(textNote),
		...associations.filter((flow) => !shared(flow)).map(link),
		...db.getGroups().filter(({ id }) => groupScope(id) === "").map(({ id }) => groupTag(id))
	]);
	const groups = db.getGroups().filter(({ id }) => groupScope(id) !== void 0);
	for (const { id } of db.getGroups()) if (groupScope(id) === void 0 && nodes.some((node) => node.groupId === id)) note("group-left-out", "Nothing is left in these groups once their data is written outside, so they are left out.", id);
	if (groups.length) roots.push(tag("category", { id: unique("Category_1") }, groups.map((group) => tag("categoryValue", {
		id: categories.get(group.id),
		value: named(group.label)
	}))));
	const outside = (box) => box && box.lines.length > 0 && tag("bpmndi:BPMNLabel", {}, [tag("dc:Bounds", {
		x: round(box.anchor === "start" ? box.x : box.anchor === "end" ? box.x - box.width : box.x - box.width / 2),
		y: round(box.y - box.height / 2),
		width: round(box.width),
		height: round(box.height)
	})]);
	/**
	* A call runs a process of its own, which gets its own drawing. Inside the frame of the call, bpmn-js draws nothing of it
	* and saves the file without the places of its steps.
	*/
	const apart = (id) => calledIds.has(id);
	const closed = new Map([...calledIds.keys()].map((id) => [id, "collapsed"]));
	/** The ids that each drawing shows. */
	const pages = [];
	function plane(page, element, focus) {
		const layout = layoutGraph(page);
		const drawn = new Map(page.getNodes().map((node) => [node.id, node]));
		const bounds = (x, y, width, height) => tag("dc:Bounds", {
			x: round(x),
			y: round(y),
			width: round(width),
			height: round(height)
		});
		const shape = (id, box, attrs = {}, label) => tag("bpmndi:BPMNShape", {
			id: unique("".concat(id, "_di")),
			bpmnElement: id,
			...attrs
		}, [box, label]);
		/** What a name of a connector should not cover: shapes, other names and lines. */
		const taken = [
			...layout.nodes.filter(({ id }) => !drawn.get(id)?.expanded).map(({ x, y, width, height }) => ({
				x1: x - width / 2,
				y1: y - height / 2,
				x2: x + width / 2,
				y2: y + height / 2
			})),
			...layout.nodes.flatMap(({ label }) => label ? labelRect(label) : []),
			...layout.edges.flatMap(({ points }) => points.slice(1).map((to, i) => ({
				x1: Math.min(points[i].x, to.x),
				y1: Math.min(points[i].y, to.y),
				x2: Math.max(points[i].x, to.x),
				y2: Math.max(points[i].y, to.y)
			})))
		];
		/** Our renderers break the line behind a name. Other tools draw the line through it, so there the name stands beside it. */
		const besideLine = ({ points }, label) => {
			const { x1, y1, x2, y2 } = labelRect(label);
			const [width, height] = [x2 - x1, y2 - y1];
			const middle = (x1 + x2) / 2;
			const under = points.findIndex((to, i) => {
				const from = points[i - 1];
				return from !== void 0 && Math.max(Math.min(from.x, to.x), x1) <= Math.min(Math.max(from.x, to.x), x2) && Math.max(Math.min(from.y, to.y), y1) <= Math.min(Math.max(from.y, to.y), y2);
			});
			if (under < 0) return label;
			const line = points[under];
			const level = Math.abs(line.y - points[under - 1].y) < Math.abs(line.x - points[under - 1].x);
			const places = [-1, 1].map((side) => {
				const place = level ? {
					x: middle,
					y: line.y + side * (height / 2 + 2)
				} : {
					x: line.x - side * (width / 2 + 4),
					y: label.y
				};
				const box = {
					x1: place.x - width / 2,
					y1: place.y - height / 2,
					x2: place.x + width / 2,
					y2: place.y + height / 2
				};
				return {
					place,
					box,
					hits: taken.filter((other) => other.x1 < box.x2 && other.x2 > box.x1 && other.y1 < box.y2 && other.y2 > box.y1).length
				};
			});
			const best = places[1].hits < places[0].hits ? places[1] : places[0];
			taken.push(best.box);
			return {
				...label,
				...best.place,
				anchor: "middle"
			};
		};
		pages.push(new Set([...page.getNodes(), ...page.getPools()].map(({ id }) => id).filter((id) => id !== focus)));
		const items = [];
		for (const pool of layout.pools) {
			if (page.getPools().find(({ id }) => id === pool.id)?.implicit || pool.id === focus) continue;
			items.push(shape(idOf.get("pool\u0000".concat(pool.id)), bounds(pool.x, pool.y, pool.width, pool.height), { isHorizontal: true }));
		}
		const laneShapes = (parent) => layout.lanes.filter((lane) => lane.parentId === parent).map((lane) => {
			const key = focus !== void 0 && lane.poolId === focus && lane.parentId === void 0 ? "lane\u0000in ".concat(focus, "\u0000", lane.id) : "lane\u0000".concat(lane.parentId === void 0 ? "pool ".concat(lane.poolId) : "in ".concat(lane.parentId), "\u0000", lane.id);
			return shape(idOf.get(key), bounds(lane.x, lane.y, lane.width, lane.height), { isHorizontal: true });
		});
		items.push(...laneShapes(void 0));
		for (const placed of [...layout.nodes].sort((a, b) => a.depth - b.depth || Number(!!drawn.get(a.id)?.attachedTo) - Number(!!drawn.get(b.id)?.attachedTo))) {
			const node = drawn.get(placed.id);
			const box = bounds(placed.x - placed.width / 2, placed.y - placed.height / 2, placed.width, placed.height);
			const open = node.kind === "subprocess" || node.kind === "call" && !node.subtype ? { isExpanded: !!node.expanded || apart(node.id) && db.getViews().get(node.id) !== "collapsed" } : {};
			const mark = node.kind === "gateway" && node.subtype === "xor" ? { isMarkerVisible: true } : {};
			const label = (node.kind === "event" || node.kind === "gateway" || isData(node)) && outside(placed.label);
			items.push(shape(ref(nodeById.get(node.id)), box, {
				...open,
				...mark
			}, label));
			const around = ({ x, y, width, height }) => placed.x >= x && placed.x <= x + width && placed.y >= y && placed.y <= y + height;
			const isIn = (lane) => lane.id === node.laneId && lane.poolId === (node.poolId ?? "") && node.laneParentId === node.parentId;
			const elsewhere = !isFlowNode(node) && (layout.lanes.some((lane) => lane.parentId === node.parentId && around(lane) && !isIn(lane)) || node.poolId === void 0 && node.parentId === void 0 && layout.pools.some(around));
			if (elsewhere) note("drawn-in-lane", "Notes and data are drawn beside what they are connected to. These stand in a lane or pool that the text does not put them in, and a tool can read them as part of it.", node.id);
			const hasSteps = (id) => nodes.some((member) => member.groupId === id && member.kind !== "note" && !isPort(member));
			if (!(isPort(node) && processScope(scopeOf(node)) !== scopeOf(node)) && (node.kind === "note" || isPort(node) || node.groupId === void 0)) {
				const top = {
					x: placed.x - placed.width / 2,
					y: placed.y - placed.height / 2,
					width: placed.width,
					height: placed.height
				};
				const frames = layout.groups.filter((group) => (node.kind === "note" || isPort(node) || !hasSteps(group.id)) && groupScope(group.id) === scopeOf(node) && mostly(group, top));
				if (frames.some(({ id }) => id !== node.groupId) || node.groupId !== void 0 && (elsewhere || !frames.length)) note("drawn-in-group", "BPMN does not say which group a note, an input or an output belongs to. Here the frame of a group is drawn over an element from outside it, or not over one of its own, so a tool can read it as part of another group or of none.", node.id);
			}
			if (node.expanded) items.push(...laneShapes(node.id));
		}
		for (const group of layout.groups.filter(({ id }) => groupScope(id) !== void 0)) items.push(shape(groupRef(group.id), bounds(group.x, group.y, group.width, group.height)));
		for (const edge of layout.edges) {
			const id = flowIds.get(edge.id);
			items.push(tag("bpmndi:BPMNEdge", {
				id: unique("".concat(id, "_di")),
				bpmnElement: id
			}, [...edge.points.map(({ x, y }) => tag("di:waypoint", {
				x: round(x),
				y: round(y)
			})), outside(edge.label && besideLine(edge, edge.label))]));
		}
		return tag("bpmndi:BPMNPlane", {
			id: unique("".concat(element, "_plane")),
			bpmnElement: element
		}, items);
	}
	const first = fold(db, { reader: closed });
	const diagrams = [tag("bpmndi:BPMNDiagram", {
		id: unique("BPMNDiagram_1"),
		name: named(db.getDiagramTitle())
	}, [plane(first, collaborationId ?? looseId)])];
	for (const node of nodes.filter(({ id, expanded }) => expanded && (apart(id) || db.getViews().get(id) === "collapsed"))) diagrams.push(tag("bpmndi:BPMNDiagram", {
		id: unique("BPMNDiagram_1"),
		name: named(node.label)
	}, [plane(fold(db, {
		focus: node.id,
		reader: closed
	}), node.kind === "call" ? calledIds.get(node.id) : ref(node), node.id)]));
	for (const { id, source, target } of db.getFlows()) if (!pages.some((page) => page.has(source) && page.has(target))) note("ends-inside", "These connectors lead into a folded sub-process or a call, so no drawing holds both ends. They stay in the file, but bpmn.io and Camunda Modeler do not show them.", id);
	for (const { id, link } of db.getNodes()) if (link) note("links", "BPMN has no standard place for the link of a step, so these are left out.", id);
	if (tokens.some((token) => token.kind === "comment" && !/^%%\s*(\{|$)/.test(source.slice(token.start, token.end)))) note("comments", "Comments in the text have no place in a BPMN file and are left out.", "%%");
	return {
		xml: "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n".concat(print(tag("definitions", {
			xmlns: "http://www.omg.org/spec/BPMN/20100524/MODEL",
			"xmlns:bpmndi": "http://www.omg.org/spec/BPMN/20100524/DI",
			"xmlns:dc": "http://www.omg.org/spec/DD/20100524/DC",
			"xmlns:di": "http://www.omg.org/spec/DD/20100524/DI",
			id: unique("Definitions_1"),
			name: title,
			targetNamespace: NAMESPACE,
			exporter: EXPORTER
		}, [
			collaboration,
			...processes,
			...called,
			...roots,
			...diagrams
		]), 0)),
		report: {
			written: Object.fromEntries(Object.entries(written).sort(([a], [b]) => a.localeCompare(b))),
			notes: [...notes.values()],
			warnings: [...issues.map(({ line, code, message }) => ({
				line,
				code,
				message
			})), ...problems.map(({ line, code, message }) => ({
				line,
				code,
				message
			}))]
		}
	};
}
// app/src/lib/exchange/markdown.ts
/** The process diagrams in a Markdown text: fenced with ''' or ~~~, or Azure DevOps' '::: mermaid'. */
function findDiagrams(markdown) {
	const lines = markdown.replace(/^\ufeff/, "").split(/\r\n?|\n/);
	const found = [];
	for (let i = 0; i < lines.length; i++) {
		const open = /^([ \t>]*)(\x60{3,}|~{3,}|:{3,})[ \t]*([\w-]*)/.exec(lines[i]);
		if (!open) continue;
		const [, lead, fence, language] = open;
		const close = new RegExp("^[ \\t>]*\\".concat(fence[0], "{", fence.length, ",}[ \\t]*$"));
		const start = i + 1;
		let end = start;
		while (end < lines.length && !close.test(lines[end])) end++;
		const strip = lead.includes(">") ? /^[ \t]*(?:>[ \t]?)+/ : new RegExp("^[ \\t]{0,".concat(lead.length, "}"));
		const code = lines.slice(start, end).map((line) => line.replace(strip, "")).join("\n");
		if (/^(mermaid|bpmn|bpmn-beta|process-map|mmd)$/i.test(language) && HEADER_LINE.test(code)) found.push({
			code: "".concat(code, "\n"),
			line: start + 1
		});
		i = end;
	}
	return found;
}
// app/src/lib/exchange/cli.ts
/**
* bpmn-exchange.mjs
*
*   node bpmn-exchange.mjs <model.bpmn> [out.mmd|out.md]     BPMN 2.0 XML to process-map text
*   node bpmn-exchange.mjs <diagram.mmd|notes.md> [out.bpmn] process-map text to BPMN 2.0 XML
*
* One file, no dependency, no network. It reads and writes only the paths it is given.
*/
var HELP = "Usage: node bpmn-exchange.mjs <input> [output] [options]\n\n  model.bpmn            read a BPMN 2.0 XML file and write process-map text (.mmd, or .md with a fenced block)\n  diagram.mmd, notes.md read process-map text and write a BPMN 2.0 XML file\n\n  --report <file.json>  write what was carried over, changed and left out\n  --ids auto|short|keep ids in the text: keep the readable ones (auto), number all, or keep all\n  --ids-from <file.json> on the way back, use the ids of the original file from an import report\n  --diagram <n>         which diagram of a Markdown file to export\n  --force               replace an existing output file\nWithout an output path the result goes to the screen. The report goes to stderr either way.";
var MAX_BYTES = 52428800;
/** The ids of the original file, from the report of an import. */
function readIds(path) {
	try {
		const { ids } = JSON.parse(readFileSync(path, "utf8"));
		if (ids && typeof ids === "object") return ids;
	} catch (error) {
		if (!(error instanceof SyntaxError)) throw error;
	}
	throw new BpmnFileError("".concat(path, " is not a report that this script wrote when it opened a file."));
}
function main(argv) {
	const paths = [];
	const options = {};
	for (let i = 0; i < argv.length; i++) {
		const word = argv[i];
		if (word === "--help" || word === "-h") {
			console.log(HELP);
			return 0;
		}
		if (word === "--force") options.force = "yes";
		else if (/^--(report|ids|ids-from|diagram)$/.test(word)) {
			if (argv[i + 1] === void 0) {
				console.error("".concat(word, " needs a value."));
				return 2;
			}
			options[word.slice(2)] = argv[++i];
		} else if (word.startsWith("--")) {
			console.error("There is no option ".concat(word, ".\n\n", HELP));
			return 2;
		} else paths.push(word);
	}
	const [input, output] = paths;
	if (!input || paths.length > 2) {
		console.error(HELP);
		return 2;
	}
	const named = [
		input,
		output,
		options.report
	].filter((path) => path !== void 0).map((path) => resolve(path));
	if (new Set(named).size < named.length) {
		console.error("The input, the output and the report need three different names.");
		return 2;
	}
	for (const path of [output, options.report]) if (path && !options.force && existsSync(path)) {
		console.error("".concat(path, " exists. Choose another name, or add --force to replace it."));
		return 2;
	}
	const bytes = readFileSync(input);
	if (bytes.length > MAX_BYTES) {
		console.error("This file is larger than 50 MB.");
		return 1;
	}
	const save = (text) => {
		if (output) writeFileSync(output, text);
		else process.stdout.write(text);
	};
	const report = (value) => {
		if (options.report) writeFileSync(options.report, "".concat(JSON.stringify(value, null, 2), "\n"));
	};
	const looksLikeXml = /^(\ufeff|\u00ef\u00bb\u00bf)?\s*</.test(bytes.subarray(0, 200).toString("latin1")) || bytes[0] === 255 || bytes[0] === 254 || bytes[0] === 80 && bytes[1] === 75;
	if (/\.(bpmn2?|xml)$/i.test(input) || looksLikeXml && !/\.(md|markdown|mmd|mermaid)$/i.test(input)) {
		const ids = options.ids ?? "auto";
		if (![
			"auto",
			"short",
			"keep"
		].includes(ids)) {
			console.error("--ids is auto, short or keep.");
			return 2;
		}
		const result = importBpmn(decodeXml(bytes), { ids });
		const wrong = result.report.diagnostics.filter(({ severity }) => severity === "error");
		save(output && /^\.(md|markdown)$/i.test(extname(output)) ? "\x60\x60\x60mermaid\n".concat(result.text, "\x60\x60\x60\n") : result.text);
		report(result.report);
		const say = (effect) => result.report.losses.filter((loss) => loss.effect === effect).map(({ count, message }) => "  ".concat(count > 1 || !/^the /.test(message) ? "".concat(count, " × ") : "", message));
		const [changed, left] = [say("changed"), say("left-out")];
		console.error([
			"".concat(basename(input), ": ", Object.entries(result.report.carried).map(([what, count]) => "".concat(count, " ", what)).join(", ")),
			...changed.length ? ["Changed:", ...changed] : [],
			...left.length ? ["Left out:", ...left] : [],
			...wrong.map(({ message }) => "The plugin cannot draw this text: ".concat(message))
		].join("\n"));
		return wrong.length ? 1 : 0;
	}
	const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	let code = text;
	if (/\.(md|markdown)$/i.test(input) || findDiagrams(text).length) {
		const found = findDiagrams(text);
		if (!found.length) {
			console.error("This file has no mermaid block that starts with process-map.");
			return 1;
		}
		const wanted = options.diagram === void 0 ? void 0 : Number(options.diagram);
		if (wanted === void 0 && found.length > 1) {
			console.error("This file has ".concat(found.length, " process-map diagrams, on lines ", found.map(({ line }) => line).join(", "), ". Say which with --diagram 1 to ", found.length, "."));
			return 2;
		}
		const chosen = found[(wanted ?? 1) - 1];
		if (!chosen) {
			console.error("There is no diagram ".concat(options.diagram, ". The file has ", found.length, "."));
			return 2;
		}
		code = chosen.code;
	}
	const ids = options["ids-from"] ? readIds(options["ids-from"]) : void 0;
	const result = exportBpmn(code, { ids });
	save(result.xml);
	report(result.report);
	console.error([
		"".concat(basename(input), ": ", Object.entries(result.report.written).map(([what, count]) => "".concat(count, " ", what)).join(", ")),
		...result.report.notes.map(({ message, ids: at }) => "  ".concat(message, " (", at.join(", "), ")")),
		...result.report.warnings.map(({ line, message }) => "  Line ".concat(line, ": ", message))
	].join("\n"));
	return 0;
}
try {
	process.exitCode = main(process.argv.slice(2));
} catch (error) {
	const known = error instanceof XmlError || error instanceof BpmnFileError || error instanceof BpmnTextError;
	const file = error instanceof Error && "code" in error;
	if (!known && !file) throw error;
	console.error(error.message);
	process.exitCode = 1;
}
