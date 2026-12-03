import { Aedes, type Client, type Subscription, type PublishPacket } from "aedes";
import { EventEmitter } from "node:events";
import { createServer, type Server } from "node:net";

/**
 * Service for running an MQTT broker using Aedes
 * Handles MQTT client connections and message routing
 */
export class MQTTBrokerService extends EventEmitter {
  private ready: Promise<Aedes | null> | null = null;
  private server: Server | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private retryMilliseconds = 1000;
  private stopping = false;

  constructor(
    private config: {
      port: number;
      host?: string;
    }
  ) {
    super();
  }

  /**
   * Sets up the MQTT broker with event handlers
   */
  private setupBroker(broker: Aedes): void {
    // Aedes passes a client only for publishes received over MQTT. Internal
    // publications have no client and must never come back as incoming toasts.
    broker.on("publish", (packet: PublishPacket, client: Client | null) => {
      if (client) this.emit("incoming", packet.topic, packet.payload.toString(), client.id);
    });
    // Handle client connections
    broker.on("client", (client: Client) => {
      console.log(`[MQTT] Client connected: ${client.id}`);
      this.emit("clientConnected", client.id);
    });

    // Handle client disconnections
    broker.on("clientDisconnect", (client: Client) => {
      console.log(`[MQTT] Client disconnected: ${client.id}`);
      this.emit("clientDisconnected", client.id);
    });

    // Handle subscription events
    broker.on(
      "subscribe",
      (subscriptions: Subscription[], client: Client) => {
        console.log(
          `[MQTT] Client ${client.id} subscribed to:`,
          subscriptions.map((s) => s.topic).join(", ")
        );
      }
    );

    // Handle unsubscription events
    broker.on("unsubscribe", (subscriptions: string[], client: Client) => {
      console.log(
        `[MQTT] Client ${client.id} unsubscribed from:`,
        subscriptions.join(", ")
      );
    });
  }

  /**
   * Starts the MQTT broker server
   */
  public start(): void {
    if (this.ready) return;
    this.stopping = false;
    this.ready = Aedes.createBroker().then(broker => {
      this.setupBroker(broker);
      if (!this.stopping) this.listen(broker);
      return broker;
    }, error => {
      this.ready = null;
      this.emit("warning", error);
      return null;
    });
  }

  public address(): { host: string; port: number } | null {
    const address = this.server?.address();
    return address && typeof address !== "string" ? { host: address.address, port: address.port } : null;
  }

  private listen(broker: Aedes): void {
    this.server = createServer(broker.handle);
    this.server.listen(this.config.port, this.config.host || "0.0.0.0", () => {
      this.retryMilliseconds = 1000;
      console.log(
        `[MQTT] Broker started on ${this.config.host || "0.0.0.0"}:${
          this.config.port
        }`
      );
      this.emit("started");
    });

    this.server.on("error", (error: Error) => {
      console.warn("[MQTT] Broker unavailable; retrying:", error.message);
      this.emit("warning", error);
      const failedServer = this.server;
      this.server = null;
      try { failedServer?.close(); } catch { /* A failed listener may already be closed. */ }
      if (!this.stopping && !this.retryTimer) {
        const delay = this.retryMilliseconds;
        this.retryMilliseconds = Math.min(10_000, this.retryMilliseconds * 2);
        this.retryTimer = setTimeout(() => { this.retryTimer = null; this.listen(broker); }, delay);
      }
    });
  }

  /**
   * Stops the MQTT broker server
   */
  public async stop(): Promise<void> {
    this.stopping = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const broker = await this.ready;
    const server = this.server;
    this.server = null;
    await Promise.all([
      server && new Promise<void>(resolve => server.close(() => resolve())),
      broker && new Promise<void>(resolve => broker.close(() => resolve())),
    ]);
    this.ready = null;
    if (server) this.emit("stopped");
  }

  /**
   * Publishes a message to a topic
   * @param topic The topic to publish to
   * @param message The message to publish
   */
  public publish(topic: string, message: unknown, retain = false): Promise<void> {
    return this.publishText(topic, JSON.stringify(message), retain);
  }

  public async publishText(topic: string, payload: string, retain = false): Promise<void> {
    const broker = await this.ready;
    if (!broker) return;
    const packet: PublishPacket = {
      cmd: "publish",
      topic,
      payload: Buffer.from(payload),
      qos: 0,
      retain,
      dup: false,
    };
    await new Promise<void>(resolve => broker.publish(packet, error => {
      resolve();
      if (error) this.emit("warning", error);
    }));
  }

  /**
   * Subscribes to a topic
   * @param topic The topic to subscribe to
   * @param callback Optional callback for subscription result
   */
  public async subscribe(topic: string, callback?: () => void): Promise<void> {
    const broker = await this.ready;
    if (!broker) return;
    await new Promise<void>(resolve => broker.subscribe(topic, (_packet, complete) => complete(), () => {
      resolve();
      callback?.();
    }));
  }
}
