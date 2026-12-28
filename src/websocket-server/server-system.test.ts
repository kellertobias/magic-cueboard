import { describe, expect, it, vi } from "vitest";
import { WebSocketService } from "./server";
import { EventEmitter } from "node:events";

describe("Windows telemetry relay", () => {
  it("uses the first live clock sample once per connection, independent of the lighting source", async () => {
    const runtime = Object.create(WebSocketService.prototype);
    const timestamp = Date.now();
    const bridge = new EventEmitter();
    runtime.windowsMagicq = bridge;
    runtime.magicqSource = "self";
    runtime.localHardwareConnected = true;
    runtime.broadcast = vi.fn();
    runtime.broadcastHardwareConnection = vi.fn();
    runtime.optimisticButtons = { clear: vi.fn() };
    runtime.publishDisplayTime = vi.fn();
    runtime.systemClock = { syncFromWindows: vi.fn(), snapshot: () => ({timestamp}) };
    runtime.setupWindowsMagicQEvents();
    const sample = {timestamp, ramUsedBytes: 123, ramTotalBytes: 234, cpuHistory: []};
    bridge.emit("connection", true);
    runtime.updateWindowsSystem(sample);
    bridge.emit("system-metrics", {...sample, timestamp: 0});
    expect(runtime.systemClock.syncFromWindows).not.toHaveBeenCalled();
    bridge.emit("system-metrics", sample);
    bridge.emit("system-metrics", {...sample, timestamp: timestamp+1000});
    await Promise.resolve();
    expect(runtime.systemClock.syncFromWindows).toHaveBeenCalledExactlyOnceWith(timestamp);
    expect(runtime.publishDisplayTime).toHaveBeenCalledOnce();
    expect(runtime.broadcast).toHaveBeenCalledWith({type: "clock-state", data: {timestamp}});
    bridge.emit("connection", false);
    bridge.emit("connection", true);
    bridge.emit("system-metrics", {...sample, timestamp: timestamp+2000});
    expect(runtime.systemClock.syncFromWindows).toHaveBeenCalledTimes(2);
  });
  it("relays readings despite different Windows and Pi clocks, without refreshing repeated cached readings", () => {
    const runtime = Object.create(WebSocketService.prototype);
    runtime.windowsSystem = null;
    const packets: Array<{ data: { ageMilliseconds: number } }> = [];
    runtime.broadcast = (message: { data: { ageMilliseconds: number } }) => packets.push(message);
    const metrics = { timestamp: 1, cpuP95Percent: 25, ramUsedBytes: 100, ramTotalBytes: 200, gpuPercent: 3, temperatureC: null, cpuHistory: [25] };
    runtime.updateWindowsSystem(metrics);
    expect(packets[0].data.ageMilliseconds).toBeLessThan(100);
    runtime.windowsSystemReceivedAt = performance.now() - 20000;
    runtime.updateWindowsSystem(metrics);
    expect(packets[1].data.ageMilliseconds).toBeGreaterThanOrEqual(20000);
    runtime.updateWindowsSystem({ ...metrics, timestamp: 2 });
    expect(packets[2].data.ageMilliseconds).toBeLessThan(100);
  });
});

describe("software update completion", () => {
  it("notifies browsers to reload only after a successful update command", async () => {
    const runtime = Object.create(WebSocketService.prototype);
    runtime.commandExecutor = { callCommand: vi.fn().mockResolvedValue(true) };
    runtime.broadcast = vi.fn();
    const ws = { send: vi.fn() };
    await runtime.handleSystemCommand(ws, { command: "update-software" });
    expect(runtime.broadcast).toHaveBeenCalledWith({ type: "system-command-complete", data: { command: "update-software", succeeded: true } });

    runtime.commandExecutor.callCommand.mockResolvedValue(false);
    runtime.broadcast.mockClear();
    await runtime.handleSystemCommand(ws, { command: "update-software" });
    expect(runtime.broadcast).toHaveBeenCalledWith({ type: "system-command-complete", data: { command: "update-software", succeeded: false } });
  });
});
