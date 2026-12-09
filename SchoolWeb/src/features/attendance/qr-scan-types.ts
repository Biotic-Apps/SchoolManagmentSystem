export type QrScanResultCode = "MARKED" | "ALREADY_MARKED" | "NOT_FOUND" | "OUTSIDE_HOURS";

/** Log-only result: the card resolved but marking was refused (no access, register locked...). */
export type QrScanLogResultCode = QrScanResultCode | "REFUSED";

export interface QrScanResult {
  result: QrScanResultCode;
  resolvedType: "STUDENT" | "STAFF" | null;
  name: string | null;
  photoUrl: string | null;
  classLabel: string | null;
  designation: string | null;
  admissionNo: string | null;
  employeeNo: string | null;
  timestamp: string;
}

export interface QrScanInput {
  publicId: string;
  type: "IN" | "OUT";
}

export interface QrScanLog {
  id: string;
  publicId: string;
  resolvedType: "STUDENT" | "STAFF" | null;
  resolvedName: string | null;
  result: string;
  /** Why a REFUSED scan was refused. */
  reason?: string | null;
  scannedAt: string;
}
