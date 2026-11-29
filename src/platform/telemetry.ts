export type TelemetryEventName =
  | 'ad_impression'
  | 'ad_click'
  | 'ad_suppressed'
  | 'plan_upgrade_viewed'
  | 'plan_activated'
  | 'consent_updated'
  | 'match_completed';

export interface TelemetryEventRecord {
  id: string;
  name: TelemetryEventName;
  timestampIso: string;
  properties: Record<string, string | number | boolean>;
}

export type TelemetrySink = (event: TelemetryEventRecord) => void;

const MAX_BUFFER_SIZE = 100;
const eventBuffer: TelemetryEventRecord[] = [];
const sinks = new Set<TelemetrySink>();

export function registerTelemetrySink(sink: TelemetrySink): () => void {
  sinks.add(sink);
  return () => {
    sinks.delete(sink);
  };
}

export function trackEvent(
  name: TelemetryEventName,
  properties: Record<string, string | number | boolean> = {}
): TelemetryEventRecord {
  const record: TelemetryEventRecord = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    timestampIso: new Date().toISOString(),
    properties,
  };
  eventBuffer.push(record);
  if (eventBuffer.length > MAX_BUFFER_SIZE) {
    eventBuffer.shift();
  }
  sinks.forEach((sink) => {
    try {
      sink(record);
    } catch {
      // keep telemetry non-fatal
    }
  });
  return record;
}

export function getRecentTelemetryEvents(): readonly TelemetryEventRecord[] {
  return [...eventBuffer];
}

export function clearTelemetryEvents(): void {
  eventBuffer.length = 0;
}
