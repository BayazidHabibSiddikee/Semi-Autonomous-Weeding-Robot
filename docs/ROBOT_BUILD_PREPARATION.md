# Robot build preparation

In the Snap-Grid Builder, select Harvest or Patrol under Mission preparation. The checklist updates as blocks change. It covers assembly size, chassis, connections, ownership, drive, battery, estimated stability and the mission tool.

Use View to select an owned part or locate it in the catalog. Locked parts require the existing market purchase flow. Highlight block selects a disconnected or unowned block in the 3D view. Add or remove blocks on the grid and review the checks again. The editor limits new placements to 64 blocks.

Save the assembly and open Program Nodes to wire and test the controller in Robot Studio. The cloud field service independently validates the selected design and program. The checklist is an estimate and does not grant deployment rights or certify hardware. Farm World deployment is local practice.

Run `npm test -- --run tests/buildReadiness.test.ts` for assembly checks and `npm run test:build-readiness-browser` for the mission selector and repair controls in Chromium.
