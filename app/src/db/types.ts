export const NODE_KINDS = ['room', 'furniture', 'container', 'item'] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const KIND_LABEL: Record<NodeKind, string> = {
  room: 'Room / Area',
  furniture: 'Furniture / Zone',
  container: 'Box / Container',
  item: 'Item',
};

/** What a new child of a given parent kind should default to. */
export function defaultChildKind(parent: NodeKind | null): NodeKind {
  switch (parent) {
    case null:
      return 'room';
    case 'room':
      return 'furniture';
    case 'furniture':
      return 'container';
    default:
      return 'item';
  }
}

export const NODE_STATUSES = ['active', 'lent', 'moved', 'expired', 'gone'] as const;
export type NodeStatus = (typeof NODE_STATUSES)[number];
export const STATUS_LABEL: Record<NodeStatus, string> = {
  active: 'Here',
  lent: 'Lent out',
  moved: 'Moved',
  expired: 'Expired',
  gone: 'Used up / gone',
};

export type NodeRow = {
  id: string;
  parent_id: string | null;
  kind: NodeKind;
  name: string;
  notes: string | null;
  /** Path relative to the app document directory (stable across app updates). */
  photo_uri: string | null;
  cutout_uri: string | null;
  qty: number;
  /** Short label like A05, auto-assigned to boxes. */
  code: string | null;
  sort: number;
  status: NodeStatus;
  last_seen_at: number | null;
  last_seen_by: string | null;
  expires_at: number | null;
  /** Colour label for quick visual identification (a key of BOX_COLORS), or null. */
  color: string | null;
  lent_to: string | null;
  lent_at: number | null;
  lent_due: number | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type NodeWithCount = NodeRow & { child_count: number };

export type NodeInput = {
  parent_id: string | null;
  kind: NodeKind;
  name: string;
  notes?: string | null;
  photo_uri?: string | null;
  cutout_uri?: string | null;
  qty?: number;
  tags?: string[];
};
