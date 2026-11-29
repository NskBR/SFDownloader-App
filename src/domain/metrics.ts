export interface MetricsSnapshot {
  speedMeasuredBytes?:number;
  totalBytes: number;
  completedBytes: number;
  cancelledBytes: number;
  failedBytes: number;
  extractedBytes: number;
  ssdWrittenBytes: number;
  completedCount: number;
  totalDurationMs: number;
}
