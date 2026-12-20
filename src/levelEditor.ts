import * as THREE from 'three';
import {
  EditorTool,
  GuardPatrolPreset,
  LevelDef,
  Vec2,
} from './types';
import { cloneLevelDef, createDefaultCustomLevel } from './customLevels';

export interface LevelEditorStatus {
  tool: EditorTool;
  rotationSteps: number; // 0..3 (90 deg increments)
  laserMoving: boolean;
  linkGroup: string; // '' | 'group_a' | 'group_b'
  guardPreset: GuardPatrolPreset;
  selectedGuardId: string | null;
  selectedGuardIndex: number; // -1 if none
  selectedGuardWaypoints: Vec2[];
  floorName: string;
  width: number;
  depth: number;
  counts: {
    walls: number;
    pillars: number;
    guards: number;
    lasers: number;
    cameras: number;
    plates: number;
    doors: number;
    terminals: number;
  };
}

export const MAX_GUARD_WAYPOINTS = 8;

export class LevelEditorController {
  public workingLevel: LevelDef = createDefaultCustomLevel(24, 18, 'MY MUSEUM FLOOR');
  public activeEntryId: string | null = null;

  public tool: EditorTool = 'wall';
  public rotationSteps = 0; // 0 = South/Horizontal, 1 = East/Vertical, 2 = North, 3 = West
  public laserMoving = false;
  public linkGroup = '';
  public guardPreset: GuardPatrolPreset = 'patrol_h';
  public selectedGuardId: string | null = null;

  public isDragging = false;
  public laserDragStart: Vec2 | null = null;
  public hoverCell: Vec2 | null = null;
  private lastPaintedKey = '';

  private uidCounter = 1;

  private nextId(prefix: string): string {
    this.uidCounter++;
    return `${prefix}_${Date.now().toString(36)}_${this.uidCounter}`;
  }

  public getSelectedGuard() {
    if (!this.selectedGuardId) return null;
    return this.workingLevel.guards.find((g) => g.id === this.selectedGuardId) ?? null;
  }

  public cycleSelectedGuard(dir = 1): boolean {
    const guards = this.workingLevel.guards;
    if (guards.length === 0) {
      this.selectedGuardId = null;
      return false;
    }
    const idx = guards.findIndex((g) => g.id === this.selectedGuardId);
    const next = idx < 0 ? 0 : (idx + dir + guards.length) % guards.length;
    this.selectedGuardId = guards[next].id;
    return true;
  }

  public toggleDrawPatrolMode(): boolean {
    if (this.workingLevel.guards.length === 0) return false;
    if (!this.selectedGuardId || !this.getSelectedGuard()) {
      this.selectedGuardId = this.workingLevel.guards[0].id;
    }
    if (this.tool === 'guard' && this.guardPreset === 'waypoint') {
      this.guardPreset = 'patrol_h';
      return false;
    }
    this.tool = 'guard';
    this.guardPreset = 'waypoint';
    this.laserDragStart = null;
    return true;
  }

  public moveSelectedGuardWaypoint(index: number, delta: -1 | 1): boolean {
    const guard = this.getSelectedGuard();
    if (!guard) return false;
    const target = index + delta;
    if (index < 0 || index >= guard.waypoints.length || target < 0 || target >= guard.waypoints.length) {
      return false;
    }
    const tmp = guard.waypoints[index];
    guard.waypoints[index] = guard.waypoints[target];
    guard.waypoints[target] = tmp;
    return true;
  }

  public removeSelectedGuardWaypoint(index: number): boolean {
    const guard = this.getSelectedGuard();
    if (!guard || guard.waypoints.length <= 1) return false;
    if (index < 0 || index >= guard.waypoints.length) return false;
    guard.waypoints.splice(index, 1);
    return true;
  }

  public reverseSelectedGuardPatrol(): boolean {
    const guard = this.getSelectedGuard();
    if (!guard || guard.waypoints.length < 2) return false;
    guard.waypoints.reverse();
    return true;
  }

  public clearSelectedGuardPatrol(): boolean {
    const guard = this.getSelectedGuard();
    if (!guard || guard.waypoints.length <= 1) return false;
    guard.waypoints = [{ ...guard.waypoints[0] }];
    return true;
  }

  public getStatus(): LevelEditorStatus {
    const selectedIdx = this.selectedGuardId
      ? this.workingLevel.guards.findIndex((g) => g.id === this.selectedGuardId)
      : -1;
    const selectedGuard = selectedIdx >= 0 ? this.workingLevel.guards[selectedIdx] : null;
    return {
      tool: this.tool,
      rotationSteps: this.rotationSteps,
      laserMoving: this.laserMoving,
      linkGroup: this.linkGroup,
      guardPreset: this.guardPreset,
      selectedGuardId: selectedGuard ? selectedGuard.id : null,
      selectedGuardIndex: selectedIdx,
      selectedGuardWaypoints: selectedGuard ? selectedGuard.waypoints.map((wp) => ({ ...wp })) : [],
      floorName: this.workingLevel.name,
      width: this.workingLevel.width,
      depth: this.workingLevel.depth,
      counts: {
        walls: this.workingLevel.walls.length,
        pillars: this.workingLevel.pillars.length,
        guards: this.workingLevel.guards.length,
        lasers: this.workingLevel.lasers.length,
        cameras: this.workingLevel.cameras.length,
        plates: this.workingLevel.plates.length,
        doors: this.workingLevel.doors.length,
        terminals: (this.workingLevel.terminals ?? []).length,
      },
    };
  }

  public setFloorName(name: string): void {
    const clean = name.trim().slice(0, 32).toUpperCase();
    this.workingLevel.name = clean || 'CUSTOM FLOOR';
  }

  public setFloorSize(width: number, depth: number): void {
    this.workingLevel.width = width;
    this.workingLevel.depth = depth;
    const maxX = width / 2 - 1.5;
    const maxZ = depth / 2 - 1.5;
    const clampPt = (p: Vec2) => {
      p.x = Math.max(-maxX, Math.min(maxX, p.x));
      p.z = Math.max(-maxZ, Math.min(maxZ, p.z));
    };
    clampPt(this.workingLevel.spawn);
    clampPt(this.workingLevel.diamond);
    clampPt(this.workingLevel.exit);
    this.workingLevel.walls = this.workingLevel.walls.filter(
      (w) => Math.abs(w.x) <= maxX + 0.6 && Math.abs(w.z) <= maxZ + 0.6
    );
    this.workingLevel.pillars = this.workingLevel.pillars.filter(
      (p) => Math.abs(p.x) <= maxX + 0.4 && Math.abs(p.z) <= maxZ + 0.4
    );
    this.workingLevel.plates = this.workingLevel.plates.filter(
      (p) => Math.abs(p.x) <= maxX && Math.abs(p.z) <= maxZ
    );
    this.workingLevel.doors = this.workingLevel.doors.filter(
      (d) => Math.abs(d.x) <= maxX && Math.abs(d.z) <= maxZ
    );
    this.workingLevel.cameras = this.workingLevel.cameras.filter(
      (c) => Math.abs(c.x) <= maxX + 0.8 && Math.abs(c.z) <= maxZ + 0.8
    );
    this.workingLevel.lasers = this.workingLevel.lasers.filter(
      (l) =>
        Math.abs(l.x1) <= maxX + 0.6 &&
        Math.abs(l.z1) <= maxZ + 0.6 &&
        Math.abs(l.x2) <= maxX + 0.6 &&
        Math.abs(l.z2) <= maxZ + 0.6
    );
    for (const g of this.workingLevel.guards) {
      g.waypoints.forEach(clampPt);
    }
    this.workingLevel.terminals = (this.workingLevel.terminals ?? []).filter(
      (t) => Math.abs(t.x) <= maxX && Math.abs(t.z) <= maxZ
    );
  }

  public clearFloor(): void {
    const { width, depth, name } = this.workingLevel;
    const fresh = createDefaultCustomLevel(width, depth, name);
    fresh.walls = [];
    fresh.pillars = [];
    fresh.guards = [];
    fresh.lasers = [];
    fresh.cameras = [];
    fresh.plates = [];
    fresh.doors = [];
    fresh.terminals = [];
    this.workingLevel = fresh;
    this.selectedGuardId = null;
    this.laserDragStart = null;
  }

  public loadLevel(level: LevelDef, entryId: string | null): void {
    this.workingLevel = cloneLevelDef(level);
    this.activeEntryId = entryId;
    this.selectedGuardId = this.workingLevel.guards[0]?.id ?? null;
    this.laserDragStart = null;
  }

  public snapToGrid(worldX: number, worldZ: number): Vec2 {
    const hw = this.workingLevel.width / 2 - 1;
    const hd = this.workingLevel.depth / 2 - 1;
    const sx = Math.max(-hw, Math.min(hw, Math.round(worldX)));
    const sz = Math.max(-hd, Math.min(hd, Math.round(worldZ)));
    return { x: sx, z: sz };
  }

  public rotateTool(): number {
    this.rotationSteps = (this.rotationSteps + 1) % 4;
    return this.rotationSteps;
  }

  public handlePointerDown(worldX: number, worldZ: number, isRightClick: boolean): { changed: boolean; toast?: string } {
    const cell = this.snapToGrid(worldX, worldZ);
    this.hoverCell = cell;
    this.isDragging = true;
    this.lastPaintedKey = `${cell.x},${cell.z}`;

    if (isRightClick || this.tool === 'erase') {
      const removed = this.eraseAt(cell.x, cell.z);
      return { changed: removed };
    }

    if (this.tool === 'laser') {
      this.laserDragStart = { ...cell };
      return { changed: false };
    }

    return this.applySingleToolAt(cell.x, cell.z);
  }

  public handlePointerMove(worldX: number, worldZ: number, isRightClick: boolean): { changed: boolean } {
    const cell = this.snapToGrid(worldX, worldZ);
    this.hoverCell = cell;
    if (!this.isDragging) return { changed: false };

    const key = `${cell.x},${cell.z}`;
    if (key === this.lastPaintedKey) return { changed: false };
    this.lastPaintedKey = key;

    if (isRightClick || this.tool === 'erase') {
      return { changed: this.eraseAt(cell.x, cell.z) };
    }
    if (this.tool === 'wall') {
      return { changed: this.placeWallAt(cell.x, cell.z) };
    }
    return { changed: false };
  }

  public handlePointerUp(worldX: number, worldZ: number): { changed: boolean; toast?: string } {
    const wasDragging = this.isDragging;
    this.isDragging = false;
    this.lastPaintedKey = '';

    if (wasDragging && this.tool === 'laser' && this.laserDragStart) {
      const start = this.laserDragStart;
      this.laserDragStart = null;
      const end = this.snapToGrid(worldX, worldZ);
      return this.placeLaserBetween(start, end);
    }
    return { changed: false };
  }

  private placeWallAt(x: number, z: number): boolean {
    if (
      Math.hypot(x - this.workingLevel.spawn.x, z - this.workingLevel.spawn.z) < 1.1 ||
      Math.hypot(x - this.workingLevel.diamond.x, z - this.workingLevel.diamond.z) < 1.1 ||
      Math.hypot(x - this.workingLevel.exit.x, z - this.workingLevel.exit.z) < 1.3
    ) {
      return false;
    }
    const exists = this.workingLevel.walls.some(
      (w) => Math.abs(w.x - x) < 0.4 && Math.abs(w.z - z) < 0.4
    );
    if (exists) return false;
    this.workingLevel.walls.push({ x, z, w: 1, d: 1, h: 2.35 });
    return true;
  }

  private placeLaserBetween(start: Vec2, end: Vec2): { changed: boolean; toast?: string } {
    let x1 = start.x;
    let z1 = start.z;
    let x2 = end.x;
    let z2 = end.z;

    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.75) {
      const horizontal = this.rotationSteps % 2 === 0;
      const hw = this.workingLevel.width / 2 - 1;
      const hd = this.workingLevel.depth / 2 - 1;
      if (horizontal) {
        x1 = Math.max(-hw, start.x - 1.5);
        x2 = Math.min(hw, start.x + 1.5);
      } else {
        z1 = Math.max(-hd, start.z - 1.5);
        z2 = Math.min(hd, start.z + 1.5);
      }
    }

    const dx = x2 - x1;
    const dz = z2 - z1;
    const finalLen = Math.hypot(dx, dz);
    if (finalLen < 0.6) return { changed: false };

    let moveOffset: Vec2 | undefined;
    let moveSpeed: number | undefined;
    let movePhase: number | undefined;
    if (this.laserMoving) {
      const nx = -dz / finalLen;
      const nz = dx / finalLen;
      moveOffset = { x: Math.round(nx * 22) / 10, z: Math.round(nz * 22) / 10 };
      moveSpeed = 1.35;
      movePhase = (this.workingLevel.lasers.length * Math.PI) / 3;
    }

    this.workingLevel.lasers.push({
      id: this.nextId('cl'),
      x1,
      z1,
      x2,
      z2,
      controlledByGroup: this.linkGroup,
      moveOffset,
      moveSpeed,
      movePhase,
    });
    this.autoLinkTerminals();
    return {
      changed: true,
      toast: this.laserMoving ? 'MOVING LASER PLACED' : 'LASER BARRIER PLACED',
    };
  }

  private applySingleToolAt(x: number, z: number): { changed: boolean; toast?: string } {
    const hw = this.workingLevel.width / 2 - 1;
    const hd = this.workingLevel.depth / 2 - 1;

    switch (this.tool) {
      case 'wall': {
        const added = this.placeWallAt(x, z);
        return { changed: added };
      }

      case 'pillar': {
        const exists = this.workingLevel.pillars.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8);
        if (exists) return { changed: false };
        this.workingLevel.pillars.push({ x, z });
        return { changed: true, toast: 'PILLAR PLACED' };
      }

      case 'spawn': {
        this.workingLevel.spawn = { x, z };
        this.workingLevel.walls = this.workingLevel.walls.filter((w) => Math.hypot(w.x - x, w.z - z) > 0.7);
        return { changed: true, toast: 'PLAYER SPAWN MOVED' };
      }

      case 'diamond': {
        this.workingLevel.diamond = { x, z };
        this.workingLevel.walls = this.workingLevel.walls.filter((w) => Math.hypot(w.x - x, w.z - z) > 0.7);
        return { changed: true, toast: 'DIAMOND PEDESTAL MOVED' };
      }

      case 'exit': {
        this.workingLevel.exit = { x, z };
        this.workingLevel.walls = this.workingLevel.walls.filter((w) => Math.hypot(w.x - x, w.z - z) > 0.9);
        return { changed: true, toast: 'EXTRACTION ZONE MOVED' };
      }

      case 'guard': {
        // Clicking an existing guard's starting tile selects it (even if switching between guards)
        const clickedOtherGuard = this.workingLevel.guards.find(
          (g) =>
            g.id !== this.selectedGuardId &&
            g.waypoints[0] &&
            Math.hypot(g.waypoints[0].x - x, g.waypoints[0].z - z) < 0.9
        );
        if (clickedOtherGuard) {
          this.selectedGuardId = clickedOtherGuard.id;
          const idx = this.workingLevel.guards.findIndex((g) => g.id === clickedOtherGuard.id) + 1;
          return {
            changed: true,
            toast:
              this.guardPreset === 'waypoint'
                ? `GUARD #${idx} SELECTED — CLICK GRID TO ADD WAYPOINTS`
                : `GUARD #${idx} SELECTED — CLICK "DRAW PATROL" TO EDIT ROUTE`,
          };
        }

        // If in Draw Patrol / Waypoint mode and a guard is selected, append a waypoint
        if (this.guardPreset === 'waypoint' && this.selectedGuardId) {
          const guard = this.workingLevel.guards.find((g) => g.id === this.selectedGuardId);
          if (guard) {
            const lastWp = guard.waypoints[guard.waypoints.length - 1];
            if (lastWp && Math.hypot(lastWp.x - x, lastWp.z - z) < 0.6) {
              return { changed: false, toast: 'PICK A DIFFERENT TILE FOR NEXT WAYPOINT' };
            }
            if (guard.waypoints.length >= MAX_GUARD_WAYPOINTS) {
              return { changed: false, toast: `MAX ${MAX_GUARD_WAYPOINTS} WAYPOINTS PER GUARD` };
            }
            guard.waypoints.push({ x, z });
            return { changed: true, toast: `WAYPOINT #${guard.waypoints.length} ADDED TO PATROL` };
          }
        }

        // Clicking the already-selected guard's start tile toggles into Draw Patrol mode
        const clickedSameGuard = this.workingLevel.guards.find(
          (g) => g.waypoints[0] && Math.hypot(g.waypoints[0].x - x, g.waypoints[0].z - z) < 0.9
        );
        if (clickedSameGuard) {
          this.selectedGuardId = clickedSameGuard.id;
          this.guardPreset = 'waypoint';
          return { changed: true, toast: 'DRAW PATROL ACTIVE — CLICK GRID TO ADD WAYPOINTS' };
        }

        const waypoints: Vec2[] = [{ x, z }];
        if (this.guardPreset === 'patrol_h') {
          const x2 = x + 4 <= hw ? x + 4 : Math.max(-hw, x - 4);
          if (Math.abs(x2 - x) >= 1) waypoints.push({ x: x2, z });
        } else if (this.guardPreset === 'patrol_v') {
          const z2 = z + 4 <= hd ? z + 4 : Math.max(-hd, z - 4);
          if (Math.abs(z2 - z) >= 1) waypoints.push({ x, z: z2 });
        }
        const id = this.nextId('cg');
        this.workingLevel.guards.push({
          id,
          waypoints,
          speed: 2.5,
          visionRange: 6.0,
          visionHalfAngle: 0.42,
          pauseAtWaypoint: 0.7,
        });
        this.selectedGuardId = id;
        return { changed: true, toast: 'GUARD PLACED — CLICK "DRAW PATROL" FOR CUSTOM WAYPOINTS' };
      }

      case 'camera': {
        const angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2]; // S, E, N, W
        const baseAngle = angles[this.rotationSteps % 4];
        this.workingLevel.cameras.push({
          id: this.nextId('cc'),
          x,
          z,
          baseAngle,
          sweepArc: 0.58,
          sweepSpeed: 1.0,
          phase: (this.workingLevel.cameras.length * Math.PI) / 2,
          range: 6.4,
          fovHalfAngle: 0.26,
          controlledByGroup: this.linkGroup || undefined,
        });
        this.autoLinkTerminals();
        return { changed: true, toast: 'SECURITY CAMERA PLACED' };
      }

      case 'plate': {
        const groupId = this.linkGroup || 'group_a';
        const color = groupId === 'group_b' ? '#a78bfa' : '#22d3ee';
        const label = groupId === 'group_b' ? 'LOCK B' : 'LOCK A';
        this.workingLevel.plates.push({
          id: this.nextId('cp'),
          x,
          z,
          radius: 1.25,
          color,
          groupId,
          label,
        });
        return { changed: true, toast: `PRESSURE PLATE (${label}) PLACED` };
      }

      case 'door': {
        const horizontal = this.rotationSteps % 2 === 0;
        const groupId = this.linkGroup || 'group_a';
        this.workingLevel.doors.push({
          id: this.nextId('cd'),
          x,
          z,
          w: horizontal ? 2.6 : 0.45,
          d: horizontal ? 0.45 : 2.6,
          controlledByGroup: groupId,
          openOnDiamond: true,
        });
        return { changed: true, toast: 'SECURITY DOOR PLACED' };
      }

      case 'terminal': {
        if (!this.workingLevel.terminals) this.workingLevel.terminals = [];
        this.workingLevel.terminals.push({
          id: this.nextId('ct'),
          x,
          z,
          radius: 1.65,
          hackDuration: 1.2,
          disableDuration: 8.5,
          targetLaserIds: [],
          targetCameraIds: [],
          label: 'SEC OVERRIDE',
        });
        this.autoLinkTerminals();
        return { changed: true, toast: 'SECURITY TERMINAL PLACED (AUTO-LINKED)' };
      }

      default:
        return { changed: false };
    }
  }

  /** Automatically links each security terminal to the nearest lasers and cameras so creator floors work immediately */
  public autoLinkTerminals(): void {
    const terms = this.workingLevel.terminals ?? [];
    for (const term of terms) {
      const sortedCams = [...this.workingLevel.cameras].sort(
        (a, b) => Math.hypot(a.x - term.x, a.z - term.z) - Math.hypot(b.x - term.x, b.z - term.z)
      );
      const sortedLasers = [...this.workingLevel.lasers].sort((a, b) => {
        const da = Math.hypot((a.x1 + a.x2) / 2 - term.x, (a.z1 + a.z2) / 2 - term.z);
        const db = Math.hypot((b.x1 + b.x2) / 2 - term.x, (b.z1 + b.z2) / 2 - term.z);
        return da - db;
      });
      term.targetCameraIds = sortedCams.slice(0, 2).map((c) => c.id);
      term.targetLaserIds = sortedLasers.slice(0, 2).map((l) => l.id);
    }
  }

  private eraseAt(x: number, z: number): boolean {
    let changed = false;

    const prevWalls = this.workingLevel.walls.length;
    this.workingLevel.walls = this.workingLevel.walls.filter(
      (w) => Math.abs(w.x - x) > Math.max(0.55, w.w / 2) || Math.abs(w.z - z) > Math.max(0.55, w.d / 2)
    );
    if (this.workingLevel.walls.length !== prevWalls) changed = true;

    const prevPillars = this.workingLevel.pillars.length;
    this.workingLevel.pillars = this.workingLevel.pillars.filter((p) => Math.hypot(p.x - x, p.z - z) > 0.85);
    if (this.workingLevel.pillars.length !== prevPillars) changed = true;

    const prevPlates = this.workingLevel.plates.length;
    this.workingLevel.plates = this.workingLevel.plates.filter((p) => Math.hypot(p.x - x, p.z - z) > 1.25);
    if (this.workingLevel.plates.length !== prevPlates) changed = true;

    const prevDoors = this.workingLevel.doors.length;
    this.workingLevel.doors = this.workingLevel.doors.filter(
      (d) => Math.abs(d.x - x) > Math.max(0.9, d.w / 2 + 0.3) || Math.abs(d.z - z) > Math.max(0.9, d.d / 2 + 0.3)
    );
    if (this.workingLevel.doors.length !== prevDoors) changed = true;

    const prevCams = this.workingLevel.cameras.length;
    this.workingLevel.cameras = this.workingLevel.cameras.filter((c) => Math.hypot(c.x - x, c.z - z) > 1.1);
    if (this.workingLevel.cameras.length !== prevCams) changed = true;

    const prevLasers = this.workingLevel.lasers.length;
    this.workingLevel.lasers = this.workingLevel.lasers.filter((l) => {
      const dx = l.x2 - l.x1;
      const dz = l.z2 - l.z1;
      const lenSq = dx * dx + dz * dz;
      const t = lenSq > 1e-5 ? Math.max(0, Math.min(1, ((x - l.x1) * dx + (z - l.z1) * dz) / lenSq)) : 0;
      const dist = Math.hypot(x - (l.x1 + t * dx), z - (l.z1 + t * dz));
      return dist > 0.9;
    });
    if (this.workingLevel.lasers.length !== prevLasers) changed = true;

    const prevGuards = this.workingLevel.guards.length;
    this.workingLevel.guards = this.workingLevel.guards.filter((g) => {
      const hitStart = g.waypoints[0] && Math.hypot(g.waypoints[0].x - x, g.waypoints[0].z - z) <= 1.05;
      if (hitStart) return false;
      if (g.waypoints.length > 1) {
        const before = g.waypoints.length;
        g.waypoints = g.waypoints.filter((wp, idx) => idx === 0 || Math.hypot(wp.x - x, wp.z - z) > 0.8);
        if (g.waypoints.length !== before) changed = true;
      }
      return true;
    });
    if (this.workingLevel.guards.length !== prevGuards) {
      changed = true;
      if (this.selectedGuardId && !this.workingLevel.guards.some((g) => g.id === this.selectedGuardId)) {
        this.selectedGuardId = this.workingLevel.guards[0]?.id ?? null;
      }
    }

    if (this.workingLevel.terminals) {
      const prevTerms = this.workingLevel.terminals.length;
      this.workingLevel.terminals = this.workingLevel.terminals.filter((t) => Math.hypot(t.x - x, t.z - z) > 1.1);
      if (this.workingLevel.terminals.length !== prevTerms) changed = true;
    }

    if (changed) {
      this.autoLinkTerminals();
    }
    return changed;
  }

  private createWaypointBadgeSprite(label: string, isSelected: boolean, isStart: boolean): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      const bg = isSelected ? (isStart ? '#0284c7' : '#d97706') : '#9f1239';
      const ring = isSelected ? (isStart ? '#67e8f9' : '#fde047') : '#fda4af';

      // Soft outer glow
      ctx.beginPath();
      ctx.arc(48, 48, 42, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? 'rgba(251, 191, 36, 0.25)' : 'rgba(244, 63, 94, 0.22)';
      ctx.fill();

      // Main badge disc
      ctx.beginPath();
      ctx.arc(48, 48, 32, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = ring;
      ctx.stroke();

      // Crisp number text
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 38px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 48, 50);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.76, 0.76, 1);
    sprite.renderOrder = 25;
    return sprite;
  }

  private addPatrolSegmentArrow(
    group: THREE.Group,
    from: Vec2,
    to: Vec2,
    colorHex: number,
    y: number,
    opacity: number
  ): void {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.7) return;
    const mx = (from.x + to.x) * 0.5;
    const mz = (from.z + to.z) * 0.5;
    const angle = Math.atan2(dx, dz);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.42, 4),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
      })
    );
    cone.rotation.x = Math.PI / 2;
    cone.rotation.z = -angle;
    cone.position.set(mx, y + 0.04, mz);
    group.add(cone);
  }

  /** Builds 3D editor-only overlay visuals (bright 1m snap grid, spawn beacon, neon guard patrol routes & numbered waypoints, hover cursor) */
  public buildEditorOverlay(group: THREE.Group): void {
    while (group.children.length > 0) {
      const c = group.children[0];
      group.remove(c);
      c.traverse((obj) => {
        const m = obj as THREE.Mesh | THREE.Sprite;
        if ('geometry' in m && m.geometry) m.geometry.dispose();
        if (m.material) {
          const disposeMat = (mat: THREE.Material) => {
            const spriteMat = mat as THREE.SpriteMaterial;
            if (spriteMat.map) spriteMat.map.dispose();
            mat.dispose();
          };
          if (Array.isArray(m.material)) m.material.forEach(disposeMat);
          else disposeMat(m.material as THREE.Material);
        }
      });
    }

    const { width, depth, spawn } = this.workingLevel;
    const hw = width / 2;
    const hd = depth / 2;

    // 1. Crisp 1-unit neon blueprint editor grid lines
    const gridPts: THREE.Vector3[] = [];
    for (let x = -hw; x <= hw; x += 1) {
      gridPts.push(new THREE.Vector3(x, 0.032, -hd), new THREE.Vector3(x, 0.032, hd));
    }
    for (let z = -hd; z <= hd; z += 1) {
      gridPts.push(new THREE.Vector3(-hw, 0.032, z), new THREE.Vector3(hw, 0.032, z));
    }
    const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPts);
    const gridMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
    });
    group.add(new THREE.LineSegments(gridGeo, gridMat));

    // 2. Spawn Beacon Ring (cyan) so creator clearly sees Player Spawn location
    const spawnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.82, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
    );
    spawnRing.position.set(spawn.x, 0.06, spawn.z);
    group.add(spawnRing);

    const spawnCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 1.3, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    spawnCol.position.set(spawn.x, 0.66, spawn.z);
    group.add(spawnCol);

    // 3. Guard Patrol Routes: connected neon path ribbons, directional arrows & numbered glowing waypoint beacons
    for (const g of this.workingLevel.guards) {
      const isSelected = g.id === this.selectedGuardId;
      const lineColor = isSelected ? 0xfbbf24 : 0xf43f5e;
      const lineY = isSelected ? 0.14 : 0.10;

      // Connected neon patrol path
      if (g.waypoints.length >= 2) {
        const pts = g.waypoints.map((wp) => new THREE.Vector3(wp.x, lineY, wp.z));
        const closedLoop = g.waypoints.length >= 3;
        if (closedLoop) {
          pts.push(new THREE.Vector3(g.waypoints[0].x, lineY, g.waypoints[0].z));
        }

        // Glowing neon tube ribbon for crisp visibility from isometric/top-down angle
        for (let i = 0; i < pts.length - 1; i++) {
          const pA = pts[i];
          const pB = pts[i + 1];
          const segLen = pA.distanceTo(pB);
          if (segLen < 0.05) continue;
          const isReturnLeg = closedLoop && i === pts.length - 2;
          const segMesh = new THREE.Mesh(
            new THREE.BoxGeometry(isSelected ? 0.13 : 0.08, 0.035, segLen),
            new THREE.MeshBasicMaterial({
              color: isReturnLeg ? (isSelected ? 0x38bdf8 : 0xfb7185) : lineColor,
              transparent: true,
              opacity: isReturnLeg ? (isSelected ? 0.68 : 0.38) : isSelected ? 0.92 : 0.58,
            })
          );
          segMesh.position.set((pA.x + pB.x) * 0.5, lineY, (pA.z + pB.z) * 0.5);
          segMesh.rotation.y = Math.atan2(pB.x - pA.x, pB.z - pA.z);
          group.add(segMesh);

          this.addPatrolSegmentArrow(
            group,
            { x: pA.x, z: pA.z },
            { x: pB.x, z: pB.z },
            isReturnLeg ? (isSelected ? 0x67e8f9 : 0xfda4af) : lineColor,
            lineY,
            isSelected ? 0.95 : 0.62
          );
        }
      }

      // Highlight ring around selected guard's starting tile
      if (isSelected && g.waypoints[0]) {
        const selRing = new THREE.Mesh(
          new THREE.RingGeometry(0.66, 0.84, 28).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: 0xfde047,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
          })
        );
        selRing.position.set(g.waypoints[0].x, 0.085, g.waypoints[0].z);
        group.add(selRing);
      }

      // Numbered glowing waypoint markers
      g.waypoints.forEach((wp, idx) => {
        const isStart = idx === 0;
        const markerColor = isSelected ? (isStart ? 0x38bdf8 : 0xfbbf24) : 0xf43f5e;

        // Ground halo ring
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(isStart ? 0.34 : 0.24, isStart ? 0.48 : 0.36, 20).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: markerColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: isSelected ? 0.92 : 0.58,
          })
        );
        halo.position.set(wp.x, 0.09, wp.z);
        group.add(halo);

        // Glowing center node
        const dot = new THREE.Mesh(
          new THREE.CylinderGeometry(isStart ? 0.26 : 0.18, isStart ? 0.26 : 0.18, 0.11, 16),
          new THREE.MeshBasicMaterial({
            color: markerColor,
            transparent: true,
            opacity: isSelected ? 0.95 : 0.72,
          })
        );
        dot.position.set(wp.x, 0.09, wp.z);
        group.add(dot);

        // Vertical light stem + numbered badge sprite
        if (isSelected || g.waypoints.length > 1) {
          const stemH = isStart ? 0.52 : 0.44;
          const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, stemH, 8),
            new THREE.MeshBasicMaterial({
              color: markerColor,
              transparent: true,
              opacity: isSelected ? 0.85 : 0.45,
            })
          );
          stem.position.set(wp.x, 0.12 + stemH * 0.5, wp.z);
          group.add(stem);

          const badge = this.createWaypointBadgeSprite(`${idx + 1}`, isSelected, isStart);
          badge.position.set(wp.x, 0.18 + stemH + 0.25, wp.z);
          group.add(badge);
        }
      });
    }

    // 4. Hover cursor preview
    if (this.hoverCell) {
      const { x, z } = this.hoverCell;
      const isErase = this.tool === 'erase';
      const isDrawPatrol = this.tool === 'guard' && this.guardPreset === 'waypoint';
      const cursorColor = isErase
        ? 0xf43f5e
        : isDrawPatrol
        ? 0xfbbf24
        : this.tool === 'spawn'
        ? 0x22d3ee
        : this.tool === 'exit'
        ? 0x34d399
        : this.tool === 'diamond'
        ? 0x67e8f9
        : this.tool === 'guard'
        ? 0xfb7185
        : this.tool === 'camera'
        ? 0xfbbf24
        : this.tool === 'laser'
        ? 0xff2a55
        : 0x38bdf8;

      const tileFrame = new THREE.Mesh(
        new THREE.RingGeometry(0.46, 0.58, 4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: cursorColor, side: THREE.DoubleSide })
      );
      tileFrame.rotation.y = Math.PI / 4;
      tileFrame.position.set(x, 0.095, z);
      group.add(tileFrame);

      if (isDrawPatrol) {
        const selGuard = this.getSelectedGuard();
        if (selGuard && selGuard.waypoints.length > 0 && selGuard.waypoints.length < MAX_GUARD_WAYPOINTS) {
          const lastWp = selGuard.waypoints[selGuard.waypoints.length - 1];
          const previewLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(lastWp.x, 0.16, lastWp.z),
              new THREE.Vector3(x, 0.16, z),
            ]),
            new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 })
          );
          group.add(previewLine);

          const previewBadge = this.createWaypointBadgeSprite(`${selGuard.waypoints.length + 1}`, true, false);
          previewBadge.position.set(x, 0.72, z);
          previewBadge.material.opacity = 0.78;
          group.add(previewBadge);
        }
      } else if (this.tool === 'wall') {
        const ghostWall = new THREE.Mesh(
          new THREE.BoxGeometry(1.0, 2.35, 1.0),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.28,
            wireframe: false,
          })
        );
        ghostWall.position.set(x, 1.175, z);
        group.add(ghostWall);
      } else if (this.tool === 'camera') {
        const angles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
        const ang = angles[this.rotationSteps % 4];
        const arrowPts = [
          new THREE.Vector3(x, 0.35, z),
          new THREE.Vector3(x + Math.sin(ang) * 2.6, 0.35, z + Math.cos(ang) * 2.6),
        ];
        const arrowLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(arrowPts),
          new THREE.LineBasicMaterial({ color: 0xfbbf24 })
        );
        group.add(arrowLine);
      } else if (this.tool === 'door') {
        const horiz = this.rotationSteps % 2 === 0;
        const ghostDoor = new THREE.Mesh(
          new THREE.BoxGeometry(horiz ? 2.6 : 0.45, 2.2, horiz ? 0.45 : 2.6),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32 })
        );
        ghostDoor.position.set(x, 1.1, z);
        group.add(ghostDoor);
      } else if (this.tool === 'laser' && this.laserDragStart) {
        const laserPreview = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(this.laserDragStart.x, 0.95, this.laserDragStart.z),
            new THREE.Vector3(x, 0.95, z),
          ]),
          new THREE.LineBasicMaterial({ color: 0xff2a55 })
        );
        group.add(laserPreview);
      }
    }
  }
}
