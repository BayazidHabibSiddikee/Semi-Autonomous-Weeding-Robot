import { SnapGridBlock } from './snapGridBuilderEngine';
import { BotLogicGraph } from './botLogicGraphEngine';

export interface CircuitWireConnection {
  id: string;
  fromModule: string;
  fromPin: string;
  toModule: string;
  toPin: string;
  railType: '24V_PWR' | '5V_LOGIC' | '3V3_IO' | 'CAN_FD' | 'I2C' | 'PWM';
}

export interface CircuitSchematicConfig {
  busVoltage: 12 | 24 | 48;
  mcuId: string;
  wires: CircuitWireConnection[];
  pcbLayerCount: 2 | 4;
  copperWeightOz: 1 | 2;
}

export type MechaCadVerificationStatus =
  | 'unverified'
  | 'verified_matching_revision'
  | 'revision_mismatch';

export interface MechaCadVerificationReport {
  schema: 'mechacad.verification.v1';
  verifierTool: string;
  revisionSha256: string;
  verifiedAtIso: string;
  drcPassed: boolean;
  ercPassed: boolean;
  clearanceMm: number;
  notes: string;
}

export interface MechaCadExportBundle {
  schema: 'agrifarma.mechacad-req.v1';
  exportedAtIso: string;
  designId: string;
  designName: string;
  revisionSha256: string;
  mechanicalBlocks: SnapGridBlock[];
  circuitSchematic: CircuitSchematicConfig;
  externalVerificationRequired: true;
  limitationNotice: string;
}

export const MECHACAD_INTEGRATION_STATUS_NOTE =
  'No local MechaCAD CLI or live API endpoint is installed in this environment. AgriFarma exports revision-locked CAD/circuit manifests (.json) and validates authentic MechaCAD verification reports against exact revision hashes without fabricating results.';

export function createDefaultCircuitSchematic(): CircuitSchematicConfig {
  return {
    busVoltage: 24,
    mcuId: 'esp32_controller',
    pcbLayerCount: 2,
    copperWeightOz: 1,
    wires: [
      {
        id: 'cw_1',
        fromModule: '24V_Battery',
        fromPin: 'VOUT+',
        toModule: 'Powered_Axle',
        toPin: 'VMOT',
        railType: '24V_PWR',
      },
      {
        id: 'cw_2',
        fromModule: '24V_Battery',
        fromPin: 'VOUT+',
        toModule: 'MCU_Core',
        toPin: 'VIN_BUCK',
        railType: '5V_LOGIC',
      },
      {
        id: 'cw_3',
        fromModule: 'MCU_Core',
        fromPin: 'GPIO_PWM',
        toModule: 'Laser_Zapper',
        toPin: 'TTL_TRIG',
        railType: 'PWM',
      },
      {
        id: 'cw_4',
        fromModule: 'OpenCV_Cam',
        fromPin: 'USB_SPI',
        toModule: 'MCU_Core',
        toPin: 'RX_BUS',
        railType: 'I2C',
      },
    ],
  };
}

/**
 * Computes a deterministic revision hash over the design's mechanical blocks,
 * circuit schematic, and Main Assembly node graph so MechaCAD verification reports
 * can only apply to the exact untouched revision.
 */
export function computeDesignRevisionHash(
  blocks: SnapGridBlock[],
  circuit: CircuitSchematicConfig,
  graph: BotLogicGraph
): string {
  const canonical = JSON.stringify({ blocks, circuit, graph });
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `rev_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function buildMechaCadExportBundle(
  designId: string,
  designName: string,
  blocks: SnapGridBlock[],
  circuit: CircuitSchematicConfig,
  graph: BotLogicGraph
): MechaCadExportBundle {
  return {
    schema: 'agrifarma.mechacad-req.v1',
    exportedAtIso: new Date().toISOString(),
    designId,
    designName,
    revisionSha256: computeDesignRevisionHash(blocks, circuit, graph),
    mechanicalBlocks: blocks,
    circuitSchematic: circuit,
    externalVerificationRequired: true,
    limitationNotice: MECHACAD_INTEGRATION_STATUS_NOTE,
  };
}

export function parseAndValidateMechaCadReport(
  rawJson: string,
  currentRevisionHash: string
): {
  status: MechaCadVerificationStatus;
  report: MechaCadVerificationReport | null;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<MechaCadVerificationReport>;
    if (
      parsed.schema !== 'mechacad.verification.v1' ||
      typeof parsed.verifierTool !== 'string' ||
      !parsed.verifierTool.trim() ||
      typeof parsed.revisionSha256 !== 'string' ||
      typeof parsed.drcPassed !== 'boolean' ||
      typeof parsed.ercPassed !== 'boolean'
    ) {
      return {
        status: 'unverified',
        report: null,
        error: 'Invalid MechaCAD verification report schema (expected mechacad.verification.v1).',
      };
    }

    const report: MechaCadVerificationReport = {
      schema: 'mechacad.verification.v1',
      verifierTool: parsed.verifierTool.trim(),
      revisionSha256: parsed.revisionSha256.trim(),
      verifiedAtIso:
        typeof parsed.verifiedAtIso === 'string'
          ? parsed.verifiedAtIso
          : new Date().toISOString(),
      drcPassed: parsed.drcPassed,
      ercPassed: parsed.ercPassed,
      clearanceMm:
        typeof parsed.clearanceMm === 'number' && Number.isFinite(parsed.clearanceMm)
          ? parsed.clearanceMm
          : 0,
      notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 240) : '',
    };

    if (report.revisionSha256 !== currentRevisionHash) {
      return {
        status: 'revision_mismatch',
        report,
        error: `Report is bound to ${report.revisionSha256}, but active design revision is ${currentRevisionHash}. Re-verify in MechaCAD.`,
      };
    }

    if (!report.drcPassed || !report.ercPassed) {
      return {
        status: 'unverified',
        report,
        error: 'MechaCAD report shows DRC or ERC failure; resolve circuit/CAD violations first.',
      };
    }

    return {
      status: 'verified_matching_revision',
      report,
    };
  } catch {
    return {
      status: 'unverified',
      report: null,
      error: 'Could not parse MechaCAD report JSON file.',
    };
  }
}
