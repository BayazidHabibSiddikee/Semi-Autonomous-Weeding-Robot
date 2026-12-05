import {
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_PONDS,
  ESTATE_FIELD_BY_ID,
  EstateFieldId,
  FishPondSpec,
} from './worldLayout';

export type LogisticsOptimizationStrategy = 'balanced' | 'pond_urgency' | 'shortest_tour';

export type LogisticsStopKind = 'silo_depot' | 'field_rover' | 'aquatic_station';

export interface LogisticsStopPlan {
  stopId: string;
  kind: LogisticsStopKind;
  label: string;
  targetBotId?: string;
  pondId?: FishPondSpec['id'];
  fieldId?: EstateFieldId;
  xM: number;
  zM: number;
  deltaFeedKg: number;
  urgencyScore: number;
  distanceFromPrevM: number;
  etaSec: number;
}

export interface LogisticsBotPlan {
  transportBotId: string;
  strategy: LogisticsOptimizationStrategy;
  currentPhase: 'load_silo' | 'rover_rendezvous' | 'deliver_pond' | 'unload' | 'return';
  activeStopIdx: number;
  stops: LogisticsStopPlan[];
  totalRouteDistM: number;
  naiveBaselineDistM: number;
  distanceSavedPct: number;
  estimatedCycleEtaS: number;
  priorityScore: number;
  assignedRoverId: string | null;
  assignedPondId: FishPondSpec['id'];
  secondaryPondId: FishPondSpec['id'] | null;
  cargoFeedKg: number;
  maxCargoFeedKg: number;
}

export interface LogisticsRoverDemandNode {
  deviceId: string;
  fieldId: EstateFieldId;
  fieldLabel: string;
  xM: number;
  zM: number;
  cropType: string;
  biomassExchangeKg: number;
  weedsCleared: number;
  claimedByTransportId: string | null;
}

export interface LogisticsPondDemandNode {
  pondId: FishPondSpec['id'];
  shortLabel: string;
  fishSpecies: string;
  assignedWaterBotId: string;
  hopperFeedKg: number;
  hopperCapacityKg: number;
  hopperPct: number;
  urgencyScore: number;
  depletionRateKgPerMin: number;
  inboundTransportIds: string[];
  landDockX: number;
  landDockZ: number;
}

export interface LogisticsManagerSnapshot {
  enabled: boolean;
  strategy: LogisticsOptimizationStrategy;
  includeFieldRoverStops: boolean;
  multiPondChaining: boolean;
  lastOptimizedAtS: number;
  totalRoutesOptimized: number;
  avgDistanceSavedPct: number;
  totalActiveRouteDistM: number;
  siloReserveKg: number;
  totalFieldToPondKg: number;
  totalPondDeliveredKg: number;
  activeRoverHandoffs: number;
  botPlans: LogisticsBotPlan[];
  roverDemands: LogisticsRoverDemandNode[];
  pondDemands: LogisticsPondDemandNode[];
}

export interface LogisticsBotInput {
  deviceId: string;
  xM: number;
  zM: number;
  speedMps: number;
  commandMode: string;
  cargoFeedKg: number;
  maxCargoFeedKg: number;
  transportPhase: 'load_silo' | 'rover_rendezvous' | 'deliver_pond' | 'unload' | 'return';
  targetPondId: FishPondSpec['id'] | null;
  roverTargetId: string | null;
  feedCyclesCompleted: number;
}

export interface FieldRoverSupplyInput {
  deviceId: string;
  fieldId: EstateFieldId;
  xM: number;
  zM: number;
  online: boolean;
  commandMode: string;
  weedsCleared: number;
  recharging: boolean;
}

export interface PondSupplyInput {
  id: FishPondSpec['id'];
  hopperFeedKg: number;
  hopperCapacityKg: number;
  assignedWaterBotId: string;
  waterBotFeedKg: number;
}

export type PathDistanceEstimator = (
  x1: number,
  z1: number,
  x2: number,
  z2: number
) => number;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class LogisticsManager {
  public enabled = true;
  public strategy: LogisticsOptimizationStrategy = 'balanced';
  public includeFieldRoverStops = true;
  public multiPondChaining = true;
  public totalRoutesOptimized = 0;
  public lastOptimizedAtS = 0;
  public totalFieldToPondKg = 0;
  public activeRoverHandoffs = 0;

  private lastBotPlans: LogisticsBotPlan[] = [];
  private lastRoverDemands: LogisticsRoverDemandNode[] = [];
  private lastPondDemands: LogisticsPondDemandNode[] = [];

  public reset(): void {
    this.enabled = true;
    this.strategy = 'balanced';
    this.includeFieldRoverStops = true;
    this.multiPondChaining = true;
    this.totalRoutesOptimized = 0;
    this.lastOptimizedAtS = 0;
    this.totalFieldToPondKg = 0;
    this.activeRoverHandoffs = 0;
    this.lastBotPlans = [];
    this.lastRoverDemands = [];
    this.lastPondDemands = [];
  }

  public recordFieldExchange(kg: number): void {
    if (kg > 0) {
      this.totalFieldToPondKg = Number((this.totalFieldToPondKg + kg).toFixed(1));
      this.activeRoverHandoffs += 1;
    }
  }

  /**
   * Computes optimal multi-stop VRP plans distributing feed between
   * Feed Silo Depot, active Field Rovers (bio-forage & supply exchange),
   * and outer Aquatic Feeding Stations (Pond Pier Hoppers).
   */
  public optimizePlans(
    simTimeS: number,
    siloFeedKg: number,
    transportBots: LogisticsBotInput[],
    fieldRovers: FieldRoverSupplyInput[],
    ponds: PondSupplyInput[],
    estimatePathDist?: PathDistanceEstimator,
    incrementCounter = true
  ): LogisticsBotPlan[] {
    const distFn: PathDistanceEstimator =
      estimatePathDist ??
      ((x1, z1, x2, z2) => {
        // Manhattan-weighted Euclidean distance approximating grid + gravel lanes
        const euclid = Math.hypot(x2 - x1, z2 - z1);
        return euclid * 1.12;
      });

    // 1. Score aquatic feeding stations by deficit, depletion rate, and water-bot hopper reserve
    const pondStateMap = new Map<FishPondSpec['id'], PondSupplyInput>();
    for (const p of ponds) pondStateMap.set(p.id, p);

    const pondUrgencies = new Map<FishPondSpec['id'], number>();
    for (const spec of AQUACULTURE_PONDS) {
      const st = pondStateMap.get(spec.id);
      const hopperKg = st?.hopperFeedKg ?? 60;
      const capKg = Math.max(1, st?.hopperCapacityKg ?? 120);
      const hopperDeficit = clamp(1 - hopperKg / capKg, 0, 1);
      const boatFactor = st ? clamp(1 - st.waterBotFeedKg / 24, 0, 1) : 0.4;
      const urgency = Number((hopperDeficit * 78 + boatFactor * 22).toFixed(1));
      pondUrgencies.set(spec.id, urgency);
    }

    // 2. Score field rovers ready for organic weed-forage / feed-pack rendezvous
    const eligibleRovers = fieldRovers.filter(
      (r) =>
        r.online &&
        !r.recharging &&
        r.commandMode !== 'hold' &&
        r.commandMode !== 'charge' &&
        r.commandMode !== 'return'
    );

    const claimedPonds = new Map<FishPondSpec['id'], number>();
    const claimedRovers = new Set<string>();

    const plans: LogisticsBotPlan[] = [];

    for (let bIdx = 0; bIdx < transportBots.length; bIdx++) {
      const bot = transportBots[bIdx];
      const maxCargo = Math.max(10, bot.maxCargoFeedKg || 50);
      const nominalSpeed = Math.max(0.85, bot.speedMps || 1.32);

      // Select optimal Primary Pond using strategy + de-confliction across active transport fleet
      let bestPond = AQUACULTURE_PONDS[bIdx % AQUACULTURE_PONDS.length];
      let bestPondScore = -Infinity;

      for (const spec of AQUACULTURE_PONDS) {
        const urgency = pondUrgencies.get(spec.id) ?? 50;
        const alreadyClaimed = claimedPonds.get(spec.id) ?? 0;
        const fromBotDist = distFn(bot.xM, bot.zM, spec.landDockX, spec.landDockZ);
        const fromSiloDist = distFn(
          AQUACULTURE_FEED_SILO.loadDockX,
          AQUACULTURE_FEED_SILO.loadDockZ,
          spec.landDockX,
          spec.landDockZ
        );

        let score = 0;
        if (this.strategy === 'pond_urgency') {
          score = urgency * 2.1 - fromBotDist * 0.45 - alreadyClaimed * 42;
        } else if (this.strategy === 'shortest_tour') {
          const refDist = bot.transportPhase === 'load_silo' ? fromSiloDist : fromBotDist;
          score = -refDist * 1.65 + urgency * 0.45 - alreadyClaimed * 28;
        } else {
          // 'balanced'
          score = urgency * 1.25 - fromBotDist * 0.72 - alreadyClaimed * 38;
        }

        // Hysteresis bonus to preserve active committed target when nearly equivalent
        if (bot.targetPondId === spec.id) {
          score += 14;
        }

        if (score > bestPondScore) {
          bestPondScore = score;
          bestPond = spec;
        }
      }

      claimedPonds.set(bestPond.id, (claimedPonds.get(bestPond.id) ?? 0) + 1);

      // Select optimal Secondary Pond when multi-pond chaining is enabled and cargo allows split
      let secondaryPond: FishPondSpec | null = null;
      if (this.enabled && this.multiPondChaining && AQUACULTURE_PONDS.length > 1) {
        let bestSecScore = -Infinity;
        for (const cand of AQUACULTURE_PONDS) {
          if (cand.id === bestPond.id) continue;
          const st = pondStateMap.get(cand.id);
          const hopperPct = st ? (st.hopperFeedKg / Math.max(1, st.hopperCapacityKg)) * 100 : 60;
          if (hopperPct > 84) continue;
          const hopDist = distFn(bestPond.landDockX, bestPond.landDockZ, cand.landDockX, cand.landDockZ);
          const urgency = pondUrgencies.get(cand.id) ?? 30;
          const s = urgency * 1.1 - hopDist * 0.65;
          if (s > bestSecScore) {
            bestSecScore = s;
            secondaryPond = cand;
          }
        }
      }

      // Select optimal Field Rover Rendezvous aligned along the corridor between Silo/Bot and Primary Pond
      let bestRover: FieldRoverSupplyInput | null = null;
      if (this.enabled && this.includeFieldRoverStops && eligibleRovers.length > 0) {
        const originX =
          bot.transportPhase === 'load_silo' ? AQUACULTURE_FEED_SILO.loadDockX : bot.xM;
        const originZ =
          bot.transportPhase === 'load_silo' ? AQUACULTURE_FEED_SILO.loadDockZ : bot.zM;
        const directDist = Math.max(
          1,
          distFn(originX, originZ, bestPond.landDockX, bestPond.landDockZ)
        );

        let bestRoverScore = -Infinity;
        for (const r of eligibleRovers) {
          if (claimedRovers.has(r.deviceId) && bot.roverTargetId !== r.deviceId) continue;
          const leg1 = distFn(originX, originZ, r.xM, r.zM);
          const leg2 = distFn(r.xM, r.zM, bestPond.landDockX, bestPond.landDockZ);
          const detourM = Math.max(0, leg1 + leg2 - directDist);
          const readiness = 8 + Math.min(18, r.weedsCleared * 0.35);

          let rScore =
            this.strategy === 'shortest_tour'
              ? -detourM * 2.1 + readiness * 0.45
              : readiness * 1.4 - detourM * 1.15;
          if (bot.roverTargetId === r.deviceId) {
            rScore += 10;
          }
          if (rScore > bestRoverScore) {
            bestRoverScore = rScore;
            bestRover = r;
          }
        }
        if (bestRover) {
          claimedRovers.add(bestRover.deviceId);
        }
      }

      // Assemble ordered waypoint sequence & calculate route metrics vs naive baseline
      const stops: LogisticsStopPlan[] = [];
      let prevX = bot.xM;
      let prevZ = bot.zM;
      let accumDistM = 0;

      // Always include Silo stop if currently loading or returning for next cycle
      const includeSiloFirst = bot.transportPhase === 'load_silo' || bot.cargoFeedKg < 8;
      if (includeSiloFirst) {
        const dSilo = distFn(prevX, prevZ, AQUACULTURE_FEED_SILO.loadDockX, AQUACULTURE_FEED_SILO.loadDockZ);
        accumDistM += dSilo;
        stops.push({
          stopId: `${bot.deviceId}-silo`,
          kind: 'silo_depot',
          label: 'Feed Silo Depot',
          xM: AQUACULTURE_FEED_SILO.loadDockX,
          zM: AQUACULTURE_FEED_SILO.loadDockZ,
          deltaFeedKg: Math.max(0, Math.round(maxCargo - bot.cargoFeedKg)),
          urgencyScore: siloFeedKg < 220 ? 90 : 40,
          distanceFromPrevM: Number(dSilo.toFixed(1)),
          etaSec: Number((dSilo / nominalSpeed).toFixed(1)),
        });
        prevX = AQUACULTURE_FEED_SILO.loadDockX;
        prevZ = AQUACULTURE_FEED_SILO.loadDockZ;
      }

      if (bestRover) {
        const fieldMeta = ESTATE_FIELD_BY_ID[bestRover.fieldId];
        const dRover = distFn(prevX, prevZ, bestRover.xM, bestRover.zM);
        accumDistM += dRover;
        stops.push({
          stopId: `${bot.deviceId}-rover-${bestRover.deviceId}`,
          kind: 'field_rover',
          label: `${bestRover.deviceId.replace('rover-', 'R')} (${fieldMeta?.shortLabel ?? bestRover.fieldId})`,
          targetBotId: bestRover.deviceId,
          fieldId: bestRover.fieldId,
          xM: Number(bestRover.xM.toFixed(2)),
          zM: Number(bestRover.zM.toFixed(2)),
          deltaFeedKg: 6.5,
          urgencyScore: 68,
          distanceFromPrevM: Number(dRover.toFixed(1)),
          etaSec: Number((dRover / nominalSpeed).toFixed(1)),
        });
        prevX = bestRover.xM;
        prevZ = bestRover.zM;
      }

      const dPond1 = distFn(prevX, prevZ, bestPond.landDockX, bestPond.landDockZ);
      accumDistM += dPond1;
      const primaryUnloadKg = secondaryPond ? Math.round(maxCargo * 0.65) : maxCargo;
      stops.push({
        stopId: `${bot.deviceId}-${bestPond.id}`,
        kind: 'aquatic_station',
        label: `${bestPond.shortLabel} Pier`,
        pondId: bestPond.id,
        xM: bestPond.landDockX,
        zM: bestPond.landDockZ,
        deltaFeedKg: -primaryUnloadKg,
        urgencyScore: pondUrgencies.get(bestPond.id) ?? 50,
        distanceFromPrevM: Number(dPond1.toFixed(1)),
        etaSec: Number((dPond1 / nominalSpeed).toFixed(1)),
      });
      prevX = bestPond.landDockX;
      prevZ = bestPond.landDockZ;

      if (secondaryPond) {
        const dPond2 = distFn(prevX, prevZ, secondaryPond.landDockX, secondaryPond.landDockZ);
        accumDistM += dPond2;
        stops.push({
          stopId: `${bot.deviceId}-${secondaryPond.id}-2`,
          kind: 'aquatic_station',
          label: `${secondaryPond.shortLabel} Pier`,
          pondId: secondaryPond.id,
          xM: secondaryPond.landDockX,
          zM: secondaryPond.landDockZ,
          deltaFeedKg: -(maxCargo - primaryUnloadKg),
          urgencyScore: pondUrgencies.get(secondaryPond.id) ?? 40,
          distanceFromPrevM: Number(dPond2.toFixed(1)),
          etaSec: Number((dPond2 / nominalSpeed).toFixed(1)),
        });
        prevX = secondaryPond.landDockX;
        prevZ = secondaryPond.landDockZ;
      }

      if (!includeSiloFirst) {
        const dReturn = distFn(
          prevX,
          prevZ,
          AQUACULTURE_FEED_SILO.loadDockX,
          AQUACULTURE_FEED_SILO.loadDockZ
        );
        accumDistM += dReturn;
        stops.push({
          stopId: `${bot.deviceId}-silo-ret`,
          kind: 'silo_depot',
          label: 'Return Silo Depot',
          xM: AQUACULTURE_FEED_SILO.loadDockX,
          zM: AQUACULTURE_FEED_SILO.loadDockZ,
          deltaFeedKg: maxCargo,
          urgencyScore: 30,
          distanceFromPrevM: Number(dReturn.toFixed(1)),
          etaSec: Number((dReturn / nominalSpeed).toFixed(1)),
        });
      }

      // Compute naive unoptimized baseline: separate silo-to-rover + back-to-silo + separate silo-to-each-pond roundtrips
      let naiveDistM =
        distFn(bot.xM, bot.zM, AQUACULTURE_FEED_SILO.loadDockX, AQUACULTURE_FEED_SILO.loadDockZ) +
        distFn(AQUACULTURE_FEED_SILO.loadDockX, AQUACULTURE_FEED_SILO.loadDockZ, bestPond.landDockX, bestPond.landDockZ) *
          2;
      if (bestRover) {
        naiveDistM +=
          distFn(AQUACULTURE_FEED_SILO.loadDockX, AQUACULTURE_FEED_SILO.loadDockZ, bestRover.xM, bestRover.zM) * 1.45;
      }
      if (secondaryPond) {
        naiveDistM +=
          distFn(
            AQUACULTURE_FEED_SILO.loadDockX,
            AQUACULTURE_FEED_SILO.loadDockZ,
            secondaryPond.landDockX,
            secondaryPond.landDockZ
          ) * 1.4;
      }
      naiveDistM = Math.max(accumDistM + 3.5, naiveDistM);

      const savedPct = this.enabled
        ? clamp(((naiveDistM - accumDistM) / Math.max(1, naiveDistM)) * 100, 6.5, 42.0)
        : 0;

      const activeStopIdx = stops.findIndex((s) => {
        if (bot.transportPhase === 'load_silo') return s.kind === 'silo_depot';
        if (bot.transportPhase === 'rover_rendezvous') return s.kind === 'field_rover';
        return s.kind === 'aquatic_station';
      });

      plans.push({
        transportBotId: bot.deviceId,
        strategy: this.strategy,
        currentPhase: bot.transportPhase,
        activeStopIdx: activeStopIdx >= 0 ? activeStopIdx : 0,
        stops,
        totalRouteDistM: Number(accumDistM.toFixed(1)),
        naiveBaselineDistM: Number(naiveDistM.toFixed(1)),
        distanceSavedPct: Number(savedPct.toFixed(1)),
        estimatedCycleEtaS: Number((accumDistM / nominalSpeed + stops.length * 1.8).toFixed(1)),
        priorityScore: Number((pondUrgencies.get(bestPond.id) ?? 50).toFixed(1)),
        assignedRoverId: bestRover?.deviceId ?? null,
        assignedPondId: bestPond.id,
        secondaryPondId: secondaryPond?.id ?? null,
        cargoFeedKg: Number(bot.cargoFeedKg.toFixed(1)),
        maxCargoFeedKg: maxCargo,
      });
    }

    // Build demand telemetry summaries
    const roverAssignmentMap = new Map<string, string>();
    for (const plan of plans) {
      if (plan.assignedRoverId) {
        roverAssignmentMap.set(plan.assignedRoverId, plan.transportBotId);
      }
    }

    this.lastRoverDemands = eligibleRovers.slice(0, 8).map((r) => {
      const fMeta = ESTATE_FIELD_BY_ID[r.fieldId];
      return {
        deviceId: r.deviceId,
        fieldId: r.fieldId,
        fieldLabel: fMeta?.shortLabel ?? r.fieldId,
        xM: Number(r.xM.toFixed(2)),
        zM: Number(r.zM.toFixed(2)),
        cropType: fMeta?.defaultCrop ?? 'tomato',
        biomassExchangeKg: Number((4.2 + (r.weedsCleared % 9) * 0.45).toFixed(1)),
        weedsCleared: r.weedsCleared,
        claimedByTransportId: roverAssignmentMap.get(r.deviceId) ?? null,
      };
    });

    this.lastPondDemands = AQUACULTURE_PONDS.map((spec) => {
      const st = pondStateMap.get(spec.id);
      const hopperKg = Number((st?.hopperFeedKg ?? 60).toFixed(1));
      const capKg = st?.hopperCapacityKg ?? 120;
      return {
        pondId: spec.id,
        shortLabel: spec.shortLabel,
        fishSpecies: spec.fishSpecies,
        assignedWaterBotId: spec.assignedWaterBotId,
        hopperFeedKg: hopperKg,
        hopperCapacityKg: capKg,
        hopperPct: Math.round((hopperKg / Math.max(1, capKg)) * 100),
        urgencyScore: pondUrgencies.get(spec.id) ?? 50,
        depletionRateKgPerMin: Number((0.95 + spec.fishCount * 0.045).toFixed(2)),
        inboundTransportIds: plans
          .filter(
            (p) =>
              (p.assignedPondId === spec.id || p.secondaryPondId === spec.id) &&
              p.currentPhase !== 'load_silo'
          )
          .map((p) => p.transportBotId),
        landDockX: spec.landDockX,
        landDockZ: spec.landDockZ,
      };
    });

    this.lastBotPlans = plans;
    this.lastOptimizedAtS = Number(simTimeS.toFixed(1));
    if (incrementCounter) {
      this.totalRoutesOptimized += 1;
    }

    return plans;
  }

  public getSnapshot(siloReserveKg: number, totalPondDeliveredKg: number): LogisticsManagerSnapshot {
    const botPlans = this.lastBotPlans;
    const avgDistanceSavedPct =
      botPlans.length > 0
        ? Number(
            (
              botPlans.reduce((acc, p) => acc + p.distanceSavedPct, 0) / botPlans.length
            ).toFixed(1)
          )
        : 0;
    const totalActiveRouteDistM = Number(
      botPlans.reduce((acc, p) => acc + p.totalRouteDistM, 0).toFixed(1)
    );

    return {
      enabled: this.enabled,
      strategy: this.strategy,
      includeFieldRoverStops: this.includeFieldRoverStops,
      multiPondChaining: this.multiPondChaining,
      lastOptimizedAtS: this.lastOptimizedAtS,
      totalRoutesOptimized: this.totalRoutesOptimized,
      avgDistanceSavedPct,
      totalActiveRouteDistM,
      siloReserveKg: Math.round(siloReserveKg),
      totalFieldToPondKg: Number(this.totalFieldToPondKg.toFixed(1)),
      totalPondDeliveredKg: Number(totalPondDeliveredKg.toFixed(1)),
      activeRoverHandoffs: this.activeRoverHandoffs,
      botPlans: botPlans.map((p) => ({
        ...p,
        stops: p.stops.map((s) => ({ ...s })),
      })),
      roverDemands: this.lastRoverDemands.map((d) => ({ ...d })),
      pondDemands: this.lastPondDemands.map((d) => ({
        ...d,
        inboundTransportIds: [...d.inboundTransportIds],
      })),
    };
  }
}
